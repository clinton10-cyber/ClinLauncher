package tech.clinton.launcher

import android.content.Context
import android.os.Handler
import android.os.Looper
import org.json.JSONObject
import org.vosk.Model
import org.vosk.Recognizer
import org.vosk.android.SpeechService
import java.io.File
import java.io.FileOutputStream
import java.io.IOException
import org.vosk.android.RecognitionListener as VoskListener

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
    private var rec: Recognizer? = null
    private var svc: SpeechService? = null
    @Volatile private var starting = false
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

    fun start(cont: Boolean, cb: Callback) {
        if (starting || svc != null) return
        starting = true
        main.removeCallbacks(idleClose)
        Thread {
            try {
                val m = model ?: Model(ensureModel().absolutePath).also { model = it }
                val r = Recognizer(m, RATE)
                val s = SpeechService(r, RATE)
                main.post {
                    rec = r
                    svc = s
                    starting = false
                    cb.ready()
                    val l = object : VoskListener {
                        override fun onPartialResult(hypothesis: String?) { pick(hypothesis, "partial")?.let { cb.partial(it) } }
                        override fun onResult(hypothesis: String?) { pick(hypothesis, "text")?.let { cb.result(it) } }
                        override fun onFinalResult(hypothesis: String?) {
                            pick(hypothesis, "text")?.let { cb.result(it) }
                            cb.end()
                        }
                        override fun onError(exception: Exception?) { cb.error(exception?.message ?: "fail") }
                        override fun onTimeout() { cb.end() }
                    }
                    // one-shot commands stop after 8 s of listening; dictation runs until stop()
                    if (cont) s.startListening(l) else s.startListening(l, 8000)
                }
            } catch (e: Throwable) {
                starting = false
                main.post { cb.error(e.message ?: "model") }
            }
        }.start()
    }

    /** Ask for the last words; onFinalResult follows. */
    fun stop() {
        try { svc?.stop() } catch (_: Throwable) {}
    }

    fun release() {
        try { svc?.cancel() } catch (_: Throwable) {}
        try { svc?.shutdown() } catch (_: Throwable) {}
        try { rec?.close() } catch (_: Throwable) {}
        svc = null
        rec = null
        starting = false
        // free the model's memory a little after the last use
        main.removeCallbacks(idleClose)
        main.postDelayed(idleClose, 45_000L)
    }

    private fun closeModel() {
        if (svc != null || starting) return
        try { model?.close() } catch (_: Throwable) {}
        model = null
    }
}
