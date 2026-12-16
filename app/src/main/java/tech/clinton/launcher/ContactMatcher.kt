package tech.clinton.launcher

import java.text.Normalizer
import kotlin.math.max
import kotlin.math.min

/**
 * Typo and sound tolerant name matching: a Kotlin port of assets/js/fuzzy.js so it also works
 * with the screen off, when the web UI is not running. Handles spelling slips ("armi man"),
 * sound-alikes, split words, family aliases and partial names.
 */
object ContactMatcher {
    class Hit(val i: Int, val s: Double)
    class Decision(val act: String, val hits: List<Hit>)

    private val STOP = setOf("my", "the", "a", "to", "for", "please", "contact", "number", "phone", "mobile", "cell", "on", "speaker", "speakerphone", "and", "now")
    private val GROUPS = listOf(
        listOf("mum", "mom", "mummy", "mommy", "mama", "mother", "mam", "mommie", "mumsy"),
        listOf("dad", "daddy", "papa", "pops", "father", "dada"),
        listOf("bro", "brother", "brotha"), listOf("sis", "sister", "sista"),
        listOf("aunty", "auntie", "aunt", "anty"), listOf("uncle", "unc", "uncel"),
        listOf("grandma", "granny", "grandmother", "nana", "gran"), listOf("grandpa", "grandfather", "granddad", "grandad"),
        listOf("wife", "wifey"), listOf("husband", "hubby"), listOf("boss", "oga"),
        listOf("mr", "mister"), listOf("mrs", "missus", "misses"), listOf("dr", "doctor"), listOf("prof", "professor"),
        listOf("pastor", "pst"), listOf("engr", "engineer"), listOf("barr", "barrister"),
    )
    private val ALIAS: Map<String, Int> = HashMap<String, Int>().also { m -> GROUPS.forEachIndexed { i, g -> g.forEach { m[it] = i } } }

    private val rxDiac = Regex("[\\u0300-\\u036f]")
    private val rxApos = Regex("['\u2019`]")
    private val rxNonAlnum = Regex("[^a-z0-9]+")
    private val rxNonAlpha = Regex("[^a-z]")

    fun norm(s: String): String =
        Normalizer.normalize(s, Normalizer.Form.NFD).replace(rxDiac, "").lowercase().replace(rxApos, "").replace(rxNonAlnum, " ").trim()

    fun tokens(s: String): List<String> = norm(s).split(' ').filter { it.isNotEmpty() }

    private val pStart = listOf(Regex("^(kn|gn|pn|wr)") to "n", Regex("^x") to "s", Regex("^wh") to "w", Regex("^ph") to "f", Regex("^(ae)") to "e")
    private val pCe = Regex("c(?=[eiy])"); private val pGe = Regex("g(?=[eiy])"); private val pMb = Regex("mb$"); private val pX = Regex("x(?=[^aeiou]|$)")

    /** compact metaphone-style sound key */
    fun phon(word: String): String {
        var w = word.lowercase().replace(rxNonAlpha, "")
        if (w.isEmpty()) return ""
        for ((r, to) in pStart) w = w.replace(r, to)
        w = w.replace(pMb, "m").replace("ph", "f").replace("ck", "k").replace("dg", "j").replace("gh", "")
            .replace("tch", "x").replace("sch", "sk").replace("sh", "x").replace("ch", "x").replace("th", "t")
            .replace("tion", "xn").replace(pCe, "s").replace(pGe, "j")
            .replace("c", "k").replace("q", "k").replace("z", "s").replace("v", "f").replace(pX, "x")
        val sb = StringBuilder()
        for (i in w.indices) {
            val c = w[i]; val v = "aeiouy".indexOf(c) >= 0
            if (i == 0) { sb.append(if (v) (if (c == 'y') 'y' else 'a') else c); continue }
            if (v || c == 'h' || c == 'w') continue
            if (sb.isNotEmpty() && c == sb[sb.length - 1]) continue
            sb.append(c)
        }
        val out = sb.toString()
        return if (out == "y") "a" else out
    }

    /** Damerau-Levenshtein (optimal string alignment) */
    private fun lev(a: String, b: String): Int {
        val al = a.length; val bl = b.length
        if (al == 0) return bl; if (bl == 0) return al
        val d = Array(al + 1) { IntArray(bl + 1) }
        for (i in 0..al) d[i][0] = i; for (j in 0..bl) d[0][j] = j
        for (i in 1..al) for (j in 1..bl) {
            val c = if (a[i - 1] == b[j - 1]) 0 else 1
            d[i][j] = min(min(d[i - 1][j] + 1, d[i][j - 1] + 1), d[i - 1][j - 1] + c)
            if (i > 1 && j > 1 && a[i - 1] == b[j - 2] && a[i - 2] == b[j - 1]) d[i][j] = min(d[i][j], d[i - 2][j - 2] + 1)
        }
        return d[al][bl]
    }

