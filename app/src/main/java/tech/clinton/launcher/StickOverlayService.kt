package tech.clinton.launcher

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.Service
import android.content.Context
import android.content.Intent
import android.content.pm.ServiceInfo
import android.graphics.Canvas
import android.graphics.Paint
import android.graphics.PixelFormat
import android.graphics.RectF
import android.os.BatteryManager
import android.os.Build
import android.os.IBinder
import android.provider.Settings
import android.view.Gravity
import android.view.View
import android.view.WindowManager
import java.util.Calendar
import kotlin.math.abs
import kotlin.math.cos
import kotlin.math.sin

/**
 * The little stickman over every other app: a harmless body that wanders along the bottom, asks funny questions and
 * "teaches" you silly lessons. Never touchable (taps go straight through), and it hides while the launcher itself is open
 * (the home-screen stickman is there). Toggled in Profile > Settings; needs "Display over other apps".
 */
class StickOverlayService : Service() {
    companion object {
        @Volatile var launcherUp = false
        fun can(c: Context) = Build.VERSION.SDK_INT < 23 || Settings.canDrawOverlays(c)
        fun start(c: Context) { try { c.startForegroundService(Intent(c, StickOverlayService::class.java)) } catch (_: Throwable) {} }
        fun stop(c: Context) { try { c.stopService(Intent(c, StickOverlayService::class.java)) } catch (_: Throwable) {} }
    }

    private var wm: WindowManager? = null
    private var view: StickView? = null
    private var lp: WindowManager.LayoutParams? = null

    /** While he holds his rope the window catches taps (to change his direction); otherwise touches pass straight through. */
    private fun setTouchable(on: Boolean) {
        val p = lp ?: return; val v = view ?: return
        p.flags = if (on) p.flags and WindowManager.LayoutParams.FLAG_NOT_TOUCHABLE.inv() else p.flags or WindowManager.LayoutParams.FLAG_NOT_TOUCHABLE
        try { wm?.updateViewLayout(v, p) } catch (_: Throwable) {}
    }

    override fun onBind(i: Intent?): IBinder? = null

    override fun onStartCommand(i: Intent?, f: Int, id: Int): Int {
        val nm = getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
        nm.createNotificationChannel(NotificationChannel("stick", "Stickman", NotificationManager.IMPORTANCE_MIN))
        val n = Notification.Builder(this, "stick")
            .setSmallIcon(android.R.drawable.ic_menu_info_details).setContentTitle("Stickman is hanging around").setOngoing(true).build()
        try {
            if (Build.VERSION.SDK_INT >= 34) startForeground(77, n, ServiceInfo.FOREGROUND_SERVICE_TYPE_SPECIAL_USE) else startForeground(77, n)
        } catch (_: Throwable) {}
        if (!can(this)) { stopSelf(); return START_NOT_STICKY }
        if (view == null) {
            try {
                wm = getSystemService(Context.WINDOW_SERVICE) as WindowManager
                val d = resources.displayMetrics.density
                val lp = WindowManager.LayoutParams(WindowManager.LayoutParams.MATCH_PARENT, WindowManager.LayoutParams.MATCH_PARENT,
                    WindowManager.LayoutParams.TYPE_APPLICATION_OVERLAY,
                    WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE or WindowManager.LayoutParams.FLAG_NOT_TOUCHABLE or WindowManager.LayoutParams.FLAG_LAYOUT_IN_SCREEN,
                    PixelFormat.TRANSLUCENT)
                lp.gravity = Gravity.BOTTOM
                this.lp = lp
                view = StickView(this).also { it.onRope = { on -> setTouchable(on) }; wm!!.addView(it, lp) }
            } catch (_: Throwable) { stopSelf() }
        }
        return START_STICKY
    }

    override fun onDestroy() {
        try { view?.stopLoop(); wm?.removeView(view) } catch (_: Throwable) {}
        view = null
        super.onDestroy()
    }
}

