package tech.clinton.launcher

import android.Manifest
import android.app.Notification
import android.app.NotificationManager
import android.bluetooth.BluetoothManager
import android.content.ClipboardManager
import android.content.ContentUris
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.content.pm.PackageManager
import android.hardware.camera2.CameraCharacteristics
import android.hardware.camera2.CameraManager
import android.location.Location
import android.location.LocationManager
import android.net.Uri
import android.net.wifi.WifiManager
import android.os.BatteryManager
import android.content.ComponentName
import android.os.Build
import android.provider.AlarmClock
import android.provider.CalendarContract
import android.provider.MediaStore
import android.provider.Settings
import android.service.notification.StatusBarNotification
import android.view.HapticFeedbackConstants
import android.webkit.JavascriptInterface
import org.json.JSONArray
import org.json.JSONObject
import java.util.UUID
import java.util.Calendar

/** Everything the web UI can ask the phone to do. All methods return JSON strings. */
class Bridge(private val a: MainActivity) {

    private val prefs = a.getSharedPreferences("clin", Context.MODE_PRIVATE)

    init { migrateOldKey() }

    private fun ui(block: () -> Unit) = a.runOnUiThread { block() }

    private fun start(i: Intent) {
        i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        try { a.startActivity(i) } catch (_: Exception) {}
    }

    // ---- Apps ----------------------------------------------------------------------------

    // ---- Recent apps (usage-stats based; Android gives launchers no task list) ---------------

    // ---- System keyboard (Clinton Tech e-ink keyboard as the phone's keyboard) ---------------
    @JavascriptInterface
    fun imeState(): String = try {
        val id = ComponentName(a, ClinKeyboardService::class.java).flattenToShortString()
        val imm = a.getSystemService(Context.INPUT_METHOD_SERVICE) as android.view.inputmethod.InputMethodManager
        val enabled = imm.enabledInputMethodList.any { it.id == id }
        val cur = Settings.Secure.getString(a.contentResolver, Settings.Secure.DEFAULT_INPUT_METHOD) ?: ""
        JSONObject().put("enabled", enabled).put("active", cur == id).toString()
    } catch (_: Exception) { "{}" }

    // ---- Digital assistant (voice note on power-button hold / corner swipe) ----
    @JavascriptInterface fun consumeAssist(): Boolean = AssistHook.consume()

    @JavascriptInterface fun assistIsDefault(): Boolean = try {
        (Settings.Secure.getString(a.contentResolver, "assistant") ?: "").startsWith(a.packageName + "/")
    } catch (_: Throwable) { false }

    @JavascriptInterface fun openAssistSettings() {
        ui {
            try { start(Intent(Settings.ACTION_VOICE_INPUT_SETTINGS)) }
            catch (_: Throwable) { try { start(Intent(Settings.ACTION_MANAGE_DEFAULT_APPS_SETTINGS)) } catch (_: Throwable) {} }
        }
    }

    @JavascriptInterface fun imeEnable() { ui { start(Intent(Settings.ACTION_INPUT_METHOD_SETTINGS)) } }

    @JavascriptInterface fun imePick() {
        ui { try { (a.getSystemService(Context.INPUT_METHOD_SERVICE) as android.view.inputmethod.InputMethodManager).showInputMethodPicker() } catch (_: Exception) {} }
    }

    /** Really frees memory: asks Android to stop the background processes of these apps (it never touches the app on screen or music/calls). */
    @JavascriptInterface
    fun killApps(json: String): Int {
        var n = 0
        try {
            val am = a.getSystemService(Context.ACTIVITY_SERVICE) as android.app.ActivityManager
            val arr = JSONArray(json)
            for (i in 0 until arr.length()) {
                val p = arr.optString(i); if (p.isEmpty() || p == a.packageName) continue
                try { am.killBackgroundProcesses(p); n++ } catch (_: Exception) {}
            }
        } catch (_: Exception) {}
        return n
    }

    @JavascriptInterface
    fun hasUsageAccess(): Boolean = try {
        val ops = a.getSystemService(Context.APP_OPS_SERVICE) as android.app.AppOpsManager
        @Suppress("DEPRECATION")
        ops.checkOpNoThrow(android.app.AppOpsManager.OPSTR_GET_USAGE_STATS, android.os.Process.myUid(), a.packageName) ==
            android.app.AppOpsManager.MODE_ALLOWED
    } catch (_: Throwable) { false }

    /** Apps brought to the foreground in the last 3 days, newest first: [{p, t}] or null without access. */
    @JavascriptInterface
    fun getRecents(): String {
        if (!hasUsageAccess()) return "null"
        val arr = JSONArray()
        try {
            val um = a.getSystemService(Context.USAGE_STATS_SERVICE) as android.app.usage.UsageStatsManager
            val now = System.currentTimeMillis()
            val ev = um.queryEvents(now - 3L * 24 * 3600 * 1000, now)
            val e = android.app.usage.UsageEvents.Event()
            val last = HashMap<String, Long>()
            while (ev.hasNextEvent()) {
                ev.getNextEvent(e)
                if (e.eventType == android.app.usage.UsageEvents.Event.ACTIVITY_RESUMED && e.packageName != a.packageName) {
                    last[e.packageName] = e.timeStamp
                }
            }
            last.entries.sortedByDescending { it.value }.take(30).forEach {
                arr.put(JSONObject().put("p", it.key).put("t", it.value))
            }
        } catch (_: Throwable) {}
        return arr.toString()
    }

    // ---- Launcher lock (pattern / PIN + fingerprint shortcut) ------------------------------
    private val lock by lazy { LauncherLock(a) }
    @JavascriptInterface fun lockState(): String = lock.state()
    @JavascriptInterface fun lockSet(type: String, secret: String, bio: Boolean) { lock.set(type, secret, bio) }
    @JavascriptInterface fun lockSetBio(on: Boolean) { lock.setBio(on) }
    @JavascriptInterface fun lockVerify(secret: String): String = lock.verify(secret)
    @JavascriptInterface fun lockClear() { lock.clear() }
    @JavascriptInterface fun lockBio() { lock.bioPrompt() }

