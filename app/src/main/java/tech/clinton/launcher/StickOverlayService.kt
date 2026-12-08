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
import android.graphics.Path
import android.graphics.PixelFormat
import android.graphics.RectF
import android.os.Build
import android.os.IBinder
import android.provider.Settings
import android.view.Gravity
import android.view.MotionEvent
import android.view.View
import android.view.WindowManager
import java.util.Calendar
import kotlin.math.abs
import kotlin.math.cos
import kotlin.math.max
import kotlin.math.min
import kotlin.math.sin

/**
 * Stickman over other apps — same body model as the launcher stickman (proportions, poses, ink stroke, katana, fists).
 * Harmless: walks the floor of whatever app you're in, rope-swings, sits, teaches nonsense, asks questions.
 * Hides while the launcher itself is open. Toggled in Profile; needs "Display over other apps".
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

    private fun setTouchable(on: Boolean) {
        val p = lp ?: return; val v = view ?: return
        p.flags = if (on) p.flags and WindowManager.LayoutParams.FLAG_NOT_TOUCHABLE.inv()
        else p.flags or WindowManager.LayoutParams.FLAG_NOT_TOUCHABLE
        try { wm?.updateViewLayout(v, p) } catch (_: Throwable) {}
    }

    override fun onBind(i: Intent?): IBinder? = null

    override fun onStartCommand(i: Intent?, f: Int, id: Int): Int {
        val nm = getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
        nm.createNotificationChannel(NotificationChannel("stick", "Stickman", NotificationManager.IMPORTANCE_MIN))
        val n = Notification.Builder(this, "stick")
            .setSmallIcon(android.R.drawable.ic_menu_info_details)
            .setContentTitle("Stickman is hanging around")
            .setOngoing(true).build()
        try {
            if (Build.VERSION.SDK_INT >= 34) startForeground(77, n, ServiceInfo.FOREGROUND_SERVICE_TYPE_SPECIAL_USE)
            else startForeground(77, n)
        } catch (_: Throwable) {}
        if (!can(this)) { stopSelf(); return START_NOT_STICKY }
        if (view == null) {
            try {
                wm = getSystemService(Context.WINDOW_SERVICE) as WindowManager
                val lp = WindowManager.LayoutParams(
                    WindowManager.LayoutParams.MATCH_PARENT, WindowManager.LayoutParams.MATCH_PARENT,
                    WindowManager.LayoutParams.TYPE_APPLICATION_OVERLAY,
                    WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE or
                        WindowManager.LayoutParams.FLAG_NOT_TOUCHABLE or
                        WindowManager.LayoutParams.FLAG_LAYOUT_IN_SCREEN,
                    PixelFormat.TRANSLUCENT
                )
                lp.gravity = Gravity.BOTTOM
                this.lp = lp
                view = StickView(this).also {
                    it.onRope = { on -> setTouchable(on) }
                    wm!!.addView(it, lp)
                }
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

/** Same limb model as stick.js: LEG hip height, joint angles, dual stroke, katana, fists. */
private class StickView(c: Context) : View(c) {
    private val dens = c.resources.displayMetrics.density
    private val rnd = java.util.Random()
    private val prefs = c.getSharedPreferences("clin", Context.MODE_PRIVATE)

    private val ink = 0xFF111111.toInt()
    private val paper = 0xFFFFFFFF.toInt()
    private val body = Paint(Paint.ANTI_ALIAS_FLAG).apply {
        style = Paint.Style.STROKE; strokeCap = Paint.Cap.ROUND; strokeJoin = Paint.Join.ROUND
        color = ink; strokeWidth = 3.8f * dens
    }
    private val edge = Paint(body).apply { color = paper; strokeWidth = 7.2f * dens }
    private val fill = Paint(Paint.ANTI_ALIAS_FLAG).apply { style = Paint.Style.FILL; color = paper }
    private val inkFill = Paint(Paint.ANTI_ALIAS_FLAG).apply { style = Paint.Style.FILL; color = ink }
    private val txt = Paint(Paint.ANTI_ALIAS_FLAG).apply { color = ink; textSize = 13.5f * dens }