private class StickView(c: Context) : View(c) {
    private val d = c.resources.displayMetrics.density
    private val rnd = java.util.Random()
    private val body = Paint(Paint.ANTI_ALIAS_FLAG).apply { style = Paint.Style.STROKE; strokeCap = Paint.Cap.ROUND; strokeJoin = Paint.Join.ROUND; color = 0xFF111111.toInt(); strokeWidth = 3.4f * d }
    private val halo = Paint(body).apply { color = 0xFFFFFFFF.toInt(); strokeWidth = 7f * d }
    private val fill = Paint(Paint.ANTI_ALIAS_FLAG).apply { style = Paint.Style.FILL; color = 0xFFFFFFFF.toInt() }
    private val txt = Paint(Paint.ANTI_ALIAS_FLAG).apply { color = 0xFF111111.toInt(); textSize = 14f * d }
    private var px = 120f * d; private var dir = 1; private var t = 0f; private var mode = 0 // 0 walk 1 idle 2 teach 3 sit
    private var modeT = 3f; private var say: List<String> = emptyList(); private var sayT = 0f; private var nextSay = 5f
    private var last = System.nanoTime(); private var running = true
    private val book = ArrayList<String>()
    var onRope: ((Boolean) -> Unit)? = null
    private var fy = 0f; private var vy = 0f; private var tx = 0f; private var ty = 0f; private var hold = 0f; private var ropeT = 0f; private var nextRope = 14f
    private fun floorY() = height - 40f * d

    private val qs = listOf(
        "Why do you check your phone, then check it again?", "If I'm a stickman, what are you? 3D?", "Do apps open themselves when you're not looking?",
        "Is 1% battery a challenge or a warning?", "Be honest. Did you actually read that notification?", "How many tabs is too many? Asking for a friend.",
        "Does the wifi know when I'm watching?", "Who invented the group chat, and why?", "Quick quiz: what day is it? No peeking!",
        "Do you ever just stare at the home screen?", "What's in your gallery that you'll never delete?", "Why is 'one more video' always 40 minutes?",
        "Do I look flat to you? I'm 2D. Be nice.", "Have you tried turning yourself off and on again?", "How many apps do you really use? Count. I'll wait.")
    private val lessons = listOf(
        "Lesson 1: if it doesn't work, restart it. Lesson 2: see lesson 1.", "Today's lesson: close the app, drink some water.",
        "Pro tip: airplane mode is just a nap for your phone.", "Class, 5 minutes of scrolling is never 5 minutes.",
        "Lesson: unread messages don't age well, but they do keep.", "Remember: the back button is undefeated.",
        "Study tip: put the phone down. Then pick it up to read this again.", "Fun fact: I live in your pixels and pay no rent.",
        "Lesson: notifications are just apps tapping your shoulder.", "Homework: look at something far away for 20 seconds.",
        "Teacher's note: students who stare at me miss their app.", "Lesson: a charged phone is a happy phone.")

    override fun onTouchEvent(e: android.view.MotionEvent): Boolean {
        if (mode != 4) return false
        if (e.actionMasked == android.view.MotionEvent.ACTION_DOWN || e.actionMasked == android.view.MotionEvent.ACTION_MOVE) {
            if (e.actionMasked == android.view.MotionEvent.ACTION_DOWN) { say = listOf("New way!"); sayT = 1.2f }
            tx = e.x; ty = e.y; hold = 0f; ropeT = 0f
        }
        return true
    }

    init { post(object : Runnable { override fun run() { if (running) { step(); invalidate(); postOnAnimation(this) } } }) }
    fun stopLoop() { running = false }

    private fun words(s: String): List<String> {
        val maxW = minOf(width * .72f, 240f * d); val out = ArrayList<String>(); var cur = ""
        for (w in s.split(" ")) { val tr = if (cur.isEmpty()) w else "$cur $w"; if (txt.measureText(tr) > maxW && cur.isNotEmpty()) { out.add(cur); cur = w } else cur = tr }
        if (cur.isNotEmpty()) out.add(cur); return out
    }
    private fun pickLine(): String {
        val ctx = context
        val b = try { (ctx.getSystemService(Context.BATTERY_SERVICE) as BatteryManager).getIntProperty(BatteryManager.BATTERY_PROPERTY_CAPACITY) } catch (_: Throwable) { 100 }
        val h = Calendar.getInstance().get(Calendar.HOUR_OF_DAY); val r = rnd.nextInt(10)
        return when {
            b in 1..15 && r < 5 -> "Lesson: your battery is at $b%. Charge it, student."
            h in 0..4 && r < 4 -> "It's the middle of the night. Why are we both awake?"
            r < 5 -> qs[rnd.nextInt(qs.size)]
            else -> lessons[rnd.nextInt(lessons.size)]
        }
    }

