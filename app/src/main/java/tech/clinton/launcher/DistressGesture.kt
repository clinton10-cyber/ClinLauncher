package tech.clinton.launcher

/**
 * The key-pattern rules of the distress gesture, free of Android classes so they can be unit tested.
 *   "vol4"  : Volume Down pressed 4 times within 2.4 s (held-key repeats do not count)
 *   "chord" : Volume Up and Volume Down both held for 2.5 s
 * Volume Up pressed while a cancel window is open cancels the call instead of counting.
 */
class DistressGesture(private val timer: Timer, private val listener: Listener) {
    interface Timer { fun post(ms: Long, r: Runnable): Any; fun cancel(token: Any) }
    interface Listener {
        fun arm()
        /** true if a cancel window was open (and is now cancelled) */
        fun cancelWindow(): Boolean
    }

    companion object { const val UP = 24; const val DOWN = 25; const val WINDOW_MS = 2400L; const val CHORD_MS = 2500L; const val PRESSES = 4 }

    private val presses = ArrayDeque<Long>()
    private var lastSig = ""
    private var downHeld = false
    private var upHeld = false
    private var chordTok: Any? = null

    fun onKey(code: Int, down: Boolean, repeat: Int, time: Long, mode: String) {
        if (code != UP && code != DOWN) return
        val sig = "$time:$code:$down"
        if (sig == lastSig) return               // the same physical event can arrive twice (service + window)
        lastSig = sig
        if (down && code == UP && listener.cancelWindow()) return
        if (mode == "chord") {
            if (code == DOWN) downHeld = down else upHeld = down
            if (downHeld && upHeld) {
                if (chordTok == null) {
                    chordTok = timer.post(CHORD_MS, Runnable { chordTok = null; if (downHeld && upHeld) listener.arm() })
                }
            } else { chordTok?.let { timer.cancel(it) }; chordTok = null }
        } else if (code == DOWN && down && repeat == 0) {
            presses.addLast(time)
            while (presses.isNotEmpty() && time - presses.first() > WINDOW_MS) presses.removeFirst()
            if (presses.size >= PRESSES) { presses.clear(); listener.arm() }
        }
    }
}
