package tech.clinton.launcher

import org.json.JSONArray
import org.json.JSONObject
import java.io.IOException
import java.net.HttpURLConnection
import java.net.SocketTimeoutException
import java.net.URL
import java.net.URLEncoder

/** One saved AI key. Lives only in Kotlin SharedPreferences; the web UI never sees `key`. */
class AiProfile(
    val id: String,
    var name: String,
    var provider: String,
    var key: String,
    var model: String,
    var baseUrl: String,
    var enabled: Boolean
) {
    /** Custom (local / self-hosted) servers may run without a key. */
    fun usable(): Boolean =
        model.isNotBlank() &&
            (provider == "custom" || key.isNotBlank()) &&
            (provider != "custom" || baseUrl.isNotBlank())

    fun toStore(): JSONObject = JSONObject()
        .put("id", id).put("name", name).put("provider", provider).put("key", key)
        .put("model", model).put("baseUrl", baseUrl).put("enabled", enabled)

    /** What the web UI is allowed to see. */
    fun toPublic(active: Boolean): JSONObject = JSONObject()
        .put("id", id).put("name", name).put("provider", provider).put("model", model)
        .put("baseUrl", baseUrl).put("enabled", enabled).put("active", active)
        .put("masked", mask(key))

    companion object {
        fun fromStore(o: JSONObject): AiProfile = AiProfile(
            o.getString("id"),
            o.optString("name"),
            o.optString("provider", "anthropic"),
            o.optString("key"),
            o.optString("model"),
            o.optString("baseUrl"),
            o.optBoolean("enabled", true)
        )

        /** sk-ant-api03-xxxxxxxxa3f9  ->  sk-ant-…a3f9 */
        fun mask(key: String): String {
            val k = key.trim()
            if (k.isEmpty()) return "no key"
            if (k.length <= 10) return "••••"
            val head = when {
                k.startsWith("sk-ant-") -> 7
                k.startsWith("sk-or-") -> 6
                k.startsWith("sk-") -> 3
                k.startsWith("AIza") -> 4
                k.startsWith("gsk_") -> 4
                else -> 2
            }
            return k.substring(0, head) + "…" + k.substring(k.length - 4)
        }
    }
}

object Providers {
    val ids = listOf("anthropic", "openai", "gemini", "openrouter", "groq", "custom")

    fun label(id: String): String = when (id) {
        "anthropic" -> "Anthropic"
        "openai" -> "OpenAI"
        "gemini" -> "Google Gemini"
        "openrouter" -> "OpenRouter"
        "groq" -> "Groq"
        else -> "Custom"
    }

    fun defaultModel(id: String): String = when (id) {
        "anthropic" -> "claude-sonnet-5-5"
        "openai" -> "gpt-4o-mini"
        "gemini" -> "gemini-2.5-flash"
        "openrouter" -> "openrouter/auto"
        "groq" -> "llama-3.3-70b-versatile"
        else -> ""
    }
}

/** HTTP status 0 means "no answer from the server" (offline, DNS, timeout). */
class AiException(val code: Int, message: String) : Exception(message) {
    /** True when another key might succeed: bad/expired key, quota, server trouble, no network. */
    val retryable: Boolean
        get() = code == 0 || code == 401 || code == 402 || code == 403 || code == 429 || code >= 500
}

/** One adapter per request format. Only HttpURLConnection + org.json. */
object AiClient {

    fun call(p: AiProfile, system: String, prompt: String, maxTokens: Int, readMs: Int): String =
        when (p.provider) {
            "anthropic" -> anthropic(p, system, prompt, maxTokens, readMs)
            "gemini" -> gemini(p, system, prompt, maxTokens, readMs)
            else -> openAiCompat(p, system, prompt, maxTokens, readMs)
        }

    // ---- Anthropic: POST /v1/messages ------------------------------------------------------
    private fun anthropic(p: AiProfile, system: String, prompt: String, maxTokens: Int, readMs: Int): String {
        val body = JSONObject()
            .put("model", p.model)
            .put("max_tokens", maxTokens)
            .put("system", system)
            .put("messages", JSONArray().put(JSONObject().put("role", "user").put("content", prompt)))
        val txt = post(
            "https://api.anthropic.com/v1/messages",
            mapOf("x-api-key" to p.key, "anthropic-version" to "2023-06-01"),
            body, readMs, p.key
        )
        val content = parse { JSONObject(txt).getJSONArray("content") }
        val sb = StringBuilder()
        for (i in 0 until content.length()) {
            val blk = content.getJSONObject(i)
            if (blk.optString("type") == "text") sb.append(blk.optString("text"))
        }
        return sb.toString().trim().ifEmpty { "(no answer)" }
    }

    // ---- OpenAI-compatible: POST /v1/chat/completions (OpenAI, OpenRouter, custom) ----------
    private fun openAiCompat(p: AiProfile, system: String, prompt: String, maxTokens: Int, readMs: Int): String {
        val msgs = JSONArray()
        if (system.isNotBlank()) msgs.put(JSONObject().put("role", "system").put("content", system))
        msgs.put(JSONObject().put("role", "user").put("content", prompt))
        val body = JSONObject().put("model", p.model).put("messages", msgs)
        // Newer OpenAI models reject max_tokens; OpenRouter and most custom servers still expect it.
        body.put(if (p.provider == "openai") "max_completion_tokens" else "max_tokens", maxTokens)

        val headers = HashMap<String, String>()
        if (p.key.isNotBlank()) headers["Authorization"] = "Bearer " + p.key
        if (p.provider == "openrouter") headers["X-Title"] = "ClinLauncher"

        val txt = post(chatUrl(p), headers, body, readMs, p.key)
        val msg = parse { JSONObject(txt).getJSONArray("choices").getJSONObject(0).getJSONObject("message") }
        val c = msg.opt("content")
        val out = when (c) {
            is String -> c
            is JSONArray -> {
                val sb = StringBuilder()
                for (i in 0 until c.length()) sb.append(c.optJSONObject(i)?.optString("text") ?: "")
                sb.toString()
            }
            else -> ""
        }
        return out.trim().ifEmpty { "(no answer)" }
    }

