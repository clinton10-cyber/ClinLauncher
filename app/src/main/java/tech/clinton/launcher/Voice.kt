package tech.clinton.launcher

import android.content.Context
import android.content.Intent
import android.media.AudioFormat
import android.os.Build
import android.os.Bundle
import android.os.ParcelFileDescriptor
import android.speech.RecognitionListener
import android.speech.RecognizerIntent
import android.speech.SpeechRecognizer
import org.json.JSONObject
import java.io.OutputStream
import java.nio.ByteBuffer
import java.nio.ByteOrder

/**
 * Speech-to-text for voice commands and voice notes.
 *
 * NOTE: Google's online speech recognition is the default (Profile -> Voice -> Speech recognition).
 * It is the most accurate. The bundled offline engine (Vosk) is used when the person picks Offline,
 * and automatically when Google fails because there is no internet.
 *
 * Hearing range (Profile -> Voice -> Hearing range, 1 Near .. 5 Max): the launcher records the mic
 * itself and boosts quiet / distant voices (see HearingMic). Vosk gets the boosted audio directly.
 * Google gets it through RecognizerIntent.EXTRA_AUDIO_SOURCE (Android 13+). If the Google service
 * ignores that extra, one retry runs without it and the launcher remembers not to use it again.
 *
 * Results are pushed to the web UI through window.NVoice._ev(type, text).
 */
class Voice(private val a: MainActivity) {
    private var sr: SpeechRecognizer? = null
    private var active = false
    private var continuous = false
    private var lang = ""
    private var gotAny = false
    private var onDevice = false
    private val offlineEngine by lazy { OfflineSpeech(a) }
    private var builtin = false   // true while the bundled offline engine (Vosk) is listening
    private var heard = false
    private var stage = 0        // 0 = on-device offline, 1 = system recogniser preferring offline, 2 = system recogniser (Google), online allowed

    // Hearing range plumbing for the Google recogniser (Android 13+)
    private class Pump(val mic: HearingMic, val out: OutputStream) { @Volatile var stop = false }
    private var pump: Pump? = null
    private var pipeRead: ParcelFileDescriptor? = null
    private var usePipe = false
    private var pipeTried = false
    private var wasLoud = false
    private var offlineTried = false

    private val prefs get() = a.getSharedPreferences("clin", android.content.Context.MODE_PRIVATE)
    /** "google" (online, default) or "offline". */
    private fun engine(): String = if (prefs.getString("p_vstt", "") == "offline") "offline" else "google"
    /** Hearing range 1..5, default 3 (Far). */
    private fun range(): Int = (prefs.getString("p_vrange", "") ?: "").toIntOrNull()?.coerceIn(1, 5) ?: 3

    private fun onDeviceOk(): Boolean =
        Build.VERSION.SDK_INT >= 33 && try { SpeechRecognizer.isOnDeviceRecognitionAvailable(a) } catch (_: Throwable) { false }

    fun info(): String {
        val ok = try { SpeechRecognizer.isRecognitionAvailable(a) } catch (_: Throwable) { false }
        val bundled = OfflineSpeech.bundled(a)
        if (bundled) offlineEngine.warm()
        return JSONObject().put("ok", ok || onDeviceOk() || bundled).put("offline", onDeviceOk() || bundled).put("builtin", bundled)
            .put("engine", engine()).put("range", range()).toString()
    }

    private fun emit(type: String, text: String) {
        a.js("try{window.NVoice&&NVoice._ev(" + JSONObject.quote(type) + "," + JSONObject.quote(text) + ")}catch(e){}")
    }

    fun start(language: String, cont: Boolean) {
        a.runOnUiThread {
            try {
                teardown()
                active = true; continuous = cont; lang = language; gotAny = false; heard = false
                pipeTried = false; offlineTried = false; wasLoud = false
                if (a.checkSelfPermission(android.Manifest.permission.RECORD_AUDIO) != android.content.pm.PackageManager.PERMISSION_GRANTED) { active = false; emit("error", "perm"); return@runOnUiThread }
                val google = engine() == "google"
                if (!google && OfflineSpeech.bundled(a) && OfflineSpeech.supports(lang)) { startBuiltin(); return@runOnUiThread }
                stage = if (google) 2 else if (onDeviceOk()) 0 else 1
                create()
                listen()
                emit("start", if (google) "online" else if (stage == 0) "offline" else "system")
            } catch (t: Throwable) {
                active = false
                emit("error", "unavailable")
            }
        }
    }