    private var x = 120f * dens
    private var y = 0f
    private var f = 1
    private var vx = 0f
    private var ph = 0f
    private var mode = 0
    private var modeT = 2.5f
    private var say: List<String> = emptyList()
    private var sayT = 0f
    private var nextSay = 4f
    private var t = 0f
    private var last = System.nanoTime()
    private var running = true
    private var ropeT = 0f
    private var nextRope = 11f
    private var tx = 0f
    private var ty = 0f
    private var hold = 0f
    private var lean = 0.06f
    private var aU = floatArrayOf(0.18f, -0.12f)
    private var aE = floatArrayOf(0.45f, 0.3f)
    private var lT = floatArrayOf(0.06f, -0.06f)
    private var lK = floatArrayOf(0f, 0f)
    private var hipH = 25f

    var onRope: ((Boolean) -> Unit)? = null

    private val qs = listOf(
        "Why do you check your phone, then check it again?",
        "If I'm a stickman, what are you? 3D?",
        "Be honest. Did you actually read that notification?",
        "How many tabs is too many? Asking for a friend.",
        "Who invented the group chat, and why?",
        "Quick quiz: what day is it? No peeking!",
        "Do you ever just stare at the home screen?",
        "Why is 'one more video' always 40 minutes?",
        "Do I look flat to you? I'm 2D. Be nice.",
        "Have you tried turning yourself off and on again?",
        "How many apps do you really use? Count. I'll wait.",
        "Is 1% battery a challenge or a warning?",
        "Does the wifi know when I'm watching?",
        "What's in your gallery that you'll never delete?",
        "I could climb that status bar if you let me."
    )
    private val lessons = listOf(
        "Lesson 1: if it doesn't work, restart it. Lesson 2: see lesson 1.",
        "Today's lesson: close the app, drink some water.",
        "Pro tip: airplane mode is just a nap for your phone.",
        "Class, 5 minutes of scrolling is never 5 minutes.",
        "Lesson: unread messages don't age well, but they do keep.",
        "Remember: the back button is undefeated.",
        "Study tip: the brightest screen is not the smartest one.",
        "Today we learn: charging overnight is not a personality.",
        "Homework: put the phone down for one song. Full song."
    )

    init {
        setWillNotDraw(false)
        post(object : Runnable {
            override fun run() {
                if (!running) return
                tick()
                invalidate()
                postOnAnimation(this)
            }
        })
    }

    fun stopLoop() { running = false }

    private fun floorY() = height - 36f * dens

    private fun wrap(s: String, maxW: Float): List<String> {
        val words = s.split(' ')
        val lines = ArrayList<String>()
        var cur = ""
        for (w in words) {
            val trial = if (cur.isEmpty()) w else "$cur $w"
            if (txt.measureText(trial) > maxW && cur.isNotEmpty()) { lines.add(cur); cur = w } else cur = trial
        }
        if (cur.isNotEmpty()) lines.add(cur)
        return lines
    }

    private fun speak(s: String, sec: Float = 3.8f) {
        say = wrap(s, 160f * dens)
        sayT = sec
    }

