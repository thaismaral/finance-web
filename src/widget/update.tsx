import { Platform } from 'react-native';
import { requestWidgetUpdate } from 'react-native-android-widget';

import { isBalanceShown } from '@/lib/store';
import type { FinanceData } from '@/lib/types';
import { QuickExpenseWidget, WIDGET_NAME } from './QuickExpenseWidget';

let timer: ReturnType<typeof setTimeout> | undefined;

/** Redraws the widget with the new data (waits a moment, so many quick changes redraw once). */
export function updateWidget(data: FinanceData) {
  if (Platform.OS !== 'android') return;
  if (timer) clearTimeout(timer);
  timer = setTimeout(async () => {
    const shown = await isBalanceShown();
    requestWidgetUpdate({
      widgetName: WIDGET_NAME,
      renderWidget: () => <QuickExpenseWidget data={data} shown={shown} />,
    }).catch(() => {
      // No widget on the home screen, or the phone refused: nothing to do.
    });
  }, 400);
}
