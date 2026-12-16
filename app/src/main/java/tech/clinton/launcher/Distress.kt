package tech.clinton.launcher

import android.Manifest
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.os.PowerManager
import android.os.VibrationEffect
import android.os.Vibrator
import android.provider.ContactsContract
import android.telecom.TelecomManager
import android.view.KeyEvent
import org.json.JSONArray
import org.json.JSONObject

/**
 * Distress gesture: works with the screen on or off (key events arrive through the accessibility
 * service) and calls one chosen contact. The contact name is matched with typo / sound tolerance,
 * so "army man", "Armi man" or "Armyman" all find the saved contact.
 *
 * Gestures:  vol4  = press Volume Down 4 times within ~2.4 s
 *            chord = hold Volume Up + Volume Down together for 2.5 s
 * After the gesture the phone buzzes 3 times ("armed"). Pressing Volume Up during the short cancel
 * window cancels. Then it buzzes once and places the call.
 */
object Distress {
    private fun sp(c: Context) = c.getSharedPreferences("clin", Context.MODE_PRIVATE)
    fun enabled(c: Context) = sp(c).getBoolean("dis_on", false)
    fun name(c: Context) = sp(c).getString("dis_name", "army man") ?: "army man"
    fun gesture(c: Context) = sp(c).getString("dis_gesture", "vol4") ?: "vol4"
    fun grace(c: Context) = sp(c).getInt("dis_grace", 2)

    private val h = Handler(Looper.getMainLooper())
    private var pending: Runnable? = null
    @Volatile private var lastFire = 0L
    @Volatile private var ctx: Context? = null

    private val detector = DistressGesture(
        object : DistressGesture.Timer {
            override fun post(ms: Long, r: Runnable): Any { h.postDelayed(r, ms); return r }
            override fun cancel(token: Any) { h.removeCallbacks(token as Runnable) }
        },
        object : DistressGesture.Listener {
            override fun arm() { ctx?.let { this@Distress.arm(it) } }
            override fun cancelWindow(): Boolean { val c = ctx ?: return false; if (pending == null) return false; cancelPending(c); return true }
        }
    )

    /** Feed every key event here (accessibility service and the launcher window both do). */
    fun onKey(c: Context, e: KeyEvent) {
        val k = e.keyCode
        if (k != KeyEvent.KEYCODE_VOLUME_DOWN && k != KeyEvent.KEYCODE_VOLUME_UP) return
        if (!enabled(c)) return
        ctx = c.applicationContext
        detector.onKey(k, e.action == KeyEvent.ACTION_DOWN, e.repeatCount, e.eventTime, gesture(c))
    }

    private fun arm(c: Context) {
        if (System.currentTimeMillis() - lastFire < 15000L) return
        val wl = wake(c, 30000)
        buzz(c, longArrayOf(0, 90, 70, 90, 70, 90))
        pending?.let { h.removeCallbacks(it) }
        val g = grace(c)
        if (g <= 0) { fire(c); release(wl); return }
        val r = Runnable { pending = null; fire(c); release(wl) }
        pending = r; h.postDelayed(r, g * 1000L)
    }

    private fun cancelPending(c: Context) {
        pending?.let { h.removeCallbacks(it) }; pending = null
        buzz(c, longArrayOf(0, 450))
    }

    /** Place the distress call now. Returns a short status line. */
    fun fire(c: Context): String {
        lastFire = System.currentTimeMillis()
        val m = resolve(c)
        if (m == null) { buzz(c, longArrayOf(0, 300, 150, 300, 150, 300)); return "No contact found for “${name(c)}”" }
        val ok = placeCall(c, m.second)
        buzz(c, if (ok) longArrayOf(0, 700) else longArrayOf(0, 300, 150, 300, 150, 300))
        return if (ok) "Calling ${m.first}" else "Could not place the call (allow the Phone permission)"
    }

