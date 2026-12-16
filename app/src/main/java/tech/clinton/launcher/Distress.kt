package tech.clinton.launcher

import android.Manifest
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Bundle
import android.provider.ContactsContract
import android.telecom.TelecomManager
import org.json.JSONArray
import org.json.JSONObject
import java.text.Normalizer
import java.util.Locale

/**
 * Distress gesture: shake the phone hard (screen on or off) and it calls a chosen contact.
 * The contact name may contain typos ("armyman", "Amry Man"): it is matched with typo-tolerant search.
 * Settings are kept in the launcher's own prefs (p_dis_*), written by the settings screen through Native.setPref.
 */
object Distress {
    const val DEFAULT_NAME = "army man"

    private fun prefs(c: Context) = c.getSharedPreferences("clin", Context.MODE_PRIVATE)
    private fun pref(c: Context, k: String) = prefs(c).getString("p_$k", "") ?: ""

    fun enabled(c: Context) = pref(c, "dis_on") == "1"
    fun speaker(c: Context) = pref(c, "dis_spk") == "1"
    fun query(c: Context): String = pref(c, "dis_name").trim().ifEmpty { DEFAULT_NAME }
    /** 1 = firm, 2 = medium, 3 = light */
    fun sens(c: Context): Int = pref(c, "dis_sens").toIntOrNull()?.coerceIn(1, 3) ?: 2

    /** Start or stop the background listener so it matches the setting. */
    fun sync(c: Context) {
        try {
            val i = Intent(c, DistressService::class.java)
            if (enabled(c)) c.startForegroundService(i) else c.stopService(i)
        } catch (_: Throwable) {}
    }

    // ---- typo-tolerant contact matching ----------------------------------------------------------

    class Hit(val name: String, val number: String, val score: Int)

    /** lower-case, accents removed, letters and digits only ("Amry-Man" -> "amryman") */
    fun norm(s: String): String =
        Normalizer.normalize(s.lowercase(Locale.ROOT), Normalizer.Form.NFD).filter { it.isLetterOrDigit() }

    /** edit distance where swapping two neighbouring letters costs 1 */
    fun osa(a: String, b: String): Int {
        val n = a.length
        val m = b.length
        if (n == 0) return m
        if (m == 0) return n
        val d = Array(n + 1) { IntArray(m + 1) }
        for (i in 0..n) d[i][0] = i
        for (j in 0..m) d[0][j] = j
        for (i in 1..n) for (j in 1..m) {
            val cost = if (a[i - 1] == b[j - 1]) 0 else 1
            var v = minOf(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + cost)
            if (i > 1 && j > 1 && a[i - 1] == b[j - 2] && a[i - 2] == b[j - 1]) v = minOf(v, d[i - 2][j - 2] + 1)
            d[i][j] = v
        }
        return d[n][m]
    }

    /** smallest edit distance between q and ANY part of text (so "army man" is found inside "Army Man Chidi") */
    fun partial(q: String, text: String): Int {
        val n = q.length
        if (n == 0) return 0
        var prev = IntArray(n + 1) { it }
        var best = prev[n]
        for (ch in text) {
            val cur = IntArray(n + 1)
            for (i in 1..n) {
                val cost = if (q[i - 1] == ch) 0 else 1
                cur[i] = minOf(prev[i] + 1, cur[i - 1] + 1, prev[i - 1] + cost)
            }
            prev = cur
            if (cur[n] < best) best = cur[n]
        }
        return best
    }

    /** how many typos are forgiven: 1 for short names, 2 for longer ones */
    private fun allowed(q: String) = if (q.length <= 5) 1 else 2

    private class Entry(val name: String, var number: String, var rank: Int)

