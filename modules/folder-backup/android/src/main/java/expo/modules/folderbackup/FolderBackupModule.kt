package expo.modules.folderbackup

import android.content.Context
import android.net.Uri
import android.provider.DocumentsContract
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import android.util.Base64
import java.io.BufferedOutputStream
import java.io.File
import java.io.IOException
import java.io.OutputStream
import java.security.SecureRandom
import java.util.concurrent.ConcurrentHashMap
import javax.crypto.Cipher
import javax.crypto.SecretKeyFactory
import javax.crypto.spec.GCMParameterSpec
import javax.crypto.spec.PBEKeySpec
import javax.crypto.spec.SecretKeySpec

/**
 * Writes a backup file into a folder the person picked with Android's folder picker (a "tree" address), through the
 * phone's own DocumentsContract. This works with providers such as Google Drive whose folders the generic file library refuses.
 * writeFile(treeUri, name, mime, text) -> the new file's address; deleteFile(uri) -> true when removed.
 */
class FolderBackupModule : Module() {
  /** A file being written piece by piece, so a big backup never has to exist as one string. */
  private class Writer(val out: OutputStream, val uri: String, val delete: () -> Unit)
  private val writers = ConcurrentHashMap<String, Writer>()
  private val random = SecureRandom()

  private fun ctx(): Context = appContext.reactContext ?: throw IOException("The app is not ready.")

  /** Reads one JSON value of any kind into org.json types. */
  private fun readAny(r: android.util.JsonReader): Any? = when (r.peek()) {
    android.util.JsonToken.BEGIN_OBJECT -> {
      val o = org.json.JSONObject(); r.beginObject()
      while (r.hasNext()) { val k = r.nextName(); o.put(k, readAny(r)) }
      r.endObject(); o
    }
    android.util.JsonToken.BEGIN_ARRAY -> {
      val a = org.json.JSONArray(); r.beginArray()
      while (r.hasNext()) a.put(readAny(r))
      r.endArray(); a
    }
    android.util.JsonToken.STRING -> r.nextString()
    android.util.JsonToken.NUMBER -> { val t = r.nextString(); t.toLongOrNull() ?: t.toDouble() }
    android.util.JsonToken.BOOLEAN -> r.nextBoolean()
    else -> { r.skipValue(); org.json.JSONObject.NULL }
  }

