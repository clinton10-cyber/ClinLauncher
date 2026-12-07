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
    private var clipOpen = false
    private val clipPrefs get() = getSharedPreferences("clinkb", Context.MODE_PRIVATE)
    private fun loadList(key: String): MutableList<String> {
        val out = mutableListOf<String>()
        try { val a = org.json.JSONArray(clipPrefs.getString(key, "[]")); for (i in 0 until a.length()) out.add(a.getString(i)) } catch (_: Exception) {}
        return out
    }
    private fun saveList(key: String, l: List<String>) { clipPrefs.edit().putString(key, org.json.JSONArray(l).toString()).apply() }
    /** Clipboard history lives on the phone and survives restarts; pinned clips survive CLEAR. Never captured from password fields. */
    private fun pullClip() {
        if (isPassword) return
        try {
            val cm = getSystemService(Context.CLIPBOARD_SERVICE) as android.content.ClipboardManager
            val t = cm.primaryClip?.takeIf { it.itemCount > 0 }?.getItemAt(0)?.coerceToText(this)?.toString()?.trim()
            if (t.isNullOrEmpty() || t.length > 4000) return
            val l = loadList("clips"); l.remove(t); l.add(0, t); saveList("clips", l.take(60))
        } catch (_: Exception) {}
    }
    private val clipListener = android.content.ClipboardManager.OnPrimaryClipChangedListener { pullClip() }
    override fun onCreate() {
        super.onCreate()
        try { (getSystemService(Context.CLIPBOARD_SERVICE) as android.content.ClipboardManager).addPrimaryClipChangedListener(clipListener) } catch (_: Exception) {}
    }
    override fun onDestroy() {
        try { (getSystemService(Context.CLIPBOARD_SERVICE) as android.content.ClipboardManager).removePrimaryClipChangedListener(clipListener) } catch (_: Exception) {}
        super.onDestroy()
    }
    private var rep: Runnable? = null

    private val BASE = ("the be to of and a in that have it for not on with he as you do at this but his by from they we say her she or an will my one all would there their what so up out if about who get which go me when make can like time no just him know take people into year your good some could them see other than then now look only come its over think also back after use two how our work first well way even new want because any these give day most us is are was were been has had did said very much more many where here why").split(" ")
    private val DICT: List<String> by lazy {
        try { assets.open("dict.txt").bufferedReader().readLines().filter { it.isNotEmpty() } } catch (_: Throwable) { emptyList() }
    }
    private val DICTSET: Set<String> by lazy { DICT.toHashSet() }
    private var lastFix: Triple<String, String, String>? = null   // typed, corrected, separator
    private val learned: MutableMap<String, Int> by lazy {
        val m = mutableMapOf<String, Int>()
        val raw = getSharedPreferences("clinkb", Context.MODE_PRIVATE).getString("learn", "") ?: ""
        raw.split(",").forEach { e -> val p = e.split(":"); if (p.size == 2) p[1].toIntOrNull()?.let { m[p[0]] = it } }
        m
    }

    private fun night(): Boolean {
        val sp = getSharedPreferences("clin", Context.MODE_PRIVATE)
        return if (sp.contains("night")) sp.getBoolean("night", false) else (resources.configuration.uiMode and 0x30) == 0x20
    }
    private var builtNight = false
    private fun vol(): Int = (getSharedPreferences("clin", Context.MODE_PRIVATE).getString("p_kbvol", "60") ?: "60").toIntOrNull()?.coerceIn(0, 100) ?: 60
    private fun click(k: String) {
        val v = vol(); if (v <= 0) return
        try {
            val am = getSystemService(Context.AUDIO_SERVICE) as android.media.AudioManager
            am.playSoundEffect(when (k) { "SPACE" -> android.media.AudioManager.FX_KEYPRESS_SPACEBAR; "BKSP" -> android.media.AudioManager.FX_KEYPRESS_DELETE; "ENTER" -> android.media.AudioManager.FX_KEYPRESS_RETURN; else -> android.media.AudioManager.FX_KEYPRESS_STANDARD }, v / 100f)
        } catch (_: Exception) {}
    }
    private val paper get() = if (night()) 0xFF121212.toInt() else 0xFFF1EFE8.toInt()
    private val paper2 get() = if (night()) 0xFF1B1B1A.toInt() else 0xFFE9E6DC.toInt()
    private val ink get() = if (night()) 0xFFEBE8DE.toInt() else 0xFF121212.toInt()
    private val ink2 get() = if (night()) 0xFFA6A399.toInt() else 0xFF5A5852.toInt()
    private fun dp(v: Int) = TypedValue.applyDimension(TypedValue.COMPLEX_UNIT_DIP, v.toFloat(), resources.displayMetrics).toInt()

    override fun onCreateInputView(): View {
        builtNight = night()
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
        clipOpen = false
        if (::root.isInitialized && builtNight != night()) { setInputView(onCreateInputView()) }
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
        pullClip()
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
        val brand = label("CLINTON TECH · KEYBOARD", 10f, true).apply { setTextColor(ink2); gravity = Gravity.START or Gravity.CENTER_VERTICAL; setPadding(dp(8), 0, 0, 0); letterSpacing = 0.12f; maxLines = 1; ellipsize = android.text.TextUtils.TruncateAt.END }
        bar.addView(brand, LinearLayout.LayoutParams(0, -1, 1f))
        fun pill(t: String, f: () -> Unit) = label(t, 11f, true).apply {
            background = box(paper, ink, 12, 2); setPadding(dp(12), 0, dp(12), 0)
            setOnClickListener { f() }
        }
        val lp = { LinearLayout.LayoutParams(-2, dp(28)).apply { marginStart = dp(6) } }
        bar.addView(pill("CLIP") { clipOpen = !clipOpen; if (clipOpen) pullClip(); render() }, lp())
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

    private fun dist(a: String, b: String): Int {
        if (kotlin.math.abs(a.length - b.length) > 2) return 9
        val d = Array(a.length + 1) { IntArray(b.length + 1) }
        for (i in 0..a.length) d[i][0] = i
        for (j in 0..b.length) d[0][j] = j
        for (i in 1..a.length) for (j in 1..b.length) {
            val c = if (a[i - 1] == b[j - 1]) 0 else 1
            d[i][j] = minOf(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + c)
            if (i > 1 && j > 1 && a[i - 1] == b[j - 2] && a[i - 2] == b[j - 1]) d[i][j] = minOf(d[i][j], d[i - 2][j - 2] + 1)
        }
        return d[a.length][b.length]
    }
    private fun known(low: String) = low in BASE || (learned[low] ?: 0) >= 2 || low in DICTSET

    private fun bestCorrection(low: String): String {
        if (low.length < 3) return ""
        val lim = if (low.length >= 6) 2 else 1
        var best = ""; var bd = 9
        fun test(w: String) {
            if (kotlin.math.abs(w.length - low.length) > lim) return
            if (w.isNotEmpty() && w[0] != low[0] && low.length < 5) return
            val x = dist(low, w)
            if (x in 1..lim && x < bd) { bd = x; best = w }
        }
        for ((w, c) in learned) if (c >= 2) test(w)
        for (w in BASE) test(w)
        for (w in DICT) test(w)
        return best
    }

    /** Fix the word before the cursor when a separator is typed. Returns true if it was replaced. */
    private fun fixBeforeSeparator(ic: android.view.inputmethod.InputConnection, sep: String): Boolean {
        if (isPassword) return false
        val pre = currentWord()
        if (pre.length < 3 || pre.contains("'")) return false
        val low = pre.lowercase()
        if (known(low) || pre.drop(1).any { it.isUpperCase() }) return false
        if (pre[0].isUpperCase()) {   // a name in the middle of a sentence is left alone
            val head = (ic.getTextBeforeCursor(pre.length + 6, 0)?.toString() ?: "").dropLast(pre.length).trimEnd()
            if (head.isNotEmpty() && head.last() !in ".!?\n") return false
        }
        val c = bestCorrection(low)
        if (c.isEmpty()) return false
        val out = if (pre[0].isUpperCase()) c.replaceFirstChar { it.uppercase() } else c
        ic.deleteSurroundingText(pre.length, 0)
        ic.commitText(out, 1)
        learn(out)
        lastFix = Triple(pre, out, sep)
        return true
    }

    private fun suggestions(): List<String> {
        if (isPassword) return emptyList()
        val pre = currentWord(); val low = pre.lowercase(); val out = LinkedHashSet<String>()
        if (low.isEmpty()) learned.entries.filter { it.value >= 2 }.sortedByDescending { it.value }.take(3).forEach { out.add(it.key) }
        else {
            learned.entries.filter { it.value >= 2 && it.key.startsWith(low) }.sortedByDescending { it.value }.forEach { out.add(it.key) }
            BASE.filter { it.startsWith(low) }.sortedBy { it.length }.forEach { out.add(it) }
            for (w in DICT) { if (out.size >= 3) break; if (w.startsWith(low)) out.add(w) }
            if (out.size < 3) bestCorrection(low).takeIf { it.isNotEmpty() }?.let { out.add(it) }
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
        ic.commitText("$w ", 1); learn(w, 2); shiftAfter(); renderSugg()
    }

    private fun learn(w: String, n: Int = 1) {
        if (isPassword || w.length < 3) return
        val k = w.lowercase(); learned[k] = (learned[k] ?: 0) + n
        if (learned.size > 300) learned.entries.sortedBy { it.value }.take(learned.size - 300).forEach { learned.remove(it.key) }
        getSharedPreferences("clinkb", Context.MODE_PRIVATE).edit().putString("learn", learned.entries.joinToString(",") { "${it.key}:${it.value}" }).apply()
    }

    private fun shiftAfter() { if (shift == 1) { shift = 0; render() } }

    private fun render() {
        keysBox.removeAllViews()
        if (clipOpen) { renderClips(); return }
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
            val letterLike = k.length == 1 || k == "SPACE"
            tv.setOnTouchListener { v, e ->
                when (e.actionMasked) {
                    MotionEvent.ACTION_DOWN -> {
                        v.alpha = .55f; v.performHapticFeedback(HapticFeedbackConstants.KEYBOARD_TAP)
                        longFired = false; click(k)
                        if (k == "BKSP") {
                            press("BKSP"); val rr = object : Runnable { override fun run() { press("BKSP"); h.postDelayed(this, 55) } }; rep = rr; h.postDelayed(rr, 380)
                        } else if (!letterLike) press(k)
                        else {
                            val lp = Runnable {
                                longFired = true
                                if (k == "SPACE") (getSystemService(Context.INPUT_METHOD_SERVICE) as android.view.inputmethod.InputMethodManager).showInputMethodPicker()
                                else { val a = altsFor(k); if (a.isNotEmpty()) { v.performHapticFeedback(HapticFeedbackConstants.LONG_PRESS); showAlts(v, a, e.rawX) } }
                            }
                            lpRun = lp; h.postDelayed(lp, 380)
                        }
                    }
                    MotionEvent.ACTION_MOVE -> if (popup != null) selectAlt(e.rawX)
                    MotionEvent.ACTION_UP -> {
                        v.alpha = 1f; rep?.let { h.removeCallbacks(it) }; rep = null; lpRun?.let { h.removeCallbacks(it) }; lpRun = null
                        if (popup != null) { val c = popChars.getOrNull(popSel); dismissAlts(); if (c != null) typeChar(c) }
                        else if (letterLike && !longFired) press(k)
                    }
                    MotionEvent.ACTION_CANCEL -> {
                        v.alpha = 1f; rep?.let { h.removeCallbacks(it) }; rep = null; lpRun?.let { h.removeCallbacks(it) }; lpRun = null; dismissAlts()
                    }
                }
                true
            }
            r.addView(tv, LinearLayout.LayoutParams(0, -1, weight).apply { marginStart = dp(2); marginEnd = dp(2) })
        }
        return r
    }

    private fun press(k: String) {
        val ic = currentInputConnection ?: return
        val undo = lastFix
        if (k != "BKSP") lastFix = null
        when (k) {
            "SHIFT" -> { val now = System.currentTimeMillis(); shift = if (shift == 2) 0 else if (shift == 1 && now - lastShiftTap < 400) 2 else if (shift == 1) 0 else 1; lastShiftTap = now; render() }
            "BKSP" -> {
                lastFix = null
                if (undo != null) {   // backspace right after an autocorrect restores what was typed
                    val before = ic.getTextBeforeCursor(undo.second.length + undo.third.length, 0)?.toString()
                    if (before == undo.second + undo.third) {
                        ic.deleteSurroundingText(before.length, 0)
                        ic.commitText(undo.first, 1); learn(undo.first, 2); renderSugg()
                        return
                    }
                }
                val sel = ic.getSelectedText(0)
                if (sel != null && sel.isNotEmpty()) ic.commitText("", 1) else sendDownUpKeyEvents(android.view.KeyEvent.KEYCODE_DEL)
                renderSugg()
            }
            "SYM" -> { page = 1; render() }
            "ABC" -> { page = 0; render() }
            "MORE" -> { page = 2; render() }
            "SPACE" -> {
                if (!isPassword) {
                    if (!fixBeforeSeparator(ic, " ")) { val pre = currentWord(); if (pre.isNotEmpty()) learn(pre) }
                }
                ic.commitText(" ", 1); renderSugg(); if (shift == 0 && page == 0) autoCap()
            }
            "ENTER" -> {
                if (!isPassword) fixBeforeSeparator(ic, "\n")
                if (enterAction == EditorInfo.IME_ACTION_NONE) ic.commitText("\n", 1) else ic.performEditorAction(enterAction)
            }
            else -> {
                val out = if (page == 0 && shift > 0) k.uppercase() else k
                if (!k[0].isLetter() && k != "'") {
                    val fixed = k in listOf(",", ".", "!", "?", ";", ":", ")") && fixBeforeSeparator(ic, k)
                    if (!fixed) { val w = currentWord(); if (w.isNotEmpty()) learn(w) }
                }
                ic.commitText(out, 1); shiftAfter(); renderSugg()
            }
        }
    }


    // ---- long-press alternates ---------------------------------------------------------------
    private var longFired = false
    private var lpRun: Runnable? = null
    private var popup: android.widget.PopupWindow? = null
    private var popViews: List<TextView> = emptyList()
    private var popChars: List<String> = emptyList()
    private var popSel = 0
    private var popX = 0
    private val iw get() = dp(40)

    private val ALT = mapOf(
        "a" to "àáâäãåā", "e" to "èéêëēę", "i" to "ìíîïī", "o" to "òóôöõøō", "u" to "ùúûüū", "y" to "ýÿ", "c" to "çćč",
        "n" to "ñń", "s" to "ßśš", "z" to "žźż", "l" to "ł", "d" to "ð", "t" to "þ",
        "1" to "¹½⅓¼", "2" to "²⅔", "3" to "³¾", "4" to "⁴", "5" to "⁵", "0" to "°∅ⁿ",
        "." to ",?!:;…", "," to ";:", "-" to "_–—•", "/" to "\\|", "'" to "`´‘’", "\"" to "“”„«»", "?" to "¿", "!" to "¡",
        "\$" to "€£¥¢₦", "&" to "§¶", "(" to "[{<", ")" to "]}>", "+" to "±×÷=", "*" to "†‡★", "#" to "№", "%" to "‰",
        "=" to "≠≈≤≥", "_" to "‾", ":" to ";", "<" to "≤«", ">" to "≥»", "@" to "©®™", "~" to "≈", "€" to "£¥¢₦$"
    )

    private fun altsFor(k: String): String {
        val a = ALT[k.lowercase()] ?: return ""
        return if (page == 0 && shift > 0) a.uppercase() else a
    }

    private fun showAlts(anchor: View, alts: String, rawX: Float) {
        dismissAlts()
        popChars = alts.map { it.toString() }
        val ih = dp(48)
        val bx = LinearLayout(this).apply { orientation = LinearLayout.HORIZONTAL; background = box(paper, ink, 12, 2); setPadding(dp(4), dp(4), dp(4), dp(4)) }
        popViews = popChars.map { c -> label(c, 22f).also { bx.addView(it, LinearLayout.LayoutParams(iw, ih)) } }
        val pw = android.widget.PopupWindow(bx, LinearLayout.LayoutParams.WRAP_CONTENT, LinearLayout.LayoutParams.WRAP_CONTENT)
        pw.isTouchable = false; pw.isFocusable = false
        val loc = IntArray(2); anchor.getLocationOnScreen(loc)
        val total = popChars.size * iw + dp(8)
        val sw = resources.displayMetrics.widthPixels
        popX = (loc[0] - dp(4)).coerceIn(0, maxOf(0, sw - total))
        try { pw.showAtLocation(root, Gravity.NO_GRAVITY, popX, loc[1] - ih - dp(18)); popup = pw } catch (_: Exception) { popup = null; return }
        selectAlt(rawX)
    }

    private fun selectAlt(rawX: Float) {
        if (popup == null) return
        val idx = (((rawX - popX - dp(4)) / iw).toInt()).coerceIn(0, popChars.size - 1)
        popSel = idx
        popViews.forEachIndexed { i, tv ->
            tv.setTextColor(if (i == idx) paper else ink)
            tv.background = if (i == idx) box(ink, ink, 8, 1) else null
        }
    }

    private fun dismissAlts() { try { popup?.dismiss() } catch (_: Exception) {}; popup = null }

    private fun typeChar(c: String) {
        val ic = currentInputConnection ?: return
        ic.commitText(c, 1); shiftAfter(); renderSugg()
    }


    // ---- clipboard panel ---------------------------------------------------------------------
    private fun renderClips() {
        suggBox.removeAllViews()
        val pins = loadList("pins"); val clips = loadList("clips")
        val all = pins + clips.filter { it !in pins }
        val list = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL }
        if (all.isEmpty()) list.addView(label("Nothing copied yet", 14f).apply { setTextColor(ink2) }, LinearLayout.LayoutParams(-1, dp(60)))
        all.forEach { c ->
            val rowv = LinearLayout(this).apply { orientation = LinearLayout.HORIZONTAL; gravity = Gravity.CENTER_VERTICAL }
            val isPin = c in pins
            val t = TextView(this).apply {
                text = (if (isPin) "★ " else "") + c.replace(Regex("\\s+"), " ").take(120); setTextColor(ink); setTextSize(TypedValue.COMPLEX_UNIT_SP, 13f)
                typeface = Typeface.MONOSPACE; maxLines = 2; ellipsize = android.text.TextUtils.TruncateAt.END
                setPadding(dp(10), 0, dp(10), 0); gravity = Gravity.CENTER_VERTICAL; background = box(paper, ink, 10, 2)
                setOnClickListener { currentInputConnection?.commitText(c, 1); clipOpen = false; render() }
            }
            fun mini(g: String, f: () -> Unit) = label(g, 16f).apply { background = box(paper, ink, 10, 2); setOnClickListener { f() } }
            rowv.addView(t, LinearLayout.LayoutParams(0, dp(46), 1f))
            rowv.addView(mini(if (isPin) "★" else "☆") {
                val np = loadList("pins"); if (isPin) np.remove(c) else np.add(0, c)
                saveList("pins", np.take(20)); if (!clips.contains(c)) saveList("clips", listOf(c) + clips); renderClips()
            }, LinearLayout.LayoutParams(dp(44), dp(46)).apply { marginStart = dp(4) })
            rowv.addView(mini("✕") {
                saveList("clips", loadList("clips").filter { it != c }); saveList("pins", loadList("pins").filter { it != c }); renderClips()
            }, LinearLayout.LayoutParams(dp(44), dp(46)).apply { marginStart = dp(4) })
            list.addView(rowv, LinearLayout.LayoutParams(-1, -2).apply { bottomMargin = dp(5) })
        }
        val sv = android.widget.ScrollView(this).apply { addView(list) }
        keysBox.removeAllViews()
        keysBox.addView(sv, LinearLayout.LayoutParams(-1, dp(190)))
        val br = LinearLayout(this).apply { orientation = LinearLayout.HORIZONTAL }
        fun fnKey(txt: String, f: () -> Unit) = label(txt, 13f, true).apply { background = box(paper2, ink, 11, 2); setOnClickListener { f() } }
        br.addView(fnKey("ABC") { clipOpen = false; render() }, LinearLayout.LayoutParams(0, -1, 1f).apply { marginEnd = dp(4) })
        br.addView(fnKey("CLEAR") { saveList("clips", loadList("clips").filter { it in loadList("pins") }); renderClips() }, LinearLayout.LayoutParams(0, -1, 1f))
        keysBox.addView(br, LinearLayout.LayoutParams(-1, dp(50)).apply { topMargin = dp(4) })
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
