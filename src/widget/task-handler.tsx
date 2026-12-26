import { ToastAndroid } from 'react-native';
import type { WidgetTaskHandlerProps } from 'react-native-android-widget';

import { syncBankNotifications } from '@/lib/bankNotifications';
import { lastPurchaseCents } from '@/lib/budget';
import { formatMoney } from '@/lib/money';
import { dataOf, isBalanceShown, loadedStore, readSavedData, toggleBalanceShown } from '@/lib/store';
import { QuickExpenseWidget, TOGGLE_BALANCE, WIDGET_NAME } from './QuickExpenseWidget';
import { ADD_FARE, TRANSPORT_CARD, TRANSPORT_WIDGET, TransportWidget } from './TransportWidget';
import { updateWidget } from './update';

/**
 * Android calls this when the widget is added, resized, tapped or needs an update (every 30 minutes,
 * so the month changes by itself). It runs even with the app closed, so it reads the saved data.
 * Taps on the cards open the app by link (OPEN_URI); a tap on the balance comes here (TOGGLE_BALANCE),
 * and so does a tap on the 1 x 1 "Passagem" widget (ADD_FARE).
 */
export async function widgetTaskHandler(props: WidgetTaskHandlerProps) {
  // Every widget update (about every 30 minutes) also adds the purchases from the bank notifications.
  if (props.widgetAction !== 'WIDGET_DELETED') await syncBankNotifications().catch(() => 0);
  if (props.widgetInfo.widgetName === TRANSPORT_WIDGET) {
    if (props.widgetAction === 'WIDGET_DELETED') return;
    if (props.widgetAction === 'WIDGET_CLICK' && props.clickAction === ADD_FARE) return addFare(props);
    props.renderWidget(<TransportWidget data={await readSavedData()} />);
    return;
  }
  if (props.widgetInfo.widgetName !== WIDGET_NAME) return;
  switch (props.widgetAction) {
    case 'WIDGET_CLICK': {
      const shown = props.clickAction === TOGGLE_BALANCE ? await toggleBalanceShown() : await isBalanceShown();
      props.renderWidget(<QuickExpenseWidget data={await readSavedData()} shown={shown} />);
      break;
    }
    case 'WIDGET_ADDED':
    case 'WIDGET_UPDATE':
    case 'WIDGET_RESIZED':
      props.renderWidget(<QuickExpenseWidget data={await readSavedData()} shown={await isBalanceShown()} />);
      break;
    default:
      break;
  }
}

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * A tap on "Passagem": adds a bus fare with the value of your last one (Transporte, Itaú, credit),
 * without opening the app. The widget shows a check for a moment and a small message pops up.
 * You can change or delete it later in "Todos os gastos".
 */
async function addFare(props: WidgetTaskHandlerProps) {
  const store = await loadedStore();
  const cents = lastPurchaseCents(store, 'transport');
  const hasCard = store.cards.some((card) => card.id === TRANSPORT_CARD);
  if (!cents || !hasCard) {
    props.renderWidget(<TransportWidget data={dataOf(store)} missing />);
    await wait(3000);
    props.renderWidget(<TransportWidget data={dataOf(store)} />);
    return;
  }
  store.addPurchase(TRANSPORT_CARD, 'credit', cents, 'Transporte', 'transport');
  const data = dataOf(await loadedStore());
  updateWidget(data); // the big widget's balance changes too
  try {
    ToastAndroid.show(`Passagem de ${formatMoney(cents)} adicionada`, ToastAndroid.SHORT);
  } catch {
    // Some phones don't show messages from widgets: the check on the widget is enough.
  }
  props.renderWidget(<TransportWidget data={data} added={cents} />);
  await wait(2500);
  props.renderWidget(<TransportWidget data={data} />);
}
