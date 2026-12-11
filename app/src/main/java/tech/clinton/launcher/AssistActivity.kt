package tech.clinton.launcher

import android.app.Activity
import android.content.Intent
import android.os.Bundle

/** Remembers that the system asked for the assistant, until the UI has picked it up. */
object AssistHook {
    @Volatile private var t = 0L
    fun mark() { t = System.currentTimeMillis() }
    fun consume(): Boolean { val ok = t > 0 && System.currentTimeMillis() - t < 8000L; t = 0; return ok }
}

/**
 * Receives Android's ASSIST intent (power-button hold, corner swipe, "Hey ..." handoff) and
 * forwards it to the launcher, which opens a new voice note. Invisible: it finishes at once.
 */
class AssistActivity : Activity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        AssistHook.mark()
        try {
            startActivity(
                Intent(this, MainActivity::class.java)
                    .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_SINGLE_TOP or Intent.FLAG_ACTIVITY_REORDER_TO_FRONT)
                    .putExtra("clin_assist", true)
            )
        } catch (_: Throwable) {}
        finish()
        overridePendingTransition(0, 0)
    }
}
