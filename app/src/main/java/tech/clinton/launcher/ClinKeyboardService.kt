package tech.clinton.launcher

import android.content.Context
import android.graphics.Typeface
import android.graphics.drawable.GradientDrawable
import android.inputmethodservice.InputMethodService
import android.os.Handler
import android.os.Looper
import android.text.InputType
import android.util.TypedValue
import android.view.Gravity
import android.view.HapticFeedbackConstants
import android.view.MotionEvent
import android.view.View
import android.view.inputmethod.EditorInfo
import android.widget.LinearLayout
import android.widget.TextView

/** Clinton Tech e-ink keyboard: the launcher's paper-and-ink keyboard as a real system keyboard. */
class ClinKeyboardService : InputMethodService() {

    private val abc = listOf("qwertyuiop", "asdfghjkl", "^zxcvbnm<")
    private val sym = listOf("1234567890", "@#\$_&-+()/", "~*\"':;!?<")
    private var page = 0            // 0 abc, 1 sym, 2 more
    private var shift = 0           // 0 off, 1 once, 2 caps lock
    private var lastShiftTap = 0L
    private lateinit var root: LinearLayout
    private lateinit var keysBox: LinearLayout
    private lateinit var suggBox: LinearLayout
    private var enterLabel = "↵"
    private var enterAction = EditorInfo.IME_ACTION_NONE
    private var isPassword = false
    private val h = Handler(Looper.getMainLooper())
    private var rep: Runnable? = null

    private val BASE = ("the be to of and a in that have it for not on with he as you do at this but his by from they we say her she or an will my one all would there their what so up out if about who get which go me when make can like time no just him know take people into year your good some could them see other than then now look only come its over think also back after use two how our work first well way even new want because any these give day most us is are was were been has had did said very much more many where here why").split(" ")
    private val learned: MutableMap<String, Int> by lazy {
        val m = mutableMapOf<String, Int>()
        val raw = getSharedPreferences("clinkb", Context.MODE_PRIVATE).getString("learn", "") ?: ""
        raw.split(",").forEach { e -> val p = e.split(":"); if (p.size == 2) p[1].toIntOrNull()?.let { m[p[0]] = it } }
        m
    }

    private fun night(): Boolean = (resources.configuration.uiMode and 0x30) == 0x20
    private val paper get() = if (night()) 0xFF121212.toInt() else 0xFFF1EFE8.toInt()
    private val paper2 get() = if (night()) 0xFF1B1B1A.toInt() else 0xFFE9E6DC.toInt()
    private val ink get() = if (night()) 0xFFEBE8DE.toInt() else 0xFF121212.toInt()
    private val ink2 get() = if (night()) 0xFFA6A399.toInt() else 0xFF5A5852.toInt()
    private fun dp(v: Int) = TypedValue.applyDimension(TypedValue.COMPLEX_UNIT_DIP, v.toFloat(), resources.displayMetrics).toInt()

