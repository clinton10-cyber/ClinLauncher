package tech.clinton.launcher

import android.content.Context
import android.hardware.biometrics.BiometricManager
import android.hardware.biometrics.BiometricPrompt
import android.os.Build
import android.os.CancellationSignal
import android.util.Base64
import org.json.JSONObject
import java.security.MessageDigest
import java.security.SecureRandom
import javax.crypto.SecretKeyFactory
import javax.crypto.spec.PBEKeySpec

/**
 * Launcher-only lock for the Glance screen. The pattern/PIN is stored as a salted PBKDF2 hash
 * (never the secret). The fingerprint is checked by Android's own prompt; this app never sees it.
 */
class LauncherLock(private val a: MainActivity) {
    private val p = a.getSharedPreferences("clin_lock", Context.MODE_PRIVATE)

    private fun hash(secret: String, salt: ByteArray): String {
        val f = SecretKeyFactory.getInstance("PBKDF2WithHmacSHA256")
        return Base64.encodeToString(f.generateSecret(PBEKeySpec(secret.toCharArray(), salt, 60000, 256)).encoded, Base64.NO_WRAP)
    }

    fun bioAvailable(): Boolean = try {
        if (Build.VERSION.SDK_INT < 29) false else {
            val m = a.getSystemService(BiometricManager::class.java)
            val r = if (Build.VERSION.SDK_INT >= 30) m.canAuthenticate(android.hardware.biometrics.BiometricManager.Authenticators.BIOMETRIC_STRONG)
            else @Suppress("DEPRECATION") m.canAuthenticate()
            r == BiometricManager.BIOMETRIC_SUCCESS
        }
    } catch (_: Throwable) { false }

    fun state(): String = JSONObject()
        .put("set", p.getString("h", null) != null)
        .put("type", p.getString("type", "pin"))
        .put("bio", p.getBoolean("bio", false) && bioAvailable())
        .put("bioAvail", bioAvailable())
        .toString()

    fun set(type: String, secret: String, bio: Boolean) {
        val salt = ByteArray(16).also { SecureRandom().nextBytes(it) }
        p.edit().putString("h", hash(secret, salt)).putString("s", Base64.encodeToString(salt, Base64.NO_WRAP))
            .putString("type", if (type == "pattern") "pattern" else "pin").putBoolean("bio", bio)
            .putInt("fails", 0).putLong("until", 0).apply()
    }

    fun setBio(on: Boolean) { p.edit().putBoolean("bio", on).apply() }
    fun clear() { p.edit().clear().apply() }

    /** {ok, wait} - wait is seconds to hold off after repeated wrong tries. */
    fun verify(secret: String): String {
        val now = System.currentTimeMillis()
        val until = p.getLong("until", 0)
        if (until > now) return JSONObject().put("ok", false).put("wait", ((until - now) / 1000 + 1).toInt()).toString()
        val h = p.getString("h", null) ?: return JSONObject().put("ok", true).put("wait", 0).toString()
        val salt = Base64.decode(p.getString("s", ""), Base64.NO_WRAP)
        val good = MessageDigest.isEqual(hash(secret, salt).toByteArray(), h.toByteArray())
        if (good) { p.edit().putInt("fails", 0).putLong("until", 0).apply(); return JSONObject().put("ok", true).put("wait", 0).toString() }
        val f = p.getInt("fails", 0) + 1
        var wait = 0
        val e = p.edit().putInt("fails", f)
        if (f % 5 == 0) { wait = minOf(600, 30 * (1 shl minOf(4, f / 5 - 1))); e.putLong("until", now + wait * 1000L) }
        e.apply()
        return JSONObject().put("ok", false).put("wait", wait).toString()
    }

    fun bioPrompt() {
        if (Build.VERSION.SDK_INT < 28 || !bioAvailable()) return
        a.runOnUiThread {
            try {
                val b = BiometricPrompt.Builder(a).setTitle("Unlock ClinLauncher")
                    .setNegativeButton("Use pattern or PIN", a.mainExecutor) { _, _ -> }
                if (Build.VERSION.SDK_INT >= 30) b.setAllowedAuthenticators(android.hardware.biometrics.BiometricManager.Authenticators.BIOMETRIC_STRONG)
                b.build().authenticate(CancellationSignal(), a.mainExecutor, object : BiometricPrompt.AuthenticationCallback() {
                    override fun onAuthenticationSucceeded(result: BiometricPrompt.AuthenticationResult?) {
                        a.js("window.__bioOk&&window.__bioOk()")
                    }
                })
            } catch (_: Throwable) {}
        }
    }
}
