package expo.modules.banknotifications

import android.app.Notification
import android.content.Context
import android.service.notification.NotificationListenerService
import android.service.notification.StatusBarNotification
import org.json.JSONArray
import org.json.JSONObject

/**
 * Android calls this for every notification once you allow "Acesso às notificações" for Finance.
 * It keeps only notifications from the bank apps that mention a value (R$), and saves them in the phone
 * until the app reads them (BankNotificationsModule.takePending). Nothing leaves the phone.
 */
class BankNotificationService : NotificationListenerService() {
  override fun onNotificationPosted(sbn: StatusBarNotification?) {
    val notification = sbn ?: return
    val app = notification.packageName ?: return
    if (BANK_APPS.none { app.contains(it) }) return
    val extras = notification.notification?.extras ?: return
    val title = extras.getCharSequence(Notification.EXTRA_TITLE)?.toString() ?: ""
    val text = extras.getCharSequence(Notification.EXTRA_TEXT)?.toString() ?: ""
    val bigText = extras.getCharSequence(Notification.EXTRA_BIG_TEXT)?.toString() ?: ""
    if (!"$title $text $bigText".contains("R$")) return
    val item = JSONObject()
      .put("app", app)
      .put("title", title)
      .put("text", text)
      .put("bigText", bigText)
      .put("time", notification.postTime)
      .put("key", notification.key ?: "")
    BankNotificationStore.add(applicationContext, item)
  }

  companion object {
    /** Parts of the package names of the bank apps (Itaú, Nubank, Mercado Pago). */
    val BANK_APPS = listOf("itau", "nu.production", "nubank", "mercadopago")
  }
}

/** The bank notifications waiting for the app, saved in the phone's private storage. */
object BankNotificationStore {
  private const val PREFS = "finance_bank_notifications"
  private const val KEY = "pending"
  private const val MAX = 200

  @Synchronized
  fun add(context: Context, item: JSONObject) {
    val prefs = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
    val list = JSONArray(prefs.getString(KEY, "[]") ?: "[]")
    list.put(item)
    while (list.length() > MAX) list.remove(0)
    prefs.edit().putString(KEY, list.toString()).apply()
  }

  /** Gives all waiting notifications (as JSON) and empties the list. */
  @Synchronized
  fun take(context: Context): String {
    val prefs = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
    val pending = prefs.getString(KEY, "[]") ?: "[]"
    prefs.edit().putString(KEY, "[]").apply()
    return pending
  }
}
