package tech.clinton.launcher

import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.media.AudioFormat
import android.media.MediaPlayer
import android.os.Build
import android.os.Bundle
import android.os.ParcelFileDescriptor
import android.speech.RecognitionListener
import android.speech.RecognizerIntent
import android.speech.SpeechRecognizer
import android.webkit.JavascriptInterface
import org.json.JSONArray
import org.json.JSONObject
import java.io.File
import java.io.RandomAccessFile
import java.nio.ByteBuffer
import java.nio.ByteOrder
import java.util.concurrent.CountDownLatch
import java.util.concurrent.TimeUnit
import kotlin.math.abs
import kotlin.math.sqrt

/**
 * Voice clips for Notes. A clip is recorded to a 16 kHz mono WAV in app storage (no speech engine
 * runs while recording). When there is a network connection the web UI asks for it to be converted:
 * the clip is cut at pauses and each piece is fed to Google's recogniser as its audio source
 * (RecognizerIntent.EXTRA_AUDIO_SOURCE, Android 13+). If an AI key that can take audio is saved
 * (Profile > AI providers), that is used instead and works on any Android version. Text comes back piece by piece through
 * window.NApps._tx(id, type, text) with type "part", "done" or "error".
 */
class NoteAudio(private val a: MainActivity) {
    companion object {
        private const val RATE = 16000
        private const val HDR = 44          // WAV header size
        private const val FRAME = 3200      // 100 ms of 16-bit mono audio, in bytes
    }

    private val dir get() = File(a.filesDir, "noteaudio").apply { mkdirs() }
    private val prefs get() = a.getSharedPreferences("clin", Context.MODE_PRIVATE)
    private fun file(id: String) = File(dir, id.filter { it.isLetterOrDigit() || it == '-' || it == '_' }.take(80) + ".wav")
    private fun range(): Int = (prefs.getString("p_vrange", "") ?: "").toIntOrNull()?.coerceIn(1, 5) ?: 3

    // ---- picture export --------------------------------------------------------------------------
    /** Saves a PNG page (base64) of a note into Pictures/ClinLauncher Notes. */
    @JavascriptInterface fun savePng(b64: String, name: String): Boolean = try {
        val bytes = android.util.Base64.decode(b64, android.util.Base64.DEFAULT)
        val fn = name.replace(Regex("[^A-Za-z0-9._-]"), "_")
        if (Build.VERSION.SDK_INT >= 29) {
            val cv = android.content.ContentValues()
            cv.put(android.provider.MediaStore.Images.Media.DISPLAY_NAME, fn)
            cv.put(android.provider.MediaStore.Images.Media.MIME_TYPE, "image/png")
            cv.put(android.provider.MediaStore.Images.Media.RELATIVE_PATH, "Pictures/ClinLauncher Notes")
            val uri = a.contentResolver.insert(android.provider.MediaStore.Images.Media.EXTERNAL_CONTENT_URI, cv)
            if (uri == null) false else { a.contentResolver.openOutputStream(uri)?.use { it.write(bytes) }; true }
        } else {
            val d = File(a.getExternalFilesDir(android.os.Environment.DIRECTORY_PICTURES), "ClinLauncher Notes")
            d.mkdirs(); File(d, fn).writeBytes(bytes); true
        }
    } catch (_: Throwable) { false }

    // ---- recording -------------------------------------------------------------------------------
    @Volatile private var mic: HearingMic? = null
    @Volatile private var worker: Thread? = null
    @Volatile private var stopFlag = false
    @Volatile private var level = 0
    private var recId = ""

    @JavascriptInterface fun start(id: String): Boolean {
        if (mic != null) return false
        if (a.checkSelfPermission(android.Manifest.permission.RECORD_AUDIO) != android.content.pm.PackageManager.PERMISSION_GRANTED) return false
        stopPlay()
        val m = HearingMic(range())
        if (!m.open()) { m.release(); return false }
        val out = try { RandomAccessFile(file(id), "rw").apply { setLength(0); write(ByteArray(HDR)) } } catch (_: Throwable) { m.release(); return false }
        mic = m; recId = id; stopFlag = false; level = 0
        val t = Thread {
            var bytes = 0L
            val buf = ShortArray(1600)
            val raw = ByteArray(buf.size * 2)
            try {
                while (!stopFlag) {
                    val n = m.read(buf)
                    if (n < 0) break
                    if (n == 0) continue
                    var peak = 0
                    for (i in 0 until n) {
                        val s = buf[i].toInt()
                        raw[i * 2] = (s and 0xff).toByte()
                        raw[i * 2 + 1] = ((s shr 8) and 0xff).toByte()
                        val v = abs(s); if (v > peak) peak = v
                    }
                    level = peak
                    out.write(raw, 0, n * 2)
                    bytes += n * 2
                }
            } catch (_: Throwable) {
            } finally {
                try { writeHeader(out, bytes) } catch (_: Throwable) {}
                try { out.close() } catch (_: Throwable) {}
                m.release()
            }
        }
        worker = t
        t.start()
        return true
    }

