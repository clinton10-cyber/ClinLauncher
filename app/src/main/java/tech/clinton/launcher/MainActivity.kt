package tech.clinton.launcher

import android.annotation.SuppressLint
import android.app.Activity
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.drawable.AdaptiveIconDrawable
import android.graphics.drawable.ColorDrawable
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.util.LruCache
import android.view.Gravity
import android.view.View
import android.view.WindowInsets
import android.view.WindowInsetsController
import android.view.WindowManager
import android.view.ViewGroup
import android.widget.FrameLayout
import android.widget.MediaController
import android.widget.TextView
import android.widget.Toast
import android.widget.VideoView
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient
import java.io.ByteArrayInputStream
import java.io.File
import java.io.ByteArrayOutputStream
import org.json.JSONObject

/**
 * ClinLauncher host activity. The whole interface is the e-ink web UI in /assets,
 * served from a private https origin so it can use fetch(), fonts and app icons.
 */
class MainActivity : Activity() {

    lateinit var web: WebView
    lateinit var browser: BrowserHost
    private lateinit var stage: FrameLayout
    private var vaultPlayer: FrameLayout? = null
    private var vaultVideo: VideoView? = null
    private var night = false
    private var lastTop = 0
    var csbH = 16
    private var lastBottom = 0
    var statusHidden = true
    private var bridgeRef: Bridge? = null
    private val origin = "clin.local"
    private val iconCache = LruCache<String, ByteArray>(160)
    @Volatile private var otaPending = false
    private var startedAt = 0L

    private val systemReceiver = object : BroadcastReceiver() {
        override fun onReceive(context: Context?, intent: Intent?) {
            when (intent?.action) {
                Intent.ACTION_SCREEN_OFF -> {
                    js("window.__screenOff&&window.__screenOff()")
                    if (otaPending) { otaPending = false; web.post { web.reload() } }
                }
                else -> js("window.__appsChanged&&window.__appsChanged()")
            }
        }
    }

    @SuppressLint("SetJavaScriptEnabled", "ClickableViewAccessibility")
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        startedAt = System.currentTimeMillis()
        OtaUpdater.onAppStart(this)

        statusHidden = getSharedPreferences("clin", Context.MODE_PRIVATE).getBoolean("csb", true)
        csbH = getSharedPreferences("clin", Context.MODE_PRIVATE).getInt("csbh", 16)
        if (Build.VERSION.SDK_INT >= 28) {
            window.attributes = window.attributes.also {
                it.layoutInDisplayCutoutMode = WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES
            }
        }
        window.addFlags(WindowManager.LayoutParams.FLAG_DRAWS_SYSTEM_BAR_BACKGROUNDS)
        window.statusBarColor = 0
        window.navigationBarColor = 0
        if (Build.VERSION.SDK_INT >= 29) window.isNavigationBarContrastEnforced = false

        web = WebView(this)
        web.overScrollMode = View.OVER_SCROLL_NEVER
        web.isVerticalScrollBarEnabled = false
        web.isHorizontalScrollBarEnabled = false
        web.isLongClickable = false
        web.setOnLongClickListener { true }
        web.isHapticFeedbackEnabled = false

        val s = web.settings
        s.javaScriptEnabled = true
        s.domStorageEnabled = true
        s.allowFileAccess = false
        s.allowContentAccess = false
        s.setSupportZoom(false)
        s.builtInZoomControls = false
        s.textZoom = 100
        s.cacheMode = WebSettings.LOAD_DEFAULT
        s.mediaPlaybackRequiresUserGesture = true

