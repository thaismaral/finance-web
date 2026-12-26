package expo.modules.wishlistshare

import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

/** What the app (JavaScript) can ask: see src/lib/wishlistShare.ts. */
class WishlistShareModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("WishlistShare")

    /** Saves the month summary (JSON text) that the Wishlist reads. */
    Function("publish") { json: String ->
      val context = appContext.reactContext ?: return@Function false
      SummaryStore.write(context, json)
      true
    }
  }
}
