package tech.clinton.launcher

import android.content.Context
import android.os.Handler
import android.os.Looper
import org.json.JSONObject
import org.vosk.Model
import org.vosk.Recognizer
import java.io.File
import java.io.FileOutputStream
import java.io.IOException

/**
 * Built-in offline speech recognition (Vosk). The English model is put into assets/vosk-model by the
 * build workflow, so recognition works with no network and no Google speech service.
 * On first use the model is unpacked once into the app's private storage.
 */
class OfflineSpeech(private val ctx: Context) {

    interface Callback {
        fun ready()
        fun partial(t: String)
        fun result(t: String)
        fun end()
        fun error(m: String)
    }

    companion object {
        private const val ASSET = "vosk-model"
        private const val RATE = 16000.0f

        fun bundled(ctx: Context): Boolean =
            try { (ctx.assets.list(ASSET)?.size ?: 0) > 0 } catch (_: Exception) { false }

        /** The bundled model is English. Other languages use the system recogniser. */
        fun supports(lang: String): Boolean = lang.isEmpty() || lang.lowercase().startsWith("en")
    }

    private val main = Handler(Looper.getMainLooper())
    private val dir: File get() = File(ctx.filesDir, "vosk-model")
    @Volatile private var model: Model? = null
    private val idleClose = Runnable { closeModel() }

    @Synchronized
    private fun ensureModel(): File {
        val ok = File(dir, ".ready")
        if (ok.exists()) return dir
        dir.deleteRecursively()
        copyAssets(ASSET, dir)
        ok.writeText("1")
        return dir
    }

    private fun copyAssets(path: String, dest: File) {
        val kids = ctx.assets.list(path) ?: emptyArray()
        if (kids.isNotEmpty()) {
            dest.mkdirs()
            for (n in kids) copyAssets("$path/$n", File(dest, n))
            return
        }
        val ins = try { ctx.assets.open(path) } catch (_: IOException) { dest.mkdirs(); return }
        ins.use { i -> FileOutputStream(dest).use { o -> i.copyTo(o) } }
    }

    /** Unpack the model in the background so the first dictation starts quickly. */
    fun warm() {
        if (File(dir, ".ready").exists() || !bundled(ctx)) return
        Thread { try { ensureModel() } catch (_: Throwable) {} }.start()
    }

    private fun pick(h: String?, key: String): String? {
        if (h == null) return null
        return try { JSONObject(h).optString(key).trim().ifEmpty { null } } catch (_: Exception) { null }
    }

    /** One listening run. [stop] asks for the last words, [cancel] drops everything quietly. */
    private class Session {
        @Volatile var stop = false
        @Volatile var cancel = false
    }

    @Volatile private var session: Session? = null
    private var worker: Thread? = null

    /**
     * Listens through [HearingMic] (so the hearing range boost applies) and feeds the audio to Vosk.
     * [level] is the hearing range, 1 (near) to 5 (max).
     */
    fun start(cont: Boolean, level: Int, cb: Callback) {
        if (session != null) return
        val s = Session()
        session = s
        main.removeCallbacks(idleClose)
        val prev = worker
        val t = Thread {
            var mic: HearingMic? = null
            var r: Recognizer? = null
            try {
                try { prev?.join(2000) } catch (_: InterruptedException) {}
                val m = model ?: Model(ensureModel().absolutePath).also { model = it }
                if (s.cancel) return@Thread
                r = Recognizer(m, RATE)
                val hm = HearingMic(level)
                mic = hm
                if (!hm.open()) { if (!s.cancel) main.post { cb.error("mic") }; return@Thread }
                if (!s.cancel) main.post { cb.ready() }
                val buf = ShortArray(1600) // 100 ms
                val deadline = if (cont) Long.MAX_VALUE else android.os.SystemClock.elapsedRealtime() + 8000
                var lastPartial = ""
                while (!s.stop && !s.cancel) {
                    if (android.os.SystemClock.elapsedRealtime() > deadline) break
                    val n = hm.read(buf)
                    if (n < 0) break
                    if (n == 0) continue
                    if (r.acceptWaveForm(buf, n)) {
                        pick(r.result, "text")?.let { t2 -> if (!s.cancel) main.post { cb.result(t2) } }
                        lastPartial = ""
                    } else {
                        val p = pick(r.partialResult, "partial")
                        if (p != null && p != lastPartial) { lastPartial = p; if (!s.cancel) main.post { cb.partial(p) } }
                    }
                }
                if (!s.cancel) {
                    pick(r.finalResult, "text")?.let { t2 -> main.post { cb.result(t2) } }
                    main.post { cb.end() }
                }
            } catch (e: Throwable) {
                if (!s.cancel) main.post { cb.error(e.message ?: "model") }
            } finally {
                try { mic?.release() } catch (_: Throwable) {}
                try { r?.close() } catch (_: Throwable) {}
                main.post { if (session === s) session = null }
            }
        }
        worker = t
        t.start()
    }

    /** Ask for the last words; the final result follows. */
    fun stop() {
        session?.stop = true
    }

    fun release() {
        session?.let { it.cancel = true; it.stop = true }
        session = null
        // free the model's memory a little after the last use
        main.removeCallbacks(idleClose)
        main.postDelayed(idleClose, 45_000L)
    }

    private fun closeModel() {
        if (session != null) return
        try { model?.close() } catch (_: Throwable) {}
        model = null
    }
}