    override fun onCreateInputView(): View {
        root = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setBackgroundColor(paper)
            setPadding(dp(6), dp(4), dp(6), dp(8))
        }
        suggBox = LinearLayout(this).apply { orientation = LinearLayout.HORIZONTAL; gravity = Gravity.CENTER_VERTICAL }
        keysBox = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL }
        root.addView(topBar(), LinearLayout.LayoutParams(-1, dp(38)))
        root.addView(suggBox, LinearLayout.LayoutParams(-1, dp(40)))
        root.addView(keysBox, LinearLayout.LayoutParams(-1, -2))
        render()
        return root
    }

    override fun onStartInputView(info: EditorInfo?, restarting: Boolean) {
        super.onStartInputView(info, restarting)
        val cls = (info?.inputType ?: 0) and InputType.TYPE_MASK_CLASS
        val variation = (info?.inputType ?: 0) and InputType.TYPE_MASK_VARIATION
        isPassword = cls == InputType.TYPE_CLASS_TEXT && (variation == InputType.TYPE_TEXT_VARIATION_PASSWORD ||
            variation == InputType.TYPE_TEXT_VARIATION_WEB_PASSWORD || variation == InputType.TYPE_TEXT_VARIATION_VISIBLE_PASSWORD) ||
            cls == InputType.TYPE_CLASS_NUMBER && (variation and InputType.TYPE_NUMBER_VARIATION_PASSWORD) != 0
        page = if (cls == InputType.TYPE_CLASS_NUMBER || cls == InputType.TYPE_CLASS_PHONE) 1 else 0
        enterAction = (info?.imeOptions ?: 0) and EditorInfo.IME_MASK_ACTION
        val noEnter = ((info?.imeOptions ?: 0) and EditorInfo.IME_FLAG_NO_ENTER_ACTION) != 0
        val multi = (info?.inputType ?: 0) and InputType.TYPE_TEXT_FLAG_MULTI_LINE != 0
        if (multi && noEnter || enterAction == EditorInfo.IME_ACTION_NONE || enterAction == EditorInfo.IME_ACTION_UNSPECIFIED) {
            enterAction = EditorInfo.IME_ACTION_NONE; enterLabel = "↵"
        } else enterLabel = when (enterAction) {
            EditorInfo.IME_ACTION_GO -> "go"; EditorInfo.IME_ACTION_SEARCH -> "search"; EditorInfo.IME_ACTION_SEND -> "send"
            EditorInfo.IME_ACTION_NEXT -> "next"; EditorInfo.IME_ACTION_DONE -> "done"; else -> "go"
        }
        val caps = (info?.inputType ?: 0) and (InputType.TYPE_TEXT_FLAG_CAP_SENTENCES or InputType.TYPE_TEXT_FLAG_CAP_WORDS or InputType.TYPE_TEXT_FLAG_CAP_CHARACTERS) != 0
        shift = if (caps && cls == InputType.TYPE_CLASS_TEXT && page == 0) 1 else 0
        if (::keysBox.isInitialized) render()
    }

    private fun box(fill: Int, stroke: Int, r: Int = 10, w: Int = 2) = GradientDrawable().apply {
        setColor(fill); setStroke(w, stroke); cornerRadius = dp(r).toFloat()
    }

    private fun label(t: String, size: Float = 15f, bold: Boolean = false) = TextView(this).apply {
        text = t; setTextSize(TypedValue.COMPLEX_UNIT_SP, size); setTextColor(ink); gravity = Gravity.CENTER
        typeface = if (bold) Typeface.create(Typeface.MONOSPACE, Typeface.BOLD) else Typeface.DEFAULT
    }

    private fun topBar(): View {
        val bar = LinearLayout(this).apply { orientation = LinearLayout.HORIZONTAL; gravity = Gravity.CENTER_VERTICAL }
        val brand = label("CLINTON TECH · KEYBOARD", 10f, true).apply { setTextColor(ink2); gravity = Gravity.START or Gravity.CENTER_VERTICAL; setPadding(dp(8), 0, 0, 0); letterSpacing = 0.12f }
        bar.addView(brand, LinearLayout.LayoutParams(0, -1, 1f))
        fun pill(t: String, f: () -> Unit) = label(t, 11f, true).apply {
            background = box(paper, ink, 12, 2); setPadding(dp(12), 0, dp(12), 0)
            setOnClickListener { f() }
        }
        val lp = { LinearLayout.LayoutParams(-2, dp(28)).apply { marginStart = dp(6) } }
        bar.addView(pill("PASTE") {
            val cm = getSystemService(Context.CLIPBOARD_SERVICE) as android.content.ClipboardManager
            val t = cm.primaryClip?.takeIf { it.itemCount > 0 }?.getItemAt(0)?.coerceToText(this)?.toString()
            if (!t.isNullOrEmpty()) currentInputConnection?.commitText(t, 1)
        }, lp())
        bar.addView(pill("SWITCH") { (getSystemService(Context.INPUT_METHOD_SERVICE) as android.view.inputmethod.InputMethodManager).showInputMethodPicker() }, lp())
        bar.addView(pill("HIDE") { requestHideSelf(0) }, lp())
        return bar
    }

    private fun currentWord(): String {
        val before = currentInputConnection?.getTextBeforeCursor(30, 0)?.toString() ?: return ""
        return Regex("[A-Za-z']+$").find(before)?.value ?: ""
    }

    private fun suggestions(): List<String> {
        if (isPassword) return emptyList()
        val pre = currentWord(); val low = pre.lowercase(); val out = LinkedHashSet<String>()
        if (low.isEmpty()) learned.entries.sortedByDescending { it.value }.take(3).forEach { out.add(it.key) }
        else {
            learned.entries.filter { it.key.startsWith(low) }.sortedByDescending { it.value }.forEach { out.add(it.key) }
            BASE.filter { it.startsWith(low) }.sortedBy { it.length }.forEach { out.add(it) }
        }
        out.remove(low)
        val cap = pre.isNotEmpty() && pre[0].isUpperCase()
        return out.take(3).map { if (cap) it.replaceFirstChar { c -> c.uppercase() } else it }
    }

    private fun renderSugg() {
        suggBox.removeAllViews()
        val s = suggestions()
        for (i in 0 until 3) {
            val w = s.getOrNull(i) ?: ""
            val tv = label(w, 16f).apply {
                if (w.isNotEmpty()) setOnClickListener { pick(w) }
            }
            suggBox.addView(tv, LinearLayout.LayoutParams(0, -1, 1f))
            if (i < 2) suggBox.addView(View(this).apply { setBackgroundColor(ink2) }, LinearLayout.LayoutParams(dp(1), dp(18)))
        }
    }

    private fun pick(w: String) {
        val ic = currentInputConnection ?: return
        val pre = currentWord()
        if (pre.isNotEmpty()) ic.deleteSurroundingText(pre.length, 0)
        ic.commitText("$w ", 1); learn(w); shiftAfter(); renderSugg()
    }

    private fun learn(w: String) {
        if (isPassword || w.length < 3) return
        val k = w.lowercase(); learned[k] = (learned[k] ?: 0) + 1
        if (learned.size > 300) learned.entries.sortedBy { it.value }.take(learned.size - 300).forEach { learned.remove(it.key) }
        getSharedPreferences("clinkb", Context.MODE_PRIVATE).edit().putString("learn", learned.entries.joinToString(",") { "${it.key}:${it.value}" }).apply()
    }

    private fun shiftAfter() { if (shift == 1) { shift = 0; render() } }

    private fun render() {
        keysBox.removeAllViews()
        val rows: List<List<String>> = when (page) {
            0 -> listOf(abc[0].map { "$it" }, abc[1].map { "$it" }, listOf("SHIFT") + "zxcvbnm".map { "$it" } + listOf("BKSP"))
            1 -> listOf(sym[0].map { "$it" }, sym[1].map { "$it" }, listOf("MORE") + listOf("*", "\"", "'", ":", ";", "!", "?") + listOf("BKSP"))
            else -> listOf("`|{}[]<>=%".map { "$it" }, listOf("~", "^", "\\", "€", "£", "¥", "•", "°", "±", "÷"), listOf("SYM") + listOf("×", "§", "…", "¡", "¿", "«", "»") + listOf("BKSP"))
        }
        rows.forEach { keysBox.addView(row(it), LinearLayout.LayoutParams(-1, dp(50)).apply { topMargin = dp(5) }) }
        keysBox.addView(row(listOf(if (page == 0) "SYM" else "ABC", ",", "SPACE", ".", "ENTER")), LinearLayout.LayoutParams(-1, dp(50)).apply { topMargin = dp(5) })
        renderSugg()
    }

    private fun row(keys: List<String>): LinearLayout {
        val r = LinearLayout(this).apply { orientation = LinearLayout.HORIZONTAL }
        keys.forEach { k ->
            val weight = when (k) { "SPACE" -> 4f; "SHIFT", "BKSP" -> 1.5f; "SYM", "ABC", "MORE", "ENTER" -> 1.6f; else -> 1f }
            val fn = k.length > 1 && k != "SPACE"
            var text = when (k) {
                "SHIFT" -> if (shift == 2) "⇪" else "⇧"; "BKSP" -> "⌫"; "SYM" -> "123"; "ABC" -> "ABC"; "MORE" -> "#+="
                "SPACE" -> "clinton tech"; "ENTER" -> enterLabel; else -> if (page == 0 && shift > 0) k.uppercase() else k
            }
            val on = k == "SHIFT" && shift > 0
            val go = k == "ENTER" && enterAction != EditorInfo.IME_ACTION_NONE
            val tv = label(text, if (k == "SPACE") 11f else if (fn) 13f else 20f, fn).apply {
                if (k == "SPACE") { setTextColor(ink2); letterSpacing = 0.18f }
                if (go || on) setTextColor(paper)
                background = box(if (go || on) ink else if (fn) paper2 else paper, ink, 11, 2)
                isSoundEffectsEnabled = true
            }
            tv.setOnTouchListener { v, e ->
                when (e.action) {
                    MotionEvent.ACTION_DOWN -> {
                        v.alpha = .55f; v.performHapticFeedback(HapticFeedbackConstants.KEYBOARD_TAP); press(k)
                        if (k == "BKSP") { val rr = object : Runnable { override fun run() { press("BKSP"); h.postDelayed(this, 55) } }; rep = rr; h.postDelayed(rr, 380) }
                    }
                    MotionEvent.ACTION_UP, MotionEvent.ACTION_CANCEL -> { v.alpha = 1f; rep?.let { h.removeCallbacks(it) }; rep = null }
                }
                true
            }
            r.addView(tv, LinearLayout.LayoutParams(0, -1, weight).apply { marginStart = dp(2); marginEnd = dp(2) })
        }
        return r
    }

    private fun press(k: String) {
        val ic = currentInputConnection ?: return
        when (k) {
            "SHIFT" -> { val now = System.currentTimeMillis(); shift = if (shift == 2) 0 else if (shift == 1 && now - lastShiftTap < 400) 2 else if (shift == 1) 0 else 1; lastShiftTap = now; render() }
            "BKSP" -> {
                val sel = ic.getSelectedText(0)
                if (sel != null && sel.isNotEmpty()) ic.commitText("", 1) else sendDownUpKeyEvents(android.view.KeyEvent.KEYCODE_DEL)
                renderSugg()
            }
            "SYM" -> { page = 1; render() }
            "ABC" -> { page = 0; render() }
            "MORE" -> { page = 2; render() }
            "SPACE" -> { val w = currentWord(); if (w.isNotEmpty()) learn(w); ic.commitText(" ", 1); renderSugg(); if (shift == 0 && page == 0) autoCap() }
            "ENTER" -> {
                if (enterAction == EditorInfo.IME_ACTION_NONE) ic.commitText("\n", 1) else ic.performEditorAction(enterAction)
            }
            else -> {
                val out = if (page == 0 && shift > 0) k.uppercase() else k
                if (!k[0].isLetter() && k != "'") { val w = currentWord(); if (w.isNotEmpty()) learn(w) }
                ic.commitText(out, 1); shiftAfter(); renderSugg()
            }
        }
    }

    /** After ". " capitalise the next letter, like a normal keyboard. */
    private fun autoCap() {
        val b = currentInputConnection?.getTextBeforeCursor(3, 0)?.toString() ?: return
        if (Regex("[.!?]\\s$").containsMatchIn(b)) { shift = 1; render() }
    }

    override fun onUpdateSelection(a: Int, b: Int, c: Int, d: Int, e: Int, f: Int) {
        super.onUpdateSelection(a, b, c, d, e, f)
        if (::suggBox.isInitialized) renderSugg()
    }

    override fun onEvaluateFullscreenMode(): Boolean = false
}
