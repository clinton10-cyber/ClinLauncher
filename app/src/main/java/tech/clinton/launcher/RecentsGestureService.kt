package tech.clinton.launcher

import android.accessibilityservice.AccessibilityService
import android.content.Context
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
 * Notices Android's recent-apps screen opening (gesture or button), sends the phone Home
 * (which is ClinLauncher) and asks the launcher to show Clin's own Recents. Reads no screen content.
 */
class RecentsGestureService : AccessibilityService() {
    private var last = 0L

    override fun onAccessibilityEvent(e: AccessibilityEvent?) {
        e ?: return
        if (e.eventType != AccessibilityEvent.TYPE_WINDOW_STATE_CHANGED) return
        if (!getSharedPreferences("clin", Context.MODE_PRIVATE).getBoolean("grec", false)) return
        val pkg = e.packageName?.toString() ?: return
        if (pkg == packageName) return
        val cls = e.className?.toString() ?: return
        val hit = cls.contains("Recents", true) || cls.contains("RecentTasks", true) || cls.contains("Overview", true)
        if (!hit) return
        val now = System.currentTimeMillis()
        if (now - last < 1500) return
        last = now
        RecentsHook.mark()
        performGlobalAction(GLOBAL_ACTION_HOME)
    }

    override fun onInterrupt() {}
}
