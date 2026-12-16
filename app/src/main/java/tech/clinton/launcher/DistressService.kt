package tech.clinton.launcher

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.Context
import android.content.Intent
import android.content.pm.ServiceInfo
import android.hardware.Sensor
import android.hardware.SensorEvent
import android.hardware.SensorEventListener
import android.hardware.SensorManager
import android.os.Build
import android.os.IBinder
import android.os.PowerManager
import android.os.VibrationEffect
import android.os.Vibrator
import android.os.VibratorManager
import kotlin.math.sqrt

/**
 * Listens for the distress shake in the background (screen on or off) and calls the chosen contact.
 * A foreground service keeps the accelerometer alive. Where the phone has a wake-up accelerometer the readings are
 * batched by the hardware so the CPU can sleep; otherwise a light partial wake lock is held.
 */
class DistressService : Service(), SensorEventListener {

    private var sm: SensorManager? = null
    private var wl: PowerManager.WakeLock? = null
    private val hits = ArrayList<Long>()
    private var armed = true
    private var lastMs = 0L
    private var coolUntil = 0L

    override fun onBind(i: Intent?): IBinder? = null

    override fun onStartCommand(i: Intent?, flags: Int, startId: Int): Int {
        // Android requires startForeground() right after startForegroundService(), even if we are about to stop.
        val n = notification("Shake the phone hard to call " + Distress.query(this))
        if (Build.VERSION.SDK_INT >= 34) startForeground(1701, n, ServiceInfo.FOREGROUND_SERVICE_TYPE_SPECIAL_USE)
        else startForeground(1701, n)
        if (!Distress.enabled(this)) { stopSelf(); return START_NOT_STICKY }
        listen()
        return START_STICKY
    }

    private fun notification(text: String): Notification {
        val nm = getSystemService(NotificationManager::class.java)
        nm.createNotificationChannel(NotificationChannel(CH, "Distress gesture", NotificationManager.IMPORTANCE_LOW))
        val pi = PendingIntent.getActivity(this, 0, Intent(this, MainActivity::class.java), PendingIntent.FLAG_IMMUTABLE)
        return Notification.Builder(this, CH).setSmallIcon(android.R.drawable.stat_sys_warning)
            .setContentTitle("Distress gesture is on").setContentText(text).setContentIntent(pi).setOngoing(true).build()
    }

    private fun listen() {
        if (sm != null) return
        val m = getSystemService(Context.SENSOR_SERVICE) as SensorManager
        sm = m
        val wake = m.getDefaultSensor(Sensor.TYPE_ACCELEROMETER, true)
        val s = wake ?: m.getDefaultSensor(Sensor.TYPE_ACCELEROMETER) ?: return
        if (wake == null) {
            val pm = getSystemService(Context.POWER_SERVICE) as PowerManager
            wl = pm.newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "clin:distress").also { it.acquire() }
        }
        // 50 readings a second, delivered in batches of up to 1 s
        m.registerListener(this, s, 20_000, 1_000_000)
    }

    override fun onAccuracyChanged(s: Sensor?, a: Int) {}

    override fun onSensorChanged(e: SensorEvent) {
        val g = sqrt(e.values[0] * e.values[0] + e.values[1] * e.values[1] + e.values[2] * e.values[2]) / SensorManager.GRAVITY_EARTH
        val now = e.timestamp / 1_000_000L            // the reading's own time, so batched delivery doesn't matter
        val sens = Distress.sens(this)
        val thr = when (sens) { 1 -> 3.2f; 3 -> 2.3f; else -> 2.7f }
        val need = when (sens) { 1 -> 8; 3 -> 6; else -> 7 }
        if (g < thr * 0.6f) armed = true
        if (g < thr || !armed || now - lastMs < 100) return
        armed = false
        lastMs = now
        hits.add(now)
        while (hits.isNotEmpty() && now - hits[0] > 3000) hits.removeAt(0)
        if (hits.size >= need && now > coolUntil) {
            hits.clear()
            coolUntil = now + 45_000
            trigger()
        }
    }

    private fun trigger() {
        buzz(longArrayOf(0, 300, 120, 300, 120, 600))
        Thread {
            val who = Distress.resolve(this)
            val ok = who != null && Distress.placeCall(this, who.second)
            if (!ok) {
                val why = if (who == null) "No contact like “" + Distress.query(this) + "” was found" else "Phone permission is missing"
                val nm = getSystemService(NotificationManager::class.java)
                nm.notify(1702, Notification.Builder(this, CH).setSmallIcon(android.R.drawable.stat_sys_warning)
                    .setContentTitle("Distress call not placed").setContentText("$why. Open Settings > Safety in ClinLauncher.")
                    .setAutoCancel(true).build())
            }
        }.start()
    }

    @Suppress("DEPRECATION")
    private fun buzz(p: LongArray) {
        try {
            val v = if (Build.VERSION.SDK_INT >= 31) getSystemService(VibratorManager::class.java).defaultVibrator
            else getSystemService(Vibrator::class.java)
            v.vibrate(VibrationEffect.createWaveform(p, -1))
        } catch (_: Throwable) {}
    }

    override fun onDestroy() {
        try { sm?.unregisterListener(this) } catch (_: Throwable) {}
        sm = null
        try { wl?.let { if (it.isHeld) it.release() } } catch (_: Throwable) {}
        wl = null
        super.onDestroy()
    }

    companion object { private const val CH = "distress" }
}
