package expo.modules.backupfile

import android.app.Activity
import android.content.Intent
import android.net.Uri
import android.util.Base64
import expo.modules.kotlin.Promise
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import java.io.File

/**
 * The backup file: chosen once with Android's own file screen (where Google Drive shows up),
 * so the app never sees your Google password or your other files. Then the app rewrites that same file.
 * What the app (JavaScript) can ask: see src/lib/backup.ts.
 */
class BackupFileModule : Module() {
  private var pending: Promise? = null

  override fun definition() = ModuleDefinition {
    Name("BackupFile")

    /** Asks where to create the backup file. Resolves with its address, or null if you gave up. */
    AsyncFunction("pickNew") { fileName: String, mimeType: String, promise: Promise ->
      val intent = Intent(Intent.ACTION_CREATE_DOCUMENT)
        .setType(mimeType)
        .putExtra(Intent.EXTRA_TITLE, fileName)
      start(intent, promise)
    }

    /** Asks for a backup file that already exists. Resolves with its address, or null if you gave up. */
    AsyncFunction("pickExisting") { promise: Promise ->
      val intent = Intent(Intent.ACTION_OPEN_DOCUMENT)
        .setType("*/*")
        .putExtra(Intent.EXTRA_MIME_TYPES, arrayOf("application/json", "text/plain", "application/octet-stream"))
      start(intent, promise)
    }

    OnActivityResult { _, payload ->
      if (payload.requestCode != REQUEST_CODE) return@OnActivityResult
      val promise = pending ?: return@OnActivityResult
      pending = null
      val uri = if (payload.resultCode == Activity.RESULT_OK) payload.data?.data else null
      if (uri != null) {
        // Keeps the right to use this file after the phone restarts.
        try {
          appContext.reactContext?.contentResolver?.takePersistableUriPermission(uri, READ_AND_WRITE)
        } catch (error: Exception) {
          // Some places don't give a lasting right: the app asks again next time.
        }
      }
      promise.resolve(uri?.toString())
    }

    /** Writes the text into the file, replacing what was there ("wt" = write and cut). */
    AsyncFunction("write") { address: String, text: String ->
      val resolver = appContext.reactContext?.contentResolver ?: throw IllegalStateException("No app context")
      val stream = resolver.openOutputStream(Uri.parse(address), "wt") ?: throw IllegalStateException("The backup file didn't open")
      stream.use { output ->
        output.write(text.toByteArray(Charsets.UTF_8))
        output.flush()
      }
      true
    }

    /** Reads the whole file as text. */
    AsyncFunction("read") { address: String ->
      val resolver = appContext.reactContext?.contentResolver ?: throw IllegalStateException("No app context")
      val stream = resolver.openInputStream(Uri.parse(address)) ?: throw IllegalStateException("The backup file didn't open")
      stream.use { input -> String(input.readBytes(), Charsets.UTF_8) }
    }

    /** A picture inside the app (file://...) as base64, to go inside the backup. Null if it is gone. */
    AsyncFunction("readLocal") { address: String ->
      val path: String? = Uri.parse(address).path
      val file: File? = if (path == null) null else File(path)
      val text: String? = if (file != null && file.exists()) Base64.encodeToString(file.readBytes(), Base64.NO_WRAP) else null
      text
    }

    /** Puts a picture from a backup back inside the app. Returns its new file:// address. */
    AsyncFunction("writeLocal") { name: String, base64: String ->
      val context = appContext.reactContext ?: throw IllegalStateException("No app context")
      val folder = File(context.filesDir, "shared").apply { mkdirs() }
      val file = File(folder, File(name).name)
      file.writeBytes(Base64.decode(base64, Base64.NO_WRAP))
      Uri.fromFile(file).toString()
    }
  }

  private fun start(intent: Intent, promise: Promise) {
    if (pending != null) {
      promise.resolve(null)
      return
    }
    intent.addCategory(Intent.CATEGORY_OPENABLE)
    intent.addFlags(READ_AND_WRITE or Intent.FLAG_GRANT_PERSISTABLE_URI_PERMISSION)
    pending = promise
    try {
      appContext.throwingActivity.startActivityForResult(intent, REQUEST_CODE)
    } catch (error: Exception) {
      pending = null
      promise.resolve(null)
    }
  }

  companion object {
    private const val REQUEST_CODE = 4107
    private const val READ_AND_WRITE = Intent.FLAG_GRANT_READ_URI_PERMISSION or Intent.FLAG_GRANT_WRITE_URI_PERMISSION
  }
}