        val bridge = Bridge(this)
        this.bridgeRef = bridge
        web.addJavascriptInterface(bridge, "ClinBridge")
        web.addJavascriptInterface(PhoneTools(this), "ClinPhone")
        web.addJavascriptInterface(NoteAudio(this), "ClinNoteAudio")
        web.webViewClient = object : WebViewClient() {
            override fun shouldInterceptRequest(view: WebView?, request: WebResourceRequest?): WebResourceResponse? {
                val u = request?.url ?: return null
                if (u.host != origin) return null
                val p = u.path ?: "/"
                if (p.startsWith("/vaultthumb/")) return MediaVault.serveThumb(this@MainActivity, p.removePrefix("/vaultthumb/"))
                // Private media vault files (Clinton Browser), with Range support so video can seek.
                if (p.startsWith("/vault/")) return MediaVault.serve(this@MainActivity, p.removePrefix("/vault/"), request.requestHeaders?.get("Range"))
                return serve(u)
            }

            override fun shouldOverrideUrlLoading(view: WebView?, request: WebResourceRequest?): Boolean {
                // Never navigate away from the launcher UI.
                return true
            }

            override fun onPageFinished(view: WebView?, url: String?) {
                pushInsets()
            }
        }

        // Lets the launcher's own Camera use the live camera feed (only when the Android CAMERA permission is granted)
        web.webChromeClient = object : android.webkit.WebChromeClient() {
            override fun onPermissionRequest(request: android.webkit.PermissionRequest) {
                runOnUiThread {
                    val cam = checkSelfPermission(android.Manifest.permission.CAMERA) == android.content.pm.PackageManager.PERMISSION_GRANTED
                    val mic = checkSelfPermission(android.Manifest.permission.RECORD_AUDIO) == android.content.pm.PackageManager.PERMISSION_GRANTED
                    val ok = request.resources.filter {
                        (it == android.webkit.PermissionRequest.RESOURCE_VIDEO_CAPTURE && cam) ||
                            (it == android.webkit.PermissionRequest.RESOURCE_AUDIO_CAPTURE && mic)
                    }.toTypedArray()
                    if (ok.isNotEmpty() && request.origin.host == origin) request.grant(ok) else request.deny()
                }
            }
        }

