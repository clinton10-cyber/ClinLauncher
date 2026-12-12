package tech.clinton.launcher

import android.content.ContentValues
import android.content.Context
import android.os.Build
import android.provider.MediaStore
import android.webkit.CookieManager
import android.webkit.WebResourceResponse
import org.json.JSONArray
import org.json.JSONObject
import java.io.ByteArrayInputStream
import java.io.File
import java.io.FileInputStream
import java.io.FileOutputStream
import java.io.InputStream
import java.net.HttpURLConnection
import java.net.URL
import java.util.Locale

/** Private video + image vault. Files live in the app's own storage, so they never show in the gallery. */
object MediaVault {
    private val VIDEO = setOf("mp4", "m4v", "webm", "mov", "mkv", "ogv", "3gp")
    private val IMAGE = setOf("jpg", "jpeg", "png", "webp", "gif", "avif", "bmp")

    fun dir(c: Context): File = File(c.filesDir, "vault").also { it.mkdirs() }

    private fun ext(name: String) = name.substringAfterLast('.', "").lowercase(Locale.US)

    fun kindOf(name: String): String = when (ext(name)) {
        in VIDEO -> "video"
        in IMAGE -> "image"
        else -> "file"
    }

    fun mimeOf(name: String): String = when (ext(name)) {
        "mp4", "m4v" -> "video/mp4"
        "webm" -> "video/webm"
        "mov" -> "video/quicktime"
        "mkv" -> "video/x-matroska"
        "ogv" -> "video/ogg"
        "3gp" -> "video/3gpp"
        "jpg", "jpeg" -> "image/jpeg"
        "png" -> "image/png"
        "webp" -> "image/webp"
        "gif" -> "image/gif"
        "avif" -> "image/avif"
        "bmp" -> "image/bmp"
        else -> "application/octet-stream"
    }

    /** Resolve a vault file by name; rejects anything that could escape the vault folder. */
    private fun file(c: Context, name: String): File? {
        if (name.isEmpty() || name.contains('/') || name.contains('\\') || name.startsWith(".") || name.endsWith(".part")) return null
        val d = dir(c)
        val f = File(d, name)
        return if (f.isFile && f.canonicalPath.startsWith(d.canonicalPath + File.separator)) f else null
    }

    fun list(c: Context): JSONArray {
        val out = JSONArray()
        val fs = dir(c).listFiles { f -> f.isFile && !f.name.endsWith(".part") } ?: return out
        fs.sortedByDescending { it.lastModified() }.forEach {
            out.put(JSONObject().put("n", it.name).put("k", kindOf(it.name)).put("s", it.length()).put("d", it.lastModified()))
        }
        return out
    }

    fun delete(c: Context, name: String): Boolean {
        val f = file(c, name) ?: return false
        val ok = f.delete()
        File(thumbDir(c), name + ".jpg").delete()
        return ok
    }

    /** A real file the player can open. Rejects names that could escape the vault folder. */
    fun resolve(c: Context, name: String): File? = file(c, name)

    /** Copy a vault file out to the gallery (Movies/ClinVault or Pictures/ClinVault). Needs Android 10+. */
    fun export(c: Context, name: String, folder: String = "ClinVault"): Boolean {
        val f = file(c, name) ?: return false
        if (Build.VERSION.SDK_INT < 29) return false
        val kind = kindOf(name)
        if (kind == "file") return false
        val video = kind == "video"
        val v = ContentValues().apply {
            put(MediaStore.MediaColumns.DISPLAY_NAME, name)
            put(MediaStore.MediaColumns.MIME_TYPE, mimeOf(name))
            put(MediaStore.MediaColumns.RELATIVE_PATH, (if (video) "Movies" else "Pictures") + "/" + folder)
        }
        val coll = if (video) MediaStore.Video.Media.EXTERNAL_CONTENT_URI else MediaStore.Images.Media.EXTERNAL_CONTENT_URI
        val uri = c.contentResolver.insert(coll, v) ?: return false
        return try {
            c.contentResolver.openOutputStream(uri)?.use { o -> FileInputStream(f).use { it.copyTo(o) } }
            true
        } catch (_: Exception) {
            false
        }
    }

    private fun slug(t: String): String {
        val s = t.lowercase(Locale.US).replace(Regex("[^a-z0-9]+"), "-").trim('-')
        return if (s.isEmpty()) "media" else s.take(40)
    }

    private fun extFor(url: String, ct: String): String? {
        val p = url.substringBefore('#').substringBefore('?')
        val e = ext(p)
        if (e in VIDEO || e in IMAGE) return e
        return when (ct) {
            "video/mp4" -> "mp4"
            "video/webm" -> "webm"
            "video/quicktime" -> "mov"
            "image/jpeg" -> "jpg"
            "image/png" -> "png"
            "image/webp" -> "webp"
            "image/gif" -> "gif"
            else -> null
        }
    }