    /** Built-in engine: a Vosk model shipped inside the APK. No network and no Google speech service needed. */
    private fun startBuiltin() {
        builtin = true
        emit("start", "offline")
        offlineEngine.start(continuous, range(), object : OfflineSpeech.Callback {
            override fun ready() { emit("ready", "") }
            override fun partial(t: String) { if (builtin) { heard = true; emit("partial", t) } }
            override fun result(t: String) {
                if (!builtin) return
                heard = true
                emit("final", t)
                if (!continuous && active) stop()
            }
            override fun end() {
                if (!builtin) return
                if (!heard && !continuous) emit("error", "nospeech")
                finish()
            }
            override fun error(m: String) {
                if (!builtin) return
                builtin = false
                offlineEngine.release()
                if (!active) { emit("end", ""); return }
                // the bundled model failed to load: quietly fall back to the system recogniser
                stage = if (engine() == "google") 2 else if (onDeviceOk()) 0 else 1
                try { create(); listen(); emit("start", "system") } catch (_: Throwable) { emit("error", "unavailable"); finish() }
            }
        })
    }

    /** Google's own recognition service, so "online" really means Google even if another vendor's recogniser is the phone default. */
    private fun googleService(): android.content.ComponentName? = try {
        val q = Intent(android.speech.RecognitionService.SERVICE_INTERFACE).setPackage("com.google.android.googlequicksearchbox")
        a.packageManager.queryIntentServices(q, 0).firstOrNull()?.serviceInfo?.let { android.content.ComponentName(it.packageName, it.name) }
    } catch (_: Throwable) { null }

    private fun create() {
        teardown()
        onDevice = stage == 0
        val google = if (stage >= 2) googleService() else null
        val r = when {
            onDevice -> SpeechRecognizer.createOnDeviceSpeechRecognizer(a)
            google != null -> SpeechRecognizer.createSpeechRecognizer(a, google)
            else -> SpeechRecognizer.createSpeechRecognizer(a)
        }
        r.setRecognitionListener(listener)
        sr = r
    }

    /** The offline pack is missing or the engine failed: quietly try the next recogniser instead of throwing the user into Settings. */
    private fun fallback(): Boolean {
        if (stage >= 2 || !active) return false
        stage++
        return try {
            create()
            a.web.postDelayed({ if (active) { try { listen() } catch (_: Throwable) { emit("error", "fail"); finish() } } }, 150)
            emit("start", "system")
            true
        } catch (_: Throwable) { false }
    }

    /**
     * Hearing range for Google: record the mic ourselves, boost it and hand it over as the audio
     * source. Only on Android 13+, only for the online recogniser, and not when it already failed once.
     */
    private fun attachBoost(i: Intent) {
        usePipe = false
        if (Build.VERSION.SDK_INT < 33 || stage < 2 || pipeTried) return
        if (HearingMic.gainFor(range()) <= 1f || prefs.getString("p_vpipe", "") == "bad") return
        var m: HearingMic? = null
        try {
            m = HearingMic(range())
            if (!m.open()) { m.release(); return }
            val p = ParcelFileDescriptor.createPipe()
            i.putExtra(RecognizerIntent.EXTRA_AUDIO_SOURCE, p[0])
            i.putExtra(RecognizerIntent.EXTRA_AUDIO_SOURCE_CHANNEL_COUNT, 1)
            i.putExtra(RecognizerIntent.EXTRA_AUDIO_SOURCE_ENCODING, AudioFormat.ENCODING_PCM_16BIT)
            i.putExtra(RecognizerIntent.EXTRA_AUDIO_SOURCE_SAMPLING_RATE, HearingMic.RATE)
            pipeRead = p[0]
            val pm = Pump(m, ParcelFileDescriptor.AutoCloseOutputStream(p[1]))
            pump = pm
            usePipe = true
            Thread {
                val buf = ShortArray(1600)
                val bytes = ByteArray(buf.size * 2)
                try {
                    while (!pm.stop) {
                        val n = pm.mic.read(buf)
                        if (n < 0) break
                        if (n == 0) continue
                        ByteBuffer.wrap(bytes).order(ByteOrder.LITTLE_ENDIAN).asShortBuffer().put(buf, 0, n)
                        pm.out.write(bytes, 0, n * 2)
                    }
                } catch (_: Throwable) {
                } finally {
                    try { pm.out.close() } catch (_: Throwable) {}
                    pm.mic.release()
                }
            }.start()
        } catch (_: Throwable) {
            try { m?.release() } catch (_: Throwable) {}
            stopPipe()
            usePipe = false
        }
    }

    /** Ends the boosted audio feed: closing it also tells the recogniser that the audio is over. */
    private fun stopPipe() {
        val pm = pump
        if (pm != null) {
            wasLoud = pm.mic.loud
            pm.stop = true
            pm.mic.halt()   // the microphone indicator goes off immediately
        }
        pump = null
        try { pipeRead?.close() } catch (_: Throwable) {}
        pipeRead = null
    }

    /** Google heard nothing although the mic caught speech: it probably ignored our audio. Retry once the normal way. */
    private fun retryWithoutPipe(): Boolean {
        val had = usePipe
        stopPipe()
        if (!had || pipeTried || !active || !wasLoud) return false
        pipeTried = true
        a.web.postDelayed({ if (active) { try { listen() } catch (_: Throwable) { emit("error", "fail"); finish() } } }, 150)
        return true
    }