    private fun writeHeader(f: RandomAccessFile, n: Long) {
        val h = ByteBuffer.allocate(HDR).order(ByteOrder.LITTLE_ENDIAN)
        h.put("RIFF".toByteArray()); h.putInt((36 + n).toInt()); h.put("WAVE".toByteArray())
        h.put("fmt ".toByteArray()); h.putInt(16); h.putShort(1); h.putShort(1); h.putInt(RATE); h.putInt(RATE * 2); h.putShort(2); h.putShort(16)
        h.put("data".toByteArray()); h.putInt(n.toInt())
        f.seek(0); f.write(h.array())
    }

    @JavascriptInterface fun level(): Int = level

    /** Stops recording and returns the clip length in ms, or 0 when it was too short to keep. */
    @JavascriptInterface fun stop(): Int {
        val m = mic ?: return 0
        val t = worker
        stopFlag = true
        m.halt()
        try { t?.join(2000) } catch (_: Throwable) {}
        mic = null; worker = null
        val f = file(recId)
        val ms = if (f.exists()) ((f.length() - HDR) / 32).toInt() else 0
        if (ms < 600) { f.delete(); return 0 }
        return ms
    }

    // ---- playback --------------------------------------------------------------------------------
    private var player: MediaPlayer? = null
    private var playing: String? = null

    private fun stopPlay() { try { player?.stop() } catch (_: Throwable) {}; try { player?.release() } catch (_: Throwable) {}; player = null; playing = null }
    @JavascriptInterface fun play(id: String): Boolean {
        if (playing == id) { stopPlay(); return false }
        stopPlay()
        val f = file(id); if (!f.exists()) return false
        return try {
            val p = MediaPlayer(); p.setDataSource(f.absolutePath); p.prepare(); p.start()
            p.setOnCompletionListener { stopPlay() }
            player = p; playing = id; true
        } catch (_: Throwable) { stopPlay(); false }
    }
    @JavascriptInterface fun playing(): String = playing ?: ""
    @JavascriptInterface fun stopPlayback() { stopPlay() }
    @JavascriptInterface fun remove(id: String): Boolean { if (playing == id) stopPlay(); return file(id).delete() }

    // ---- speech to text --------------------------------------------------------------------------
    @Volatile private var txBusy = false

    @JavascriptInterface fun canTranscribe(): Boolean = Build.VERSION.SDK_INT >= 33 || aiProfile() != null

    /** The saved AI key to transcribe with: the active profile if it can take audio, else the first one that can. */
    private fun aiProfile(): AiProfile? {
        val list = try {
            val arr = JSONArray(prefs.getString("ai_profiles", "[]") ?: "[]")
            (0 until arr.length()).map { AiProfile.fromStore(arr.getJSONObject(it)) }
        } catch (_: Throwable) { emptyList() }
        val ok = list.filter { it.enabled && it.usable() && AiClient.supportsAudio(it) }
        if (ok.isEmpty()) return null
        val act = prefs.getString("ai_active", "") ?: ""
        return ok.firstOrNull { it.id == act } ?: ok.first()
    }
    @JavascriptInterface fun busy(): Boolean = txBusy

    /** Converts the clip to text, starting at piece [from] (so work done before a dropped connection is kept). */
    @JavascriptInterface fun transcribe(id: String, lang: String, from: Int): Boolean {
        if (txBusy) return false
        if (!file(id).exists()) { emit(id, "error", "missing"); return true }
        txBusy = true
        val l = if (lang.isEmpty()) "en-NG" else lang
        Thread { work(id, from, l) }.start()
        return true
    }

    private fun emit(id: String, type: String, text: String) {
        a.js("try{window.NApps&&NApps._tx(" + JSONObject.quote(id) + "," + JSONObject.quote(type) + "," + JSONObject.quote(text) + ")}catch(e){}")
    }

    @Volatile private var emitted = 0

    private fun work(id: String, from: Int, lang: String) {
        var outcome: String
        emitted = 0
        try {
            val f = file(id)
            val ai = aiProfile()
            if (ai != null) {
                outcome = workAi(id, f, from, ai)
                // nothing sent yet and the key failed (not a network problem): try Google's recogniser instead
                if (outcome != "done" && outcome != "network" && emitted == 0 && Build.VERSION.SDK_INT >= 33) outcome = workGoogle(id, f, from, lang)
            } else if (Build.VERSION.SDK_INT >= 33) {
                outcome = workGoogle(id, f, from, lang)
            } else {
                outcome = "unsupported"
            }
        } catch (_: Throwable) { outcome = "fail" }
        txBusy = false
        if (outcome == "done") emit(id, "done", "") else emit(id, "error", outcome)
    }

