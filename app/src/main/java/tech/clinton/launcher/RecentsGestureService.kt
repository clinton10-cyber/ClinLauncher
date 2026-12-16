package tech.clinton.launcher

import android.accessibilityservice.AccessibilityService
import android.content.Context
import android.os.Build
import android.os.Handler
import android.os.Looper
import android.view.accessibility.AccessibilityEvent

/** Set by the service, read by MainActivity when Home brings the launcher back. */
object RecentsHook {
    @Volatile private var t = 0L
    fun mark() { t = System.currentTimeMillis() }
    fun clear() { t = 0 }
    fun consume(): Boolean {
        val ok = t > 0 && System.currentTimeMillis() - t < 1800
        t = 0
        return ok
    }
}

/** Set when the screen turns off so the launcher shows the glance screen when it comes forward. */
object GlanceHook {
    @Volatile private var t = 0L
    fun mark() { t = System.currentTimeMillis() }
    fun consume(): Boolean { val ok = t > 0 && System.currentTimeMillis() - t < 4 * 3600_000L; t = 0; return ok }
}

/**
 * Accessibility helper for ClinLauncher:
 * 1) When Android Recents truly opens (not a brief home/overview flash), go Home and show Clin's Recents.
 * 2) When the notification shade opens, dismiss it (pref "shade").
 * Reads no screen content.
 */
class RecentsGestureService : AccessibilityService() {
    private var lastRecents = 0L
    private var lastShade = 0L
    private val h = Handler(Looper.getMainLooper())
    private var pendingRecents: Runnable? = null

    // Whatever app you are in, turning the screen off brings the launcher forward behind the lock, so waking shows the glance screen.
    private val offReceiver = object : android.content.BroadcastReceiver() {
        override fun onReceive(c: Context?, i: android.content.Intent?) {
            if (i?.action != android.content.Intent.ACTION_SCREEN_OFF) return
            if (!getSharedPreferences("clin", Context.MODE_PRIVATE).getBoolean("glanceAny", true)) return
            GlanceHook.mark()
            try {
                startActivity(android.content.Intent(this@RecentsGestureService, MainActivity::class.java).apply {
                    action = android.content.Intent.ACTION_MAIN
                    addCategory(android.content.Intent.CATEGORY_HOME)
                    addFlags(android.content.Intent.FLAG_ACTIVITY_NEW_TASK or android.content.Intent.FLAG_ACTIVITY_SINGLE_TOP or android.content.Intent.FLAG_ACTIVITY_RESET_TASK_IF_NEEDED)
                })
            } catch (_: Throwable) {}
        }
    }
    private var offReg = false

    override fun onServiceConnected() {
        super.onServiceConnected()
        if (!offReg) { try { registerReceiver(offReceiver, android.content.IntentFilter(android.content.Intent.ACTION_SCREEN_OFF)); offReg = true } catch (_: Throwable) {} }
    }

    /** Distress gesture: volume-key events reach us even with the screen off. We only watch them, never consume them. */
    override fun onKeyEvent(event: android.view.KeyEvent): Boolean {
        try { Distress.onKey(this, event) } catch (_: Throwable) {}
        return false
    }

    override fun onDestroy() {
        if (offReg) { try { unregisterReceiver(offReceiver) } catch (_: Throwable) {}; offReg = false }
        super.onDestroy()
    }

    override fun onAccessibilityEvent(e: AccessibilityEvent?) {
        e ?: return
        val sp = getSharedPreferences("clin", Context.MODE_PRIVATE)
        val grec = sp.getBoolean("grec", false)
        val shade = sp.getBoolean("shade", true)
        if (!grec && !shade) return
        val pkg = e.packageName?.toString() ?: return
        if (pkg == packageName) return
        val cls = e.className?.toString() ?: ""
        val now = System.currentTimeMillis()

        // Recents: only hard window changes — content changes fire during home gestures too.
        if (grec && e.eventType == AccessibilityEvent.TYPE_WINDOW_STATE_CHANGED) {
            if (isRecents(pkg, cls) && now - lastRecents >= 1200) {
                // Confirm it is still Recents after a short delay so a quick home swipe
                // (which briefly flashes Overview on many phones) is not hijacked.
                pendingRecents?.let { h.removeCallbacks(it) }
                val r = Runnable {
                    if (!sp.getBoolean("grec", false)) return@Runnable
                    lastRecents = System.currentTimeMillis()
                    RecentsHook.mark()
                    performGlobalAction(GLOBAL_ACTION_HOME)
                }
                pendingRecents = r
                h.postDelayed(r, 220)
                return
            }
            // User moved to a normal app or home — cancel a pending recents hijack
            if (!isRecents(pkg, cls) && !isShade(pkg, cls)) {
                pendingRecents?.let { h.removeCallbacks(it) }
                pendingRecents = null
            }
        }

        if (shade &&
            (e.eventType == AccessibilityEvent.TYPE_WINDOW_STATE_CHANGED ||
                e.eventType == AccessibilityEvent.TYPE_WINDOW_CONTENT_CHANGED) &&
            isShade(pkg, cls) && now - lastShade >= 700
        ) {
            lastShade = now
            val closed = if (Build.VERSION.SDK_INT >= 31) {
                performGlobalAction(GLOBAL_ACTION_DISMISS_NOTIFICATION_SHADE)
            } else {
                false
            }
            if (!closed) {
                if (!performGlobalAction(GLOBAL_ACTION_BACK)) performGlobalAction(GLOBAL_ACTION_HOME)
            }
        }
    }

    /** Strict match: real Recents/Overview screens only — not home transitions or secondary displays. */
    private fun isRecents(pkg: String, cls: String): Boolean {
        if (cls.isEmpty()) return false
        val c = cls.lowercase()
        // Home / launcher transitions often contain these — never treat as Recents
        if (c.contains("secondaryhome") || c.contains("secondarydisplay")) return false
        if (c.contains("launcheractivity") || c.contains("launcher3") && c.contains("launcher") && !c.contains("recents")) {
            if (!c.contains("recents") && !c.contains("overview")) return false
        }
        if (c.contains("recentsactivity") || c.contains("recenttasksactivity") ||
            c.contains("overviewactivity") || c.contains("recentstouchinteraction")
        ) return true
        if (c.contains(".recents.") || c.endsWith(".recents")) return true
        // System UI recents panel on some OEMs
        if ((pkg == "com.android.systemui" || pkg.contains("systemui")) &&
            (c.contains("recents") || c.contains("overviewactivity"))
        ) return true
        // Generic last resort — require both "recent" and activity-like name
        if (c.contains("recent") && (c.contains("activity") || c.contains("view") || c.contains("panel"))) return true
        return false
    }

    private fun isShade(pkg: String, cls: String): Boolean {
        if (!pkg.contains("systemui", true) && pkg != "com.android.systemui") return false
        if (cls.isEmpty()) return false // was too aggressive: empty class on systemui is common for many UI bits
        val c = cls.lowercase()
        return c.contains("notificationshade") ||
            c.contains("notificationpanel") ||
            c.contains("expandednotification") ||
            c.contains("shadecontroller") ||
            (c.contains("statusbar") && c.contains("shade")) ||
            (c.contains("notification") && c.contains("panel"))
    }

    override fun onInterrupt() {}
}
