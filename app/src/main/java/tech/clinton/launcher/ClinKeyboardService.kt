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

    // The keyboard keeps its own record of the word being typed. Reading text back from a web page on every key press
    // (getTextBeforeCursor / getSelectedText) makes the page's input connection answer synchronously, and while a page
    // such as Google's results is loading that can block for seconds, which is what made typing freeze.
    private var wordBuf = ""
    private var tail = ""
    private var selLen = 0
    private var expectCur = -1
    private var lastTypeAt = 0L
    private fun typed(t: String) {
        for (c in t) { wordBuf = if ((c in 'a'..'z') || (c in 'A'..'Z') || c == '\'') wordBuf + c else "" }
        if (wordBuf.length > 30) wordBuf = wordBuf.takeLast(30)
        tail = (tail + t).takeLast(3)
        if (expectCur >= 0) expectCur += t.length
        selLen = 0; lastTypeAt = System.currentTimeMillis()
    }
    private fun resetTyping() { wordBuf = ""; tail = "" }
    private val suggRun = Runnable { if (::suggBox.isInitialized) renderSugg() }
    /** Cancel any held-key repeat / long-press so a key can never keep firing on its own. */
    private fun stopRepeat() {
        rep?.let { h.removeCallbacks(it) }; rep = null
        lpRun?.let { h.removeCallbacks(it) }; lpRun = null
        dismissAlts()
    }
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
        Thread { try { DICT.size } catch (_: Throwable) {} }.start()   // load the word list off the main thread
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
        stopRepeat(); resetTyping(); clipOpen = false
        selLen = Math.abs((info?.initialSelEnd ?: 0) - (info?.initialSelStart ?: 0)); expectCur = info?.initialSelStart ?: -1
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
            if (!t.isNullOrEmpty()) { currentInputConnection?.commitText(t, 1); typed(t) }
        }, lp())
        bar.addView(pill("AI") { enhanceAi() }, lp())
        bar.addView(pill("SWITCH") { (getSystemService(Context.INPUT_METHOD_SERVICE) as android.view.inputmethod.InputMethodManager).showInputMethodPicker() }, lp())
        bar.addView(pill("HIDE") { requestHideSelf(0) }, lp())
        return bar
    }

    /** AI rewrite: spelling, grammar, Pidgin-aware. Uses the same AI keys as Clin-AI. */
    private fun enhanceAi() {
        if (isPassword) return
        val ic = currentInputConnection ?: return
        val before = ic.getTextBeforeCursor(800, 0)?.toString() ?: ""
        val after = ic.getTextAfterCursor(200, 0)?.toString() ?: ""
        val text = (before + after).trim()
        if (text.isEmpty()) {
            android.widget.Toast.makeText(this, "Type something first", android.widget.Toast.LENGTH_SHORT).show()
            return
        }
        android.widget.Toast.makeText(this, "AI fixing…", android.widget.Toast.LENGTH_SHORT).show()
        Thread {
            try {
                val sp = getSharedPreferences("clin", Context.MODE_PRIVATE)
                val arr = org.json.JSONArray(sp.getString("ai_profiles", "[]") ?: "[]")
                val list = ArrayList<AiProfile>()
                for (i in 0 until arr.length()) {
                    try {
                        val pr = AiProfile.fromStore(arr.getJSONObject(i))
                        if (pr.enabled && pr.usable()) list.add(pr)
                    } catch (_: Exception) {}
                }
                val act = sp.getString("ai_active", "") ?: ""
                val first = list.firstOrNull { it.id == act } ?: list.firstOrNull()
                val profiles = if (first == null) emptyList() else listOf(first) + list.filter { it.id != first.id }
                if (profiles.isEmpty()) {
                    android.os.Handler(android.os.Looper.getMainLooper()).post {
                        android.widget.Toast.makeText(this, "Add an AI key in Clin Profile", android.widget.Toast.LENGTH_SHORT).show()
                    }
                    return@Thread
                }
                val system = "You are a phone keyboard writing helper for West African users. " +
                    "Fix spelling and grammar in the user text. Understand Nigerian Pidgin (Naija), Ghanaian Pidgin, and mixed slang — keep the same meaning and vibe, do not force stiff formal English unless the user already wrote formally. " +
                    "You may lightly polish Pidgin while keeping words like dey, don, abeg, wetin, sah, oya, jare, no be, una, dem when they fit. " +
                    "Reply with ONLY the improved text. No quotes, no markdown, no explanation."
                var out = ""
                var err = "Request failed"
                for (pr in profiles) {
                    try {
                        out = AiClient.call(pr, system, text, 500, 60000).trim().trim('"').trim('\'')
                        if (out.isNotEmpty()) break
                    } catch (e: Exception) {
                        err = e.message ?: err
                    }
                }
                android.os.Handler(android.os.Looper.getMainLooper()).post {
                    if (out.isEmpty()) {
                        android.widget.Toast.makeText(this, err, android.widget.Toast.LENGTH_SHORT).show()
                        return@post
                    }
                    val c = currentInputConnection ?: return@post
                    val b = c.getTextBeforeCursor(800, 0)?.toString() ?: ""
                    val a = c.getTextAfterCursor(200, 0)?.toString() ?: ""
                    if (b.isNotEmpty()) c.deleteSurroundingText(b.length, 0)
                    if (a.isNotEmpty()) c.deleteSurroundingText(0, a.length)
                    c.commitText(out, 1)
                    resetTyping(); renderSugg()
                    android.widget.Toast.makeText(this, "AI fixed", android.widget.Toast.LENGTH_SHORT).show()
                }
            } catch (e: Exception) {
                android.os.Handler(android.os.Looper.getMainLooper()).post {
                    android.widget.Toast.makeText(this, e.message ?: "AI failed", android.widget.Toast.LENGTH_SHORT).show()
                }
            }
        }.start()
    }

    private fun currentWord(): String = wordBuf

    private fun suggestions(): List<String> {
        if (isPassword) return emptyList()
        val pre = currentWord(); val low = pre.lowercase(); val out = LinkedHashSet<String>()
        if (low.isEmpty()) learned.entries.filter { it.value >= 2 }.sortedByDescending { it.value }.take(3).forEach { out.add(it.key) }
        else {
            learned.entries.filter { it.value >= 2 && it.key.startsWith(low) }.sortedByDescending { it.value }.forEach { out.add(it.key) }
            BASE.filter { it.startsWith(low) }.sortedBy { it.length }.forEach { out.add(it) }
            for (w in DICT) { if (out.size >= 3) break; if (w.startsWith(low)) out.add(w) }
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
        if (pre.isNotEmpty()) { ic.deleteSurroundingText(pre.length, 0); if (expectCur >= 0) expectCur = maxOf(0, expectCur - pre.length) }
        wordBuf = ""; ic.commitText("$w ", 1); typed("$w "); learn(w, 2); shiftAfter(); renderSugg()
    }

    private fun learn(w: String, n: Int = 1) {
        if (isPassword || w.length < 3) return
        val k = w.lowercase(); learned[k] = (learned[k] ?: 0) + n
        if (learned.size > 300) learned.entries.sortedBy { it.value }.take(learned.size - 300).forEach { learned.remove(it.key) }
        getSharedPreferences("clinkb", Context.MODE_PRIVATE).edit().putString("learn", learned.entries.joinToString(",") { "${it.key}:${it.value}" }).apply()
    }

    private fun shiftAfter() { if (shift == 1) { shift = 0; render() } }

    private fun render() {
        stopRepeat()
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
                            stopRepeat(); press("BKSP")
                            var n = 0
                            val rr = object : Runnable { override fun run() {
                                // stop if the key was torn down mid-hold, the field went away, or it has run far too long
                                if (rep !== this || !v.isAttachedToWindow || currentInputConnection == null || ++n > 300) { stopRepeat(); return }
                                press("BKSP"); h.postDelayed(this, 55)
                            } }
                            rep = rr; h.postDelayed(rr, 380)
                        } else if (!letterLike) press(k)
                        else {
                            val lp = Runnable {
                                longFired = true
                                if (k == "SPACE") (getSystemService(Context.INPUT_METHOD_SERVICE) as android.view.inputmethod.InputMethodManager).showInputMethodPicker()
                                else { val a = altsFor(k); if (a.isNotEmpty()) { v.performHapticFeedback(HapticFeedbackConstants.LONG_PRESS); showAlts(v, a, e.rawX) } }
                            }
                            lpRun?.let { h.removeCallbacks(it) }; lpRun = lp; h.postDelayed(lp, 380)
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
        when (k) {
            "SHIFT" -> {
                val now = System.currentTimeMillis()
                shift = if (shift == 2) 0 else if (shift == 1 && now - lastShiftTap < 400) 2 else if (shift == 1) 0 else 1
                lastShiftTap = now; render()
            }
            "BKSP" -> {
                if (selLen > 0) { ic.commitText("", 1); resetTyping(); selLen = 0 } else {
                    sendDownUpKeyEvents(android.view.KeyEvent.KEYCODE_DEL)
                    wordBuf = wordBuf.dropLast(1); tail = tail.dropLast(1); if (expectCur > 0) expectCur--
                }
                lastTypeAt = System.currentTimeMillis()
                renderSugg()
            }
            "SYM" -> { page = 1; render() }
            "ABC" -> { page = 0; render() }
            "MORE" -> { page = 2; render() }
            "SPACE" -> {
                val pre = currentWord()
                if (!isPassword && pre.isNotEmpty()) learn(pre)
                ic.commitText(" ", 1); typed(" "); renderSugg(); if (shift == 0 && page == 0) autoCap()
            }
            "ENTER" -> {
                val pre = currentWord()
                if (!isPassword && pre.isNotEmpty()) learn(pre)
                if (enterAction == EditorInfo.IME_ACTION_NONE) { ic.commitText("\n", 1); typed("\n") } else { ic.performEditorAction(enterAction); resetTyping() }
            }
            "AI" -> enhanceAi()
            else -> {
                val out = if (page == 0 && shift > 0) k.uppercase() else k
                if (!k[0].isLetter() && k != "'") { val w = currentWord(); if (w.isNotEmpty()) learn(w) }
                ic.commitText(out, 1); typed(out); shiftAfter(); renderSugg()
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
        ic.commitText(c, 1); typed(c); shiftAfter(); renderSugg()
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
                setOnClickListener { currentInputConnection?.commitText(c, 1); typed(c); clipOpen = false; render() }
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
        if (Regex("[.!?]\\s$").containsMatchIn(tail)) { shift = 1; render() }
    }

    override fun onUpdateSelection(oldStart: Int, oldEnd: Int, newStart: Int, newEnd: Int, candStart: Int, candEnd: Int) {
        super.onUpdateSelection(oldStart, oldEnd, newStart, newEnd, candStart, candEnd)
        selLen = Math.abs(newEnd - newStart)
        // The cursor moved without us typing (user tapped elsewhere, or the page rewrote the text): forget the word.
        if (System.currentTimeMillis() - lastTypeAt > 500 && expectCur >= 0 && newStart != expectCur) resetTyping()
        expectCur = newStart
        h.removeCallbacks(suggRun); h.postDelayed(suggRun, 60)     // coalesce bursts of updates into one redraw
    }

    override fun onFinishInput() { stopRepeat(); resetTyping(); super.onFinishInput() }
    override fun onFinishInputView(finishingInput: Boolean) { stopRepeat(); super.onFinishInputView(finishingInput) }
    override fun onWindowHidden() { stopRepeat(); super.onWindowHidden() }

    override fun onEvaluateFullscreenMode(): Boolean = false
}
