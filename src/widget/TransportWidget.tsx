import { FlexWidget, SvgWidget, TextWidget } from 'react-native-android-widget';

import { formatMoney } from '@/lib/money';
import type { FinanceData } from '@/lib/types';
import { cardColor, colors } from '@/theme';

/**
 * The 1 x 1 widget "Passagem": one tap adds a bus fare right away, in the background
 * (Transporte, Itaú, credit, the value of your last fare). See task-handler.tsx.
 * For a moment it shows a check and the value, so you know it was added.
 */
export const TRANSPORT_WIDGET = 'Transport';
export const TRANSPORT_CARD = 'itau';
export const ADD_FARE = 'ADD_FARE';

type Hex = `#${string}`;

/** About the size and roundness of the app icons on the home screen. */
const ICON_SIZE = 58;
const ICON_RADIUS = 22;

const bus = (color: string) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="${color}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="4" y="3" width="16" height="15" rx="3"/><line x1="4" y1="11" x2="20" y2="11"/><line x1="7" y1="21" x2="7" y2="18"/><line x1="17" y1="21" x2="17" y2="18"/></svg>`;

const check = (color: string) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="${color}" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"/></svg>`;

/** added: the fare just added (shows the check); missing: there is no previous fare to copy. */
export function TransportWidget({ data, added, missing }: { data: FinanceData; added?: number; missing?: boolean }) {
  const card = data.cards.find((item) => item.id === TRANSPORT_CARD);
  const color = card ? cardColor(card.color) : { background: colors.grape, icon: colors.ice };
  // Looks like an app icon: no background around it, just the colored square in the middle of the space,
  // about the size of the other app icons (ICON_SIZE). The value shows inside it for a moment after a tap.
  const done = added !== undefined;
  return (
    <FlexWidget
      clickAction={ADD_FARE}
      accessibilityLabel="Adicionar uma passagem no Itaú, crédito"
      style={{ height: 'match_parent', width: 'match_parent', alignItems: 'center', justifyContent: 'center' }}
    >
      <FlexWidget
        clickAction={ADD_FARE}
        style={{
          width: ICON_SIZE, height: ICON_SIZE, borderRadius: ICON_RADIUS, alignItems: 'center', justifyContent: 'center', flexGap: 1,
          backgroundColor: (done ? colors.ice : color.background) as Hex,
        }}
      >
        <SvgWidget svg={done ? check(colors.dark) : bus(color.icon)} style={{ width: done ? 22 : 30, height: done ? 22 : 30 }} />
        {done ? (
          <TextWidget text={formatMoney(added)} style={{ fontSize: 9, fontFamily: 'DMSans-SemiBold', color: colors.dark as Hex }} />
        ) : null}
        {missing ? (
          <TextWidget text="Lance 1 no app" style={{ fontSize: 8, fontFamily: 'DMSans-Regular', color: colors.text as Hex }} />
        ) : null}
      </FlexWidget>
    </FlexWidget>
  );
}