  override fun definition() = ModuleDefinition {
    Name("FolderBackup")

    AsyncFunction("writeFile") { treeUri: String, name: String, mime: String, text: String ->
      val cr = ctx().contentResolver
      val tree = Uri.parse(treeUri)
      val parent = DocumentsContract.buildDocumentUriUsingTree(tree, DocumentsContract.getTreeDocumentId(tree))
      val doc = DocumentsContract.createDocument(cr, parent, mime, name) ?: throw IOException("The folder would not create a file.")
      try {
        val out = cr.openOutputStream(doc, "wt") ?: throw IOException("The folder would not open the file for writing.")
        out.use { it.write(text.toByteArray(Charsets.UTF_8)) }
      } catch (e: Exception) {
        try { DocumentsContract.deleteDocument(cr, doc) } catch (_: Exception) { }
        throw e
      }
      doc.toString()
    }

    // beginWrite(target, name, mime): target is a picked folder ("content://...") or a local folder path; returns a handle.
    AsyncFunction("beginWrite") { target: String, name: String, mime: String ->
      val writer: Writer
      if (target.startsWith("content://")) {
        val cr = ctx().contentResolver
        val tree = Uri.parse(target)
        val parent = DocumentsContract.buildDocumentUriUsingTree(tree, DocumentsContract.getTreeDocumentId(tree))
        val doc = DocumentsContract.createDocument(cr, parent, mime, name) ?: throw IOException("The folder would not create a file.")
        val out = try { cr.openOutputStream(doc, "wt") } catch (e: Exception) { null }
        if (out == null) { try { DocumentsContract.deleteDocument(cr, doc) } catch (_: Exception) { }; throw IOException("The folder would not open the file for writing.") }
        writer = Writer(BufferedOutputStream(out, 65536), doc.toString()) { try { DocumentsContract.deleteDocument(cr, doc) } catch (_: Exception) { } }
      } else {
        val dir = File(target.removePrefix("file://"))
        dir.mkdirs()
        val f = File(dir, name)
        writer = Writer(BufferedOutputStream(f.outputStream(), 65536), "file://" + f.absolutePath) { f.delete() }
      }
      val h = java.util.UUID.randomUUID().toString()
      writers[h] = writer
      h
    }
    AsyncFunction("appendWrite") { h: String, text: String ->
      val w = writers[h] ?: throw IOException("The backup file is not open.")
      try { w.out.write(text.toByteArray(Charsets.UTF_8)) } catch (e: Exception) { writers.remove(h); try { w.out.close() } catch (_: Exception) { }; w.delete(); throw e }
      true
    }
    AsyncFunction("endWrite") { h: String ->
      val w = writers.remove(h) ?: throw IOException("The backup file is not open.")
      try { w.out.flush(); w.out.close() } catch (e: Exception) { w.delete(); throw e }
      w.uri
    }
    AsyncFunction("abortWrite") { h: String ->
      val w = writers.remove(h)
      if (w != null) { try { w.out.close() } catch (_: Exception) { }; w.delete() }
      true
    }

    // Reads the text of a file (used to restore the newest backup from the folder).
    AsyncFunction("readFile") { uri: String ->
      val cr = ctx().contentResolver
      val ins = if (uri.startsWith("/")) File(uri).inputStream() else cr.openInputStream(Uri.parse(uri))
      (ins ?: throw IOException("The file would not open.")).use { String(it.readBytes(), Charsets.UTF_8) }
    }
    // Splits a backup file without holding it whole: everything except the photo / PDF pieces comes back as "head" (small),
    // and each piece's text is written to its own file in outDir. Returns { head: {...}, pieces: [{ id, n, of, file }] } as JSON.
    AsyncFunction("explode") { uri: String, outDir: String ->
      val dir = File(outDir.removePrefix("file://"))
      dir.mkdirs()
      val head = org.json.JSONObject()
      val pieces = org.json.JSONArray()
      (ctx().contentResolver.openInputStream(Uri.parse(uri)) ?: throw IOException("The file would not open.")).use { ins ->
        val r = android.util.JsonReader(java.io.InputStreamReader(ins, Charsets.UTF_8))
        r.beginObject()
        while (r.hasNext()) {
          val name = r.nextName()
          if (name == "pieces" && r.peek() == android.util.JsonToken.BEGIN_ARRAY) {
            r.beginArray()
            while (r.hasNext()) {
              r.beginObject()
              var id = ""; var n = 0; var of = 1; var file: String? = null
              while (r.hasNext()) {
                when (r.nextName()) {
                  "id" -> id = r.nextString()
                  "n" -> n = r.nextInt()
                  "of" -> of = r.nextInt()
                  "data" -> { val f = File(dir, "p" + pieces.length() + ".txt"); f.bufferedWriter(Charsets.UTF_8).use { w -> w.write(r.nextString()) }; file = f.absolutePath }
                  else -> r.skipValue()
                }
              }
              r.endObject()
              if (file != null) pieces.put(org.json.JSONObject().put("id", id).put("n", n).put("of", of).put("file", file))
            }
            r.endArray()
          } else head.put(name, readAny(r))
        }
        r.endObject()
      }
      org.json.JSONObject().put("head", head).put("pieces", pieces).toString()
    }

    // The files in the folder, newest first: [{ uri, name, at }] as JSON.
    AsyncFunction("listFolder") { treeUri: String ->
      val cr = ctx().contentResolver
      val tree = Uri.parse(treeUri)
      val children = DocumentsContract.buildChildDocumentsUriUsingTree(tree, DocumentsContract.getTreeDocumentId(tree))
      val out = org.json.JSONArray()
      cr.query(children, arrayOf(DocumentsContract.Document.COLUMN_DOCUMENT_ID, DocumentsContract.Document.COLUMN_DISPLAY_NAME, DocumentsContract.Document.COLUMN_LAST_MODIFIED), null, null, null)?.use { c ->
        while (c.moveToNext()) {
          val name = c.getString(1) ?: continue
          if (!name.startsWith("health-backup-")) continue
          out.put(org.json.JSONObject().put("uri", DocumentsContract.buildDocumentUriUsingTree(tree, c.getString(0)).toString()).put("name", name).put("at", c.getLong(2)))
        }
      }
      out.toString()
    }

    // ---- passwords: AES-256-GCM with a key made from the password (PBKDF2-SHA256). Each chunk is "nonce.cipher", both base64. ----
    AsyncFunction("makeSalt") { Base64.encodeToString(ByteArray(16).also { random.nextBytes(it) }, Base64.NO_WRAP) }
    AsyncFunction("deriveKey") { password: String, salt: String, iterations: Int ->
      val spec = PBEKeySpec(password.toCharArray(), Base64.decode(salt, Base64.NO_WRAP), iterations.coerceIn(1000, 1000000), 256)
      Base64.encodeToString(SecretKeyFactory.getInstance("PBKDF2WithHmacSHA256").generateSecret(spec).encoded, Base64.NO_WRAP)
    }
    AsyncFunction("encryptText") { key: String, text: String ->
      val nonce = ByteArray(12).also { random.nextBytes(it) }
      val c = Cipher.getInstance("AES/GCM/NoPadding")
      c.init(Cipher.ENCRYPT_MODE, SecretKeySpec(Base64.decode(key, Base64.NO_WRAP), "AES"), GCMParameterSpec(128, nonce))
      Base64.encodeToString(nonce, Base64.NO_WRAP) + "." + Base64.encodeToString(c.doFinal(text.toByteArray(Charsets.UTF_8)), Base64.NO_WRAP)
    }
    AsyncFunction("decryptText") { key: String, packed: String ->
      val parts = packed.split(".")
      if (parts.size != 2) throw IOException("This part of the backup is damaged.")
      val c = Cipher.getInstance("AES/GCM/NoPadding")
      c.init(Cipher.DECRYPT_MODE, SecretKeySpec(Base64.decode(key, Base64.NO_WRAP), "AES"), GCMParameterSpec(128, Base64.decode(parts[0], Base64.NO_WRAP)))
      try { String(c.doFinal(Base64.decode(parts[1], Base64.NO_WRAP)), Charsets.UTF_8) } catch (e: Exception) { throw IOException("WRONG_PASSWORD") }
    }

    AsyncFunction("deleteFile") { uri: String ->
      try { DocumentsContract.deleteDocument(ctx().contentResolver, Uri.parse(uri)) } catch (_: Exception) { false }
    }
  }
}