        // Root frame: the launcher UI, with Clinton Browser's page WebViews laid over it on demand.
        val root = FrameLayout(this)
        stage = root
        root.addView(web, FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT))
        browser = BrowserHost(this, root)
        setContentView(root)
        applySystemUi()

        window.decorView.setOnApplyWindowInsetsListener { v, ins ->
            val d = resources.displayMetrics.density
            val top: Int
            val bottom: Int
            if (Build.VERSION.SDK_INT >= 30) {
                val b = ins.getInsets(WindowInsets.Type.systemBars() or WindowInsets.Type.displayCutout())
                top = b.top
                bottom = b.bottom
            } else {
                @Suppress("DEPRECATION")
                top = ins.systemWindowInsetTop
                @Suppress("DEPRECATION")
                bottom = ins.systemWindowInsetBottom
            }
            lastTop = top
            // Ignore the keyboard growing the bottom inset on older Android.
            if (bottom < (160 * d).toInt()) lastBottom = bottom
            pushInsets()
            v.onApplyWindowInsets(ins)
        }

        val f = IntentFilter().apply {
            addAction(Intent.ACTION_SCREEN_OFF)
        }
        reg(f)
        val pf = IntentFilter().apply {
            addAction(Intent.ACTION_PACKAGE_ADDED)
            addAction(Intent.ACTION_PACKAGE_REMOVED)
            addAction(Intent.ACTION_PACKAGE_CHANGED)
            addDataScheme("package")
        }
        reg(pf)

        ClinNotificationListener.onChange = { js("window.__notifChanged&&window.__notifChanged()") }
        ClinNotificationListener.onPosted = { sbn ->
            bridge.postedJson(sbn)?.let { j ->
                js("window.__notifPosted&&window.__notifPosted(${JSONObject.quote(j)})")
            }
        }

        web.loadUrl("https://$origin/index.html")
        checkOta(false)
    }

    /** Pull the latest UI from GitHub when online; applied live, no reinstall. */
    fun checkOta(force: Boolean) {
        OtaUpdater.check(this, force) { updated ->
            if (updated) {
                // Fresh launch: reload right away. Otherwise wait for the next screen-off.
                if (force || System.currentTimeMillis() - startedAt < 30000) web.post { web.reload() }
                else otaPending = true
            }
        }
    }

    private fun reg(f: IntentFilter) {
        if (Build.VERSION.SDK_INT >= 33) {
            registerReceiver(systemReceiver, f, Context.RECEIVER_NOT_EXPORTED)
        } else {
            registerReceiver(systemReceiver, f)
        }
    }

    fun js(code: String) {
        web.post { web.evaluateJavascript(code, null) }
    }

    private fun pushInsets() {
        val d = resources.displayMetrics.density
        val raw = (lastTop / d).toInt()
        val t = if (statusHidden) maxOf(raw, csbH) else raw   // Clin's own bar sits inside the status-bar area, text centred
        val b = (lastBottom / d).toInt()
        js(
            "(function(){var r=document.documentElement.style;" +
                "r.setProperty('--rst','${raw}px');" +
                "r.setProperty('--st','${t}px');r.setProperty('--sb','${b}px');})()"
        )
    }

    /** Hide Android's own status bar (time, network, battery) so Clin's bar replaces it. */
    fun applyStatusHidden(h: Boolean) {
        statusHidden = h
        getSharedPreferences("clin", Context.MODE_PRIVATE).edit().putBoolean("csb", h).apply()
        applySystemUi()
        window.decorView.requestApplyInsets()
        pushInsets()
    }

    fun applyStatusBg() { applySystemUi() }

    fun setCsbHeight(h: Int) {
        csbH = h.coerceIn(12, 40)
        getSharedPreferences("clin", Context.MODE_PRIVATE).edit().putInt("csbh", csbH).apply()
        pushInsets()
    }

    /** Launcher background colour: a season's colour when one is active, otherwise paper / night. */
    private fun paperBg(): Int {
        val def = if (night) 0xFF121212.toInt() else 0xFFF1EFE8.toInt()
        val s = getSharedPreferences("clin", Context.MODE_PRIVATE).getString("paper_bg", "") ?: ""
        return try { if (s.isNotEmpty()) android.graphics.Color.parseColor(s) else def } catch (_: Throwable) { def }
    }

    fun setPaperColor(c: String) {
        getSharedPreferences("clin", Context.MODE_PRIVATE).edit().putString("paper_bg", c).apply()
        applySystemUi()
    }

    fun setNight(n: Boolean) {
        night = n
        getSharedPreferences("clin", Context.MODE_PRIVATE).edit().putBoolean("night", n).apply()
        applySystemUi()
        applyWallpaper()
    }

    /**
     * Keep the phone's wallpaper a flat paper (light) or ink (dark) colour identical to the launcher's own background,
     * so any gap (app-open animations, edges, behind the bars) looks like part of the launcher. Home + lock screens.
     */
    fun applyWallpaper() {
        val p = getSharedPreferences("clin", Context.MODE_PRIVATE)
        if (!p.getBoolean("wpm", true)) return
        val f = java.io.File(filesDir, if (night) "wp_night.png" else "wp_light.png")
        val key = (if (night) "n" else "l") + (if (f.exists()) f.lastModified() else 0L)
        if (p.getString("wp_last", "") == key) return
        Thread {
            try {
                val flat = android.graphics.Bitmap.createBitmap(64, 128, android.graphics.Bitmap.Config.ARGB_8888)
                flat.eraseColor(paperBg())
                val bmp = (if (f.exists()) android.graphics.BitmapFactory.decodeFile(f.absolutePath) else null) ?: flat
                val wm = android.app.WallpaperManager.getInstance(this)
                if (Build.VERSION.SDK_INT >= 24) wm.setBitmap(bmp, null, true, android.app.WallpaperManager.FLAG_SYSTEM or android.app.WallpaperManager.FLAG_LOCK)
                else wm.setBitmap(bmp)
                p.edit().putString("wp_last", key).apply()
            } catch (_: Throwable) {}
        }.start()
    }

    /** Store the launcher background picture for one theme and use it as the wallpaper when that theme is active. */
    fun setWallpaperImage(b64: String, forNight: Boolean) {
        try {
            val bytes = android.util.Base64.decode(b64, android.util.Base64.DEFAULT)
            val f = java.io.File(filesDir, if (forNight) "wp_night.png" else "wp_light.png")
            if (f.exists() && f.length() == bytes.size.toLong() && f.readBytes().contentEquals(bytes)) { runOnUiThread { applyWallpaper() }; return }
            f.writeBytes(bytes)
            runOnUiThread { if (forNight == night) applyWallpaper() }
        } catch (_: Throwable) {}
    }

    fun setWallpaperMatch(on: Boolean) {
        val p = getSharedPreferences("clin", Context.MODE_PRIVATE)
        p.edit().putBoolean("wpm", on).putString("wp_last", "").apply()
        if (on) applyWallpaper()
    }

    @Suppress("DEPRECATION")
    private fun applySystemUi() {
        val sbg = getSharedPreferences("clin", Context.MODE_PRIVATE).getString("sbg", "auto")
        // dark icons on a white or paper bar, light icons on a black or night bar
        val lightBar = when (sbg) { "white" -> true; "black" -> false; else -> !night }
        window.statusBarColor = when (sbg) {
            "white" -> 0xFFFFFFFF.toInt()
            "black" -> 0xFF000000.toInt()
            else -> 0
        }
        window.navigationBarColor = 0

        if (Build.VERSION.SDK_INT >= 30) {
            // Modern path: WindowInsetsController reliably hides the system status bar
            window.setDecorFitsSystemWindows(false)
            val c = window.insetsController
            if (c != null) {
                c.systemBarsBehavior = WindowInsetsController.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE
                if (statusHidden) {
                    c.hide(WindowInsets.Type.statusBars())
                } else {
                    c.show(WindowInsets.Type.statusBars())
                }
                // Keep the navigation bar visible (gesture bar / buttons) but draw edge-to-edge
                c.show(WindowInsets.Type.navigationBars())
                val appearance = (if (lightBar) WindowInsetsController.APPEARANCE_LIGHT_STATUS_BARS else 0) or
                    (if (!night) WindowInsetsController.APPEARANCE_LIGHT_NAVIGATION_BARS else 0)
                c.setSystemBarsAppearance(
                    appearance,
                    WindowInsetsController.APPEARANCE_LIGHT_STATUS_BARS or
                        WindowInsetsController.APPEARANCE_LIGHT_NAVIGATION_BARS
                )
            }
        } else {
            var f = View.SYSTEM_UI_FLAG_LAYOUT_STABLE or
                View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN or
                View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION
            if (!night) f = f or View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR
            if (lightBar) f = f or View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR
            if (statusHidden) {
                f = f or View.SYSTEM_UI_FLAG_FULLSCREEN or View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY
                window.addFlags(WindowManager.LayoutParams.FLAG_FULLSCREEN)
            } else {
                window.clearFlags(WindowManager.LayoutParams.FLAG_FULLSCREEN)
            }
            window.decorView.systemUiVisibility = f
        }

        val bg = paperBg()
        window.setBackgroundDrawable(ColorDrawable(bg))
        web.setBackgroundColor(bg)
    }

    override fun onWindowFocusChanged(hasFocus: Boolean) {
        super.onWindowFocusChanged(hasFocus)
        // Re-hide after the system briefly shows bars (notifications, volume, etc.)
        if (hasFocus) applySystemUi()
    }

    /** Distress gesture also works while Clin itself is in front (the accessibility service covers every other case). */
    override fun dispatchKeyEvent(ev: android.view.KeyEvent): Boolean {
        try { Distress.onKey(this, ev) } catch (_: Throwable) {}
        return super.dispatchKeyEvent(ev)
    }

    override fun onResume() {
        super.onResume()
        applySystemUi()
        checkOta(false)
        js("window.__resume&&window.__resume()")
    }

    override fun onPause() {
        try { vaultVideo?.pause() } catch (_: Exception) {}
        super.onPause()
    }

    override fun onNewIntent(intent: Intent?) {
        super.onNewIntent(intent)
        setIntent(intent)
        if (intent?.getBooleanExtra("clin_assist", false) == true && AssistHook.consume()) {
            js("window.__assist&&window.__assist()")
            return
        }
        if (intent?.hasCategory(Intent.CATEGORY_HOME) == true) {
            closeVaultPlayer()
            if (GlanceHook.consume()) js("window.__screenOff&&window.__screenOff()")
            else if (RecentsHook.consume()) js("window.__openRecents&&window.__openRecents()")
            else js("window.__home&&window.__home()")
        }
    }

    @Deprecated("Deprecated in Java")
    override fun onBackPressed() {
        if (closeVaultPlayer()) return
        // The launcher never closes; the web UI decides what "back" means.
        js("window.__back&&window.__back()")
    }

    override fun onRequestPermissionsResult(requestCode: Int, permissions: Array<out String>, grantResults: IntArray) {
        super.onRequestPermissionsResult(requestCode, permissions, grantResults)
        try {
            val ed = getSharedPreferences("clin", MODE_PRIVATE).edit()
            for (i in permissions.indices) {
                val p = permissions[i]
                if (grantResults.getOrNull(i) == android.content.pm.PackageManager.PERMISSION_GRANTED) ed.remove("blocked_$p")
                else if (!shouldShowRequestPermissionRationale(p)) ed.putBoolean("blocked_$p", true)
            }
            ed.apply()
        } catch (_: Throwable) {}
        js("window.__resume&&window.__resume()")
    }

    override fun onDestroy() {
        closeVaultPlayer()
        ClinNotificationListener.onChange = null
        ClinNotificationListener.onPosted = null
        try { unregisterReceiver(systemReceiver) } catch (_: Exception) {}
        try { bridgeRef?.releaseSpeaker() } catch (_: Throwable) {}
        try { browser.destroy() } catch (_: Throwable) {}
        web.destroy()
        super.onDestroy()
    }

    // ---- Local content server (assets + app icons) -------------------------------------

    /** Play a vault video with the system player. The page's video tag cannot open these files. */
    fun playVault(name: String): Boolean {
        val f = MediaVault.resolve(this, name) ?: return false
        runOnUiThread { showVault(f) }
        return true
    }

    fun closeVaultPlayer(): Boolean {
        if (vaultPlayer == null) return false
        val go = {
            try { vaultVideo?.stopPlayback() } catch (_: Exception) {}
            vaultPlayer?.let { if (::stage.isInitialized) stage.removeView(it) }
            vaultPlayer = null
            vaultVideo = null
        }
        if (android.os.Looper.myLooper() == android.os.Looper.getMainLooper()) go() else runOnUiThread { go() }
        return true
    }

    private fun showVault(f: File) {
        closeVaultPlayer()
        val frame = FrameLayout(this)
        frame.setBackgroundColor(Color.BLACK)
        frame.elevation = 80f
        val vv = VideoView(this)
        vv.keepScreenOn = true
        frame.addView(vv, FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT, Gravity.CENTER))
        val close = TextView(this)
        close.text = "Close"
        close.setTextColor(Color.WHITE)
        close.textSize = 16f
        close.setPadding(48, lastTop + 36, 48, 36)
        close.setOnClickListener { closeVaultPlayer() }
        frame.addView(close, FrameLayout.LayoutParams(ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT, Gravity.TOP or Gravity.END))
        stage.addView(frame, FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT))
        frame.bringToFront()
        vaultPlayer = frame
        vaultVideo = vv
        val mc = MediaController(this)
        try {
            vv.setMediaController(mc)
            mc.setAnchorView(vv)
        } catch (_: Exception) {}
        vv.setOnPreparedListener { mp ->
            val vw = mp.videoWidth
            val vh = mp.videoHeight
            val sw = frame.width
            val sh = frame.height
            if (vw > 0 && vh > 0 && sw > 0 && sh > 0) {
                val scale = minOf(sw.toFloat() / vw, sh.toFloat() / vh)
                val lp = vv.layoutParams as FrameLayout.LayoutParams
                lp.width = (vw * scale).toInt().coerceAtLeast(1)
                lp.height = (vh * scale).toInt().coerceAtLeast(1)
                lp.gravity = Gravity.CENTER
                vv.layoutParams = lp
            }
            mp.start()
        }
        vv.setOnErrorListener { _, _, _ ->
            Toast.makeText(this, "This video cannot play on this phone", Toast.LENGTH_LONG).show()
            closeVaultPlayer()
            true
        }
        vv.setVideoPath(f.absolutePath)
        vv.start()
    }

    private fun serve(u: Uri): WebResourceResponse {
        val path = u.path ?: "/"
        if (path.startsWith("/icons/")) return serveIcon(path.removePrefix("/icons/"))
        val name = if (path == "/" || path.isEmpty()) "index.html" else path.removePrefix("/")
        return try {
            val od = OtaUpdater.otaDir(this)
            val of = File(od, name)
            val stream = if (of.isFile && of.canonicalPath.startsWith(od.canonicalPath + File.separator))
                of.inputStream() else assets.open(name)
            val mime = mimeFor(name)
            val enc = if (mime.startsWith("text/") || mime.contains("javascript") || mime.contains("json")) "utf-8" else null
            WebResourceResponse(mime, enc, stream)
        } catch (e: Exception) {
            notFound()
        }
    }

    private fun notFound() = WebResourceResponse(
        "text/plain", "utf-8", 404, "Not Found", emptyMap(), ByteArrayInputStream(ByteArray(0))
    )

    private fun mimeFor(n: String) = when (n.substringAfterLast('.', "").lowercase()) {
        "html" -> "text/html"
        "js" -> "application/javascript"
        "css" -> "text/css"
        "json" -> "application/json"
        "woff2" -> "font/woff2"
        "png" -> "image/png"
        "svg" -> "image/svg+xml"
        else -> "application/octet-stream"
    }

    /** /icons/mono/<pkg>.png -> themed (single colour) icon, 404 if the app has none.
     *  /icons/full/<pkg>.png -> the regular icon. */
    private fun serveIcon(rest: String): WebResourceResponse {
        val mono = rest.startsWith("mono/")
        val pkg = rest.substringAfter('/').removeSuffix(".png")
        var bytes = iconCache.get(rest)
        if (bytes == null) {
            bytes = try { renderIcon(pkg, mono) } catch (_: Throwable) { null }
            if (bytes != null) iconCache.put(rest, bytes)
        }
        if (bytes == null) return notFound()
        return WebResourceResponse(
            "image/png", null, 200, "OK",
            mapOf("Cache-Control" to "max-age=600"), ByteArrayInputStream(bytes)
        )
    }

    private fun renderIcon(pkg: String, mono: Boolean): ByteArray? {
        val d = packageManager.getApplicationIcon(pkg)
        val out = ByteArrayOutputStream()
        if (mono) {
            if (Build.VERSION.SDK_INT < 33 || d !is AdaptiveIconDrawable) return null
            val m = d.monochrome ?: return null
            val md = m.mutate()
            md.setTint(0xFF121212.toInt())
            val full = Bitmap.createBitmap(324, 324, Bitmap.Config.ARGB_8888)
            md.setBounds(0, 0, 324, 324)
            md.draw(Canvas(full))
            // Adaptive icons keep the safe zone in the middle 2/3.
            val cropped = Bitmap.createBitmap(full, 54, 54, 216, 216)
            cropped.compress(Bitmap.CompressFormat.PNG, 100, out)
        } else {
            val bmp = Bitmap.createBitmap(192, 192, Bitmap.Config.ARGB_8888)
            d.setBounds(0, 0, 192, 192)
            d.draw(Canvas(bmp))
            bmp.compress(Bitmap.CompressFormat.PNG, 100, out)
        }
        return out.toByteArray()
    }
}