    private fun applyPose(name: String) {
        val sw = sin(ph.toDouble()).toFloat()
        val sw2 = sin(ph + Math.PI).toFloat()
        hipH = 25f
        when (name) {
            "walk" -> {
                lean = 0.12f
                aU = floatArrayOf(-0.7f * sw, -0.7f * sw2)
                aE = floatArrayOf(0.5f, 0.5f)
                lT = floatArrayOf(0.62f * sw, 0.62f * sw2)
                lK = floatArrayOf(max(0f, cos(ph.toDouble()).toFloat()) * 0.9f, max(0f, cos((ph + Math.PI).toDouble()).toFloat()) * 0.9f)
                hipH = 25f - abs(cos(ph.toDouble()).toFloat()) * 1.5f
            }
            "run" -> {
                lean = 0.38f
                aU = floatArrayOf(-1.05f * sw, -1.05f * sw2)
                aE = floatArrayOf(1.45f, 1.45f)
                lT = floatArrayOf(0.95f * sw, 0.95f * sw2)
                lK = floatArrayOf(0.35f + max(0f, cos(ph.toDouble()).toFloat()) * 1.5f, 0.35f + max(0f, cos((ph + Math.PI).toDouble()).toFloat()) * 1.5f)
                hipH = 23f - abs(cos(ph.toDouble()).toFloat()) * 3f
            }
            "idle" -> {
                lean = 0.06f + sin(t * 1.4).toFloat() * 0.015f
                aU = floatArrayOf(0.18f + sin(t * 0.9).toFloat() * 0.04f, -0.12f)
                aE = floatArrayOf(0.45f, 0.3f)
                lT = floatArrayOf(0.06f, -0.06f)
                lK = floatArrayOf(0f, 0f)
            }
            "sit" -> {
                lean = 0.12f; hipH = 14f
                aU = floatArrayOf(0.3f, -0.1f); aE = floatArrayOf(0.9f, 0.5f)
                lT = floatArrayOf(1.45f, 1.52f); lK = floatArrayOf(1.35f, 1.45f)
            }
            "teach" -> {
                lean = 0.1f
                aU = floatArrayOf(1.55f, 0.1f); aE = floatArrayOf(0.05f, 0.3f)
                lT = floatArrayOf(0.08f, -0.08f); lK = floatArrayOf(0f, 0f)
            }
            "hang" -> {
                lean = 0f
                val w = sin(ph * 2).toFloat()
                aU = floatArrayOf(3.0f, 2.85f); aE = floatArrayOf(0.05f, 0.05f)
                lT = floatArrayOf(0.15f + w * 0.1f, -0.1f + w * 0.1f); lK = floatArrayOf(0.3f, 0.2f)
            }
            else -> applyPose("idle")
        }
    }

    private fun tick() {
        if (width == 0 || StickOverlayService.launcherUp) return
        val now = System.nanoTime()
        val dt = min(0.05f, (now - last) / 1e9f); last = now
        t += dt
        y = floorY()

        if (sayT > 0) { sayT -= dt; if (sayT <= 0) say = emptyList() }
        nextSay -= dt
        if (nextSay <= 0 && mode != 4) {
            nextSay = 6f + rnd.nextFloat() * 8f
            if (rnd.nextFloat() < 0.55f) speak(qs[rnd.nextInt(qs.size)], 4.2f)
        }

        when (mode) {
            0 -> {
                val sprint = abs(vx) > 95f * dens
                applyPose(if (sprint) "run" else "walk")
                ph += dt * (if (sprint) 11f else 7.5f)
                x += vx * dt
                if (x < 28f * dens) { x = 28f * dens; f = 1; vx = abs(vx) }
                if (x > width - 28f * dens) { x = width - 28f * dens; f = -1; vx = -abs(vx) }
                modeT -= dt
                if (modeT <= 0) {
                    val r = rnd.nextFloat()
                    when {
                        r < 0.35f -> { mode = 1; modeT = 1.4f + rnd.nextFloat() * 2.2f; vx = 0f; applyPose("idle") }
                        r < 0.5f -> { mode = 3; modeT = 2.2f + rnd.nextFloat() * 2.5f; vx = 0f; applyPose("sit"); if (rnd.nextFloat() < 0.4f) speak(listOf("just resting.", "five minutes.", "legs were getting long.").random(), 3f) }
                        r < 0.62f -> { mode = 2; modeT = 4f + rnd.nextFloat() * 2f; vx = 0f; applyPose("teach"); speak(lessons[rnd.nextInt(lessons.size)], 5f) }
                        else -> {
                            f = if (rnd.nextBoolean()) 1 else -1
                            vx = f * (70f + rnd.nextFloat() * 90f) * dens
                            modeT = 1.6f + rnd.nextFloat() * 3.2f
                        }
                    }
                }
            }
            1 -> {
                applyPose("idle"); modeT -= dt
                if (modeT <= 0) { mode = 0; modeT = 2f + rnd.nextFloat() * 3f; f = if (rnd.nextBoolean()) 1 else -1; vx = f * (65f + rnd.nextFloat() * 70f) * dens }
            }
            2 -> {
                applyPose("teach"); modeT -= dt
                if (modeT <= 0) { mode = 0; modeT = 2f; f = if (rnd.nextBoolean()) 1 else -1; vx = f * 75f * dens }
            }
            3 -> {
                applyPose("sit"); modeT -= dt
                if (modeT <= 0) { mode = 0; modeT = 2f; f = if (rnd.nextBoolean()) 1 else -1; vx = f * 70f * dens }
            }
            4 -> {
                applyPose("hang"); ph += dt * 3f
                val k = min(1f, ropeT / 0.35f)
                val swing = sin(t * 3.2).toFloat() * 18f * dens * k
                x = tx + swing
                hold -= dt
                if (hold <= 0) {
                    mode = 0; onRope?.invoke(false)
                    f = if (x < width / 2f) 1 else -1
                    vx = f * 90f * dens; modeT = 2.5f
                    speak(listOf("weeeee.", "gravity is optional.", "hooked.", "again?").random(), 2.4f)
                }
            }
        }

        if (mode != 4) {
            nextRope -= dt
            if (nextRope <= 0) {
                nextRope = 10f + rnd.nextFloat() * 14f
                if (rnd.nextFloat() < 0.7f && height > 200) {
                    tx = (40f * dens) + rnd.nextFloat() * max(1f, width - 80f * dens)
                    ty = (60f * dens) + rnd.nextFloat() * (height * 0.35f)
                    mode = 4; ropeT = 0f; hold = 2.2f + rnd.nextFloat() * 2.4f
                    vx = 0f; onRope?.invoke(true)
                    speak(listOf("rope time.", "up we go.", "grappling!", "hold my stick.").random(), 2f)
                }
            }
        } else ropeT += dt
    }

