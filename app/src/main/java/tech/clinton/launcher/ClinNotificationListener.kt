package tech.clinton.launcher

import android.service.notification.NotificationListenerService
import android.service.notification.StatusBarNotification

/**
 * Feeds real notifications to the launcher UI. The user grants access once in
 * Settings > Notifications > Notification access.
 */
class ClinNotificationListener : NotificationListenerService() {

    companion object {
        @Volatile var inst: ClinNotificationListener? = null
        @Volatile var onChange: (() -> Unit)? = null
        /** Fires once per newly posted notification (drives the notch / island pop-up). */
        @Volatile var onPosted: ((StatusBarNotification) -> Unit)? = null
    }

    override fun onListenerConnected() {
        inst = this
        onChange?.invoke()
    }

    override fun onListenerDisconnected() {
        if (inst === this) inst = null
        onChange?.invoke()
    }

    override fun onNotificationPosted(sbn: StatusBarNotification?) {
        if (sbn != null) onPosted?.invoke(sbn)
        onChange?.invoke()
    }

    override fun onNotificationRemoved(sbn: StatusBarNotification?) {
        onChange?.invoke()
    }
}
