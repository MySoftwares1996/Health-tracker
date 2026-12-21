package expo.modules.folderbackup

import android.content.Context
import android.net.Uri
import android.provider.DocumentsContract
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import java.io.IOException

/**
 * Writes a backup file into a folder the person picked with Android's folder picker (a "tree" address), through the
 * phone's own DocumentsContract. This works with providers such as Google Drive whose folders the generic file library refuses.
 * writeFile(treeUri, name, mime, text) -> the new file's address; deleteFile(uri) -> true when removed.
 */
class FolderBackupModule : Module() {
  private fun ctx(): Context = appContext.reactContext ?: throw IOException("The app is not ready.")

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

    AsyncFunction("deleteFile") { uri: String ->
      try { DocumentsContract.deleteDocument(ctx().contentResolver, Uri.parse(uri)) } catch (_: Exception) { false }
    }
  }
}
