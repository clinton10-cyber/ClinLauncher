package tech.clinton.launcher

import android.content.Context
import android.content.Intent
import android.os.Build
import android.os.Bundle
import android.speech.RecognitionListener
import android.speech.RecognizerIntent
import android.speech.SpeechRecognizer
import org.json.JSONObject

/**
 * Speech-to-text for voice commands and voice notes.
 * On Android 13+ the on-device recogniser is used when it is installed (fully offline).
 * Otherwise the system recogniser is asked to prefer its downloaded offline language pack.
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
    private var stage = 0        // 0 = on-device offline, 1 = system recogniser preferring offline, 2 = system recogniser, online allowed

    private fun onDeviceOk(): Boolean =
        Build.VERSION.SDK_INT >= 33 && try { SpeechRecognizer.isOnDeviceRecognitionAvailable(a) } catch (_: Throwable) { false }

    fun info(): String {
        val ok = try { SpeechRecognizer.isRecognitionAvailable(a) } catch (_: Throwable) { false }
        val bundled = OfflineSpeech.bundled(a)
        if (bundled) offlineEngine.warm()
        return JSONObject().put("ok", ok || onDeviceOk() || bundled).put("offline", onDeviceOk() || bundled).put("builtin", bundled).toString()
    }

    private fun emit(type: String, text: String) {
        a.js("try{window.NVoice&&NVoice._ev(" + JSONObject.quote(type) + "," + JSONObject.quote(text) + ")}catch(e){}")
    }

    fun start(language: String, cont: Boolean) {
        a.runOnUiThread {
            try {
                teardown()
                active = true; continuous = cont; lang = language; gotAny = false; heard = false
                if (a.checkSelfPermission(android.Manifest.permission.RECORD_AUDIO) != android.content.pm.PackageManager.PERMISSION_GRANTED) { active = false; emit("error", "perm"); return@runOnUiThread }
                if (OfflineSpeech.bundled(a) && OfflineSpeech.supports(lang)) { startBuiltin(); return@runOnUiThread }
                stage = if (onDeviceOk()) 0 else 1
                create()
                listen()
                emit("start", if (stage == 0) "offline" else "system")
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
        offlineEngine.start(continuous, object : OfflineSpeech.Callback {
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
                stage = if (onDeviceOk()) 0 else 1
                try { create(); listen(); emit("start", "system") } catch (_: Throwable) { emit("error", "unavailable"); finish() }
            }
        })
    }

    private fun create() {
        teardown()
        onDevice = stage == 0
        val r = if (onDevice) SpeechRecognizer.createOnDeviceSpeechRecognizer(a) else SpeechRecognizer.createSpeechRecognizer(a)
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

    private fun listen() {
        val i = Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH)
        i.putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM)
        i.putExtra(RecognizerIntent.EXTRA_PARTIAL_RESULTS, true)
        i.putExtra(RecognizerIntent.EXTRA_PREFER_OFFLINE, stage < 2)
        i.putExtra(RecognizerIntent.EXTRA_MAX_RESULTS, 1)
        i.putExtra(RecognizerIntent.EXTRA_CALLING_PACKAGE, a.packageName)
        if (lang.isNotEmpty()) i.putExtra(RecognizerIntent.EXTRA_LANGUAGE, lang)
        if (Build.VERSION.SDK_INT >= 33) i.putExtra(RecognizerIntent.EXTRA_ENABLE_FORMATTING, RecognizerIntent.FORMATTING_OPTIMIZE_QUALITY)
        i.putExtra(RecognizerIntent.EXTRA_SPEECH_INPUT_COMPLETE_SILENCE_LENGTH_MILLIS, 1800L)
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
            if (wasActive) a.web.postDelayed({ if (!active) { teardown(); emit("end", "") } }, 700)
        }
    }

    private fun teardown() {
        if (builtin) { builtin = false; try { offlineEngine.release() } catch (_: Throwable) {} }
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
        override fun onEndOfSpeech() {}
        override fun onEvent(t: Int, p: Bundle?) {}
        override fun onPartialResults(p: Bundle?) {
            val t = p?.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION)?.firstOrNull() ?: return
            if (t.isNotBlank()) emit("partial", t)
        }
        override fun onResults(p: Bundle?) {
            val t = p?.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION)?.firstOrNull() ?: ""
            if (t.isNotBlank()) emit("final", t)
            again()
        }
        override fun onError(e: Int) {
            when (e) {
                SpeechRecognizer.ERROR_NO_MATCH, SpeechRecognizer.ERROR_SPEECH_TIMEOUT -> {
                    if (continuous && active) again() else { emit("error", "nospeech"); finish() }
                }
                SpeechRecognizer.ERROR_RECOGNIZER_BUSY -> { if (continuous && active) again() else { emit("error", "busy"); finish() } }
                12, 13 -> { if (!fallback()) { emit("error", "nolang"); finish() } }   // language not supported / unavailable offline
                SpeechRecognizer.ERROR_INSUFFICIENT_PERMISSIONS -> { emit("error", "perm"); finish() }
                SpeechRecognizer.ERROR_NETWORK, SpeechRecognizer.ERROR_NETWORK_TIMEOUT, SpeechRecognizer.ERROR_SERVER -> { if (!fallback()) { emit("error", "offline"); finish() } }
                else -> { if (!fallback()) { emit("error", "fail"); finish() } }
            }
        }
    }
}
