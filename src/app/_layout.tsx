import { useEffect } from 'react';
import { AppState } from 'react-native';
import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import * as SystemUI from 'expo-system-ui';

import { backupIfNeeded, markChanged } from '@/lib/backup';
import { syncBankNotifications } from '@/lib/bankNotifications';
import { dataOf, setOnChange, useFinance } from '@/lib/store';
import { publishForWishlist } from '@/lib/wishlistShare';
import { colors } from '@/theme';
import { updateWidget } from '@/widget/update';

// When the app opens straight on a screen (like the widget's "Gasto rápido"),
// the main tabs stay underneath, so closing it goes back to them.
export const unstable_settings = { initialRouteName: '(tabs)' };

// Keeps the splash screen until the saved data is loaded.
SplashScreen.preventAutoHideAsync().catch(() => {});
SystemUI.setBackgroundColorAsync(colors.background).catch(() => {});
// Every change in the data redraws the widget on the home screen
// and saves the month summary that the Wishlist app reads. It also marks the backup as out of date.
setOnChange((data) => {
  updateWidget(data);
  publishForWishlist(data);
  markChanged();
});

export default function RootLayout() {
  const loaded = useFinance((state) => state.loaded);

  useEffect(() => {
    if (!loaded) return;
    SplashScreen.hideAsync().catch(() => {});
    updateWidget(dataOf(useFinance.getState()));
    publishForWishlist(dataOf(useFinance.getState()));
    // Purchases from the bank notifications: when the app opens and every time it comes back to the front.
    syncBankNotifications().catch(() => {});
    // Backup in Google Drive, when something changed: when the app opens and when you leave it.
    backupIfNeeded();
    const watch = AppState.addEventListener('change', (state) => {
      if (state === 'active') {
        syncBankNotifications().catch(() => {});
        backupIfNeeded();
      } else if (state === 'background') {
        backupIfNeeded();
      }
    });
    return () => watch.remove();
  }, [loaded]);

  if (!loaded) return null;

  return (
    <>
      <StatusBar style="dark" />
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.background }, animation: 'slide_from_right' }}>
        <Stack.Screen name="(tabs)" />
        {/* Opens over whatever is on screen, like a panel (from the widget too). */}
        <Stack.Screen name="rapido"
          options={{ presentation: 'transparentModal', animation: 'fade', contentStyle: { backgroundColor: 'transparent' } }} />
      </Stack>
    </>
  );
}