    /** Sends the clip to the saved AI key in pieces of up to 90 s each. */
    private fun workAi(id: String, f: File, from: Int, p: AiProfile): String {
        val groups = ArrayList<LongArray>()
        for (s in plan(f)) {
            val last = groups.lastOrNull()
            if (last != null && s[1] - last[0] <= 90L * 32000) last[1] = s[1] else groups.add(longArrayOf(s[0], s[1]))
        }
        var i = from
        while (i < groups.size) {
            val text = try {
                AiClient.transcribe(p, wavOf(f, groups[i][0], groups[i][1]), 120000)
            } catch (e: AiException) {
                return when {
                    e.code == 0 || e.code == 429 || e.code >= 500 -> "network"
                    e.code == 401 || e.code == 403 -> "key"
                    else -> "fail"
                }
            } catch (_: Throwable) { return "fail" }
            emit(id, "part", JSONObject().put("i", i).put("t", text).toString())
            emitted++
            i++
        }
        return "done"
    }

    private fun wavOf(f: File, from: Long, to: Long): ByteArray {
        val n = (to - from).toInt()
        val h = ByteBuffer.allocate(HDR).order(ByteOrder.LITTLE_ENDIAN)
        h.put("RIFF".toByteArray()); h.putInt(36 + n); h.put("WAVE".toByteArray())
        h.put("fmt ".toByteArray()); h.putInt(16); h.putShort(1); h.putShort(1); h.putInt(RATE); h.putInt(RATE * 2); h.putShort(2); h.putShort(16)
        h.put("data".toByteArray()); h.putInt(n)
        val out = ByteArray(HDR + n)
        System.arraycopy(h.array(), 0, out, 0, HDR)
        RandomAccessFile(f, "r").use { r -> r.seek(HDR + from); r.readFully(out, HDR, n) }
        return out
    }

    /** Google's recogniser, one spoken piece at a time (Android 13+). */
    private fun workGoogle(id: String, f: File, from: Int, lang: String): String {
        val segs = plan(f)
        var i = from
        while (i < segs.size) {
            var res = Res()
            var tries = 0
            while (true) {
                res = recognize(f, segs[i][0], segs[i][1], lang)
                if ((res.err == "busy" || res.err == "fail") && tries < 2) { tries++; Thread.sleep(1500); continue }
                break
            }
            if (res.err.isNotEmpty()) return res.err
            emit(id, "part", JSONObject().put("i", i).put("t", res.text).toString())
            emitted++
            i++
        }
        return "done"
    }

    /** Finds the spoken parts of a clip: pieces separated by pauses of 0.8 s or more, at most 25 s each. Returns byte ranges. */
    private fun plan(f: File): List<LongArray> {
        val total = f.length() - HDR
        if (total < FRAME) return emptyList()
        val n = (total / FRAME).toInt()
        val rms = FloatArray(n)
        RandomAccessFile(f, "r").use { r ->
            r.seek(HDR.toLong())
            val buf = ByteArray(FRAME)
            for (i in 0 until n) {
                r.readFully(buf)
                val sb = ByteBuffer.wrap(buf).order(ByteOrder.LITTLE_ENDIAN).asShortBuffer()
                var sum = 0.0
                for (k in 0 until FRAME / 2) { val s = sb.get(k).toDouble(); sum += s * s }
                rms[i] = sqrt(sum / (FRAME / 2)).toFloat()
            }
        }
        val p90 = rms.sortedArray()[(n * 0.9).toInt().coerceAtMost(n - 1)]
        val thr = maxOf(250f, p90 * 0.12f)
        val out = ArrayList<LongArray>()
        var start = -1; var lastSpeech = -1; var speechFrames = 0
        for (i in 0 until n) {
            val loud = rms[i] > thr
            if (loud) { if (start < 0) { start = i; speechFrames = 0 }; lastSpeech = i; speechFrames++ }
            val gapEnd = start >= 0 && !loud && i - lastSpeech >= 8
            val tooLong = start >= 0 && i - start >= 250
            if (gapEnd || tooLong || (i == n - 1 && start >= 0)) {
                if (speechFrames >= 4) {
                    val s = maxOf(0, start - 3)
                    val e = minOf(n, (if (gapEnd) lastSpeech else i) + 4)
                    out.add(longArrayOf(s.toLong() * FRAME, e.toLong() * FRAME))
                }
                start = -1; speechFrames = 0
            }
        }
        return out
    }

