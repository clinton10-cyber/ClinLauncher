package tech.clinton.launcher

import android.annotation.SuppressLint
import android.media.AudioFormat
import android.media.AudioRecord
import android.media.MediaRecorder
import android.media.audiofx.AutomaticGainControl
import kotlin.math.max
import kotlin.math.sqrt
import kotlin.math.tanh

/**
 * Microphone capture with a "hearing range" boost, so quiet or distant voices reach the speech
 * engine louder. Android's speech recogniser has no gain control of its own, so the launcher
 * records the audio itself and raises it before handing it over (Google through
 * RecognizerIntent.EXTRA_AUDIO_SOURCE on Android 13+, and voice clips in Notes).
 *
 * The boost is a soft curve (tanh), not a plain multiply: quiet sound is raised almost linearly
 * and loud sound is squeezed smoothly, so a raised voice near the phone does not clip.
 * A bigger range also raises room noise by the same amount. It cannot add detail the
 * microphone never picked up, so very distant speech stays limited by the phone's hardware.
 */
class HearingMic(level: Int) {
    companion object {
        const val RATE = 16000
        val LABELS = arrayOf("Near", "Room", "Far", "Very far", "Max")

        /** Linear gain for each hearing range, 1 (near, untouched) to 5 (max). */
        fun gainFor(level: Int): Float = when (level.coerceIn(1, 5)) {
            1 -> 1f
            2 -> 2.5f
            3 -> 5f
            4 -> 9f
            else -> 16f
        }
    }

    private val gain = gainFor(level)
    private val agcWanted = level >= 2
    private var rec: AudioRecord? = null
    private var agc: AutomaticGainControl? = null
    @Volatile private var closed = false

    /** True once the boosted audio looked like speech (used to tell "heard nothing" from "recogniser ignored the audio"). */
    @Volatile var loud = false
        private set

    @SuppressLint("MissingPermission")
    fun open(): Boolean {
        val min = AudioRecord.getMinBufferSize(RATE, AudioFormat.CHANNEL_IN_MONO, AudioFormat.ENCODING_PCM_16BIT)
        if (min <= 0) return false
        return try {
            val r = AudioRecord(
                MediaRecorder.AudioSource.VOICE_RECOGNITION, RATE,
                AudioFormat.CHANNEL_IN_MONO, AudioFormat.ENCODING_PCM_16BIT,
                max(min * 2, RATE), // bytes, about half a second
            )
            if (r.state != AudioRecord.STATE_INITIALIZED) { r.release(); return false }
            if (agcWanted) {
                try {
                    if (AutomaticGainControl.isAvailable()) agc = AutomaticGainControl.create(r.audioSessionId)?.also { it.setEnabled(true) }
                } catch (_: Throwable) {}
            }
            r.startRecording()
            if (r.recordingState != AudioRecord.RECORDSTATE_RECORDING) { r.release(); return false }
            rec = r
            true
        } catch (_: Throwable) { false }
    }

    /** Blocking read of up to buf.size samples, already boosted. Returns the sample count, or -1 when closed or failed. */
    fun read(buf: ShortArray): Int {
        val r = rec ?: return -1
        if (closed) return -1
        val n = try { r.read(buf, 0, buf.size) } catch (_: Throwable) { -1 }
        if (n <= 0 || closed) return if (closed) -1 else n
        var sum = 0.0
        if (gain > 1.01f) {
            for (i in 0 until n) {
                val s = tanh(buf[i] / 32768f * gain)
                buf[i] = (s * 32767f).toInt().toShort()
            }
        }
        for (i in 0 until n) sum += buf[i].toDouble() * buf[i]
        if (sqrt(sum / n) > 1200.0) loud = true
        return n
    }

    /** Stops recording right away from any thread, so the microphone indicator goes off. */
    fun halt() {
        closed = true
        try { rec?.stop() } catch (_: Throwable) {}
    }

    /** Frees the recorder. Call from the thread that reads, once it has stopped reading. */
    fun release() {
        halt()
        try { agc?.release() } catch (_: Throwable) {}
        agc = null
        try { rec?.release() } catch (_: Throwable) {}
        rec = null
    }
}