    private fun chatUrl(p: AiProfile): String = when (p.provider) {
        "openai" -> "https://api.openai.com/v1/chat/completions"
        "openrouter" -> "https://openrouter.ai/api/v1/chat/completions"
        "groq" -> "https://api.groq.com/openai/v1/chat/completions"
        else -> customUrl(p.baseUrl)
    }

    /** https://host -> https://host/v1/chat/completions ; https://host/v1 -> .../v1/chat/completions */
    fun customUrl(base: String): String {
        var b = base.trim().trimEnd('/')
        if (b.endsWith("/chat/completions")) return b
        val u = try { URL(b) } catch (_: Exception) { throw AiException(-1, "Base URL is not valid") }
        val path = u.path
        if (path == null || path.isEmpty()) b += "/v1"
        return "$b/chat/completions"
    }

    // ---- Google Gemini: POST models/{model}:generateContent ---------------------------------
    private fun gemini(p: AiProfile, system: String, prompt: String, maxTokens: Int, readMs: Int): String {
        val model = p.model.removePrefix("models/")
        val url = "https://generativelanguage.googleapis.com/v1beta/models/" +
            URLEncoder.encode(model, "UTF-8") + ":generateContent"
        val body = JSONObject()
            .put("contents", JSONArray().put(
                JSONObject().put("role", "user")
                    .put("parts", JSONArray().put(JSONObject().put("text", prompt)))
            ))
            .put("generationConfig", JSONObject().put("maxOutputTokens", maxTokens))
        if (system.isNotBlank()) {
            body.put("systemInstruction", JSONObject()
                .put("parts", JSONArray().put(JSONObject().put("text", system))))
        }
        // The key travels in a header, never in the URL.
        val txt = post(url, mapOf("x-goog-api-key" to p.key), body, readMs, p.key)
        val root = parse { JSONObject(txt) }
        val cands = root.optJSONArray("candidates")
        val sb = StringBuilder()
        if (cands != null && cands.length() > 0) {
            val parts = cands.getJSONObject(0).optJSONObject("content")?.optJSONArray("parts")
            if (parts != null) {
                for (i in 0 until parts.length()) sb.append(parts.getJSONObject(i).optString("text"))
            }
        }
        if (sb.isEmpty()) {
            val why = root.optJSONObject("promptFeedback")?.optString("blockReason") ?: ""
            if (why.isNotEmpty()) throw AiException(-1, "Gemini blocked the prompt ($why)")
        }
        return sb.toString().trim().ifEmpty { "(no answer)" }
    }

    // ---- shared plumbing --------------------------------------------------------------------
    private fun <T> parse(block: () -> T): T =
        try { block() } catch (_: Exception) { throw AiException(-1, "The provider's reply could not be read") }

    private fun post(url: String, headers: Map<String, String>, body: JSONObject, readMs: Int, key: String): String {
        val conn = try {
            URL(url).openConnection() as HttpURLConnection
        } catch (_: Exception) {
            throw AiException(-1, "Address is not valid")
        }
        try {
            conn.requestMethod = "POST"
            conn.connectTimeout = 15000
            conn.readTimeout = readMs
            conn.doOutput = true
            conn.setRequestProperty("content-type", "application/json")
            for ((k, v) in headers) conn.setRequestProperty(k, v)
            conn.outputStream.use { it.write(body.toString().toByteArray(Charsets.UTF_8)) }
            val code = conn.responseCode
            val stream = if (code in 200..299) conn.inputStream else conn.errorStream
            val txt = stream?.bufferedReader()?.use { it.readText() } ?: ""
            if (code !in 200..299) throw AiException(code, scrub("$code · " + errorMessage(txt, code), key))
            return txt
        } catch (e: AiException) {
            throw e
        } catch (_: SocketTimeoutException) {
            throw AiException(0, "Timed out")
        } catch (_: IOException) {
            throw AiException(0, "No connection")
        } finally {
            conn.disconnect()
        }
    }

    private fun errorMessage(txt: String, code: Int): String {
        try {
            val j = JSONObject(txt)
            val e = j.opt("error")
            if (e is JSONObject) {
                val m = e.optString("message")
                if (m.isNotEmpty()) return m
            }
            if (e is String && e.isNotEmpty()) return e
            val m = j.optString("message")
            if (m.isNotEmpty()) return m
        } catch (_: Exception) {
        }
        return "HTTP $code"
    }

    /** Providers sometimes echo part of the key back in an error. Never let it reach the UI. */
    fun scrub(msg: String, key: String): String {
        var m = msg
        if (key.length >= 6) m = m.replace(key, "…")
        m = Regex("(sk-[A-Za-z0-9_-]{6,}|gsk_[A-Za-z0-9]{8,}|AIza[A-Za-z0-9_-]{10,}|[A-Za-z0-9_-]{32,})").replace(m, "…")
        m = m.replace(Regex("\\s+"), " ").trim()
        return if (m.length > 220) m.substring(0, 220) + "…" else m
    }
}
