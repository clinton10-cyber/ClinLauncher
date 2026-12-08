package tech.clinton.launcher

import android.Manifest
import android.app.Activity
import android.content.ContentUris
import android.content.Intent
import android.content.pm.PackageManager
import android.media.MediaMetadataRetriever
import android.media.MediaPlayer
import android.media.MediaRecorder
import android.net.Uri
import android.os.Build
import android.provider.CallLog
import android.provider.ContactsContract
import android.webkit.JavascriptInterface
import org.json.JSONArray
import org.json.JSONObject
import java.io.File
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale

/** Native side of the launcher's own Phone, Contacts and Voice Recorder (exposed to the web UI as ClinPhone). */
class PhoneTools(private val a: Activity) {
    private val dir get() = File(a.filesDir, "rec").apply { mkdirs() }
    private var rec: MediaRecorder? = null
    private var recFile: File? = null
    private var player: MediaPlayer? = null
    private var playing: String? = null
    private val prefs get() = a.getSharedPreferences("clin", Activity.MODE_PRIVATE)

    private fun perm(n: String) = when (n) {
        "contacts" -> Manifest.permission.READ_CONTACTS
        "call" -> Manifest.permission.CALL_PHONE
        "calllog" -> Manifest.permission.READ_CALL_LOG
        else -> Manifest.permission.RECORD_AUDIO
    }
    private fun go(i: Intent) { try { i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK); a.startActivity(i) } catch (_: Throwable) {} }

    @JavascriptInterface fun has(n: String): Boolean = a.checkSelfPermission(perm(n)) == PackageManager.PERMISSION_GRANTED

    @JavascriptInterface fun ask(n: String) {
        a.runOnUiThread {
            val p = perm(n)
            if (a.checkSelfPermission(p) == PackageManager.PERMISSION_GRANTED) return@runOnUiThread
            val asked = prefs.getBoolean("asked_$p", false)
            if (asked && !a.shouldShowRequestPermissionRationale(p)) {
                go(Intent(android.provider.Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.parse("package:${a.packageName}")))
            } else {
                prefs.edit().putBoolean("asked_$p", true).apply()
                a.requestPermissions(arrayOf(p), 9)
            }
        }
    }

    // ---- contacts & calls -------------------------------------------------------------------
    @JavascriptInterface fun contacts(): String {
        val out = JSONArray()
        if (!has("contacts")) return "null"
        try {
            val m = LinkedHashMap<Long, JSONObject>()
            a.contentResolver.query(ContactsContract.CommonDataKinds.Phone.CONTENT_URI,
                arrayOf(ContactsContract.CommonDataKinds.Phone.CONTACT_ID, ContactsContract.CommonDataKinds.Phone.DISPLAY_NAME,
                    ContactsContract.CommonDataKinds.Phone.NUMBER, ContactsContract.CommonDataKinds.Phone.LOOKUP_KEY),
                null, null, ContactsContract.CommonDataKinds.Phone.DISPLAY_NAME + " COLLATE LOCALIZED ASC")?.use { c ->
                while (c.moveToNext()) {
                    val id = c.getLong(0)
                    val o = m.getOrPut(id) { JSONObject().put("id", id).put("n", c.getString(1) ?: "").put("k", c.getString(3) ?: "").put("p", JSONArray()) }
                    val num = c.getString(2) ?: continue
                    val arr = o.getJSONArray("p"); var dup = false
                    for (i in 0 until arr.length()) if (arr.getString(i).filter { it.isDigit() } == num.filter { it.isDigit() }) dup = true
                    if (!dup) arr.put(num)
                }
            }
            m.values.forEach { out.put(it) }
        } catch (_: Throwable) {}
        return out.toString()
    }

    @JavascriptInterface fun calls(): String {
        if (!has("calllog")) return "null"
        val out = JSONArray()
        try {
            a.contentResolver.query(CallLog.Calls.CONTENT_URI,
                arrayOf(CallLog.Calls.NUMBER, CallLog.Calls.CACHED_NAME, CallLog.Calls.TYPE, CallLog.Calls.DATE, CallLog.Calls.DURATION),
                null, null, CallLog.Calls.DATE + " DESC")?.use { c ->
                var n = 0
                while (c.moveToNext() && n < 80) {
                    out.put(JSONObject().put("p", c.getString(0) ?: "").put("n", c.getString(1) ?: "").put("t", c.getInt(2)).put("d", c.getLong(3)).put("s", c.getLong(4)))
                    n++
                }
            }
        } catch (_: Throwable) {}
        return out.toString()
    }

    @JavascriptInterface fun call(num: String) {
        a.runOnUiThread {
            val u = Uri.fromParts("tel", num, null)
            go(Intent(if (has("call")) Intent.ACTION_CALL else Intent.ACTION_DIAL, u))
        }
    }
    @JavascriptInterface fun sms(num: String) { a.runOnUiThread { go(Intent(Intent.ACTION_SENDTO, Uri.parse("smsto:" + Uri.encode(num)))) } }
    @JavascriptInterface fun addContact(name: String, num: String) {
        a.runOnUiThread {
            go(Intent(Intent.ACTION_INSERT, ContactsContract.Contacts.CONTENT_URI).apply {
                putExtra(ContactsContract.Intents.Insert.NAME, name); putExtra(ContactsContract.Intents.Insert.PHONE, num)
            })
        }
    }
    @JavascriptInterface fun openContact(id: Long, key: String) {
        a.runOnUiThread { go(Intent(Intent.ACTION_EDIT).apply { data = ContactsContract.Contacts.getLookupUri(id, key) }) }
    }

    // ---- stickman over other apps -------------------------------------------------------------
    @JavascriptInterface fun overlayCan(): Boolean = StickOverlayService.can(a)
    @JavascriptInterface fun overlayOn(): Boolean = prefs.getBoolean("stickov", false) && StickOverlayService.can(a)
    @JavascriptInterface fun overlayAsk() {
        a.runOnUiThread { go(Intent(android.provider.Settings.ACTION_MANAGE_OVERLAY_PERMISSION, Uri.parse("package:${a.packageName}"))) }
    }
    @JavascriptInterface fun overlaySet(on: Boolean) {
        prefs.edit().putBoolean("stickov", on).apply()
        a.runOnUiThread { if (on && StickOverlayService.can(a)) StickOverlayService.start(a) else StickOverlayService.stop(a) }
    }

    // ---- voice recorder ---------------------------------------------------------------------
    @JavascriptInterface fun recStart(): Boolean {
        if (!has("mic") || rec != null) return false
        stopPlay()
        return try {
            val f = File(dir, SimpleDateFormat("yyyyMMdd-HHmmss", Locale.US).format(Date()) + ".m4a")
            val r = if (Build.VERSION.SDK_INT >= 31) MediaRecorder(a) else @Suppress("DEPRECATION") MediaRecorder()
            r.setAudioSource(MediaRecorder.AudioSource.MIC); r.setOutputFormat(MediaRecorder.OutputFormat.MPEG_4)
            r.setAudioEncoder(MediaRecorder.AudioEncoder.AAC); r.setAudioEncodingBitRate(96000); r.setAudioSamplingRate(44100)
            r.setOutputFile(f.absolutePath); r.prepare(); r.start()
            rec = r; recFile = f; true
        } catch (_: Throwable) { try { rec?.release() } catch (_: Throwable) {}; rec = null; false }
    }
    @JavascriptInterface fun recLevel(): Int = try { rec?.maxAmplitude ?: 0 } catch (_: Throwable) { 0 }
    @JavascriptInterface fun recStop(): String {
        val r = rec ?: return ""
        val f = recFile
        try { r.stop() } catch (_: Throwable) { f?.delete(); rec = null; try { r.release() } catch (_: Throwable) {}; return "" }
        try { r.release() } catch (_: Throwable) {}
        rec = null; recFile = null
        return f?.name ?: ""
    }
    @JavascriptInterface fun recList(): String {
        val out = JSONArray()
        (dir.listFiles() ?: emptyArray()).filter { it.name.endsWith(".m4a") && it != recFile }.sortedByDescending { it.lastModified() }.forEach {
            var d = 0L
            try { val m = MediaMetadataRetriever(); m.setDataSource(it.absolutePath); d = m.extractMetadata(MediaMetadataRetriever.METADATA_KEY_DURATION)?.toLong() ?: 0L; m.release() } catch (_: Throwable) {}
            out.put(JSONObject().put("f", it.name).put("t", it.lastModified()).put("d", d).put("s", it.length()))
        }
        return out.toString()
    }
    private fun stopPlay() { try { player?.stop() } catch (_: Throwable) {}; try { player?.release() } catch (_: Throwable) {}; player = null; playing = null }
    @JavascriptInterface fun play(name: String): Boolean {
        if (playing == name) { stopPlay(); return false }
        stopPlay()
        val f = File(dir, File(name).name); if (!f.exists()) return false
        return try {
            val p = MediaPlayer(); p.setDataSource(f.absolutePath); p.prepare(); p.start()
            p.setOnCompletionListener { stopPlay() }
            player = p; playing = name; true
        } catch (_: Throwable) { stopPlay(); false }
    }
    @JavascriptInterface fun playing(): String = playing ?: ""
    @JavascriptInterface fun playPos(): Int = try { player?.currentPosition ?: 0 } catch (_: Throwable) { 0 }
    @JavascriptInterface fun stopPlayback() { stopPlay() }
    @JavascriptInterface fun recDelete(name: String): Boolean { if (playing == name) stopPlay(); return File(dir, File(name).name).delete() }
    @JavascriptInterface fun recRename(name: String, to: String): Boolean {
        val clean = to.replace(Regex("[^A-Za-z0-9 _.-]"), "").trim().take(40); if (clean.isEmpty()) return false
        val dst = File(dir, if (clean.endsWith(".m4a")) clean else "$clean.m4a")
        return !dst.exists() && File(dir, File(name).name).renameTo(dst)
    }
}
