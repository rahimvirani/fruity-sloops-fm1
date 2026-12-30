// SPDX-License-Identifier: GPL-3.0-only
// Fruity Sloops: the library, a folder of real files. The page reads and writes them (Bridge.kt); Android's own Files app
// shows them, under Fruity Sloops, and can add, rename, copy and delete (Library, below).
package io.github.rahimvirani.fruitysloops

import android.content.Context
import android.database.Cursor
import android.database.MatrixCursor
import android.os.CancellationSignal
import android.os.Handler
import android.os.Looper
import android.os.ParcelFileDescriptor
import android.provider.DocumentsContract
import android.provider.DocumentsContract.Document
import android.provider.DocumentsContract.Root
import android.provider.DocumentsProvider
import android.webkit.MimeTypeMap
import java.io.File
import java.io.FileNotFoundException
import java.io.FileOutputStream

fun typeOf(name: String): String = MimeTypeMap.getSingleton().getMimeTypeFromExtension(name.substringAfterLast('.', "").lowercase()) ?: "application/octet-stream"

class Files(private val context: Context) {
    val home = File(context.filesDir, "library").apply { mkdirs() }
    private val folders = setOf("Projects", "Sounds", "Samples", "Export")

    /* a path of the library, never outside it */
    fun place(path: String): File {
        val p = path.split("/")
        if (path != ".library.json" && !(p.size > 1 && p[0] in folders && p.none { it.isEmpty() || it == "." || it == ".." })) throw Failure("Not a file of the library: $path")
        return File(home, path)
    }
    fun list() = home.walkTopDown().filter { it.isFile && !it.name.endsWith(PART) }.map { it.relativeTo(home).path to it.length() }.toList()

    fun write(path: String, d: ByteArray, more: Boolean) {
        val to = place(path); folder(to)
        if (more) FileOutputStream(to, true).use { it.write(d) }     // (a long file, the pieces after its first)
        else {                                                      // (whole or not at all)
            val t = File(to.path + PART)
            try { FileOutputStream(t).use { it.write(d); it.fd.sync() }; if (!t.renameTo(to)) throw Failure("The phone could not write $path") } catch (e: Exception) { t.delete(); throw e }
        }
        tell(to)
    }
    fun remove(path: String) { val at = place(path); if (!at.deleteRecursively()) throw Failure("The phone could not delete $path"); tidy(at); tell(at) }
    fun move(a: String, b: String) {
        val from = place(a); val to = place(b)
        if (!from.exists()) throw Failure("No file $a")
        if (to.exists()) throw Failure("There is a file $b already")
        folder(to); if (!from.renameTo(to)) throw Failure("The phone could not move $a"); tidy(from); tell(from); tell(to)
    }
    private fun folder(f: File) { val d = f.parentFile!!; if (!d.isDirectory && !d.mkdirs()) throw Failure("The phone could not make a folder") }
    /* a project's folder goes with its last file, and an export's */
    private fun tidy(gone: File) { val d = gone.parentFile!!; if (d.parentFile?.name in setOf("Projects", "Export") && d.list()?.isEmpty() == true) { d.delete(); tell(d) } }
    /* the Files app, if it is open there */
    private fun tell(f: File) { var d: File? = f.parentFile; while (d != null && d.path.startsWith(home.path)) { context.contentResolver.notifyChange(DocumentsContract.buildChildDocumentsUri(Library.name(context), Library.id(home, d)), null); d = d.parentFile } }

    companion object { const val PART = ".part" }
}

class Library : DocumentsProvider() {
    private val home by lazy { Files(context!!).home }

    override fun onCreate() = true

