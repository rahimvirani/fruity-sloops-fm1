// SPDX-License-Identifier: GPL-3.0-only
// Fruity Sloops: files out of the app, by Android's share sheet, with "Save to Downloads" in it: unlike the iPhone's, it has
// nothing of the kind. What is shared is a copy, in the app's cache; the ones a day old go at the next share.
package io.github.rahimvirani.fruitysloops

import android.app.Activity
import android.content.ClipData
import android.content.ContentProvider
import android.content.ContentValues
import android.content.Context
import android.content.Intent
import android.database.Cursor
import android.database.MatrixCursor
import android.net.Uri
import android.os.Bundle
import android.os.Environment
import android.os.Handler
import android.os.Looper
import android.os.ParcelFileDescriptor
import android.provider.MediaStore
import android.provider.OpenableColumns
import android.widget.Toast
import java.io.File
import java.io.FileNotFoundException
import java.util.UUID
import kotlin.concurrent.thread

class Shared : ContentProvider() {
    override fun onCreate() = true
    override fun getType(uri: Uri) = typeOf(at(uri).name)
    override fun openFile(uri: Uri, mode: String): ParcelFileDescriptor = if (mode == "r") ParcelFileDescriptor.open(at(uri), ParcelFileDescriptor.MODE_READ_ONLY) else throw FileNotFoundException("Only to be read")
    override fun query(uri: Uri, projection: Array<String>?, selection: String?, args: Array<String>?, order: String?): Cursor {
        val f = at(uri); val l = projection?.filter { it == OpenableColumns.DISPLAY_NAME || it == OpenableColumns.SIZE } ?: listOf(OpenableColumns.DISPLAY_NAME, OpenableColumns.SIZE)
        return MatrixCursor(l.toTypedArray(), 1).apply { addRow(l.map { if (it == OpenableColumns.SIZE) f.length() else f.name }) }
    }
    override fun insert(uri: Uri, values: ContentValues?) = null
    override fun update(uri: Uri, values: ContentValues?, selection: String?, args: Array<String>?) = 0
    override fun delete(uri: Uri, selection: String?, args: Array<String>?) = 0
    private fun at(uri: Uri): File { val d = dir(context!!); val f = File(d, uri.path!!.trimStart('/')); if (!f.canonicalPath.startsWith(d.canonicalPath + "/") || !f.isFile) throw FileNotFoundException(uri.toString()); return f }

    companion object {
        private fun dir(c: Context) = File(c.cacheDir, "shared")

        /* copies them, off the main thread, and gives what opens the share sheet */
        fun sheet(c: Context, l: List<Pair<File, String>>): Intent {
            if (l.isEmpty()) throw Failure("Nothing to share")
            dir(c).listFiles()?.forEach { if (System.currentTimeMillis() - it.lastModified() > 864e5) it.deleteRecursively() }
            val d = File(dir(c), UUID.randomUUID().toString()); d.mkdirs()
            val uris = l.map { (f, name) -> val to = File(d, name.replace('/', ' ')); f.copyTo(to, true); Uri.Builder().scheme("content").authority(c.packageName + ".shared").appendPath(d.name).appendPath(to.name).build() }
            val types = l.map { typeOf(it.second) }.distinct()
            fun fill(i: Intent) = i.apply {
                if (uris.size == 1) putExtra(Intent.EXTRA_STREAM, uris[0]) else putParcelableArrayListExtra(Intent.EXTRA_STREAM, ArrayList(uris))
                clipData = ClipData(l[0].second, types.toTypedArray(), ClipData.Item(uris[0])).apply { uris.drop(1).forEach { addItem(ClipData.Item(it)) } }
                addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
            }
            val send = fill(Intent(if (uris.size == 1) Intent.ACTION_SEND else Intent.ACTION_SEND_MULTIPLE).setType(types.singleOrNull() ?: "*/*"))
            return Intent.createChooser(send, null).putExtra(Intent.EXTRA_INITIAL_INTENTS, arrayOf(fill(Intent(c, SaveActivity::class.java))))
        }
    }
}

/* "Save to Downloads" */
class SaveActivity : Activity() {
    @Suppress("DEPRECATION")
    override fun onCreate(state: Bundle?) {
        super.onCreate(state)
        val c = applicationContext; val l = intent.clipData?.let { d -> (0 until d.itemCount).mapNotNull { d.getItemAt(it).uri } } ?: emptyList()
        thread {
            val said = try { l.forEach { save(c, it) }; if (l.size == 1) "Saved in Downloads" else "${l.size} files saved in Downloads" } catch (e: Exception) { "Not saved: " + (e.message ?: e) }
            Handler(Looper.getMainLooper()).post { Toast.makeText(c, said, Toast.LENGTH_LONG).show() }
        }
        finish()
    }
    private fun save(c: Context, from: Uri) {
        val r = c.contentResolver; val name = from.lastPathSegment!!; val type = typeOf(name)
        val to = r.insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, ContentValues().apply {
            put(MediaStore.Downloads.DISPLAY_NAME, name); put(MediaStore.Downloads.MIME_TYPE, type); put(MediaStore.Downloads.IS_PENDING, 1)
            put(MediaStore.Downloads.RELATIVE_PATH, Environment.DIRECTORY_DOWNLOADS + "/" + c.getString(R.string.app))
        }) ?: throw Failure("the phone refused it")
        try {
            r.openInputStream(from)!!.use { i -> r.openOutputStream(to)!!.use { i.copyTo(it) } }
            r.update(to, ContentValues().apply { put(MediaStore.Downloads.IS_PENDING, 0) }, null, null)
        } catch (e: Exception) { r.delete(to, null, null); throw e }
    }
}
