package expo.modules.wishlistshare

import android.content.ContentProvider
import android.content.ContentValues
import android.database.Cursor
import android.database.MatrixCursor
import android.net.Uri

/**
 * Hands the month summary to the Wishlist app: one row with one column, "json".
 * Android only lets in apps that have the READ_SUMMARY permission (see AndroidManifest.xml).
 */
class FinanceSummaryProvider : ContentProvider() {
  override fun onCreate(): Boolean = true

  override fun query(
    uri: Uri,
    projection: Array<out String>?,
    selection: String?,
    selectionArgs: Array<out String>?,
    sortOrder: String?,
  ): Cursor {
    val cursor = MatrixCursor(arrayOf("json"))
    val text = context?.let { SummaryStore.read(it) }
    if (text != null) cursor.addRow(arrayOf<Any>(text))
    return cursor
  }

  override fun getType(uri: Uri): String = "vnd.android.cursor.item/vnd.com.dayane.finance.summary"

  override fun insert(uri: Uri, values: ContentValues?): Uri? = null

  override fun delete(uri: Uri, selection: String?, selectionArgs: Array<out String>?): Int = 0

  override fun update(uri: Uri, values: ContentValues?, selection: String?, selectionArgs: Array<out String>?): Int = 0
}
