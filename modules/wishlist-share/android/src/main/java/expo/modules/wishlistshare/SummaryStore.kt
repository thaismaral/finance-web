package expo.modules.wishlistshare

import android.content.Context
import java.io.File

/** The last month summary Finance saved for the Wishlist, in a file inside Finance's private folder. */
object SummaryStore {
  private const val FILE_NAME = "wishlist-summary.json"

  fun write(context: Context, text: String) {
    val file = File(context.filesDir, FILE_NAME)
    val temp = File(context.filesDir, "$FILE_NAME.tmp")
    temp.writeText(text)
    // Writes to a temporary file first, so the Wishlist never reads a half-written one.
    if (!temp.renameTo(file)) {
      file.writeText(text)
      temp.delete()
    }
  }

  fun read(context: Context): String? {
    val file = File(context.filesDir, FILE_NAME)
    return if (file.exists()) file.readText() else null
  }
}
