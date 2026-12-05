package tech.clinton.launcher

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.Service
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.content.pm.ServiceInfo
import android.graphics.Color
import android.graphics.PixelFormat
import android.graphics.Typeface
import android.net.ConnectivityManager
import android.net.NetworkCapabilities
import android.os.BatteryManager
import android.os.Build
import android.os.Handler
import android.os.IBinder
import android.os.Looper
import android.provider.Settings
import android.view.Gravity
import android.view.View
import android.view.WindowInsets
import android.view.WindowManager
import android.widget.LinearLayout
import android.widget.TextView

/**
 * Draws Clin's own status bar (time, network, battery) over every app, covering Android's.
 * Needs "Display over other apps". Optionally swallows touches in the strip so the system
 * pull-down can't be opened from it.
 */
class StatusOverlayService : Service() {
    private var wm: WindowManager? = null
    private var root: LinearLayout? = null
    private var tTime: TextView? = null
    private var tNet: TextView? = null
    private var tBat: TextView? = null
    private val h = Handler(Looper.getMainLooper())
    private val tick = object : Runnable {
        override fun run() { update(); h.postDelayed(this, 15000) }
    }

    override fun onBind(i: Intent?): IBinder? = null

    override fun onStartCommand(i: Intent?, flags: Int, startId: Int): Int {
        startFg()
        if (!Settings.canDrawOverlays(this)) { stopSelf(); return START_NOT_STICKY }
        val block = getSharedPreferences("clin", Context.MODE_PRIVATE).getBoolean("ovl_block", false)
        show(block)
        h.removeCallbacks(tick); h.post(tick)
        return START_STICKY
    }

    private fun startFg() {
        val nm = getSystemService(NotificationManager::class.java)
        nm.createNotificationChannel(NotificationChannel("clin_bar", "Clin status bar", NotificationManager.IMPORTANCE_MIN))
        val n = Notification.Builder(this, "clin_bar")
            .setSmallIcon(android.R.drawable.ic_dialog_info)
            .setContentTitle("Clin status bar is on")
            .setOngoing(true).build()
        if (Build.VERSION.SDK_INT >= 34) startForeground(7, n, ServiceInfo.FOREGROUND_SERVICE_TYPE_SPECIAL_USE)
        else startForeground(7, n)
    }

    private fun dp(v: Int) = (v * resources.displayMetrics.density).toInt()

    private fun barHeight(): Int {
        var px = 0
        if (Build.VERSION.SDK_INT >= 30) {
            val ins = wm!!.currentWindowMetrics.windowInsets
                .getInsetsIgnoringVisibility(WindowInsets.Type.statusBars() or WindowInsets.Type.displayCutout())
            px = ins.top
        }
        if (px <= 0) {
            val id = resources.getIdentifier("status_bar_height", "dimen", "android")
            px = if (id > 0) resources.getDimensionPixelSize(id) else dp(28)
        }
        return px
    }

    private fun label(): TextView = TextView(this).apply {
        typeface = Typeface.MONOSPACE; textSize = 12f; letterSpacing = 0.12f
    }