    override fun onTouchEvent(e: MotionEvent): Boolean {
        if (mode != 4) return false
        if (e.action == MotionEvent.ACTION_DOWN) {
            f = -f
            hold = max(0.4f, hold - 0.6f)
            return true
        }
        return true
    }

    private fun dir(ang: Float, face: Int): FloatArray {
        val s = dens
        return floatArrayOf(sin(ang.toDouble()).toFloat() * face * s, -cos(ang.toDouble()).toFloat() * s)
    }
    private fun add(a: FloatArray, b: FloatArray) = floatArrayOf(a[0] + b[0], a[1] + b[1])
    private fun mul(v: FloatArray, s: Float) = floatArrayOf(v[0] * s, v[1] * s)

    private fun stroke2(c: Canvas, path: Path) {
        c.drawPath(path, edge)
        c.drawPath(path, body)
    }

    private fun seasonOutfit(): String {
        if (prefs.getString("sfx", "1") == "0") return ""
        val s = prefs.getString("season", "auto") ?: "auto"
        if (s == "off") return ""
        return if (s == "auto" || s.isEmpty()) autoSeason() else s
    }

    private fun autoSeason(): String {
        val cal = Calendar.getInstance()
        val m = cal.get(Calendar.MONTH) + 1
        val d = cal.get(Calendar.DAY_OF_MONTH)
        return when {
            (m == 12 && d >= 15) || (m == 1 && d <= 2) -> "christmas"
            m == 1 && d <= 7 -> "newyear"
            m == 2 && d in 10..16 -> "valentine"
            m == 10 && d >= 25 -> "halloween"
            else -> ""
        }
    }