    private fun step() {
        val now = System.nanoTime(); val dt = ((now - last) / 1e9f).coerceAtMost(.05f); last = now
        visibility = if (StickOverlayService.launcherUp) INVISIBLE else VISIBLE
        if (StickOverlayService.launcherUp && mode >= 4) { mode = 1; modeT = 1f; fy = floorY(); say = emptyList(); onRope?.invoke(false) }
        if (width == 0 || StickOverlayService.launcherUp) return
        t += dt; modeT -= dt; nextSay -= dt
        if (sayT > 0) { sayT -= dt; if (sayT <= 0) say = emptyList() }
        if (nextSay <= 0 && say.isEmpty()) { say = words(pickLine()); sayT = 4.2f + say.size * .9f; nextSay = 11f + rnd.nextFloat() * 14f; if (mode == 0) { mode = if (rnd.nextBoolean()) 1 else 2; modeT = sayT } }
        nextRope -= dt
        if (mode < 4 && nextRope <= 0f && width > 0) {                  // fire the grappling hook at a random spot; tap anywhere to send him elsewhere
            mode = 4; ropeT = 0f; hold = 0f; vy = 0f; tx = width * (.12f + rnd.nextFloat() * .76f); ty = height * (.22f + rnd.nextFloat() * .45f)
            nextRope = 30f + rnd.nextFloat() * 40f; say = listOf("Hook! Tap anywhere", "to change my way."); sayT = 3.4f; onRope?.invoke(true)
        }
        if (mode < 4) fy = floorY()
        if (mode == 4) {
            ropeT += dt; val gx = tx - px; val gyv = (ty + 44f * d) - fy; val dist = Math.hypot(gx.toDouble(), gyv.toDouble()).toFloat()
            if (abs(gx) > 3f * d) dir = if (gx > 0) 1 else -1
            if (dist > 10f * d) { val sp = minOf(dist * 4f, 650f * d); px += gx / dist * sp * dt; fy += gyv / dist * sp * dt } else hold += dt
            if (hold > 1.6f || ropeT > 12f) { mode = 5; vy = 0f; say = emptyList(); onRope?.invoke(false) }
            px = px.coerceIn(20f * d, width - 20f * d); return
        }
        if (mode == 5) { vy += 2200f * d * dt; fy += vy * dt; if (fy >= floorY()) { fy = floorY(); mode = 1; modeT = 1.2f; say = listOf("ta-da."); sayT = 1.6f }; return }
        if (modeT <= 0) { mode = when (rnd.nextInt(5)) { 0, 1, 2 -> 0; 3 -> 1; else -> 3 }; modeT = 3f + rnd.nextFloat() * 6f; if (mode == 0 && rnd.nextBoolean()) dir = -dir }
        if (mode == 0) { px += dir * 46f * d * dt; if (px < 40f * d) { px = 40f * d; dir = 1 } else if (px > width - 40f * d) { px = width - 40f * d; dir = -1 } }
    }