    /**
     * Save a direct media file. Sends the page as Referer plus the browser's cookies, like a normal
     * download would. Streams (HLS/DASH) and blob: players are refused; DRM video is not touched.
     */
    fun download(c: Context, id: String, url: String, referer: String, ua: String, title: String, cb: (JSONObject) -> Unit) {
        Thread {
            var conn: HttpURLConnection? = null
            var part: File? = null
            try {
                if (!url.startsWith("https://")) throw Exception("Only https links can be saved")
                conn = URL(url).openConnection() as HttpURLConnection
                conn.connectTimeout = 15000
                conn.readTimeout = 30000
                conn.instanceFollowRedirects = true
                conn.setRequestProperty("User-Agent", ua)
                if (referer.startsWith("http")) conn.setRequestProperty("Referer", referer)
                CookieManager.getInstance().getCookie(url)?.let { conn.setRequestProperty("Cookie", it) }
                val code = conn.responseCode
                if (code !in 200..299) throw Exception("Server said $code")
                val ct = (conn.contentType ?: "").substringBefore(';').trim().lowercase(Locale.US)
                if (ct.startsWith("text/") || ct.contains("mpegurl") || ct.contains("dash+xml")) throw Exception("That is a stream or page, not a file")
                val e = extFor(url, ct) ?: throw Exception("Unsupported file type")
                val total = conn.contentLengthLong
                val name = System.currentTimeMillis().toString() + "_" + slug(title) + "." + e
                val pf = File(dir(c), "$name.part")
                part = pf
                var got = 0L
                var last = -2
                conn.inputStream.use { ins ->
                    FileOutputStream(pf).use { out ->
                        val buf = ByteArray(64 * 1024)
                        while (true) {
                            val n = ins.read(buf)
                            if (n < 0) break
                            out.write(buf, 0, n)
                            got += n
                            val pct = if (total > 0) (got * 100 / total).toInt() else -1
                            if (pct != last) {
                                last = pct
                                cb(JSONObject().put("id", id).put("p", pct))
                            }
                        }
                    }
                }
                if (!pf.renameTo(File(dir(c), name))) throw Exception("Could not store the file")
                cb(JSONObject().put("id", id).put("done", true).put("name", name))
            } catch (e: Exception) {
                part?.delete()
                cb(JSONObject().put("id", id).put("err", e.message ?: "Download failed"))
            } finally {
                conn?.disconnect()
            }
        }.start()
    }

    private class Limited(private val s: InputStream, private var left: Long) : InputStream() {
        override fun read(): Int {
            if (left <= 0) return -1
            val r = s.read()
            if (r >= 0) left--
            return r
        }

        override fun read(b: ByteArray, off: Int, len: Int): Int {
            if (left <= 0) return -1
            val n = s.read(b, off, minOf(len.toLong(), left).toInt())
            if (n > 0) left -= n
            return n
        }

        override fun close() = s.close()
    }

    /** Serve a vault file to the launcher UI (video needs HTTP Range support to seek). */
    fun serve(c: Context, name: String, range: String?): WebResourceResponse {
        val f = file(c, name) ?: return WebResourceResponse("text/plain", "utf-8", 404, "Not Found", emptyMap(), ByteArrayInputStream(ByteArray(0)))
        val len = f.length()
        val mime = mimeOf(name)
        val h = HashMap<String, String>()
        h["Accept-Ranges"] = "bytes"
        h["Cache-Control"] = "no-store"
        val m = range?.let { Regex("bytes=(\\d*)-(\\d*)").find(it) }
        if (m != null && len > 0) {
            val a = m.groupValues[1]
            val b = m.groupValues[2]
            val start: Long
            val end: Long
            if (a.isEmpty()) {
                start = maxOf(0L, len - (b.toLongOrNull() ?: 0L))
                end = len - 1
            } else {
                start = a.toLong()
                end = if (b.isEmpty()) len - 1 else minOf(b.toLong(), len - 1)
            }
            if (start in 0 until len && end >= start) {
                val ins = FileInputStream(f)
                ins.channel.position(start)
                h["Content-Range"] = "bytes $start-$end/$len"
                h["Content-Length"] = (end - start + 1).toString()
                return WebResourceResponse(mime, null, 206, "Partial Content", h, Limited(ins, end - start + 1))
            }
        }
        h["Content-Length"] = len.toString()
        return WebResourceResponse(mime, null, 200, "OK", h, FileInputStream(f))
    }

    private fun thumbDir(c: Context) = File(c.cacheDir, "vaultthumbs").also { it.mkdirs() }

    /** One JPEG frame so the vault grid can show the video. Images already load; video tags do not. */
    fun serveThumb(c: Context, name: String): WebResourceResponse {
        val f = file(c, name) ?: return WebResourceResponse("text/plain", "utf-8", 404, "Not Found", emptyMap(), ByteArrayInputStream(ByteArray(0)))
        if (kindOf(name) != "video") return WebResourceResponse("text/plain", "utf-8", 404, "Not Found", emptyMap(), ByteArrayInputStream(ByteArray(0)))
        val jpg = poster(c, f) ?: return WebResourceResponse("text/plain", "utf-8", 404, "Not Found", emptyMap(), ByteArrayInputStream(ByteArray(0)))
        val h = HashMap<String, String>()
        h["Cache-Control"] = "no-cache"
        h["Content-Length"] = jpg.length().toString()
        return WebResourceResponse("image/jpeg", null, 200, "OK", h, FileInputStream(jpg))
    }

    private fun poster(c: Context, f: File): File? {
        val out = File(thumbDir(c), f.name + ".jpg")
        if (out.isFile && out.length() > 0L && out.lastModified() >= f.lastModified()) return out
        val r = android.media.MediaMetadataRetriever()
        try {
            r.setDataSource(f.absolutePath)
            val bmp = r.getFrameAtTime(400_000, android.media.MediaMetadataRetriever.OPTION_CLOSEST_SYNC) ?: r.getFrameAtTime() ?: return null
            FileOutputStream(out).use { bmp.compress(android.graphics.Bitmap.CompressFormat.JPEG, 72, it) }
            bmp.recycle()
        } catch (_: Exception) {
            return null
        } finally {
            try { r.release() } catch (_: Exception) {}
        }
        return if (out.isFile && out.length() > 0L) out else null
    }
}
