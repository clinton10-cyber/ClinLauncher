package tech.clinton.launcher

import android.accessibilityservice.AccessibilityService
import android.content.Context
import android.os.Build
import android.view.accessibility.AccessibilityEvent

/** Set by the service, read by MainActivity when Home brings the launcher back. */
object RecentsHook {
    @Volatile private var t = 0L
    fun mark() { t = System.currentTimeMillis() }
    fun consume(): Boolean {
        val ok = t > 0 && System.currentTimeMillis() - t < 4000
        t = 0
        return ok
    }
}

/**
 * Accessibility helper for ClinLauncher:
 * 1) When Android Recents/Overview opens, go Home and show Clin's Recents (pref "grec").
 * 2) When the notification shade opens, dismiss it (pref "shade").
 * Reads no screen content.
 */
class RecentsGestureService : AccessibilityService() {
    private var lastRecents = 0L
    private var lastShade = 0L

    override fun onAccessibilityEvent(e: AccessibilityEvent?) {
        e ?: return
        if (e.eventType != AccessibilityEvent.TYPE_WINDOW_STATE_CHANGED &&
            e.eventType != AccessibilityEvent.TYPE_WINDOW_CONTENT_CHANGED) return
        val sp = getSharedPreferences("clin", Context.MODE_PRIVATE)
        val grec = sp.getBoolean("grec", false)
        val shade = sp.getBoolean("shade", true)
        if (!grec && !shade) return
        val pkg = e.packageName?.toString() ?: return
        if (pkg == packageName) return
        val cls = e.className?.toString() ?: ""
        val now = System.currentTimeMillis()

        if (grec) {
            val hit = cls.contains("Recents", true) || cls.contains("RecentTasks", true) ||
                cls.contains("Overview", true) || cls.contains("SecondaryHome", true)
            if (hit && now - lastRecents >= 1500) {
                lastRecents = now
                RecentsHook.mark()
                performGlobalAction(GLOBAL_ACTION_HOME)
                return
            }
        }

        if (shade && isShade(pkg, cls) && now - lastShade >= 700) {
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

    private fun isShade(pkg: String, cls: String): Boolean {
        if (!pkg.contains("systemui", true) && pkg != "com.android.systemui") return false
        if (cls.isEmpty()) return true
        return cls.contains("NotificationShade", true) ||
            cls.contains("NotificationPanel", true) ||
            cls.contains("StatusBar", true) ||
            cls.contains("ExpandedNotification", true) ||
            cls.contains("ShadeController", true) ||
            (cls.contains("Notification", true) && !cls.contains("NotificationListener", true))
    }

    override fun onInterrupt() {}
}