    override fun onDraw(c: Canvas) {
        if (visibility != VISIBLE || width == 0) return
        val gy = if (fy > 0f) fy else floorY()            // where his feet are (the floor, or in the air on his rope)
        val walk = mode == 0; val ph = t * 7f; val sw = if (walk) sin(ph) else if (mode == 4) sin(t * 3f) * .45f else 0f
        val sit = mode == 3; val hipY = gy - (if (sit) 22f else 34f) * d + (if (walk) abs(cos(ph)) * -2f * d else 0f)
        val hip = floatArrayOf(px, hipY); val sh = floatArrayOf(px + dir * 1.5f * d, hipY - 24f * d)
        val head = floatArrayOf(sh[0] + dir * 2f * d, sh[1] - 11f * d)
        fun line(p: Paint, a: FloatArray, b: FloatArray) = c.drawLine(a[0], a[1], b[0], b[1], p)
        for (p in listOf(halo, body)) {
            line(p, hip, sh)
            // legs
            if (sit) { val k1 = floatArrayOf(px + dir * 15f * d, hipY); line(p, hip, k1); line(p, k1, floatArrayOf(k1[0], gy)); val k2 = floatArrayOf(px + dir * 11f * d, hipY + 2f * d); line(p, hip, k2); line(p, k2, floatArrayOf(k2[0] + dir * 3f * d, gy)) }
            else { val f1 = floatArrayOf(px + sw * 12f * d, gy); val f2 = floatArrayOf(px - sw * 12f * d, gy); line(p, hip, f1); line(p, hip, f2) }
            // arms: swing while walking, wave/point while talking
            val talking = say.isNotEmpty()
            val a1: FloatArray; val a2: FloatArray
            if (mode == 4) { a1 = floatArrayOf(sh[0] + dir * 6f * d, sh[1] - 18f * d); a2 = floatArrayOf(sh[0] - dir * 4f * d, sh[1] - 17f * d) }
            else if (mode == 2) { a1 = floatArrayOf(sh[0] + dir * 24f * d, sh[1] - 12f * d + sin(t * 6f) * 3f * d); a2 = floatArrayOf(sh[0] - dir * 8f * d, sh[1] + 14f * d) }
            else if (talking) { a1 = floatArrayOf(sh[0] + dir * 14f * d, sh[1] - 12f * d + sin(t * 9f) * 5f * d); a2 = floatArrayOf(sh[0] - dir * 8f * d, sh[1] + 14f * d) }
            else { a1 = floatArrayOf(sh[0] + sw * 11f * d, sh[1] + 15f * d); a2 = floatArrayOf(sh[0] - sw * 11f * d, sh[1] + 15f * d) }
            line(p, sh, a1); line(p, sh, a2)
            if (mode == 2) line(p, a1, floatArrayOf(a1[0] + dir * 10f * d, a1[1] - 10f * d))   // pointer stick
            c.drawCircle(head[0], head[1], 9.5f * d, p.also { it.style = Paint.Style.STROKE })
        }
        c.drawCircle(head[0], head[1], 8f * d, fill)
        c.drawCircle(head[0], head[1], 9.5f * d, body)
        val ex = head[0] + dir * 3.5f * d; c.drawPoint(ex, head[1] - 1.5f * d, Paint(body).apply { strokeWidth = 4f * d })
        // mouth moves while he talks
        if (say.isNotEmpty()) c.drawLine(ex - dir * 1f * d, head[1] + 4f * d, ex + dir * 3f * d, head[1] + 4f * d + (if (((t * 10).toInt() % 2) == 0) 2f * d else 0f), Paint(body).apply { strokeWidth = 2f * d })
        if (mode == 4) {                                   // the rope: from his raised hands up to the hook point
            val ox = sh[0] + dir * 6f * d; val oy = sh[1] - 18f * d
            for (p in listOf(halo, body)) c.drawLine(ox, oy, tx, ty, p)
            val hk = Paint(body).apply { strokeWidth = 3f * d }; c.drawLine(tx - 7f * d, ty - 5f * d, tx, ty, hk); c.drawLine(tx + 7f * d, ty - 5f * d, tx, ty, hk); c.drawCircle(tx, ty, 3f * d, fill); c.drawCircle(tx, ty, 3f * d, Paint(body).apply { strokeWidth = 2f * d })
        }
        // little blackboard when teaching
        if (mode == 2) { val bx = px - dir * 38f * d; val r = RectF(minOf(bx, bx - dir * 30f * d), gy - 52f * d, maxOf(bx, bx - dir * 30f * d), gy - 20f * d); c.drawRoundRect(r, 3f * d, 3f * d, fill); c.drawRoundRect(r, 3f * d, 3f * d, body.let { Paint(it).apply { strokeWidth = 2f * d } }); val sp = Paint(body).apply { strokeWidth = 1.6f * d }; c.drawLine(r.left + 5f * d, r.top + 9f * d, r.right - 5f * d, r.top + 9f * d, sp); c.drawLine(r.left + 5f * d, r.top + 18f * d, r.right - 10f * d, r.top + 18f * d, sp) }
        // speech bubble
        if (say.isNotEmpty()) {
            val lh = 18f * d; val w = say.maxOf { txt.measureText(it) } + 22f * d; val h = say.size * lh + 14f * d
            var left = head[0] - w / 2f; left = left.coerceIn(8f * d, width - w - 8f * d)
            val top = head[1] - 18f * d - h
            val r = RectF(left, top, left + w, top + h)
            c.drawRoundRect(r, 12f * d, 12f * d, fill); c.drawRoundRect(r, 12f * d, 12f * d, Paint(body).apply { strokeWidth = 2.2f * d })
            val tx = head[0].coerceIn(left + 14f * d, left + w - 14f * d)
            val tail = android.graphics.Path().apply { moveTo(tx - 6f * d, r.bottom - 1f); lineTo(tx, r.bottom + 9f * d); lineTo(tx + 6f * d, r.bottom - 1f); close() }
            c.drawPath(tail, fill); c.drawLine(tx - 6f * d, r.bottom, tx, r.bottom + 9f * d, Paint(body).apply { strokeWidth = 2.2f * d }); c.drawLine(tx, r.bottom + 9f * d, tx + 6f * d, r.bottom, Paint(body).apply { strokeWidth = 2.2f * d })
            say.forEachIndexed { i, s -> c.drawText(s, left + 11f * d, top + 7f * d + (i + 1) * lh - 4f * d, txt) }
        }
    }
}
