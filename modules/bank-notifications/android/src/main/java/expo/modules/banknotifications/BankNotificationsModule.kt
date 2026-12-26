package expo.modules.banknotifications

import android.content.Intent
import android.provider.Settings
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

/** What the app (JavaScript) can ask: see src/lib/bankNotifications.ts. */
class BankNotificationsModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("BankNotifications")

    /** Whether "Acesso às notificações" is turned on for Finance. */
    Function("hasAccess") {
      val context = appContext.reactContext ?: return@Function false
      val enabled = Settings.Secure.getString(context.contentResolver, "enabled_notification_listeners") ?: ""
      enabled.contains(context.packageName)
    }

    /** Opens the Android screen where you turn on "Acesso às notificações". */
    Function("openSettings") {
      val context = appContext.reactContext ?: return@Function false
      val intent = Intent(Settings.ACTION_NOTIFICATION_LISTENER_SETTINGS).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
      context.startActivity(intent)
      true
    }

    /** The bank notifications saved since last time, as a JSON list. The list is emptied. */
    Function("takePending") {
      val context = appContext.reactContext ?: return@Function "[]"
      BankNotificationStore.take(context)
    }
  }
}
