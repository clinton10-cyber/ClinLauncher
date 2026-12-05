package tech.clinton.launcher

import android.content.Context
import android.net.ConnectivityManager
import org.json.JSONObject
import java.io.File
import java.net.HttpURLConnection
import java.net.URL
import java.util.zip.ZipInputStream

/**
 * Over-the-air updater for the web UI (everything in /assets).
 * Checks the GitHub repo's latest commit; if it changed, downloads the repo zip,
 * extracts app/src/main/assets into filesDir/ota and the launcher serves those
 * files instead of the bundled ones. No reinstall needed.
 * Native (Kotlin/manifest) changes still need a new APK.
 */
object OtaUpdater {
    const val OWNER = "clinton10-cyber"
    const val REPO = "ClinLauncher"
    const val BRANCH = "main"
    private const val ASSET_PREFIX = "app/src/main/assets/"
    private const val MIN_INTERVAL_MS = 10 * 60 * 1000L
    private const val MAX_BYTES = 40L * 1024 * 1024

    @Volatile private var running = false

    fun otaDir(c: Context) = File(c.filesDir, "ota/current")
    private fun prefs(c: Context) = c.getSharedPreferences("ota", Context.MODE_PRIVATE)

    @Suppress("DEPRECATION")
    private fun versionCode(c: Context): Int =
        c.packageManager.getPackageInfo(c.packageName, 0).versionCode

    /** Call once at startup: drop OTA files if a newer APK was installed over them. */
    fun onAppStart(c: Context) {
        val p = prefs(c)
        val vc = versionCode(c)
        if (p.getInt("apk_vc", -1) != vc) {
            File(c.filesDir, "ota").deleteRecursively()
            p.edit().clear().putInt("apk_vc", vc).apply()
        }
    }

    fun info(c: Context): String = JSONObject()
        .put("sha", prefs(c).getString("sha", "") ?: "")
        .put("checked", prefs(c).getLong("last", 0L))
        .put("active", File(otaDir(c), "index.html").exists())
        .toString()

    private fun online(c: Context): Boolean {
        val cm = c.getSystemService(Context.CONNECTIVITY_SERVICE) as ConnectivityManager
        return cm.activeNetworkInfo?.isConnected == true
    }

    private fun open(url: String, accept: String? = null): HttpURLConnection {
        val h = URL(url).openConnection() as HttpURLConnection
        h.connectTimeout = 10000
        h.readTimeout = 30000
        h.setRequestProperty("User-Agent", "ClinLauncher-OTA")
        if (accept != null) h.setRequestProperty("Accept", accept)
        return h
    }

    /** Runs on a background thread. onUpdated(true) is called when new files are live. */
    fun check(c: Context, force: Boolean, onUpdated: (Boolean) -> Unit) {
        val p = prefs(c)
        if (running) return
        if (!force && System.currentTimeMillis() - p.getLong("last", 0L) < MIN_INTERVAL_MS) return
        if (!online(c)) return
        running = true
        Thread {
            var updated = false
            try {
                val head = open(
                    "https://api.github.com/repos/$OWNER/$REPO/commits/$BRANCH",
                    "application/vnd.github.sha"
                )
                val sha = head.inputStream.bufferedReader().readText().trim()
                head.disconnect()
                p.edit().putLong("last", System.currentTimeMillis()).apply()
                if (sha.length >= 7 && sha != p.getString("sha", "")) {
                    updated = download(c, sha)
                }
            } catch (_: Throwable) {
            } finally {
                running = false
            }
            onUpdated(updated)
        }.start()
    }

    private fun download(c: Context, sha: String): Boolean {
        val root = File(c.filesDir, "ota")
        val stage = File(root, "staging")
        stage.deleteRecursively()
        stage.mkdirs()
        var total = 0L
        val conn = open("https://codeload.github.com/$OWNER/$REPO/zip/$sha")
        ZipInputStream(conn.inputStream.buffered()).use { z ->
            var e = z.nextEntry
            while (e != null) {
                // Entries look like "ClinLauncher-<sha>/app/src/main/assets/js/app.js"
                val full = e.name.substringAfter('/', "")
                if (!e.isDirectory && full.startsWith(ASSET_PREFIX)) {
                    val rel = full.removePrefix(ASSET_PREFIX)
                    val out = File(stage, rel)
                    if (!out.canonicalPath.startsWith(stage.canonicalPath + File.separator)) {
                        throw SecurityException("bad path")
                    }
                    out.parentFile?.mkdirs()
                    out.outputStream().use { o ->
                        val buf = ByteArray(16384)
                        while (true) {
                            val n = z.read(buf)
                            if (n < 0) break
                            total += n
                            if (total > MAX_BYTES) throw SecurityException("too big")
                            o.write(buf, 0, n)
                        }
                    }
                }
                e = z.nextEntry
            }
        }
        conn.disconnect()
        if (!File(stage, "index.html").exists()) { stage.deleteRecursively(); return false }

        // Skip if this UI needs a newer native app than the installed one.
        val meta = File(stage, "ota.json")
        if (meta.exists()) {
            val need = try { JSONObject(meta.readText()).optInt("minVersionCode", 0) } catch (_: Exception) { 0 }
            if (need > versionCode(c)) { stage.deleteRecursively(); return false }
        }

        val cur = otaDir(c)
        val old = File(root, "old")
        old.deleteRecursively()
        if (cur.exists()) cur.renameTo(old)
        if (!stage.renameTo(cur)) {
            if (old.exists()) old.renameTo(cur)
            return false
        }
        old.deleteRecursively()
        prefs(c).edit().putString("sha", sha).apply()
        return true
    }
}
