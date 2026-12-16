package tech.clinton.launcher

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent

/**
 * After the phone boots, bring ClinLauncher to the front so home is ready.
 * Only fires when the user has Clin as a launcher (HOME category is enough).
 */
class BootReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent?) {
        val a = intent?.action ?: return
        if (a != Intent.ACTION_BOOT_COMPLETED && a != Intent.ACTION_LOCKED_BOOT_COMPLETED &&
            a != Intent.ACTION_MY_PACKAGE_REPLACED) return
        // bring the distress-gesture listener back after a reboot or update (not during the locked early boot: prefs aren't readable yet)
        if (a != Intent.ACTION_LOCKED_BOOT_COMPLETED) try { if (Distress.enabled(context)) Distress.sync(context) } catch (_: Throwable) {}
        try {
            val i = Intent(context, MainActivity::class.java).apply {
                addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP or Intent.FLAG_ACTIVITY_RESET_TASK_IF_NEEDED)
                addCategory(Intent.CATEGORY_HOME)
                action = Intent.ACTION_MAIN
            }
            context.startActivity(i)
        } catch (_: Throwable) {}
    }
}
