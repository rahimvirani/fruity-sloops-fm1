// SPDX-License-Identifier: GPL-3.0-only
// Fruity Sloops: the Android app. The app itself is the web page in phone/www; this gives it what Chrome does not have: its
// files where the Files app shows them, the FM-1 without asking, and the share sheet (Bridge.kt).
package io.github.rahimvirani.fruitysloops

import android.Manifest.permission.RECORD_AUDIO
import android.annotation.SuppressLint
import android.app.Activity
import android.app.AlertDialog
import android.content.ActivityNotFoundException
import android.content.Intent
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.view.ViewGroup.LayoutParams.MATCH_PARENT
import android.view.WindowInsets
import android.webkit.PermissionRequest
import android.webkit.ValueCallback
import android.webkit.WebChromeClient
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.FrameLayout
import android.window.OnBackInvokedDispatcher

class MainActivity : Activity() {
    private lateinit var web: WebView
    private lateinit var bridge: Bridge
    private var picking: ValueCallback<Array<Uri>>? = null
    private var asking: PermissionRequest? = null

    @SuppressLint("SetJavaScriptEnabled")
    override fun onCreate(state: Bundle?) {
        super.onCreate(state)
        WebView.setWebContentsDebuggingEnabled(BuildConfig.DEBUG)       // (Chrome on a computer: chrome://inspect)
        web = WebView(this)
        web.setBackgroundColor(getColor(R.color.panel))
        web.overScrollMode = WebView.OVER_SCROLL_NEVER
        web.settings.apply { javaScriptEnabled = true; domStorageEnabled = true; mediaPlaybackRequiresUserGesture = false; allowFileAccess = false; allowContentAccess = true; textZoom = 100 }
        bridge = Bridge(this, web, Handler(Looper.getMainLooper()))
        web.addJavascriptInterface(bridge, "fsAndroid")
        web.webViewClient = Page(); web.webChromeClient = Chrome()
        /* the page keeps clear of the camera, the bars and the keyboard */
        val room = FrameLayout(this)
        room.setBackgroundColor(getColor(R.color.panel))
        room.addView(web, MATCH_PARENT, MATCH_PARENT)
        if (Build.VERSION.SDK_INT >= 30) {
            @Suppress("DEPRECATION") window.setDecorFitsSystemWindows(false)
            room.setOnApplyWindowInsetsListener { v, i -> val b = i.getInsets(WindowInsets.Type.systemBars() or WindowInsets.Type.displayCutout() or WindowInsets.Type.ime()); v.setPadding(b.left, b.top, b.right, b.bottom); WindowInsets.CONSUMED }
        } else room.fitsSystemWindows = true
        setContentView(room)
        if (Build.VERSION.SDK_INT >= 33) onBackInvokedDispatcher.registerOnBackInvokedCallback(OnBackInvokedDispatcher.PRIORITY_DEFAULT, ::back)
        web.loadUrl("$HOME/index.html")
        /* the page is drawn by a part of Android that the Play Store updates: a phone long without it cannot show it */
        val v = WebView.getCurrentWebViewPackage()?.versionName?.substringBefore('.')?.toIntOrNull()
        if (v != null && v < OLDEST) AlertDialog.Builder(this).setTitle("Update Android System WebView").setMessage("Fruity Sloops needs version $OLDEST or newer, and this phone has $v. Update it in the Play Store, then open Fruity Sloops again.").setPositiveButton("OK", null).show()
    }
    override fun onDestroy() { bridge.end(); web.destroy(); super.onDestroy() }

    /* back: a dialog, then a screen, as the page has them open; from the first screen, out of the app, which stays as it is */
    private fun back() = web.evaluateJavascript("!!(window.fsNative && fsNative.back && fsNative.back())") { if (it != "true") moveTaskToBack(true) }
    @Deprecated("Android 12 and older") @SuppressLint("GestureBackNavigation")
    override fun onBackPressed() = back()

    /* its own page and files, nothing from elsewhere */
    private inner class Page : WebViewClient() {
        override fun shouldInterceptRequest(v: WebView, q: WebResourceRequest): WebResourceResponse {
            val p = q.url.path?.trimStart('/') ?: ""
            if (q.url.scheme != "https" || q.url.host != HOST) return bridge.none()
            if (p.startsWith("library/")) return bridge.read(p.removePrefix("library/"))
            val type = TYPES[p.substringAfterLast('.')] ?: return bridge.none()
            return try { WebResourceResponse(type, if (type == "application/wasm") null else "utf-8", 200, "OK", mapOf("Cache-Control" to "no-store"), assets.open(p)) } catch (e: java.io.IOException) { bridge.none() }
        }
        override fun shouldOverrideUrlLoading(v: WebView, q: WebResourceRequest) = true
    }

    private inner class Chrome : WebChromeClient() {
        /* the microphone, for its own page only: Android asks the person itself, once */
        override fun onPermissionRequest(q: PermissionRequest) {
            if (q.origin.host != HOST || !q.resources.contentEquals(arrayOf(PermissionRequest.RESOURCE_AUDIO_CAPTURE))) q.deny()
            else if (checkSelfPermission(RECORD_AUDIO) == PackageManager.PERMISSION_GRANTED) q.grant(q.resources)
            else { asking?.deny(); asking = q; requestPermissions(arrayOf(RECORD_AUDIO), MIC) }
        }
        override fun onPermissionRequestCanceled(q: PermissionRequest) { if (asking == q) asking = null }

        override fun onShowFileChooser(v: WebView, done: ValueCallback<Array<Uri>>, how: FileChooserParams): Boolean {
            picking?.onReceiveValue(null); picking = done
            val i = Intent(Intent.ACTION_GET_CONTENT).addCategory(Intent.CATEGORY_OPENABLE).setType("*/*").putExtra(Intent.EXTRA_ALLOW_MULTIPLE, how.mode == FileChooserParams.MODE_OPEN_MULTIPLE)
            try { startActivityForResult(i, PICK) } catch (e: ActivityNotFoundException) { picking = null; done.onReceiveValue(null) }
            return true
        }
    }
    override fun onRequestPermissionsResult(code: Int, names: Array<String>, given: IntArray) {
        if (code == MIC) { asking?.let { if (given.firstOrNull() == PackageManager.PERMISSION_GRANTED) it.grant(it.resources) else it.deny() }; asking = null }
    }
    @Deprecated("AndroidX's has a newer one")
    override fun onActivityResult(code: Int, result: Int, d: Intent?) {
        if (code != PICK) return
        val l = if (result != RESULT_OK || d == null) emptyList() else d.clipData?.let { c -> (0 until c.itemCount).map { c.getItemAt(it).uri } } ?: listOfNotNull(d.data)
        picking?.onReceiveValue(l.toTypedArray().ifEmpty { null }); picking = null
    }

    private companion object {
        const val HOST = "appassets.androidplatform.net"                // (Google's own for this: no site is there)
        const val HOME = "https://$HOST"
        const val OLDEST = 91
        const val MIC = 1; const val PICK = 2
        val TYPES = mapOf("html" to "text/html", "js" to "text/javascript", "css" to "text/css", "wasm" to "application/wasm", "svg" to "image/svg+xml", "png" to "image/png")
    }
}