    /** Best contact for the configured name: (display name, number). Falls back to the last number found. */
    fun resolve(c: Context): Pair<String, String>? {
        val q = name(c)
        val all = readContacts(c)
        if (all != null) {
            val hits = ContactMatcher.rank(q, all.map { it.first }, .6)
            if (hits.isNotEmpty() && hits[0].s >= .65) {
                val pick = all[hits[0].i]
                sp(c).edit().putString("dis_res_name", pick.first).putString("dis_res_num", pick.second).apply()
                return pick.first to pick.second
            }
            return null
        }
        val n = sp(c).getString("dis_res_num", "") ?: ""
        return if (n.isNotEmpty()) (sp(c).getString("dis_res_name", "") ?: "") to n else null
    }

    /** Top matches for a name, without calling (used by the "Who would I call?" button). */
    fun preview(c: Context, query: String): JSONObject {
        val o = JSONObject(); val arr = JSONArray()
        val all = readContacts(c)
        if (all == null) return o.put("ok", false).put("error", "Allow the Contacts permission first").put("list", arr)
        val hits = ContactMatcher.rank(query, all.map { it.first }, .5).take(3)
        hits.forEach { arr.put(JSONObject().put("n", all[it.i].first).put("p", all[it.i].second).put("s", Math.round(it.s * 100))) }
        val good = hits.isNotEmpty() && hits[0].s >= .65
        if (good) sp(c).edit().putString("dis_res_name", all[hits[0].i].first).putString("dis_res_num", all[hits[0].i].second).apply()
        return o.put("ok", good).put("list", arr)
    }

    /** One entry per contact: (name, best number: mobile preferred). Null when Contacts permission is missing. */
    private fun readContacts(c: Context): List<Pair<String, String>>? {
        if (c.checkSelfPermission(Manifest.permission.READ_CONTACTS) != PackageManager.PERMISSION_GRANTED) return null
        val m = LinkedHashMap<Long, Triple<String, String, Boolean>>()
        try {
            c.contentResolver.query(
                ContactsContract.CommonDataKinds.Phone.CONTENT_URI,
                arrayOf(ContactsContract.CommonDataKinds.Phone.CONTACT_ID, ContactsContract.CommonDataKinds.Phone.DISPLAY_NAME,
                    ContactsContract.CommonDataKinds.Phone.NUMBER, ContactsContract.CommonDataKinds.Phone.TYPE),
                null, null, null
            )?.use { cur ->
                while (cur.moveToNext()) {
                    val id = cur.getLong(0); val nm = cur.getString(1) ?: continue; val num = cur.getString(2) ?: continue
                    val mobile = cur.getInt(3) == ContactsContract.CommonDataKinds.Phone.TYPE_MOBILE
                    val old = m[id]
                    if (old == null || (mobile && !old.third)) m[id] = Triple(nm, num, mobile)
                }
            }
        } catch (_: Throwable) { return null }
        return m.values.map { it.first to it.second }
    }

    private fun placeCall(c: Context, number: String): Boolean {
        if (c.checkSelfPermission(Manifest.permission.CALL_PHONE) != PackageManager.PERMISSION_GRANTED) return false
        val n = number.filter { it.isDigit() || it == '+' || it == '*' || it == '#' }
        if (n.isEmpty()) return false
        try {
            val tm = c.getSystemService(Context.TELECOM_SERVICE) as TelecomManager
            tm.placeCall(Uri.fromParts("tel", n, null), Bundle())
            return true
        } catch (_: Throwable) {}
        return try {
            c.startActivity(Intent(Intent.ACTION_CALL, Uri.fromParts("tel", n, null)).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
            true
        } catch (_: Throwable) { false }
    }

    @Suppress("DEPRECATION")
    private fun buzz(c: Context, pattern: LongArray) {
        try {
            val v = c.getSystemService(Context.VIBRATOR_SERVICE) as Vibrator
            v.vibrate(VibrationEffect.createWaveform(pattern, -1))
        } catch (_: Throwable) {}
    }

    private fun wake(c: Context, ms: Long): PowerManager.WakeLock? = try {
        (c.getSystemService(Context.POWER_SERVICE) as PowerManager).newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "clin:distress").also { it.acquire(ms) }
    } catch (_: Throwable) { null }

    private fun release(w: PowerManager.WakeLock?) { try { if (w != null && w.isHeld) w.release() } catch (_: Throwable) {} }
}