    /** Google failed (usually no internet): switch to the bundled offline engine for this session. */
    private fun toOffline(): Boolean {
        if (!active || engine() != "google" || offlineTried) return false
        if (!OfflineSpeech.bundled(a) || !OfflineSpeech.supports(lang)) return false
        offlineTried = true
        teardown()
        startBuiltin()
        return true
    }

    private fun listen() {
        stopPipe()
        val i = Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH)
        i.putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM)
        i.putExtra(RecognizerIntent.EXTRA_PARTIAL_RESULTS, true)
        i.putExtra(RecognizerIntent.EXTRA_PREFER_OFFLINE, stage < 2)
        i.putExtra(RecognizerIntent.EXTRA_MAX_RESULTS, 1)
        i.putExtra(RecognizerIntent.EXTRA_CALLING_PACKAGE, a.packageName)
        if (lang.isNotEmpty()) i.putExtra(RecognizerIntent.EXTRA_LANGUAGE, lang)
        if (Build.VERSION.SDK_INT >= 33) i.putExtra(RecognizerIntent.EXTRA_ENABLE_FORMATTING, RecognizerIntent.FORMATTING_OPTIMIZE_QUALITY)
        i.putExtra(RecognizerIntent.EXTRA_SPEECH_INPUT_COMPLETE_SILENCE_LENGTH_MILLIS, 1800L)
        attachBoost(i)
        sr?.startListening(i)
    }

    fun stop() {
        a.runOnUiThread {
            if (builtin) {
                active = false
                offlineEngine.stop()
                a.web.postDelayed({ if (builtin) finish() }, 1500)   // in case the final result never arrives
                return@runOnUiThread
            }
            val wasActive = active
            active = false
            try { sr?.stopListening() } catch (_: Throwable) {}
            stopPipe()
            if (wasActive) a.web.postDelayed({ if (!active) { teardown(); emit("end", "") } }, 700)
        }
    }

    private fun teardown() {
        if (builtin) { builtin = false; try { offlineEngine.release() } catch (_: Throwable) {} }
        stopPipe()
        try { sr?.cancel() } catch (_: Throwable) {}
        try { sr?.destroy() } catch (_: Throwable) {}
        sr = null
    }

    fun openSettings() {
        a.runOnUiThread {
            try {
                val i = Intent(android.provider.Settings.ACTION_VOICE_INPUT_SETTINGS)
                i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                a.startActivity(i)
            } catch (_: Throwable) {}
        }
    }

    private fun again() {
        if (active && continuous) {
            a.web.postDelayed({ if (active) { try { listen() } catch (_: Throwable) { finish() } } }, 120)
        } else finish()
    }

    private fun finish() {
        active = false
        teardown()
        emit("end", "")
    }

    private val listener = object : RecognitionListener {
        override fun onReadyForSpeech(p: Bundle?) { emit("ready", "") }
        override fun onBeginningOfSpeech() { gotAny = true }
        override fun onRmsChanged(v: Float) {}
        override fun onBufferReceived(b: ByteArray?) {}
        override fun onEndOfSpeech() { stopPipe() }
        override fun onEvent(t: Int, p: Bundle?) {}
        override fun onPartialResults(p: Bundle?) {
            val t = p?.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION)?.firstOrNull() ?: return
            if (t.isNotBlank()) emit("partial", t)
        }
        override fun onResults(p: Bundle?) {
            val t = p?.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION)?.firstOrNull() ?: ""
            if (t.isNotBlank()) {
                emit("final", t)
                // it only worked once we stopped feeding it our audio: remember not to use that route again
                if (pipeTried) prefs.edit().putString("p_vpipe", "bad").apply()
            }
            again()
        }
        override fun onError(e: Int) {
            when (e) {
                SpeechRecognizer.ERROR_NO_MATCH, SpeechRecognizer.ERROR_SPEECH_TIMEOUT -> {
                    if (retryWithoutPipe()) return
                    if (continuous && active) again() else { emit("error", "nospeech"); finish() }
                }
                SpeechRecognizer.ERROR_RECOGNIZER_BUSY -> { if (continuous && active) again() else { emit("error", "busy"); finish() } }
                12, 13 -> { if (!fallback()) { emit("error", "nolang"); finish() } }   // language not supported / unavailable offline
                SpeechRecognizer.ERROR_INSUFFICIENT_PERMISSIONS -> { emit("error", "perm"); finish() }
                SpeechRecognizer.ERROR_NETWORK, SpeechRecognizer.ERROR_NETWORK_TIMEOUT, SpeechRecognizer.ERROR_SERVER -> { if (!fallback() && !toOffline()) { emit("error", "offline"); finish() } }
                else -> { if (!fallback() && !toOffline()) { emit("error", "fail"); finish() } }
            }
        }
    }
}