    @JavascriptInterface
    fun otaInfo(): String = OtaUpdater.info(a)

    @JavascriptInterface
    fun otaCheck() { a.runOnUiThread { a.checkOta(true) } }

    @JavascriptInterface
    fun getApps(): String {
        val pm = a.packageManager
        val intent = Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_LAUNCHER)
        val seen = HashSet<String>()
        val arr = JSONArray()
        pm.queryIntentActivities(intent, 0)
            .map { it to it.loadLabel(pm).toString() }
            .sortedBy { it.second.lowercase() }
            .forEach { (ri, label) ->
                val pkg = ri.activityInfo.packageName
                if (pkg != a.packageName && seen.add(pkg)) {
                    arr.put(JSONObject().put("p", pkg).put("l", label))
                }
            }
        return arr.toString()
    }

    @JavascriptInterface
    fun getRoles(): String {
        val o = JSONObject()
        fun cat(c: String) = Intent(Intent.ACTION_MAIN).addCategory("android.intent.category.$c")
        fun put(k: String, i: Intent) { resolve(i)?.let { o.put(k, it) } }
        put("phone", Intent(Intent.ACTION_DIAL, Uri.parse("tel:")))
        put("messages", cat("APP_MESSAGING"))
        put("camera", Intent(MediaStore.INTENT_ACTION_STILL_IMAGE_CAMERA))
        put("gallery", cat("APP_GALLERY"))
        put("music", cat("APP_MUSIC"))
        put("settings", Intent(Settings.ACTION_SETTINGS))
        put("browser", Intent(Intent.ACTION_VIEW, Uri.parse("https://example.com")))
        put("maps", cat("APP_MAPS"))
        put("calendar", cat("APP_CALENDAR"))
        put("calculator", cat("APP_CALCULATOR"))
        put("clock", Intent(AlarmClock.ACTION_SHOW_ALARMS))
        put("files", cat("APP_FILES"))
        put("email", cat("APP_EMAIL"))
        put("contacts", cat("APP_CONTACTS"))
        return o.toString()
    }

    private fun resolve(i: Intent): String? {
        val pm = a.packageManager
        val def = pm.resolveActivity(i, PackageManager.MATCH_DEFAULT_ONLY)?.activityInfo?.packageName
        if (def != null && def != "android" && def != a.packageName) return def
        return pm.queryIntentActivities(i, 0)
            .map { it.activityInfo.packageName }
            .firstOrNull { it != "android" && it != a.packageName }
    }

    @JavascriptInterface
    fun launch(pkg: String) {
        ui {
            val i = a.packageManager.getLaunchIntentForPackage(pkg)
            if (i != null) start(i)
        }
    }

    @JavascriptInterface
    fun appInfo(pkg: String) {
        ui { start(Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.parse("package:$pkg"))) }
    }

    @JavascriptInterface
    fun uninstall(pkg: String) {
        ui { start(Intent(Intent.ACTION_DELETE, Uri.parse("package:$pkg"))) }
    }

    // ---- Voice: speaks AI answers through VoxSherpa (if installed) or the system voice ------------

    private val speaker by lazy { Speaker(a) }

    @JavascriptInterface
    fun setVoiceEngine(pref: String) { ui { speaker.setPref(pref) } }

    @JavascriptInterface
    fun speak(text: String) { ui { speaker.speak(text) } }

    @JavascriptInterface
    fun stopSpeak() { ui { speaker.stop() } }

    @JavascriptInterface
    fun ttsInfo(): String = speaker.info()

    @JavascriptInterface
    fun openTtsSettings() {
        ui {
            try { start(Intent("com.android.settings.TTS_SETTINGS")) }
            catch (_: Throwable) { try { start(Intent(Settings.ACTION_SETTINGS)) } catch (_: Throwable) {} }
        }
    }

    fun releaseSpeaker() { try { speaker.release() } catch (_: Throwable) {} }

    @JavascriptInterface
    fun openUrl(url: String) {
        ui {
            if (url.startsWith("https://") || url.startsWith("http://")) {
                start(Intent(Intent.ACTION_VIEW, Uri.parse(url)))
            }
        }
    }

    // ---- Clinton Browser (page WebViews live in BrowserHost; they never get this bridge) --------
    @JavascriptInterface fun brBounds(x: Int, y: Int, w: Int, h: Int) = ui { a.browser.bounds(x, y, w, h) }
    @JavascriptInterface fun brVisible(v: Boolean) = ui { a.browser.visible(v) }
    @JavascriptInterface fun brLoad(url: String) = ui { a.browser.load(url) }
    @JavascriptInterface fun brNewTab(url: String, inc: Boolean) = ui { a.browser.newTab(url, inc) }
    @JavascriptInterface fun brSave(id: String, url: String, title: String, dest: String) = ui { a.browser.save(id, url, title, dest) }
    @JavascriptInterface fun mvList(): String = MediaVault.list(a).toString()
    @JavascriptInterface fun mvDelete(name: String): Boolean = MediaVault.delete(a, name)
    @JavascriptInterface fun mvExport(name: String): Boolean = MediaVault.export(a, name)
    @JavascriptInterface fun mvPlay(name: String): Boolean = a.playVault(name)
    @JavascriptInterface fun brCmd(cmd: String, arg: Int) = ui { a.browser.cmd(cmd, arg) }
    @JavascriptInterface fun brEval(code: String) = ui { a.browser.eval(code) }
    @JavascriptInterface fun brGray(on: Boolean) = ui { a.browser.gray(on) }

    // ---- Device state ----------------------------------------------------------------------

    @JavascriptInterface
    fun getBattery(): String {
        val i = a.registerReceiver(null, IntentFilter(Intent.ACTION_BATTERY_CHANGED))
        val level = i?.getIntExtra(BatteryManager.EXTRA_LEVEL, -1) ?: -1
        val scale = i?.getIntExtra(BatteryManager.EXTRA_SCALE, 100) ?: 100
        val st = i?.getIntExtra(BatteryManager.EXTRA_STATUS, -1) ?: -1
        val charging = st == BatteryManager.BATTERY_STATUS_CHARGING || st == BatteryManager.BATTERY_STATUS_FULL
        val pct = if (level >= 0 && scale > 0) level * 100 / scale else -1
        return JSONObject().put("level", pct).put("charging", charging).toString()
    }

    @JavascriptInterface
    fun getVersion(): String = try {
        a.packageManager.getPackageInfo(a.packageName, 0).versionName ?: "1.0"
    } catch (_: Exception) { "1.0" }

    /** Key click for the launcher's own keyboard; honours the "Keyboard sound" setting. */
    @JavascriptInterface
    fun keyClick(kind: Int) {
        val v = (prefs.getString("p_kbvol", "60") ?: "60").toIntOrNull()?.coerceIn(0, 100) ?: 60
        if (v <= 0) return
        ui {
            try {
                val am = a.getSystemService(Context.AUDIO_SERVICE) as android.media.AudioManager
                am.playSoundEffect(when (kind) { 1 -> android.media.AudioManager.FX_KEYPRESS_SPACEBAR; 2 -> android.media.AudioManager.FX_KEYPRESS_DELETE; 3 -> android.media.AudioManager.FX_KEYPRESS_RETURN; else -> android.media.AudioManager.FX_KEYPRESS_STANDARD }, v / 100f)
            } catch (_: Exception) {}
        }
    }

    @JavascriptInterface
    fun haptic() {
        ui { a.web.performHapticFeedback(HapticFeedbackConstants.CLOCK_TICK) }
    }

    /** Saves a JPEG (base64) from the launcher Camera into Pictures/ClinCamera. */
    @JavascriptInterface
    fun saveImage(b64: String, name: String): Boolean {
        return try {
            val bytes = android.util.Base64.decode(b64, android.util.Base64.DEFAULT)
            val fn = name.replace(Regex("[^A-Za-z0-9._-]"), "_")
            if (Build.VERSION.SDK_INT >= 29) {
                val cv = android.content.ContentValues()
                cv.put(MediaStore.Images.Media.DISPLAY_NAME, fn)
                cv.put(MediaStore.Images.Media.MIME_TYPE, "image/jpeg")
                cv.put(MediaStore.Images.Media.RELATIVE_PATH, "Pictures/ClinCamera")
                val uri = a.contentResolver.insert(MediaStore.Images.Media.EXTERNAL_CONTENT_URI, cv) ?: return false
                a.contentResolver.openOutputStream(uri)?.use { it.write(bytes) }
                true
            } else {
                val dir = java.io.File(a.getExternalFilesDir(android.os.Environment.DIRECTORY_PICTURES), "ClinCamera")
                dir.mkdirs()
                java.io.File(dir, fn).writeBytes(bytes)
                true
            }
        } catch (_: Throwable) { false }
    }

    /** Saves a recorded video (base64) from the launcher Camera into Movies/ClinCamera. */
    @JavascriptInterface
    fun saveVideo(b64: String, name: String, mime: String): Boolean {
        return try {
            val bytes = android.util.Base64.decode(b64, android.util.Base64.DEFAULT)
            val fn = name.replace(Regex("[^A-Za-z0-9._-]"), "_")
            if (Build.VERSION.SDK_INT >= 29) {
                val cv = android.content.ContentValues()
                cv.put(MediaStore.Video.Media.DISPLAY_NAME, fn)
                cv.put(MediaStore.Video.Media.MIME_TYPE, mime)
                cv.put(MediaStore.Video.Media.RELATIVE_PATH, "Movies/ClinCamera")
                val uri = a.contentResolver.insert(MediaStore.Video.Media.EXTERNAL_CONTENT_URI, cv) ?: return false
                a.contentResolver.openOutputStream(uri)?.use { it.write(bytes) }
                true
            } else {
                val dir = java.io.File(a.getExternalFilesDir(android.os.Environment.DIRECTORY_MOVIES), "ClinCamera")
                dir.mkdirs()
                java.io.File(dir, fn).writeBytes(bytes)
                true
            }
        } catch (_: Throwable) { false }
    }

    // ---- Voice (offline speech-to-text) ----
    private val voice by lazy { Voice(a) }
    @JavascriptInterface
    fun voiceInfo(): String = voice.info()
    @JavascriptInterface
    fun voiceStart(lang: String, continuous: Boolean) { voice.start(lang, continuous) }
    @JavascriptInterface
    fun voiceStop() { voice.stop() }
    @JavascriptInterface
    fun voiceSettings() { voice.openSettings() }

    @JavascriptInterface
    fun vibe(ms: Int) {
        ui {
            try {
                val d = ms.toLong().coerceIn(5L, 400L)
                val vb = if (Build.VERSION.SDK_INT >= 31)
                    (a.getSystemService(Context.VIBRATOR_MANAGER_SERVICE) as android.os.VibratorManager).defaultVibrator
                else
                    a.getSystemService(Context.VIBRATOR_SERVICE) as android.os.Vibrator
                vb.vibrate(android.os.VibrationEffect.createOneShot(d, android.os.VibrationEffect.DEFAULT_AMPLITUDE))
            } catch (_: Exception) {}
        }
    }

    @JavascriptInterface
    fun setPaper(c: String) { ui { a.setPaperColor(c) } }

    // ---- Distress gesture ----
    @JavascriptInterface fun distressGet(): String = JSONObject()
        .put("on", Distress.enabled(a)).put("name", Distress.name(a)).put("gesture", Distress.gesture(a)).put("grace", Distress.grace(a))
        .put("svc", hasA11y())
        .put("call", a.checkSelfPermission(android.Manifest.permission.CALL_PHONE) == PackageManager.PERMISSION_GRANTED)
        .put("contacts", a.checkSelfPermission(android.Manifest.permission.READ_CONTACTS) == PackageManager.PERMISSION_GRANTED)
        .put("last", prefs.getString("dis_res_name", "") ?: "").toString()

    @JavascriptInterface fun distressSet(json: String) {
        try {
            val o = JSONObject(json); val e = prefs.edit()
            if (o.has("on")) e.putBoolean("dis_on", o.getBoolean("on"))
            if (o.has("name")) e.putString("dis_name", o.getString("name").trim().take(40).ifEmpty { "army man" })
            if (o.has("gesture")) e.putString("dis_gesture", if (o.getString("gesture") == "chord") "chord" else "vol4")
            if (o.has("grace")) e.putInt("dis_grace", o.getInt("grace").coerceIn(0, 10))
            e.apply()
        } catch (_: Throwable) {}
    }

    /** Who would be called for this name? No call is made. */
    @JavascriptInterface fun distressTest(q: String): String = Distress.preview(a, q.trim().ifEmpty { Distress.name(a) }).toString()

    /** Real call, used by the "test the call" button. The result comes back through window.__disRes. */
    @JavascriptInterface fun distressCall() {
        Thread {
            val r = try { Distress.fire(a) } catch (_: Throwable) { "Could not place the call" }
            a.js("window.__disRes&&window.__disRes(${JSONObject.quote(r)})")
        }.start()
    }

    @JavascriptInterface
    fun hasA11y(): Boolean = try {
        (Settings.Secure.getString(a.contentResolver, Settings.Secure.ENABLED_ACCESSIBILITY_SERVICES) ?: "")
            .contains(a.packageName + "/")
    } catch (_: Throwable) { false }

    @JavascriptInterface
    fun setGestureRecents(on: Boolean) {
        a.getSharedPreferences("clin", Context.MODE_PRIVATE).edit().putBoolean("grec", on).apply()
    }

    /** When true, Accessibility dismisses the system notification shade as it opens. */
    @JavascriptInterface
    fun setShadeBlock(on: Boolean) {
        a.getSharedPreferences("clin", Context.MODE_PRIVATE).edit().putBoolean("shade", on).apply()
    }

    /** The bar over other apps was removed; kept so older UI code does not break. */
    @JavascriptInterface
    fun hasOverlayPerm(): Boolean = false

    @JavascriptInterface
    fun setOverlayBar(on: Boolean, block: Boolean) {}

    @JavascriptInterface
    fun setStatusHidden(h: Boolean) { ui { a.applyStatusHidden(h) } }

    /** "auto", "white" or "black": solid background for Clin's bar and Android's own status bar. */
    @JavascriptInterface
    fun setStatusBg(mode: String) {
        ui {
            val m = if (mode == "white" || mode == "black") mode else "auto"
            val p = a.getSharedPreferences("clin", Context.MODE_PRIVATE)
            p.edit().putString("sbg", m).apply()
            a.applyStatusBg()
        }
    }

    /** PNG (base64) of the launcher background for the given theme; becomes the phone wallpaper. */
    @JavascriptInterface
    fun setWallpaperImage(b64: String, night: Boolean) { a.setWallpaperImage(b64, night) }

    /** Keep the system wallpaper a flat colour matching the launcher theme (light and dark). */
    @JavascriptInterface
    fun setWallpaperMatch(on: Boolean) { ui { a.setWallpaperMatch(on) } }

    /** Height in dp of Clin's own status bar. */
    @JavascriptInterface
    fun setStatusH(h: Int) { ui { a.setCsbHeight(h) } }

    /** "wifi", "cell" or "none" for the custom status bar. */
    @JavascriptInterface
    fun getNet(): String = try {
        val cm = a.getSystemService(Context.CONNECTIVITY_SERVICE) as android.net.ConnectivityManager
        val c = cm.getNetworkCapabilities(cm.activeNetwork)
        when {
            c == null -> "none"
            c.hasTransport(android.net.NetworkCapabilities.TRANSPORT_WIFI) -> "wifi"
            c.hasTransport(android.net.NetworkCapabilities.TRANSPORT_CELLULAR) -> "cell"
            c.hasTransport(android.net.NetworkCapabilities.TRANSPORT_ETHERNET) -> "wifi"
            else -> "none"
        }
    } catch (_: Throwable) { "none" }

    @JavascriptInterface
    fun setNight(night: Boolean) {
        ui { a.setNight(night) }
    }

    // ---- Quick settings -----------------------------------------------------------------------

    @JavascriptInterface
    fun getToggles(): String {
        val o = JSONObject()
        o.put("wifi", try {
            (a.applicationContext.getSystemService(Context.WIFI_SERVICE) as WifiManager).isWifiEnabled
        } catch (_: Throwable) { false })
        o.put("bt", try {
            a.getSystemService(BluetoothManager::class.java)?.adapter?.isEnabled == true
        } catch (_: Throwable) { false })
        Torch.register(a)
        o.put("torch", Torch.on)
        o.put("rotate", try {
            Settings.System.getInt(a.contentResolver, Settings.System.ACCELEROMETER_ROTATION, 0) == 1
        } catch (_: Throwable) { false })
        o.put("dnd", try {
            val f = a.getSystemService(NotificationManager::class.java).currentInterruptionFilter
            f != NotificationManager.INTERRUPTION_FILTER_ALL && f != NotificationManager.INTERRUPTION_FILTER_UNKNOWN
        } catch (_: Throwable) { false })
        o.put("airplane", try {
            Settings.Global.getInt(a.contentResolver, Settings.Global.AIRPLANE_MODE_ON, 0) == 1
        } catch (_: Throwable) { false })
        o.put("data", mobileDataOn())
        o.put("hotspot", hotspotOn())
        return o.toString()
    }

    /** True when a cellular network with internet is connected (Android has no public "data enabled" read without a phone permission). */
    private fun mobileDataOn(): Boolean = try {
        val cm = a.getSystemService(Context.CONNECTIVITY_SERVICE) as android.net.ConnectivityManager
        @Suppress("DEPRECATION")
        cm.allNetworks.any {
            val c = cm.getNetworkCapabilities(it)
            c != null && c.hasTransport(android.net.NetworkCapabilities.TRANSPORT_CELLULAR) &&
                c.hasCapability(android.net.NetworkCapabilities.NET_CAPABILITY_INTERNET)
        }
    } catch (_: Throwable) { false }

    /** Hotspot state is a hidden API; works on most phones, reads as off where blocked. */
    private fun hotspotOn(): Boolean = try {
        val wm = a.applicationContext.getSystemService(Context.WIFI_SERVICE) as WifiManager
        wm.javaClass.getMethod("isWifiApEnabled").invoke(wm) as Boolean
    } catch (_: Throwable) { false }

    private fun openDataSettings() {
        if (Build.VERSION.SDK_INT >= 29) start(Intent(Settings.Panel.ACTION_INTERNET_CONNECTIVITY))
        else start(Intent(Settings.ACTION_DATA_ROAMING_SETTINGS))
    }

    private fun openHotspotSettings() {
        val i = Intent().setClassName("com.android.settings", "com.android.settings.TetherSettings")
        i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        try { a.startActivity(i) } catch (_: Exception) { start(Intent(Settings.ACTION_WIRELESS_SETTINGS)) }
    }

    @JavascriptInterface
    fun setToggle(name: String, on: Boolean) {
        ui {
            when (name) {
                "wifi" -> start(
                    Intent(if (Build.VERSION.SDK_INT >= 29) Settings.Panel.ACTION_WIFI else Settings.ACTION_WIFI_SETTINGS)
                )
                "bt" -> start(Intent(Settings.ACTION_BLUETOOTH_SETTINGS))
                "airplane" -> start(Intent(Settings.ACTION_AIRPLANE_MODE_SETTINGS))
                "data" -> openDataSettings()
                "hotspot" -> openHotspotSettings()
                "torch" -> Torch.set(a, on)
                "rotate" -> {
                    if (Settings.System.canWrite(a)) {
                        Settings.System.putInt(a.contentResolver, Settings.System.ACCELEROMETER_ROTATION, if (on) 1 else 0)
                    } else openWriteSettings()
                }
                "dnd" -> {
                    val nm = a.getSystemService(NotificationManager::class.java)
                    if (nm.isNotificationPolicyAccessGranted) {
                        nm.setInterruptionFilter(
                            if (on) NotificationManager.INTERRUPTION_FILTER_PRIORITY
                            else NotificationManager.INTERRUPTION_FILTER_ALL
                        )
                    } else start(Intent(Settings.ACTION_NOTIFICATION_POLICY_ACCESS_SETTINGS))
                }
            }
        }
    }

    private fun openWriteSettings() {
        start(Intent(Settings.ACTION_MANAGE_WRITE_SETTINGS, Uri.parse("package:${a.packageName}")))
    }

    @JavascriptInterface
    fun getBrightness(): String {
        val v = try { Settings.System.getInt(a.contentResolver, Settings.System.SCREEN_BRIGHTNESS, 128) } catch (_: Throwable) { 128 }
        return JSONObject().put("pct", v * 100 / 255).put("canWrite", Settings.System.canWrite(a)).toString()
    }

    @JavascriptInterface
    fun setBrightness(pct: Int) {
        ui {
            if (Settings.System.canWrite(a)) {
                Settings.System.putInt(a.contentResolver, Settings.System.SCREEN_BRIGHTNESS_MODE, Settings.System.SCREEN_BRIGHTNESS_MODE_MANUAL)
                Settings.System.putInt(a.contentResolver, Settings.System.SCREEN_BRIGHTNESS, (pct * 255 / 100).coerceIn(1, 255))
            } else openWriteSettings()
        }
    }

    @JavascriptInterface
    fun openSystem(kind: String) {
        ui {
            when (kind) {
                "notif_access" -> start(Intent(Settings.ACTION_NOTIFICATION_LISTENER_SETTINGS))
                "dnd_access" -> start(Intent(Settings.ACTION_NOTIFICATION_POLICY_ACCESS_SETTINGS))
                "write_settings" -> openWriteSettings()
                "home" -> start(Intent(Settings.ACTION_HOME_SETTINGS))
                "app_details" -> start(Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.parse("package:${a.packageName}")))
                "wifi" -> start(Intent(Settings.ACTION_WIFI_SETTINGS))
                "bt" -> start(Intent(Settings.ACTION_BLUETOOTH_SETTINGS))
                "data" -> openDataSettings()
                "hotspot" -> openHotspotSettings()
                "overlay" -> start(Intent(Settings.ACTION_MANAGE_OVERLAY_PERMISSION, Uri.parse("package:${a.packageName}")))
                "a11y" -> start(Intent(Settings.ACTION_ACCESSIBILITY_SETTINGS))
                "usage_access" -> start(Intent(Settings.ACTION_USAGE_ACCESS_SETTINGS))
                "settings" -> start(Intent(Settings.ACTION_SETTINGS))
            }
        }
    }

    // ---- Notifications ----------------------------------------------------------------------

    @JavascriptInterface
    fun hasNotifAccess(): Boolean {
        val s = Settings.Secure.getString(a.contentResolver, "enabled_notification_listeners") ?: return false
        return s.contains(a.packageName)
    }

    private fun relevant(sbn: StatusBarNotification): Boolean =
        sbn.packageName != a.packageName &&
            !sbn.isOngoing &&
            (sbn.notification.flags and Notification.FLAG_GROUP_SUMMARY) == 0

    private fun active(): List<StatusBarNotification> {
        val l = ClinNotificationListener.inst ?: return emptyList()
        val all = try { l.activeNotifications ?: emptyArray<StatusBarNotification>() } catch (_: Throwable) { emptyArray<StatusBarNotification>() }
        return all.filter { relevant(it) }.sortedByDescending { it.postTime }
    }

    /** One notification as the web UI sees it, or null when it has nothing to show. */
    private fun noteObj(sbn: StatusBarNotification): JSONObject? {
        val ex = sbn.notification.extras
        val title = ex?.getCharSequence(Notification.EXTRA_TITLE)?.toString() ?: ""
        val text = (ex?.getCharSequence(Notification.EXTRA_TEXT) ?: ex?.getCharSequence(Notification.EXTRA_BIG_TEXT))?.toString() ?: ""
        if (title.isEmpty() && text.isEmpty()) return null
        val pm = a.packageManager
        val label = try {
            pm.getApplicationLabel(pm.getApplicationInfo(sbn.packageName, 0)).toString()
        } catch (_: Exception) { sbn.packageName }
        return JSONObject()
            .put("key", sbn.key)
            .put("pkg", sbn.packageName)
            .put("app", label)
            .put("title", title)
            .put("text", text)
            .put("time", sbn.postTime)
            .put("cat", sbn.notification.category ?: "")
            .put("clearable", sbn.isClearable)
    }

    /** Used by the notch / island: a freshly posted notification as a JSON string, or null to ignore it. */
    fun postedJson(sbn: StatusBarNotification): String? =
        if (!relevant(sbn)) null else noteObj(sbn)?.toString()

    @JavascriptInterface
    fun getNotifications(): String {
        val arr = JSONArray()
        active().take(40).forEach { sbn -> noteObj(sbn)?.let { arr.put(it) } }
        return arr.toString()
    }

    @JavascriptInterface
    fun openNotification(key: String) {
        ui {
            val sbn = active().firstOrNull { it.key == key } ?: return@ui
            val n = sbn.notification
            try {
                n.contentIntent?.send() ?: run {
                    a.packageManager.getLaunchIntentForPackage(sbn.packageName)?.let { start(it) }
                }
                if ((n.flags and Notification.FLAG_AUTO_CANCEL) != 0) {
                    ClinNotificationListener.inst?.cancelNotification(key)
                }
            } catch (_: Exception) {
                a.packageManager.getLaunchIntentForPackage(sbn.packageName)?.let { start(it) }
            }
        }
    }

    @JavascriptInterface
    fun dismissNotification(key: String) {
        try { ClinNotificationListener.inst?.cancelNotification(key) } catch (_: Throwable) {}
    }

    @JavascriptInterface
    fun dismissAll() {
        try { ClinNotificationListener.inst?.cancelAllNotifications() } catch (_: Throwable) {}
    }

    // ---- Calendar & location ------------------------------------------------------------------

    private fun permFor(n: String) =
        if (n == "calendar") Manifest.permission.READ_CALENDAR else Manifest.permission.ACCESS_COARSE_LOCATION

    @JavascriptInterface
    fun hasPerm(name: String): Boolean =
        a.checkSelfPermission(permFor(name)) == PackageManager.PERMISSION_GRANTED

    @JavascriptInterface
    fun requestPerm(name: String) {
        ui {
            val p = permFor(name)
            if (a.checkSelfPermission(p) == PackageManager.PERMISSION_GRANTED) return@ui
            val asked = prefs.getBoolean("asked_$p", false)
            if (asked && !a.shouldShowRequestPermissionRationale(p)) {
                start(Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.parse("package:${a.packageName}")))
            } else {
                prefs.edit().putBoolean("asked_$p", true).apply()
                a.requestPermissions(arrayOf(p), 7)
            }
        }
    }

    @JavascriptInterface
    fun getEvents(): String {
        if (!hasPerm("calendar")) return "null"
        val start = Calendar.getInstance().apply {
            set(Calendar.HOUR_OF_DAY, 0); set(Calendar.MINUTE, 0); set(Calendar.SECOND, 0); set(Calendar.MILLISECOND, 0)
        }.timeInMillis
        val end = start + 24L * 3600 * 1000
        val b = CalendarContract.Instances.CONTENT_URI.buildUpon()
        ContentUris.appendId(b, start)
        ContentUris.appendId(b, end)
        val arr = JSONArray()
        try {
            a.contentResolver.query(
                b.build(),
                arrayOf(
                    CalendarContract.Instances.TITLE,
                    CalendarContract.Instances.BEGIN,
                    CalendarContract.Instances.END,
                    CalendarContract.Instances.EVENT_LOCATION,
                    CalendarContract.Instances.ALL_DAY
                ),
                null, null, "${CalendarContract.Instances.BEGIN} ASC"
            )?.use { c ->
                while (c.moveToNext() && arr.length() < 30) {
                    arr.put(
                        JSONObject()
                            .put("title", c.getString(0) ?: "(No title)")
                            .put("begin", c.getLong(1))
                            .put("end", c.getLong(2))
                            .put("loc", c.getString(3) ?: "")
                            .put("allDay", c.getInt(4) == 1)
                    )
                }
            }
        } catch (_: Throwable) {}
        return arr.toString()
    }

    @JavascriptInterface
    fun getLocation(): String {
        if (!hasPerm("location")) return "null"
        val lm = a.getSystemService(Context.LOCATION_SERVICE) as LocationManager
        var best: Location? = null
        try {
            for (p in lm.getProviders(true)) {
                val l = try { lm.getLastKnownLocation(p) } catch (_: SecurityException) { null } ?: continue
                val cur = best
                if (cur == null || l.time > cur.time) best = l
            }
        } catch (_: Throwable) {}
        val r = best ?: return "null"
        return JSONObject().put("lat", r.latitude).put("lon", r.longitude).toString()
    }

    @JavascriptInterface
    fun getClipboard(): String = try {
        val cm = a.getSystemService(Context.CLIPBOARD_SERVICE) as ClipboardManager
        cm.primaryClip?.takeIf { it.itemCount > 0 }?.getItemAt(0)?.coerceToText(a)?.toString() ?: ""
    } catch (_: Throwable) { "" }

    // ---- Preferences (API key lives here, never in web storage) ------------------------------------

    @JavascriptInterface
    fun getPref(k: String): String = prefs.getString("p_$k", "") ?: ""

    @JavascriptInterface
    fun setPref(k: String, v: String) {
        prefs.edit().putString("p_$k", v).apply()
    }

    // ---- AI providers (keys live ONLY here, in Kotlin SharedPreferences) ----------------------

    private fun loadAI(): MutableList<AiProfile> {
        val out = ArrayList<AiProfile>()
        try {
            val arr = JSONArray(prefs.getString("ai_profiles", "[]") ?: "[]")
            for (i in 0 until arr.length()) out.add(AiProfile.fromStore(arr.getJSONObject(i)))
        } catch (_: Exception) {}
        return out
    }

    private fun storeAI(list: List<AiProfile>) {
        val arr = JSONArray()
        list.forEach { arr.put(it.toStore()) }
        prefs.edit().putString("ai_profiles", arr.toString()).apply()
    }

    /** The profile marked active, or the first enabled one if the mark is missing or stale. */
    private fun activeId(list: List<AiProfile>): String {
        val stored = prefs.getString("ai_active", "") ?: ""
        if (list.any { it.id == stored }) return stored
        return (list.firstOrNull { it.enabled } ?: list.firstOrNull())?.id ?: ""
    }

    private fun aiOk(id: String? = null): String =
        JSONObject().put("ok", true).apply { if (id != null) put("id", id) }.toString()

    private fun aiErr(msg: String): String = JSONObject().put("ok", false).put("error", msg).toString()

    /** Old single-key prefs (p_api_key / p_model) become an Anthropic profile named "Default". */
    @Synchronized
    private fun migrateOldKey() {
        if (!prefs.contains("p_api_key")) return
        val key = (prefs.getString("p_api_key", "") ?: "").trim()
        val model = (prefs.getString("p_model", "") ?: "").trim()
        if (key.isNotEmpty()) {
            val list = loadAI()
            val p = AiProfile(
                newAiId(), "Default", "anthropic", key,
                model.ifEmpty { Providers.defaultModel("anthropic") }, "", true
            )
            list.add(p)
            storeAI(list)
            if (list.size == 1 || (prefs.getString("ai_active", "") ?: "").isEmpty()) {
                prefs.edit().putString("ai_active", p.id).apply()
            }
        }
        prefs.edit().remove("p_api_key").remove("p_model").apply()
    }

    private fun newAiId(): String = "k" + UUID.randomUUID().toString().replace("-", "").substring(0, 10)

    @JavascriptInterface
    fun hasAI(): Boolean = loadAI().any { it.enabled && it.usable() }

    /** Masked info only. The full key never leaves Kotlin. */
    @JavascriptInterface
    @Synchronized
    fun listAIProfiles(): String {
        val list = loadAI()
        val act = activeId(list)
        val arr = JSONArray()
        list.forEach { arr.put(it.toPublic(it.id == act)) }
        return arr.toString()
    }

    /**
     * Create or update. Fields that are absent are left alone. `key` is only applied when it is
     * a non-empty string, so editing a profile never needs the old key.
     */
    @JavascriptInterface
    @Synchronized
    fun saveAIProfile(json: String): String {
        val o = try { JSONObject(json) } catch (_: Exception) { return aiErr("Could not read the form") }
        val list = loadAI()
        val id = o.optString("id")
        val existing = if (id.isEmpty()) null else list.firstOrNull { it.id == id }
        if (id.isNotEmpty() && existing == null) return aiErr("That key no longer exists")
        val p = existing ?: AiProfile(newAiId(), "", "anthropic", "", "", "", true)

        if (o.has("provider")) {
            val pr = o.optString("provider")
            if (!Providers.ids.contains(pr)) return aiErr("Unknown provider")
            p.provider = pr
        }
        if (o.has("key")) {
            val k = o.optString("key").trim()
            if (k.length > 400 || k.any { it.isWhitespace() }) return aiErr("That key looks malformed")
            if (k.isNotEmpty()) p.key = k
        }
        if (o.has("name")) p.name = o.optString("name").trim().take(40)
        if (o.has("model")) p.model = o.optString("model").trim().take(120)
        if (o.has("baseUrl")) p.baseUrl = o.optString("baseUrl").trim().take(300)
        if (o.has("enabled")) p.enabled = o.optBoolean("enabled", true)

        if (p.name.isEmpty()) p.name = Providers.label(p.provider)
        if (p.model.isEmpty()) p.model = Providers.defaultModel(p.provider)
        if (p.provider != "custom") {
            p.baseUrl = ""
        } else {
            if (!p.baseUrl.startsWith("https://")) return aiErr("Base URL must start with https://")
            if (p.model.isEmpty()) return aiErr("Model name is required for a custom provider")
        }
        if (p.provider != "custom" && p.key.isEmpty()) return aiErr("Add the API key first")

        if (existing == null) list.add(p)
        storeAI(list)
        if (list.none { it.id == (prefs.getString("ai_active", "") ?: "") }) {
            prefs.edit().putString("ai_active", p.id).apply()
        }
        return aiOk(p.id)
    }

    /** Copies a saved key straight to the clipboard; the full key never goes through the web layer. */
    @JavascriptInterface
    @Synchronized
    fun copyAIKey(id: String): Boolean {
        val k = loadAI().firstOrNull { it.id == id }?.key ?: return false
        if (k.isBlank()) return false
        return try {
            val cm = a.getSystemService(Context.CLIPBOARD_SERVICE) as ClipboardManager
            cm.setPrimaryClip(android.content.ClipData.newPlainText("API key", k))
            true
        } catch (_: Throwable) { false }
    }

    @JavascriptInterface
    @Synchronized
    fun deleteAIProfile(id: String): String {
        val list = loadAI()
        if (!list.removeAll { it.id == id }) return aiErr("That key no longer exists")
        storeAI(list)
        prefs.edit().putString("ai_active", activeId(list)).apply()
        return aiOk()
    }

    @JavascriptInterface
    @Synchronized
    fun setActiveAIProfile(id: String): String {
        val list = loadAI()
        val p = list.firstOrNull { it.id == id } ?: return aiErr("That key no longer exists")
        if (!p.enabled) { p.enabled = true; storeAI(list) }
        prefs.edit().putString("ai_active", id).apply()
        return aiOk(id)
    }

    /** dir = -1 moves the profile up the list, +1 moves it down. The list order is the fallback order. */
    @JavascriptInterface
    @Synchronized
    fun moveAIProfile(id: String, dir: Int): String {
        val list = loadAI()
        val i = list.indexOfFirst { it.id == id }
        if (i < 0) return aiErr("That key no longer exists")
        val j = (i + (if (dir < 0) -1 else 1)).coerceIn(0, list.size - 1)
        if (j != i) {
            val t = list[i]; list[i] = list[j]; list[j] = t
            storeAI(list)
        }
        return aiOk(id)
    }

    /** Sends a tiny "reply OK" request to ONE profile (no fallback) and reports through window.__ai. */
    @JavascriptInterface
    fun testAIProfile(cbId: String, id: String) {
        val p = loadAI().firstOrNull { it.id == id }
        Thread {
            val res = JSONObject()
            if (p == null) {
                res.put("ok", false).put("error", "That key no longer exists")
            } else if (!p.usable()) {
                res.put("ok", false).put("error", "Key, model or base URL is missing")
            } else {
                val t0 = System.currentTimeMillis()
                try {
                    val txt = AiClient.call(p, "Reply with the single word OK.", "reply OK", 64, 25000)
                    res.put("ok", true).put("text", txt.take(40)).put("via", p.name)
                        .put("ms", System.currentTimeMillis() - t0)
                } catch (e: AiException) {
                    res.put("ok", false).put("error", e.message ?: "Request failed")
                } catch (_: Exception) {
                    res.put("ok", false).put("error", "Request failed")
                }
            }
            a.js("window.__ai(${JSONObject.quote(cbId)}, ${JSONObject.quote(res.toString())})")
        }.start()
    }

    // ---- Clin-AI questions -------------------------------------------------------------------

    @JavascriptInterface
    fun askAI(id: String, prompt: String, context: String) {
        val system = "You are Clin-AI, the calm assistant inside Clinton's e-ink style Android launcher. " +
            "Answer in plain text only (no markdown), in at most 3 short sentences unless asked for more. " +
            "Be warm, precise and quiet in tone. Phone context (JSON, may be empty): $context"
        runAI(id, system, prompt, 600)
    }

    /** Generic call used for icon drawing: the web UI supplies its own system prompt. */
    @JavascriptInterface
    fun askAIRaw(id: String, system: String, prompt: String, maxTokens: Int) {
        runAI(id, system, prompt, maxTokens.coerceIn(100, 6000))
    }

    /** Active profile first; with Auto fallback on, the other enabled profiles follow in list order. */
    private fun candidates(): List<AiProfile> {
        val list = loadAI()
        val ok = list.filter { it.enabled && it.usable() }
        if (ok.isEmpty()) return emptyList()
        val act = activeId(list)
        val first = ok.firstOrNull { it.id == act } ?: ok.first()
        if (prefs.getString("p_ai_fallback", "") != "1") return listOf(first)
        return listOf(first) + ok.filter { it.id != first.id }
    }

    private fun runAI(id: String, system: String, prompt: String, maxTokens: Int) {
        val list = candidates()
        Thread {
            val res = JSONObject()
            if (list.isEmpty()) {
                res.put("ok", false).put("error", "No AI key set. Add one in Profile › AI providers.")
            } else {
                var last = "Request failed"
                var tried = 0
                var answered = false
                for ((i, p) in list.withIndex()) {
                    tried++
                    try {
                        val txt = AiClient.call(p, system, prompt, maxTokens, if (list.size > 1) 60000 else 110000)
                        res.put("ok", true).put("text", txt).put("via", p.name)
                            .put("model", p.model).put("fallback", i > 0)
                        answered = true
                        break
                    } catch (e: AiException) {
                        last = e.message ?: last
                        if (!e.retryable) break
                    } catch (_: Exception) {
                        last = "Request failed"
                        break
                    }
                }
                if (!answered) {
                    res.put("ok", false).put(
                        "error",
                        if (tried > 1) "$last (tried $tried keys)" else last
                    )
                }
            }
            a.js("window.__ai(${JSONObject.quote(id)}, ${JSONObject.quote(res.toString())})")
        }.start()
    }

    @JavascriptInterface
    fun setClipboard(text: String) {
        ui {
            try {
                val cm = a.getSystemService(Context.CLIPBOARD_SERVICE) as ClipboardManager
                cm.setPrimaryClip(android.content.ClipData.newPlainText("ClinLauncher", text))
            } catch (_: Throwable) {}
        }
    }
}

/** Flashlight state + control. */
object Torch {
    @Volatile var on = false
    private var registered = false

    fun register(ctx: Context) {
        if (registered) return
        try {
            val cm = ctx.getSystemService(Context.CAMERA_SERVICE) as CameraManager
            cm.registerTorchCallback(object : CameraManager.TorchCallback() {
                override fun onTorchModeChanged(cameraId: String, enabled: Boolean) {
                    on = enabled
                }
            }, null)
            registered = true
        } catch (_: Throwable) {}
    }

    fun set(ctx: Context, enable: Boolean) {
        try {
            val cm = ctx.getSystemService(Context.CAMERA_SERVICE) as CameraManager
            val id = cm.cameraIdList.firstOrNull {
                cm.getCameraCharacteristics(it).get(CameraCharacteristics.FLASH_INFO_AVAILABLE) == true
            } ?: return
            cm.setTorchMode(id, enable)
            on = enable
        } catch (_: Throwable) {}
    }
}
