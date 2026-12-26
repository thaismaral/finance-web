import { FlexWidget, SvgWidget, TextWidget } from 'react-native-android-widget';

import { cardIconSvg } from '@/components/cardIcons';
import { SPARKLE_PATH } from '@/components/Icon';
import { monthSummary } from '@/lib/budget';
import { formatMoney } from '@/lib/money';
import { currentMonth, tinyLabel } from '@/lib/month';
import type { Card, FinanceData } from '@/lib/types';
import { cardColor, colors } from '@/theme';

/**
 * The home screen widget (4 x 1), layout D of the design:
 * the little star and the month's balance on the left, then one button per card (just its drawing, bigger).
 * - The balance square normally shows only the current month ("dez"), on the same background as the cards.
 * - Tapping it turns it purple and shows only the value, with no + or −:
 *   blue text means money left, rose text means money missing. Tapping again goes back to the month
 *   (TOGGLE_BALANCE, in task-handler.tsx).
 * - Tapping a card opens "Gasto rápido" for that card (link finance://rapido?card=ID).
 * The widget is drawn with the library's own pieces (FlexWidget, TextWidget...), not the app's components.
 */
export const WIDGET_NAME = 'QuickExpense';
export const TOGGLE_BALANCE = 'TOGGLE_BALANCE';
const MAX_CARDS = 3;
/**
 * Sizes: the widget is only about 330 dp wide on the phone, so every box gets an equal share of the width
 * (width 0 + flex = Android "weight"). All four boxes are the same size, with the month or the value.
 */
const BALANCE_FLEX = 1;
const CARD_FLEX = 1;
/** Space on each side of the little star, so it sits in the middle of its space. */
const STAR_SPACE = 8;
const GAP = 6;

const sparkle = (color: string) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><path d="${SPARKLE_PATH}" fill="${color}"/></svg>`;

type Hex = `#${string}`;

function CardButton({ card }: { card: Card }) {
  const color = cardColor(card.color);
  const svg = cardIconSvg(card.icon, color.icon);
  return (
    <FlexWidget
      clickAction="OPEN_URI"
      clickActionData={{ uri: `finance://rapido?card=${encodeURIComponent(card.id)}` }}
      accessibilityLabel={`Lançar compra no ${card.name}`}
      style={{
        width: 0, flex: CARD_FLEX, height: 'match_parent', backgroundColor: colors.surface as Hex, borderRadius: 20,
        alignItems: 'center', justifyContent: 'center',
      }}
    >
      <FlexWidget style={{ width: 36, height: 36, borderRadius: 14, backgroundColor: color.background as Hex, alignItems: 'center', justifyContent: 'center' }}>
        {svg ? (
          <SvgWidget svg={svg} style={{ width: 21, height: 21 }} />
        ) : (
          <TextWidget text={card.short} style={{ fontSize: 13, fontFamily: 'DMSans-Bold', color: color.text as Hex }} />
        )}
      </FlexWidget>
    </FlexWidget>
  );
}

export function QuickExpenseWidget({ data, shown = false }: { data: FinanceData; shown?: boolean }) {
  const month = currentMonth();
  const balance = monthSummary(data, month, data.worstCase).balance;
  const cards = data.cards.filter((card) => !card.hideInWidget).slice(0, MAX_CARDS);

  return (
    <FlexWidget
      clickAction="OPEN_APP"
      accessibilityLabel="Finance"
      style={{
        height: 'match_parent', width: 'match_parent', backgroundColor: colors.background as Hex,
        borderRadius: 28, paddingLeft: GAP, paddingRight: STAR_SPACE + GAP, paddingVertical: 11,
        flexDirection: 'row', alignItems: 'center', flexGap: GAP,
      }}
    >
      {/* Left of the star: padding (GAP) + STAR_SPACE. Right: STAR_SPACE + the gap. The same on both sides. */}
      <SvgWidget svg={sparkle(colors.accent)} style={{ width: 12, height: 12, marginHorizontal: STAR_SPACE }} />

      <FlexWidget
        clickAction={TOGGLE_BALANCE}
        accessibilityLabel={shown ? 'Esconder a sobra do mês' : 'Mostrar a sobra do mês'}
        style={{
          width: 0, flex: BALANCE_FLEX, height: 'match_parent', borderRadius: 20, paddingHorizontal: 4,
          backgroundColor: (shown ? colors.grape : colors.surface) as Hex,
          alignItems: 'center', justifyContent: 'center',
        }}
      >
        {shown ? (
          <TextWidget
            text={formatMoney(Math.abs(balance))}
            maxLines={1}
            style={{
              // The box is narrow now: longer values (like R$ 1.234,56) get a slightly smaller letter.
              fontSize: formatMoney(Math.abs(balance)).length > 9 ? 11 : 12, fontFamily: 'Fraunces-SemiBold',
              color: (balance < 0 ? colors.negative : colors.ice) as Hex,
            }}
          />
        ) : (
          <TextWidget text={tinyLabel(month)} style={{ fontSize: 13, fontFamily: 'DMSans-SemiBold', color: colors.text as Hex }} />
        )}
      </FlexWidget>

      {cards.length === 0 ? (
        <TextWidget text="Cadastre um cartão no app" style={{ fontSize: 12, fontFamily: 'DMSans-SemiBold', color: colors.muted as Hex }} />
      ) : (
        cards.map((card) => <CardButton key={card.id} card={card} />)
      )}
    </FlexWidget>
  );
}