    override fun onDraw(c: Canvas) {
        super.onDraw(c)
        if (width == 0 || StickOverlayService.launcherUp) return
        val sc = dens
        val hip = floatArrayOf(x, y - hipH * sc)
        val face = f

        fun up(len: Float, ang: Float) = floatArrayOf(
            sin(ang.toDouble()).toFloat() * face * len * sc,
            -cos(ang.toDouble()).toFloat() * len * sc
        )
        val nk = add(hip, up(20f, lean))
        val sh = add(hip, up(17f, lean))
        val hd = add(nk, up(9.5f, lean))

        fun arm(i: Int): Array<FloatArray> {
            val e = add(sh, mul(dir(aU[i], face), 11f))
            val h = add(e, mul(dir(aU[i] + aE[i], face), 10.5f))
            return arrayOf(e, h)
        }
        fun leg(i: Int): Array<FloatArray> {
            val k = add(hip, mul(dir(lT[i], face), 13f))
            val ft = add(k, mul(dir(lT[i] - lK[i], face), 13f))
            return arrayOf(k, ft)
        }

        val ab = arm(1); val lb = leg(1)
        val af = arm(0); val lf = leg(0)

        val sp = Paint(body).apply {
            alpha = 55; strokeWidth = 2f * sc
            pathEffect = android.graphics.DashPathEffect(floatArrayOf(3f * sc, 4f * sc), 0f)
        }
        c.drawLine(x - 14f * sc, y + 1.5f * sc, x + 14f * sc, y + 1.5f * sc, sp)

        if (mode != 4) {
            val b0 = add(hip, up(15f, lean))
            val b1 = floatArrayOf(b0[0] - face * 9f * sc, b0[1] - 13f * sc)
            stroke2(c, Path().apply { moveTo(b0[0], b0[1]); lineTo(b1[0], b1[1]) })
        }

        stroke2(c, Path().apply {
            moveTo(sh[0], sh[1]); lineTo(ab[0][0], ab[0][1]); lineTo(ab[1][0], ab[1][1])
            moveTo(hip[0], hip[1]); lineTo(lb[0][0], lb[0][1]); lineTo(lb[1][0], lb[1][1])
            lineTo(lb[1][0] + 4.5f * face * sc, lb[1][1])
        })

        val torso = Path().apply { moveTo(hip[0], hip[1]); lineTo(nk[0], nk[1]) }
        c.drawPath(torso, Paint(edge).apply { strokeWidth = 8.2f * sc })
        c.drawPath(torso, Paint(body).apply { strokeWidth = 4.4f * sc })

        stroke2(c, Path().apply {
            moveTo(hip[0], hip[1]); lineTo(lf[0][0], lf[0][1]); lineTo(lf[1][0], lf[1][1])
            lineTo(lf[1][0] + 4.5f * face * sc, lf[1][1])
            moveTo(sh[0], sh[1]); lineTo(af[0][0], af[0][1]); lineTo(af[1][0], af[1][1])
        })

        for (h in listOf(af[1], ab[1])) {
            c.drawCircle(h[0], h[1], 2.7f * sc, inkFill)
            c.drawCircle(h[0], h[1], 2.7f * sc, Paint(body).apply { strokeWidth = 1.6f * sc; style = Paint.Style.STROKE })
        }

        c.drawCircle(hd[0], hd[1], 7.2f * sc, fill)
        c.drawCircle(hd[0], hd[1], 7.2f * sc, Paint(body).apply { strokeWidth = 2.4f * sc; style = Paint.Style.STROKE })
        val ex = hd[0] + face * 2.4f * sc
        c.drawCircle(ex, hd[1] - 1.2f * sc, 1.35f * sc, inkFill)
        if (say.isNotEmpty()) {
            val bob = if (((t * 10).toInt() % 2) == 0) 2f * sc else 0f
            c.drawLine(ex - face * 1f * sc, hd[1] + 3.5f * sc, ex + face * 3f * sc, hd[1] + 3.5f * sc + bob,
                Paint(body).apply { strokeWidth = 2f * sc })
        }

        drawOutfit(c, hd[0], hd[1], face, sc)

        if (mode == 4) {
            val ox = sh[0] + face * 6f * sc; val oy = sh[1] - 18f * sc
            for (p in listOf(edge, body)) c.drawLine(ox, oy, tx, ty, p)
            val hk = Paint(body).apply { strokeWidth = 3f * sc }
            c.drawLine(tx - 7f * sc, ty - 5f * sc, tx, ty, hk)
            c.drawLine(tx + 7f * sc, ty - 5f * sc, tx, ty, hk)
            c.drawCircle(tx, ty, 3f * sc, fill)
            c.drawCircle(tx, ty, 3f * sc, Paint(body).apply { strokeWidth = 2f * sc; style = Paint.Style.STROKE })
        }

        if (mode == 2) {
            val bx = x - face * 38f * sc
            val r = RectF(min(bx, bx - face * 32f * sc), y - 56f * sc, max(bx, bx - face * 32f * sc), y - 22f * sc)
            c.drawRoundRect(r, 3f * sc, 3f * sc, fill)
            c.drawRoundRect(r, 3f * sc, 3f * sc, Paint(body).apply { strokeWidth = 2f * sc; style = Paint.Style.STROKE })
            val sp2 = Paint(body).apply { strokeWidth = 1.6f * sc }
            c.drawLine(r.left + 5f * sc, r.top + 9f * sc, r.right - 5f * sc, r.top + 9f * sc, sp2)
            c.drawLine(r.left + 5f * sc, r.top + 18f * sc, r.right - 10f * sc, r.top + 18f * sc, sp2)
        }

        if (say.isNotEmpty()) {
            val lh = 17f * sc
            val w = say.maxOf { txt.measureText(it) } + 22f * sc
            val h = say.size * lh + 14f * sc
            var left = hd[0] - w / 2f
            left = left.coerceIn(8f * sc, width - w - 8f * sc)
            val top = hd[1] - 18f * sc - h
            val r = RectF(left, top, left + w, top + h)
            c.drawRoundRect(r, 12f * sc, 12f * sc, fill)
            c.drawRoundRect(r, 12f * sc, 12f * sc, Paint(body).apply { strokeWidth = 2.2f * sc; style = Paint.Style.STROKE })
            val tipX = hd[0].coerceIn(left + 14f * sc, left + w - 14f * sc)
            val tail = Path().apply {
                moveTo(tipX - 6f * sc, r.bottom - 1f)
                lineTo(tipX, r.bottom + 9f * sc)
                lineTo(tipX + 6f * sc, r.bottom - 1f)
                close()
            }
            c.drawPath(tail, fill)
            c.drawLine(tipX - 6f * sc, r.bottom, tipX, r.bottom + 9f * sc, Paint(body).apply { strokeWidth = 2.2f * sc })
            c.drawLine(tipX, r.bottom + 9f * sc, tipX + 6f * sc, r.bottom, Paint(body).apply { strokeWidth = 2.2f * sc })
            say.forEachIndexed { i, s -> c.drawText(s, left + 11f * sc, top + 7f * sc + (i + 1) * lh - 4f * sc, txt) }
        }
    }

