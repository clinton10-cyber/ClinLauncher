package tech.clinton.launcher

import android.annotation.SuppressLint
import android.content.Intent
import android.graphics.Bitmap
import android.graphics.ColorMatrix
import android.graphics.ColorMatrixColorFilter
import android.graphics.Outline
import android.graphics.Paint
import android.net.Uri
import android.content.Context
import android.view.MotionEvent
import android.view.View
import android.view.inputmethod.InputMethodManager
import android.view.ViewOutlineProvider
import android.webkit.CookieManager
import android.webkit.WebChromeClient
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebSettings
import android.webkit.WebStorage
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.FrameLayout
import org.json.JSONArray
import org.json.JSONObject
import org.json.JSONTokener
import java.util.Locale

/**
 * Clinton Browser engine. Real WebViews (no iframe limits, cookies work) are laid over the
 * launcher's #br-slot rectangle; all chrome (address bar, tabs, menus) stays in the HTML UI.
 * These WebViews deliberately get NO JavaScript bridge, so web pages can never reach ClinBridge.
 *
 * Private tabs: no cache, no saved form data, no history kept by the UI, and when the last private
 * tab closes the cookies and storage of every site opened in private tabs are erased.
 */
class BrowserHost(private val act: MainActivity, private val root: FrameLayout) {

    private class Tab(val web: WebView, val inc: Boolean) {
        var url = ""
        var title = ""
        var progress = 0
        val media = LinkedHashMap<String, String>()   // direct media URLs seen on the network, url -> kind
    }

    private val tabs = ArrayList<Tab>()
    private val incHosts = HashSet<String>()
    private var cur = -1
    private var bx = 0
    private var by = 0
    private var bw = 1
    private var bh = 1
    private var shown = false
    private var grayOn = true
    private val dens: Float get() = act.resources.displayMetrics.density
    private val grayPaint = Paint().apply {
        colorFilter = ColorMatrixColorFilter(ColorMatrix().apply { setSaturation(0f) })
    }

    companion object {
        private val VID = setOf("mp4", "m4v", "webm", "mov", "mkv", "ogv", "3gp")

        fun sniff(u: String): String? {
            if (!(u.startsWith("http://") || u.startsWith("https://"))) return null
            val p = u.substringBefore('#').substringBefore('?').lowercase(Locale.US)
            val e = p.substringAfterLast('.', "")
            return when {
                e in VID -> "video"
                e == "m3u8" -> "hls"
                e == "mpd" -> "dash"
                else -> null
            }
        }

        private const val SCAN_JS = """(function(){var o=[],seen={};
function add(u,k,t){try{u=new URL(u,location.href).href}catch(e){return}if(seen[u])return;seen[u]=1;
if(/^blob:/i.test(u))k='blob';else if(k==='video'){if(/\.m3u8/i.test(u))k='hls';else if(/\.mpd/i.test(u))k='dash'}
o.push({u:u,k:k,t:(t||'').slice(0,80)})}
document.querySelectorAll('video').forEach(function(v){var s=v.currentSrc||v.src;if(s)add(s,'video',document.title);
v.querySelectorAll('source').forEach(function(x){if(x.src)add(x.src,'video',document.title)})});
document.querySelectorAll('meta[property^="og:video"]').forEach(function(m){if(m.content)add(m.content,'video',document.title)});
function ext(u){return u.split('#')[0].split('?')[0].split('.').pop().toLowerCase()}
var V={mp4:1,webm:1,mov:1,m4v:1};
document.querySelectorAll('a[href]').forEach(function(a){if(V[ext(a.href)])add(a.href,'video',a.textContent.trim())});
try{performance.getEntriesByType('resource').forEach(function(e){var x=ext(e.name);if(V[x]||x==='m3u8'||x==='mpd')add(e.name,'video','')})}catch(e){}
document.querySelectorAll('img').forEach(function(i){if(i.naturalWidth>=200&&i.naturalHeight>=200&&i.currentSrc)add(i.currentSrc,'image',i.alt||'')});
return JSON.stringify(o.slice(0,80))})()"""
    }

    private fun lp(): FrameLayout.LayoutParams {
        val p = FrameLayout.LayoutParams(maxOf(bw, 1), maxOf(bh, 1))
        p.leftMargin = bx
        p.topMargin = by
        return p
    }