    private fun show(block: Boolean) {
        wm = getSystemService(Context.WINDOW_SERVICE) as WindowManager
        root?.let { try { wm!!.removeView(it) } catch (_: Throwable) {} }
        val r = LinearLayout(this).apply {
            orientation = LinearLayout.HORIZONTAL
            gravity = Gravity.CENTER_VERTICAL
            setPadding(dp(22), 0, dp(22), 0)
        }
        tTime = label().apply { typeface = Typeface.create(Typeface.MONOSPACE, Typeface.BOLD) }
        tNet = label()
        tBat = label()
        val sp = View(this)
        r.addView(tTime)
        r.addView(sp, LinearLayout.LayoutParams(0, 1, 1f))
        r.addView(tNet)
        r.addView(View(this), LinearLayout.LayoutParams(dp(14), 1))
        r.addView(tBat)
        var flags = WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE or
            WindowManager.LayoutParams.FLAG_LAYOUT_IN_SCREEN or
            WindowManager.LayoutParams.FLAG_LAYOUT_NO_LIMITS or
            WindowManager.LayoutParams.FLAG_NOT_TOUCH_MODAL
        if (!block) flags = flags or WindowManager.LayoutParams.FLAG_NOT_TOUCHABLE
        val lp = WindowManager.LayoutParams(
            WindowManager.LayoutParams.MATCH_PARENT, barHeight(),
            WindowManager.LayoutParams.TYPE_APPLICATION_OVERLAY, flags, PixelFormat.OPAQUE
        )
        lp.gravity = Gravity.TOP
        if (Build.VERSION.SDK_INT >= 28) lp.layoutInDisplayCutoutMode = WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES
        try { wm!!.addView(r, lp); root = r } catch (_: Throwable) { stopSelf() }
    }

    private fun net(): String = try {
        val cm = getSystemService(Context.CONNECTIVITY_SERVICE) as ConnectivityManager
        val c = cm.getNetworkCapabilities(cm.activeNetwork)
        when {
            c == null -> "OFFLINE"
            c.hasTransport(NetworkCapabilities.TRANSPORT_WIFI) || c.hasTransport(NetworkCapabilities.TRANSPORT_ETHERNET) -> "WI-FI"
            c.hasTransport(NetworkCapabilities.TRANSPORT_CELLULAR) -> "DATA"
            else -> "OFFLINE"
        }
    } catch (_: Throwable) { "OFFLINE" }

    private fun update() {
        val r = root ?: return
        val night = getSharedPreferences("clin", Context.MODE_PRIVATE).getBoolean("night", false)
        val sbg = getSharedPreferences("clin", Context.MODE_PRIVATE).getString("sbg", "auto")
        val bg = when (sbg) { "white" -> 0xFFFFFFFF.toInt(); "black" -> 0xFF000000.toInt(); else -> if (night) 0xFF121212.toInt() else 0xFFF1EFE8.toInt() }
        val ink = when (sbg) { "white" -> 0xFF000000.toInt(); "black" -> 0xFFFFFFFF.toInt(); else -> if (night) 0xFFEBE8DE.toInt() else 0xFF121212.toInt() }
        val ink2 = when (sbg) { "white" -> 0xFF555555.toInt(); "black" -> 0xFFBBBBBB.toInt(); else -> if (night) 0xFFA6A399.toInt() else 0xFF5A5852.toInt() }
        r.setBackgroundColor(bg)
        val c = java.util.Calendar.getInstance()
        tTime?.text = String.format("%02d:%02d", c.get(java.util.Calendar.HOUR_OF_DAY), c.get(java.util.Calendar.MINUTE))
        tTime?.setTextColor(ink)
        tNet?.text = net(); tNet?.setTextColor(ink2)
        val i = registerReceiver(null, IntentFilter(Intent.ACTION_BATTERY_CHANGED))
        val lv = i?.getIntExtra(BatteryManager.EXTRA_LEVEL, -1) ?: -1
        val sc = i?.getIntExtra(BatteryManager.EXTRA_SCALE, 100) ?: 100
        val st = i?.getIntExtra(BatteryManager.EXTRA_STATUS, -1) ?: -1
        val chg = st == BatteryManager.BATTERY_STATUS_CHARGING || st == BatteryManager.BATTERY_STATUS_FULL
        tBat?.text = (if (chg) "\u26A1" else "") + (if (lv >= 0 && sc > 0) "${lv * 100 / sc}%" else "")
        tBat?.setTextColor(ink)
    }

    override fun onDestroy() {
        h.removeCallbacks(tick)
        root?.let { try { wm?.removeView(it) } catch (_: Throwable) {} }
        root = null
        super.onDestroy()
    }
}