    private fun drawOutfit(c: Canvas, hx: Float, hy: Float, face: Int, sc: Float) {
        val outfit = seasonOutfit()
        if (outfit.isEmpty()) return
        val sw = sin(t * 2).toFloat()
        when (outfit) {
            "christmas" -> {
                val p = Path().apply {
                    moveTo(hx - 8f * face * sc, hy - 5f * sc)
                    lineTo(hx + 8f * face * sc, hy - 5f * sc)
                    lineTo(hx - 1f * face * sc, hy - 24f * sc + sw)
                    close()
                }
                c.drawPath(p, Paint(inkFill).apply { color = 0xFFC62828.toInt() })
                c.drawPath(p, Paint(body).apply { strokeWidth = 1.4f * sc; style = Paint.Style.STROKE; color = ink })
                c.drawCircle(hx - 1f * face * sc, hy - 25f * sc + sw, 2.6f * sc, Paint(inkFill).apply { color = 0xFFFFF8E1.toInt() })
            }
            "newyear" -> {
                val p = Path().apply {
                    moveTo(hx - 5f * face * sc, hy - 6.5f * sc)
                    lineTo(hx + 6f * face * sc, hy - 6.5f * sc)
                    lineTo(hx + 0.5f * face * sc, hy - 23f * sc)
                    close()
                }
                c.drawPath(p, Paint(inkFill).apply { color = 0xFFF6C945.toInt() })
                c.drawCircle(hx + 0.5f * face * sc, hy - 24f * sc, 2.4f * sc, Paint(inkFill).apply { color = 0xFFFF5C9A.toInt() })
            }
            "valentine" -> {
                val heart = Path().apply {
                    val y0 = hy - 17f * sc
                    moveTo(hx, y0 + 5f * sc)
                    cubicTo(hx - 9f * sc, y0 - 2f * sc, hx - 3f * sc, y0 - 8f * sc, hx, y0 - 2f * sc)
                    cubicTo(hx + 3f * sc, y0 - 8f * sc, hx + 9f * sc, y0 - 2f * sc, hx, y0 + 5f * sc)
                }
                c.drawPath(heart, Paint(inkFill).apply { color = 0xFFE8336D.toInt() })
            }
            "halloween" -> {
                val p = Path().apply {
                    moveTo(hx - 9f * face * sc, hy - 5f * sc)
                    lineTo(hx + 9f * face * sc, hy - 5f * sc)
                    lineTo(hx - 1f * face * sc, hy - 25f * sc + sw)
                    close()
                }
                c.drawPath(p, Paint(inkFill).apply { color = 0xFF2A1A35.toInt() })
            }
        }
    }
}