    private fun applyGray(v: WebView) {
        if (grayOn) v.setLayerType(View.LAYER_TYPE_HARDWARE, grayPaint)
        else v.setLayerType(View.LAYER_TYPE_NONE, null)
    }

    private fun hostOf(url: String?): String? =
        try { Uri.parse(url ?: "").host?.lowercase(Locale.US) } catch (_: Exception) { null }

    @SuppressLint("SetJavaScriptEnabled")
    private fun makeTab(inc: Boolean): Tab {
        val v = WebView(act)
        val t = Tab(v, inc)
        v.setBackgroundColor(0xFFFFFFFF.toInt())
        v.overScrollMode = View.OVER_SCROLL_NEVER
        // Make sure a tap in the page always moves input focus to it (not to the launcher's own view underneath).
        v.isFocusable = true
        v.isFocusableInTouchMode = true
        v.setOnTouchListener { view, ev -> if (ev.actionMasked == MotionEvent.ACTION_DOWN && !view.hasFocus()) view.requestFocus(); false }
        val s = v.settings
        s.javaScriptEnabled = true
        s.domStorageEnabled = true
        s.allowFileAccess = false
        s.allowContentAccess = false
        s.setSupportZoom(true)
        s.builtInZoomControls = true
        s.displayZoomControls = false
        s.useWideViewPort = true
        s.loadWithOverviewMode = true
        s.mixedContentMode = WebSettings.MIXED_CONTENT_NEVER_ALLOW
        if (inc) {
            s.cacheMode = WebSettings.LOAD_NO_CACHE
            @Suppress("DEPRECATION")
            s.saveFormData = false
            s.setGeolocationEnabled(false)
        }
        CookieManager.getInstance().setAcceptThirdPartyCookies(v, false)

        v.webViewClient = object : WebViewClient() {
            override fun shouldOverrideUrlLoading(view: WebView?, r: WebResourceRequest?): Boolean {
                val sc = r?.url?.scheme ?: return true
                return !(sc == "http" || sc == "https")   // block intent:, file:, javascript: ...
            }

            override fun shouldInterceptRequest(view: WebView?, r: WebResourceRequest?): WebResourceResponse? {
                val u = r?.url?.toString() ?: return null
                val k = sniff(u)
                if (k != null) act.runOnUiThread {
                    if (t.media.size < 60 && !t.media.containsKey(u)) {
                        t.media[u] = k
                        push()
                    }
                }
                return null   // never alters the request
            }

            override fun onPageStarted(view: WebView?, url: String?, favicon: Bitmap?) {
                t.url = url ?: t.url
                t.progress = 5
                t.media.clear()
                // A new page means the old text field is gone: reset the keyboard's link to this view so it re-attaches cleanly.
                if (view != null && view.hasFocus()) try { (act.getSystemService(Context.INPUT_METHOD_SERVICE) as InputMethodManager).restartInput(view) } catch (_: Exception) {}
                if (inc) hostOf(url)?.let { incHosts.add(it) }
                push()
            }

            override fun onPageFinished(view: WebView?, url: String?) {
                t.url = url ?: t.url
                t.progress = 100
                push()
            }

            override fun doUpdateVisitedHistory(view: WebView?, url: String?, isReload: Boolean) {
                t.url = url ?: t.url
                if (inc) hostOf(url)?.let { incHosts.add(it) }
                push()
            }
        }
        v.webChromeClient = object : WebChromeClient() {
            override fun onReceivedTitle(view: WebView?, title: String?) {
                t.title = title ?: ""
                push()
            }

            override fun onProgressChanged(view: WebView?, newProgress: Int) {
                t.progress = newProgress
                push()
            }
        }
        v.setDownloadListener { url, _, _, _, _ ->
            try {
                act.startActivity(Intent(Intent.ACTION_VIEW, Uri.parse(url)).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
            } catch (_: Exception) {}
        }
        // Rounded corners to match the launcher's cards.
        v.outlineProvider = object : ViewOutlineProvider() {
            override fun getOutline(view: View, outline: Outline) {
                outline.setRoundRect(0, 0, view.width, view.height, 18f * dens)
            }
        }
        v.clipToOutline = true
        applyGray(v)
        v.visibility = View.GONE
        root.addView(v, lp())
        return t
    }

    private fun addTab(inc: Boolean) {
        tabs.add(makeTab(inc))
        cur = tabs.size - 1
        sync()
        push()
    }

    private fun sync() {
        tabs.forEachIndexed { i, t ->
            val on = shown && i == cur
            t.web.visibility = if (on) View.VISIBLE else View.GONE
            if (on) t.web.onResume() else t.web.onPause()
        }
    }

    /** x/y/w/h are CSS pixels measured from the launcher page; the WebView fills the screen 1:1. */
    fun bounds(x: Int, y: Int, w: Int, h: Int) {
        val d = dens
        bx = (x * d).toInt()
        by = (y * d).toInt()
        bw = (w * d).toInt()
        bh = (h * d).toInt()
        tabs.forEach { it.web.layoutParams = lp() }
    }

    fun visible(v: Boolean) {
        shown = v
        sync()
    }

    fun gray(on: Boolean) {
        grayOn = on
        tabs.forEach { applyGray(it.web) }
    }

    fun load(url: String) {
        if (!(url.startsWith("https://") || url.startsWith("http://"))) return
        if (cur < 0) addTab(false)
        tabs[cur].web.loadUrl(url)
    }

    fun newTab(url: String, inc: Boolean) {
        addTab(inc)
        if (url.isNotEmpty()) load(url)
    }

    fun cmd(c: String, arg: Int) {
        val t = tabs.getOrNull(cur)
        when (c) {
            "back" -> t?.web?.let { if (it.canGoBack()) it.goBack() }
            "fwd" -> t?.web?.let { if (it.canGoForward()) it.goForward() }
            "reload" -> t?.web?.reload()
            "stop" -> t?.web?.stopLoading()
            "switch" -> if (arg in tabs.indices) {
                cur = arg
                sync()
                push()
            }
            "close" -> closeTab(arg)
            "closeinc" -> closeInc()
            "console" -> console()
            "consoleoff" -> consoleOff()
            "scan" -> scan()
        }
    }

    private fun closeTab(i: Int) {
        if (i !in tabs.indices) return
        val t = tabs.removeAt(i)
        root.removeView(t.web)
        t.web.destroy()
        cur = when {
            tabs.isEmpty() -> -1
            i < cur -> cur - 1
            else -> minOf(cur, tabs.size - 1)
        }
        if (t.inc && tabs.none { it.inc }) wipePrivate()
        sync()
        push()
    }

    private fun closeInc() {
        for (i in tabs.indices.reversed()) if (tabs[i].inc) closeTab(i)
    }

    /** Erase cookies and web storage for every site opened in private tabs. */
    private fun wipePrivate() {
        val cm = CookieManager.getInstance()
        val ws = WebStorage.getInstance()
        for (h in incHosts) {
            val parts = h.split('.')
            val doms = ArrayList<String>()
            for (i in 0..maxOf(parts.size - 2, 0)) doms.add(parts.subList(i, parts.size).joinToString("."))
            val names = (cm.getCookie("https://$h") ?: "").split(';').map { it.substringBefore('=').trim() }.filter { it.isNotEmpty() }
            for (n in names) {
                cm.setCookie("https://$h", "$n=; Max-Age=0; Path=/")
                for (d in doms) {
                    cm.setCookie("https://$d", "$n=; Max-Age=0; Path=/; Domain=.$d")
                    cm.setCookie("https://$d", "$n=; Max-Age=0; Path=/; Domain=$d")
                }
            }
            ws.deleteOrigin("https://$h")
        }
        cm.flush()
        incHosts.clear()
        tabs.firstOrNull()?.web?.let {
            it.clearCache(true)
            @Suppress("DEPRECATION")
            it.clearFormData()
        }
    }

    /** Eruda devtools (Console, Elements, Network, Sources), bundled with the app so it opens instantly and works on any site.
     *  Its own text box is switched off: typing happens in the launcher's e-ink keyboard bar (see [eval]), because a text field
     *  inside a page is exactly where Android keyboards stall. */
    private fun console() {
        val v = tabs.getOrNull(cur)?.web ?: return
        val src = try {
            act.assets.open("js/eruda.min.js").bufferedReader().use { it.readText() }
        } catch (_: Exception) { null }
        val go = "var o={tool:['console','network','elements','resources','info'],autoScale:false,defaults:{displaySize:58,transparency:1,theme:'Light'}};" +
            "function go(){try{if(!eruda._isInit)eruda.init(o);eruda.get('console').config.set('jsExecution',false);" +
            "try{eruda._entryBtn._\$el.hide()}catch(e){}eruda.show();eruda.show('console')}catch(e){}}"
        val code = if (src != null) {
            // 'define/module/exports' are shadowed so pages that ship an AMD/CommonJS loader cannot swallow the library
            "(function(){var define,module,exports;" + go + "if(window.eruda){go();return}try{" + src + "\n;go()}catch(e){}})()"
        } else {
            "(function(){" + go + "if(window.eruda){go();return}var s=document.createElement('script');" +
                "s.src='https://cdn.jsdelivr.net/npm/eruda@3.0.1/eruda.min.js';" +
                "s.onload=go;(document.body||document.documentElement).appendChild(s)})()"
        }
        v.evaluateJavascript(code, null)
    }

    /** Close the in-page console completely (panel and floating button). */
    private fun consoleOff() {
        tabs.getOrNull(cur)?.web?.evaluateJavascript(
            "(function(){try{if(window.eruda&&eruda._isInit){eruda.hide();eruda.destroy()}}catch(e){}})()", null)
    }

    /** Run a line typed in the launcher's console bar inside the current page; the result lands in the console log. */
    fun eval(code: String) {
        val v = tabs.getOrNull(cur)?.web ?: return
        val q = org.json.JSONObject.quote(code)
        v.evaluateJavascript(
            "(function(){var c=" + q + ";console.log('\\u203a '+c);try{var r=(0,eval)(c);" +
                "if(r&&typeof r.then==='function'){r.then(function(x){console.log(x)},function(e){console.error(e)})}else{console.log(r)}}" +
                "catch(e){console.error(e)}})()", null)
    }

    /** Look for videos and images on the page (DOM + network sightings) and hand the list to the UI. */
    private fun scan() {
        val t = tabs.getOrNull(cur)
        if (t == null) {
            mediaOut("[]")
            return
        }
        t.web.evaluateJavascript(SCAN_JS) { raw ->
            val out = JSONArray()
            val seen = HashSet<String>()
            try {
                val s = JSONTokener(raw ?: "null").nextValue()
                if (s is String) {
                    val a = JSONArray(s)
                    for (i in 0 until a.length()) {
                        val o = a.getJSONObject(i)
                        if (seen.add(o.getString("u"))) out.put(o)
                    }
                }
            } catch (_: Exception) {}
            for ((u, k) in t.media) if (seen.add(u)) out.put(JSONObject().put("u", u).put("k", k).put("t", t.title))
            mediaOut(out.toString())
        }
    }

    private fun mediaOut(json: String) {
        act.js("window.__brMedia&&window.__brMedia(" + JSONObject.quote(json) + ")")
    }

    /** Save one direct media URL into the vault. Progress comes back through window.__brSave. */
    fun save(id: String, url: String, title: String, dest: String = "vault") {
        val t = tabs.getOrNull(cur)
        val ua = t?.web?.settings?.userAgentString ?: ""
        val toPhone = dest == "phone"
        MediaVault.download(act, id, url, t?.url ?: "", ua, title) { o ->
            if (toPhone && o.optBoolean("done")) {
                /* "Phone": copy into the gallery (Movies / Pictures / Clinton Browser), then drop the private copy */
                val name = o.optString("name")
                val ok = MediaVault.export(act, name, "Clinton Browser")
                if (ok) MediaVault.delete(act, name)
                o.put("phone", ok)
                if (!ok) o.put("note", "Saved to the vault instead (saving to the gallery needs Android 10 or newer)")
            }
            act.js("window.__brSave&&window.__brSave(" + JSONObject.quote(o.toString()) + ")")
        }
    }

    private fun push() {
        val arr = JSONArray()
        tabs.forEach {
            arr.put(JSONObject().put("t", it.title).put("u", it.url).put("p", it.progress).put("i", it.inc).put("m", it.media.size))
        }
        val c = tabs.getOrNull(cur)
        val o = JSONObject()
            .put("cur", cur)
            .put("tabs", arr)
            .put("back", c?.web?.canGoBack() ?: false)
            .put("fwd", c?.web?.canGoForward() ?: false)
        act.js("window.__brState&&window.__brState(" + JSONObject.quote(o.toString()) + ")")
    }

    fun destroy() {
        val hadPrivate = tabs.any { it.inc }
        if (hadPrivate) try { wipePrivate() } catch (_: Throwable) {}
        tabs.forEach { try { it.web.destroy() } catch (_: Throwable) {} }
        tabs.clear()
    }
}