    private fun jw(a: String, b: String): Double {
        if (a == b) return 1.0
        val al = a.length; val bl = b.length
        if (al == 0 || bl == 0) return 0.0
        val md = max(0, max(al, bl) / 2 - 1)
        val am = BooleanArray(al); val bm = BooleanArray(bl); var m = 0
        for (i in 0 until al) {
            val lo = max(0, i - md); val hi = min(bl - 1, i + md)
            for (j in lo..hi) { if (!bm[j] && a[i] == b[j]) { am[i] = true; bm[j] = true; m++; break } }
        }
        if (m == 0) return 0.0
        var t = 0; var k = 0
        for (i in 0 until al) if (am[i]) { while (!bm[k]) k++; if (a[i] != b[k]) t++; k++ }
        val j0 = (m.toDouble() / al + m.toDouble() / bl + (m - t / 2.0) / m) / 3
        var p = 0; while (p < 4 && p < al && p < bl && a[p] == b[p]) p++
        return j0 + p * .1 * (1 - j0)
    }

    private fun ratio(a: String, b: String): Double { val l = max(a.length, b.length); return if (l > 0) 1.0 - lev(a, b).toDouble() / l else 0.0 }

    /** similarity of one spoken word to one saved name word (0..1) */
    fun sim(a: String, b: String): Double {
        if (a == b) return 1.0
        val ga = ALIAS[a]; if (ga != null && ga == ALIAS[b]) return .98
        var best = 0.0; val la = a.length; val lb = b.length
        if (la >= 3 && lb > la && b.startsWith(a)) best = max(best, .86 + .1 * (la.toDouble() / lb))
        if (lb >= 3 && la > lb && a.startsWith(b)) best = max(best, .72 + .08 * (lb.toDouble() / la))
        if (la >= 4 && lb >= 4 && (a.contains(b) || b.contains(a))) best = max(best, .78)
        val pa = phon(a); val pb = phon(b)
        val vowels = "aeiou"
        val sameStart = a[0] == b[0] || (vowels.indexOf(a[0]) < 0 && vowels.indexOf(b[0]) < 0 && pa.firstOrNull() == pb.firstOrNull())
        if (pa.isNotEmpty() && pa == pb && sameStart && min(la, lb) >= 2) best = max(best, if (min(la, lb) >= 3) .93 else .8)
        val j = jw(a, b); if (j >= .86 && max(la, lb) >= 3 && min(la, lb).toDouble() / max(la, lb) >= .75) best = max(best, j * .96)
        val r = ratio(a, b); if (r >= .6 && max(la, lb) >= 3) best = max(best, r * .94)
        if (sameStart && pa.isNotEmpty() && pb.isNotEmpty() && max(pa.length, pb.length) >= 3) { val pr = ratio(pa, pb); if (pr >= .75) best = max(best, pr * .9) }
        return best
    }

    /** score a spoken query against one saved name */
    fun score(q: List<String>, name: String): Double {
        val nt = tokens(name); if (nt.isEmpty() || q.isEmpty()) return 0.0
        val full = norm(name); val qj = q.joinToString("")
        if (q.joinToString(" ") == full) return 1.0
        class P(val s: Double, val qi: Int, val ni: Int)
        val pairs = ArrayList<P>(); q.forEachIndexed { qi, qq -> nt.forEachIndexed { ni, n -> pairs.add(P(sim(qq, n), qi, ni)) } }
        val uq = HashSet<Int>(); val un = HashSet<Int>(); var sum = 0.0
        for (p in pairs.sortedByDescending { it.s }) { if (p.qi in uq || p.ni in un || p.s <= 0) continue; uq.add(p.qi); un.add(p.ni); sum += p.s }
        var sc = sum / q.size
        val nj = nt.joinToString("")
        if (q.size > 1 || nt.size > 1) {
            val s2 = sim(qj, nj); if (s2 > sc) sc = s2 * .97
            if (q.size > 1) {
                val cands = ArrayList(nt); for (i in 0 until nt.size - 1) cands.add(nt[i] + nt[i + 1])
                for (cd in cands) {
                    val pj = phon(qj); val pc = phon(cd); var v = 0.0
                    if (pj.isNotEmpty() && pj == pc && qj[0] == cd[0] && qj.length >= 4) v = .9 else { val r2 = ratio(qj, cd); if (r2 >= .8) v = r2 * .94 }
                    if (v > sc) sc = v
                }
            }
        }
        if (q.size == 1 && nt.size > 1) sc *= if (nt.size > 2) .985 else 1.0
        return min(1.0, sc)
    }

    /** ranked hits (best first) of [query] against [names]; index refers to [names] */
    fun rank(query: String, names: List<String>, minScore: Double = .5): List<Hit> {
        val q = tokens(query).filter { it !in STOP }; if (q.isEmpty()) return emptyList()
        val out = ArrayList<Hit>()
        names.forEachIndexed { i, n -> val s = score(q, n); if (s >= minScore) out.add(Hit(i, s)) }
        return out.sortedWith(compareByDescending<Hit> { it.s }.thenBy { names[it.i].length })
    }

    /** act = "call" (confident), "ask" (several plausible) or "none" */
    fun decide(query: String, names: List<String>): Decision {
        val r = rank(query, names, .6)
        if (r.isEmpty() || r[0].s < .65) return Decision("none", emptyList())
        val top = r[0].s; val second = if (r.size > 1) r[1].s else 0.0; val margin = top - second
        if (top >= .97 && margin >= .03) return Decision("call", listOf(r[0]))
        if (top >= .9 && margin >= .07) return Decision("call", listOf(r[0]))
        if (top >= .85 && margin >= .12) return Decision("call", listOf(r[0]))
        val list = r.filter { it.s >= max(.65, top - .15) }.take(4)
        return if (list.isNotEmpty()) Decision("ask", list) else Decision("none", emptyList())
    }
}
