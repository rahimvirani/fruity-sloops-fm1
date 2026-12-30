// SPDX-License-Identifier: GPL-3.0-only
// Fruity Sloops: what the page asks of the phone (phone/www/native.js says what): its files, the FM-1, the share sheet. The
// same questions as on the iPhone (phone/ios/FruitySloops/Bridge.swift).
package io.github.rahimvirani.fruitysloops

import android.os.Handler
import android.util.Base64
import android.view.WindowManager
import android.webkit.JavascriptInterface
import android.webkit.WebResourceResponse
import android.webkit.WebView
import org.json.JSONArray
import org.json.JSONObject
import java.io.ByteArrayInputStream
import java.io.FileInputStream
import java.util.concurrent.Executors

class Bridge(private val on: MainActivity, private val web: WebView, private val main: Handler) {
    private val files = Files(on)
    private val midi = Midi(on, main, { tell("ports", ports()) }, { id, d -> tell("midi", id, Base64.encodeToString(d, Base64.NO_WRAP)) })
    private val disk = Executors.newSingleThreadExecutor(); private val wire = Executors.newSingleThreadExecutor()   // (each in the order asked)

    /* called by the page, on a thread of the WebView's; answered by fsNative.answer(n, what, wrong) */
    @JavascriptInterface
    fun ask(n: Int, question: String) {
        val q = JSONObject(question)
        when (val op = q.getString("op")) {
            "send" -> wire.execute { answer(n) { midi.send(bytes(q), q.getString("id")); true } }
            "afresh" -> main.post { answer(n) { midi.afresh(q.getString("id")); true } }
            "midi" -> main.post { answer(n) { midi.start(); ports() } }
            "awake" -> main.post { answer(n) { val f = WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON; if (q.optBoolean("on")) on.window.addFlags(f) else on.window.clearFlags(f); true } }
            else -> disk.execute { answer(n) { when (op) {
                "list" -> JSONArray(files.list().map { (p, s) -> JSONObject().put("path", p).put("size", s) })
                "write" -> { files.write(q.getString("path"), bytes(q), q.optBoolean("more")); true }
                "remove" -> { files.remove(q.getString("path")); true }
                "move" -> { files.move(q.getString("from"), q.getString("to")); true }
                "share" -> { val l = q.getJSONArray("files"); val i = Shared.sheet(on, (0 until l.length()).map { k -> l.getJSONObject(k).let { files.place(it.getString("path")) to it.getString("name") } }); main.post { on.startActivity(i) }; true }
                else -> throw Failure("Not understood: $op")
            } } }
        }
    }
    private fun bytes(q: JSONObject): ByteArray = Base64.decode(q.getString("data"), Base64.DEFAULT)
    private fun answer(n: Int, f: () -> Any) {
        val l = try { JSONArray().put(n).put(f()) } catch (e: Exception) { JSONArray().put(n).put(JSONObject.NULL).put(e.message ?: e.toString()) }
        /* (what was found on the main thread is told at once: put off, an FM-1 found meanwhile would be told first, and then be taken back) */
        if (main.looper.isCurrentThread) run("answer", l) else main.post { run("answer", l) }
    }

    /* the page told: on the main thread */
    private fun ports(): JSONArray = JSONArray(midi.ports().map { JSONObject().put("id", it.id).put("name", it.name).put("dir", if (it.out) "out" else "in") })
    private fun tell(what: String, vararg l: Any): Unit = run(what, JSONArray().also { a -> l.forEach { a.put(it) } })
    private fun run(what: String, l: JSONArray): Unit = web.evaluateJavascript("window.fsNative && fsNative.$what(...$l)", null)

    /* a file of the library, for the page to fetch: whole, however long */
    fun read(path: String): WebResourceResponse = try {
        val f = files.place(path)
        WebResourceResponse("application/octet-stream", null, 200, "OK", mapOf("Cache-Control" to "no-store", "Content-Length" to f.length().toString()), FileInputStream(f))
    } catch (e: Exception) { none() }
    fun none() = WebResourceResponse("text/plain", "utf-8", 404, "Not found", mapOf("Cache-Control" to "no-store"), ByteArrayInputStream(ByteArray(0)))

    fun end() { midi.stop(); disk.shutdown(); wire.shutdown() }
}