    private class Res(var text: String = "", var err: String = "")

    private fun googleService(): ComponentName? = try {
        val q = Intent(android.speech.RecognitionService.SERVICE_INTERFACE).setPackage("com.google.android.googlequicksearchbox")
        a.packageManager.queryIntentServices(q, 0).firstOrNull()?.serviceInfo?.let { ComponentName(it.packageName, it.name) }
    } catch (_: Throwable) { null }

    /** Feeds one piece of the clip to the recogniser as its audio and waits for the text. */
    private fun recognize(f: File, from: Long, to: Long, lang: String): Res {
        val res = Res()
        val latch = CountDownLatch(1)
        var rec: SpeechRecognizer? = null
        val pipe = ParcelFileDescriptor.createPipe()
        a.runOnUiThread {
            try {
                val svc = googleService()
                val r = if (svc != null) SpeechRecognizer.createSpeechRecognizer(a, svc) else SpeechRecognizer.createSpeechRecognizer(a)
                rec = r
                r.setRecognitionListener(object : RecognitionListener {
                    override fun onReadyForSpeech(p: Bundle?) {}
                    override fun onBeginningOfSpeech() {}
                    override fun onRmsChanged(v: Float) {}
                    override fun onBufferReceived(b: ByteArray?) {}
                    override fun onEndOfSpeech() {}
                    override fun onEvent(t: Int, p: Bundle?) {}
                    override fun onPartialResults(p: Bundle?) {}
                    override fun onResults(p: Bundle?) {
                        res.text = p?.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION)?.firstOrNull() ?: ""
                        latch.countDown()
                    }
                    override fun onError(e: Int) {
                        res.err = when (e) {
                            SpeechRecognizer.ERROR_NO_MATCH, SpeechRecognizer.ERROR_SPEECH_TIMEOUT -> ""
                            SpeechRecognizer.ERROR_NETWORK, SpeechRecognizer.ERROR_NETWORK_TIMEOUT, SpeechRecognizer.ERROR_SERVER -> "network"
                            SpeechRecognizer.ERROR_RECOGNIZER_BUSY -> "busy"
                            12, 13 -> "lang"
                            SpeechRecognizer.ERROR_INSUFFICIENT_PERMISSIONS -> "perm"
                            else -> "fail"
                        }
                        latch.countDown()
                    }
                })
                val i = Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH)
                i.putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM)
                i.putExtra(RecognizerIntent.EXTRA_PARTIAL_RESULTS, false)
                i.putExtra(RecognizerIntent.EXTRA_PREFER_OFFLINE, false)
                i.putExtra(RecognizerIntent.EXTRA_MAX_RESULTS, 1)
                i.putExtra(RecognizerIntent.EXTRA_CALLING_PACKAGE, a.packageName)
                if (lang.isNotEmpty()) i.putExtra(RecognizerIntent.EXTRA_LANGUAGE, lang)
                i.putExtra(RecognizerIntent.EXTRA_ENABLE_FORMATTING, RecognizerIntent.FORMATTING_OPTIMIZE_QUALITY)
                i.putExtra(RecognizerIntent.EXTRA_AUDIO_SOURCE, pipe[0])
                i.putExtra(RecognizerIntent.EXTRA_AUDIO_SOURCE_CHANNEL_COUNT, 1)
                i.putExtra(RecognizerIntent.EXTRA_AUDIO_SOURCE_ENCODING, AudioFormat.ENCODING_PCM_16BIT)
                i.putExtra(RecognizerIntent.EXTRA_AUDIO_SOURCE_SAMPLING_RATE, RATE)
                r.startListening(i)
            } catch (_: Throwable) { res.err = "fail"; latch.countDown() }
        }
        Thread {
            try {
                ParcelFileDescriptor.AutoCloseOutputStream(pipe[1]).use { out ->
                    RandomAccessFile(f, "r").use { r ->
                        r.seek(HDR + from)
                        var left = to - from
                        val buf = ByteArray(FRAME)
                        while (left > 0) {
                            val n = r.read(buf, 0, minOf(buf.size.toLong(), left).toInt())
                            if (n <= 0) break
                            out.write(buf, 0, n)
                            left -= n
                        }
                    }
                    out.write(ByteArray(FRAME * 4))   // 400 ms of silence so the recogniser sees the end of speech
                }
            } catch (_: Throwable) {}
        }.start()
        if (!latch.await(45, TimeUnit.SECONDS)) res.err = "fail"
        a.runOnUiThread {
            try { rec?.cancel() } catch (_: Throwable) {}
            try { rec?.destroy() } catch (_: Throwable) {}
        }
        try { pipe[0].close() } catch (_: Throwable) {}
        return res
    }
}