    private fun allContacts(c: Context): List<Entry> {
        val m = LinkedHashMap<String, Entry>()
        try {
            c.contentResolver.query(
                ContactsContract.CommonDataKinds.Phone.CONTENT_URI,
                arrayOf(ContactsContract.CommonDataKinds.Phone.DISPLAY_NAME, ContactsContract.CommonDataKinds.Phone.NUMBER,
                    ContactsContract.CommonDataKinds.Phone.TYPE, ContactsContract.Data.IS_SUPER_PRIMARY, ContactsContract.Data.IS_PRIMARY),
                null, null, null
            )?.use { cur ->
                while (cur.moveToNext()) {
                    val name = cur.getString(0) ?: continue
                    val num = cur.getString(1) ?: continue
                    if (num.none { it.isDigit() }) continue
                    // prefer the contact's main number, then a mobile
                    val rank = if (cur.getInt(3) > 0) 0 else if (cur.getInt(4) > 0) 1
                    else if (cur.getInt(2) == ContactsContract.CommonDataKinds.Phone.TYPE_MOBILE) 2 else 3
                    val e = m[name]
                    if (e == null) m[name] = Entry(name, num, rank)
                    else if (rank < e.rank) { e.number = num; e.rank = rank }
                }
            }
        } catch (_: Throwable) {}
        return m.values.toList()
    }

    class Found(val ok: Boolean, val perm: Boolean, val name: String, val number: String, val alts: List<String>) {
        fun json(): String = JSONObject().put("ok", ok).put("perm", perm).put("name", name).put("number", number)
            .put("alts", JSONArray(alts)).toString()
    }

    private fun looksLikeNumber(s: String) = s.count { it.isDigit() } >= 5 && s.all { it.isDigit() || it in "+ -()." }

    /** Best contact for [rawQuery], or ok=false. A typed phone number is used as it is. */
    fun find(c: Context, rawQuery: String): Found {
        val raw = rawQuery.trim().ifEmpty { DEFAULT_NAME }
        if (looksLikeNumber(raw)) return Found(true, true, raw, raw.filter { it.isDigit() || it == '+' }, emptyList())
        if (c.checkSelfPermission(Manifest.permission.READ_CONTACTS) != PackageManager.PERMISSION_GRANTED)
            return Found(false, false, "", "", emptyList())
        val q = norm(raw)
        if (q.isEmpty()) return Found(false, true, "", "", emptyList())
        val limit = allowed(q)
        val hits = ArrayList<Hit>()
        for (e in allContacts(c)) {
            val n = norm(e.name)
            if (n.isEmpty()) continue
            val s = minOf(osa(q, n), partial(q, n) + 1)
            if (s <= limit) hits.add(Hit(e.name, e.number, s))
        }
        // closest first; if equally close, the name whose length is nearest to what was typed
        hits.sortWith(compareBy<Hit>({ it.score }, { Math.abs(norm(it.name).length - q.length) }, { it.name }))
        val best = hits.firstOrNull() ?: return Found(false, true, "", "", emptyList())
        prefs(c).edit().putString("p_dis_num", best.number).putString("p_dis_label", best.name).putString("p_dis_cq", q).apply()
        return Found(true, true, best.name, best.number, hits.drop(1).take(2).map { it.name })
    }

    /** What to call right now: a fresh lookup, else the number remembered the last time this name matched. */
    fun resolve(c: Context): Pair<String, String>? {
        val f = find(c, query(c))
        if (f.ok) return f.name to f.number
        val cached = pref(c, "dis_num")
        if (cached.isNotEmpty() && pref(c, "dis_cq") == norm(query(c))) return pref(c, "dis_label").ifEmpty { query(c) } to cached
        return null
    }

    /** Places the call through Android's call system, so it works while the screen is off. */
    fun placeCall(c: Context, number: String): Boolean {
        if (c.checkSelfPermission(Manifest.permission.CALL_PHONE) != PackageManager.PERMISSION_GRANTED) return false
        return try {
            val extras = Bundle()
            if (speaker(c)) extras.putBoolean(TelecomManager.EXTRA_START_CALL_WITH_SPEAKERPHONE, true)
            (c.getSystemService(Context.TELECOM_SERVICE) as TelecomManager).placeCall(Uri.fromParts("tel", number, null), extras)
            true
        } catch (_: Throwable) {
            false
        }
    }
}