    override fun queryRoots(projection: Array<String>?): Cursor = MatrixCursor(projection ?: ROOT).apply {
        newRow().add(Root.COLUMN_ROOT_ID, "library").add(Root.COLUMN_DOCUMENT_ID, TOP).add(Root.COLUMN_TITLE, context!!.getString(R.string.app)).add(Root.COLUMN_ICON, R.mipmap.icon)
            .add(Root.COLUMN_FLAGS, Root.FLAG_LOCAL_ONLY or Root.FLAG_SUPPORTS_CREATE or Root.FLAG_SUPPORTS_IS_CHILD).add(Root.COLUMN_AVAILABLE_BYTES, home.usableSpace)
    }
    override fun queryDocument(documentId: String, projection: Array<String>?): Cursor = MatrixCursor(projection ?: DOCUMENT).apply { row(this, at(documentId)) }
    override fun queryChildDocuments(parentDocumentId: String, projection: Array<String>?, sortOrder: String?): Cursor = MatrixCursor(projection ?: DOCUMENT).apply {
        at(parentDocumentId).listFiles()?.filter { !it.name.startsWith(".") && !it.name.endsWith(Files.PART) }?.forEach { row(this, it) }
        setNotificationUri(context!!.contentResolver, DocumentsContract.buildChildDocumentsUri(name(context!!), parentDocumentId))
    }
    override fun isChildDocument(parentDocumentId: String, documentId: String) = parentDocumentId == TOP || documentId.startsWith("$parentDocumentId/")
    override fun openDocument(documentId: String, mode: String, signal: CancellationSignal?): ParcelFileDescriptor {
        val f = at(documentId); val m = ParcelFileDescriptor.parseMode(mode)
        return if (mode == "r") ParcelFileDescriptor.open(f, m) else ParcelFileDescriptor.open(f, m, Handler(Looper.getMainLooper())) { told(f) }
    }
    override fun createDocument(parentDocumentId: String, mimeType: String, displayName: String): String {
        val f = free(at(parentDocumentId), clean(displayName))
        if (!(if (mimeType == Document.MIME_TYPE_DIR) f.mkdir() else f.createNewFile())) throw FileNotFoundException(displayName)
        told(f); return id(home, f)
    }
    override fun renameDocument(documentId: String, displayName: String): String {
        val f = at(documentId); val n = clean(displayName); if (n == f.name) return documentId
        val to = File(f.parentFile, n); if (to.exists() || !f.renameTo(to)) throw FileNotFoundException(displayName)
        told(to); return id(home, to)
    }
    override fun deleteDocument(documentId: String) { val f = at(documentId); if (f == home || !f.deleteRecursively()) throw FileNotFoundException(documentId); told(f) }
    override fun removeDocument(documentId: String, parentDocumentId: String) = deleteDocument(documentId)
    override fun moveDocument(sourceDocumentId: String, sourceParentDocumentId: String, targetParentDocumentId: String): String {
        val f = at(sourceDocumentId); val to = free(at(targetParentDocumentId), f.name); if (f == home || !f.renameTo(to)) throw FileNotFoundException(sourceDocumentId)
        told(f); told(to); return id(home, to)
    }

    private fun row(c: MatrixCursor, f: File) {
        var can = if (f == home) 0 else Document.FLAG_SUPPORTS_DELETE or Document.FLAG_SUPPORTS_REMOVE or Document.FLAG_SUPPORTS_RENAME or Document.FLAG_SUPPORTS_MOVE
        can = can or if (f.isDirectory) Document.FLAG_DIR_SUPPORTS_CREATE else Document.FLAG_SUPPORTS_WRITE
        c.newRow().add(Document.COLUMN_DOCUMENT_ID, id(home, f)).add(Document.COLUMN_DISPLAY_NAME, if (f == home) context!!.getString(R.string.app) else f.name).add(Document.COLUMN_FLAGS, can)
            .add(Document.COLUMN_MIME_TYPE, if (f.isDirectory) Document.MIME_TYPE_DIR else typeOf(f.name)).add(Document.COLUMN_SIZE, f.length()).add(Document.COLUMN_LAST_MODIFIED, f.lastModified())
    }
    /* never outside the library */
    private fun at(id: String): File {
        val f = if (id == TOP) home else File(home, id.removePrefix("$TOP/"))
        if (id != TOP && (!id.startsWith("$TOP/") || !f.canonicalPath.startsWith(home.canonicalPath + "/")) || !f.exists()) throw FileNotFoundException(id)
        return f
    }
    private fun clean(n: String) = n.replace('/', ' ').trimStart('.').ifBlank { throw FileNotFoundException(n) }
    private fun free(d: File, n: String): File { var f = File(d, n); var k = 2; while (f.exists()) f = File(d, n.substringBeforeLast('.') + " ${k++}" + if ('.' in n) "." + n.substringAfterLast('.') else ""); return f }
    private fun told(f: File) = context!!.contentResolver.notifyChange(DocumentsContract.buildChildDocumentsUri(name(context!!), id(home, f.parentFile!!)), null)

    companion object {
        private const val TOP = "library"
        private val ROOT = arrayOf(Root.COLUMN_ROOT_ID, Root.COLUMN_DOCUMENT_ID, Root.COLUMN_TITLE, Root.COLUMN_ICON, Root.COLUMN_FLAGS, Root.COLUMN_AVAILABLE_BYTES)
        private val DOCUMENT = arrayOf(Document.COLUMN_DOCUMENT_ID, Document.COLUMN_DISPLAY_NAME, Document.COLUMN_MIME_TYPE, Document.COLUMN_FLAGS, Document.COLUMN_SIZE, Document.COLUMN_LAST_MODIFIED)
        fun name(c: Context) = c.packageName + ".library"
        fun id(home: File, f: File) = if (f == home) TOP else TOP + "/" + f.relativeTo(home).path
    }
}
