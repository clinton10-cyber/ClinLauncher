package tech.clinton.launcher

import android.content.Context
import android.net.ConnectivityManager
import android.net.NetworkCapabilities
import android.os.Bundle
import android.speech.tts.TextToSpeech
import java.util.Locale

/**
 * Text-to-speech for the AI answers. Uses Android's TextToSpeech API, so it works with any
 * system voice. If VoxSherpa TTS (Kokoro / Piper, fully offline) is installed it is preferred,
 * because it registers itself as a system TTS engine. In "auto" mode, while the phone is online,
 * Google's engine is used with a network voice if one exists; the spoken text then goes to Google.
 * "system" and "vox" never pick a network voice here.
 */
class Speaker(context: Context) {
    companion object {
        const val VOX = "com.CodeBySonu.VoxSherpa"
        private const val GOOGLE = "com.google.android.tts"
        private const val MAX_CHARS = 900
    }

    private val ctx = context.applicationContext
    private var tts: TextToSpeech? = null
    private var ready = false
    private var failed = false
    private var pending: String? = null
    private var usedEngine = ""
    private var wantEngine: String? = null   // null = system default

    private var pref = "auto"

    fun voxInstalled(): Boolean = try { ctx.packageManager.getPackageInfo(VOX, 0); true } catch (_: Throwable) { false }

    /** pref: "auto" (VoxSherpa if installed, else system), "vox", or "system". */
    fun setPref(pref: String) {
        this.pref = pref
        use(engineFor(pref))
    }

    private fun engineFor(p: String): String? = when {
        p == "system" -> null
        p == "auto" && online() && installed(GOOGLE) -> GOOGLE
        voxInstalled() -> VOX
        else -> null
    }

    private fun use(want: String?) {
        if (tts != null && want == wantEngine) return
        release()
        wantEngine = want
        failed = false
    }

    private fun installed(pkg: String): Boolean = try { ctx.packageManager.getPackageInfo(pkg, 0); true } catch (_: Throwable) { false }

    private fun online(): Boolean = try {
        val cm = ctx.getSystemService(Context.CONNECTIVITY_SERVICE) as ConnectivityManager
        cm.getNetworkCapabilities(cm.activeNetwork)?.hasCapability(NetworkCapabilities.NET_CAPABILITY_VALIDATED) == true
    } catch (_: Throwable) { false }

    /** Best network voice for the current language, if the engine offers one. */
    private fun pickOnlineVoice(t: TextToSpeech) {
        if (pref != "auto" || wantEngine != GOOGLE || !online()) return
        try {
            val lang = t.voice?.locale ?: Locale.US
            t.voices.orEmpty()
                .filter { it.isNetworkConnectionRequired && it.locale.language == lang.language }
                .maxWithOrNull(compareBy({ if (it.locale.country == lang.country) 1 else 0 }, { it.quality }))
                ?.let { t.voice = it }
        } catch (_: Throwable) {}
    }

    private fun ensure() {
        if (tts != null || failed) return
        val engine = wantEngine
        usedEngine = engine ?: "system"
        tts = try {
            TextToSpeech(ctx, { status ->
                if (status == TextToSpeech.SUCCESS) {
                    val t = tts
                    if (t != null) {
                        val r = t.setLanguage(Locale.getDefault())
                        if (r == TextToSpeech.LANG_MISSING_DATA || r == TextToSpeech.LANG_NOT_SUPPORTED) t.setLanguage(Locale.US)
                        ready = true
                        pending?.let { p -> pending = null; speak(p) }
                    }
                } else if (engine != null) {
                    // chosen engine would not start: fall back to the system default once
                    release(); wantEngine = null; ensure()
                } else {
                    failed = true
                }
            }, engine)
        } catch (_: Throwable) { failed = true; null }
    }

    fun speak(raw: String) {
        val text = clean(raw)
        if (text.isEmpty()) { stop(); return }
        use(engineFor(pref))   // re-check each time: data may have been switched on or off
        ensure()
        val t = tts
        if (t == null || !ready) { pending = text; return }
        t.stop()
        pickOnlineVoice(t)
        var first = true
        for (chunk in chunks(text)) {
            t.speak(chunk, if (first) TextToSpeech.QUEUE_FLUSH else TextToSpeech.QUEUE_ADD, Bundle(), "clin" + System.nanoTime())
            first = false
        }
    }

    fun stop() { pending = null; try { tts?.stop() } catch (_: Throwable) {} }

    fun release() {
        try { tts?.stop(); tts?.shutdown() } catch (_: Throwable) {}
        tts = null; ready = false
    }

    /** {"vox":bool,"engine":"…","ready":bool} */
    fun info(): String =
        "{\"vox\":${voxInstalled()},\"engine\":\"${when (usedEngine) { VOX -> "VoxSherpa"; GOOGLE -> "Google voice"; else -> "System voice" }}\",\"ready\":$ready}"

    private fun clean(s: String): String =
        s.replace(Regex("[*_`#~|<>]"), " ").replace("…", ".").replace(Regex("\\s+"), " ").trim().take(MAX_CHARS)

    private fun chunks(s: String): List<String> {
        val max = minOf(TextToSpeech.getMaxSpeechInputLength() - 100, 1500).coerceAtLeast(200)
        if (s.length <= max) return listOf(s)
        val out = ArrayList<String>(); var cur = StringBuilder()
        for (sentence in s.split(Regex("(?<=[.!?])\\s+"))) {
            if (cur.length + sentence.length + 1 > max && cur.isNotEmpty()) { out.add(cur.toString()); cur = StringBuilder() }
            cur.append(sentence).append(' ')
        }
        if (cur.isNotBlank()) out.add(cur.toString().trim())
        return out
    }
}
