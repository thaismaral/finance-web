import { useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { router } from 'expo-router';

import { Icon, Sparkle } from '@/components/Icon';
import { Body, Button, CardBadge, Header, IconBadge, Panel, Screen, ShareBar, Small, Stat, Title } from '@/components/ui';
import { cardSummary, fixedCardId, fixedIn, fixedMonthValue, fixedOnCard, lastPlanMonth, projection, shareOfMonth, totalRemaining } from '@/lib/budget';
import { formatMoney } from '@/lib/money';
import { currentMonth, longLabel, shortLabel, tinyLabel, titleLabel } from '@/lib/month';
import { useFinance } from '@/lib/store';
import { cardColor, colors } from '@/theme';

const BUBBLE_WIDTH = 92; // the little box with the value, shown for a moment when you tap a bar
const BUBBLE_HEIGHT = 36;
const BUBBLE_TIME = 2000; // milliseconds
const BAR_MAX = 72;
const LABEL = 14;
const GAP = 5;

const TYPES = (card: { credit: boolean; checking: boolean; agreement: boolean }) =>
  [card.credit && 'Cartão', card.checking && 'Conta corrente', card.agreement && 'Acordo'].filter(Boolean).join(' + ');

/** Cartões: how much is left on each card, when it ends, and its part of the month. */
export default function InstallmentsScreen() {
  const data = useFinance();
  const month = currentMonth();
  const total = totalRemaining(data, month);
  const last = lastPlanMonth(data);
  const rows = projection(data, month, false, 1).filter((row) => row.month <= (last ?? month));
  const highest = Math.max(1, ...rows.map((row) => row.plans));
  // Fixed costs that don't say which card pays them stay in their own box at the end.
  const cardIds = new Set(data.cards.map((card) => card.id));
  const loose = fixedIn(data, month).filter((item) => !fixedCardId(item) || !cardIds.has(fixedCardId(item)!));
  const fixed = loose.reduce((sum, item) => sum + fixedMonthValue(data, item, month, data.worstCase ? 'max' : 'mid'), 0);
  const fixedCount = loose.length;

  // The bar you tapped: its value shows above it for a moment, then goes away.
  const [picked, setPicked] = useState<number | undefined>();
  const [chartWidth, setChartWidth] = useState(0);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);
  function pick(index: number) {
    clearTimeout(timer.current);
    setPicked(index);
    timer.current = setTimeout(() => setPicked(undefined), BUBBLE_TIME);
  }
  const shown = picked !== undefined ? rows[picked] : undefined;
  let bubble: { left: number; top: number } | undefined;
  if (shown && chartWidth) {
    const column = (chartWidth - GAP * (rows.length - 1)) / rows.length;
    const center = picked! * (column + GAP) + column / 2;
    const barHeight = Math.max(3, (shown.plans / highest) * BAR_MAX);
    bubble = {
      left: Math.min(Math.max(center - BUBBLE_WIDTH / 2, 0), chartWidth - BUBBLE_WIDTH),
      top: Math.max(-6, BAR_MAX + LABEL + 6 - LABEL - barHeight - BUBBLE_HEIGHT - 4),
    };
  }

  return (
    <Screen tabs>
      <Header
        eyebrow={titleLabel(month)}
        title="Cartões"
        right={
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <Pressable onPress={() => router.push('/importar')} accessibilityRole="button" accessibilityLabel="Importar fatura"
              style={[styles.cardsButton, { paddingHorizontal: 11 }]}>
              <Icon name="file" size={18} />
            </Pressable>
            <Pressable onPress={() => router.push('/cartoes')} accessibilityRole="button" accessibilityLabel="Meus cartões"
              style={[styles.cardsButton, { paddingHorizontal: 11 }]}>
              <Icon name="card" size={18} />
            </Pressable>
          </View>
        }
      />

      <Panel color={colors.grape}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
          <View style={{ gap: 2 }}>
            <Body size={13} color={colors.mutedOnGrape}>Falta pagar, somando tudo</Body>
            <Title size={32}>{formatMoney(total)}</Title>
          </View>
          <Sparkle size={30} color={colors.onHero} />
        </View>
        {last && last >= month ? (
          <Body size={13} weight="semibold">Você fica livre das parcelas em {longLabel(last)}</Body>
        ) : (
          <Body size={13} weight="semibold">Nenhuma parcela daqui pra frente</Body>
        )}
        {rows.length > 1 ? (
          <View style={styles.chart} onLayout={(event) => setChartWidth(event.nativeEvent.layout.width)}>
            {rows.map((row, index) => (
              <Pressable key={row.month} style={styles.column} onPress={() => pick(index)}
                accessibilityRole="button" accessibilityLabel={`${shortLabel(row.month)}: ${formatMoney(row.plans)}`}>
                <View style={[styles.column, { justifyContent: 'flex-end' }]}>
                  <View style={{
                    height: Math.max(3, (row.plans / highest) * BAR_MAX), borderRadius: 5,
                    backgroundColor: index === picked || (picked === undefined && index === 0) ? colors.onHero : 'rgba(255,255,255,0.45)',
                  }} />
                </View>
                <Body size={10} color={colors.mutedOnGrape} style={{ textAlign: 'center' }}>{tinyLabel(row.month)}</Body>
              </Pressable>
            ))}
            {shown && bubble ? (
              <View pointerEvents="none" style={[styles.bubble, bubble]}>
                <Body size={10} color={colors.muted}>{shortLabel(shown.month)}</Body>
                <Body size={12} weight="bold" color={colors.ice}>{formatMoney(shown.plans)}</Body>
              </View>
            ) : null}
          </View>
        ) : null}
      </Panel>

      {data.cards.map((card) => {
        const summary = cardSummary(data, card, month);
        const fixedHere = fixedOnCard(data, card.id, month, data.worstCase);
        const thisMonth = summary.thisMonth + fixedHere;
        const color = cardColor(card.color);
        // On dark card colors the bar uses the light color of the drawing, so it can be seen.
        const barColor = color.text === colors.text ? color.icon : color.background;
        return (
          <Pressable key={card.id} onPress={() => router.push({ pathname: '/cartao/[id]', params: { id: card.id } })}
            accessibilityRole="button" accessibilityLabel={`Ver parcelas do ${card.name}`}
            style={({ pressed }) => [styles.card, { opacity: pressed ? 0.8 : 1 }]}>
            <View style={styles.cardTop}>
              <CardBadge card={card} />
              <View style={{ flex: 1 }}>
                <Body weight="semibold">{card.name}</Body>
                <Small>{TYPES(card) || 'Sem tipo'}</Small>
              </View>
              {summary.monthsLeft > 0 ? (
                <View style={styles.pill}>
                  <Body size={12} weight="semibold" color={colors.dark}>
                    {summary.monthsLeft} {summary.monthsLeft === 1 ? 'mês' : 'meses'}
                  </Body>
                </View>
              ) : null}
            </View>
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <Stat label="Este mês" value={formatMoney(thisMonth)} color={colors.muted} />
              <Stat label="Falta" value={formatMoney(summary.remaining)} color={colors.muted} />
              <Stat label="Última" value={summary.lastMonth ? shortLabel(summary.lastMonth) : '—'} color={colors.muted} />
            </View>
            {fixedHere > 0 ? (
              <Small>Parcelas {formatMoney(summary.thisMonth)} · Fixos {formatMoney(fixedHere)}</Small>
            ) : null}
            {thisMonth > 0 ? (
              <View style={styles.shareLine}>
                <ShareBar share={shareOfMonth(data, month, thisMonth, data.worstCase)} color={barColor} />
              </View>
            ) : null}
          </Pressable>
        );
      })}

      {fixedCount > 0 ? (
        <Pressable onPress={() => router.navigate('/fixos')} accessibilityRole="button"
          accessibilityLabel={`Gastos fixos, ${formatMoney(fixed)}`}
          style={({ pressed }) => [styles.card, { opacity: pressed ? 0.8 : 1 }]}>
          <View style={styles.cardTop}>
            <IconBadge icon="calendar" color={colors.grape} iconColor={colors.text} />
            <View style={{ flex: 1 }}>
              <Body weight="semibold">Gastos fixos</Body>
              <Small>{fixedCount === 1 ? '1 item' : `${fixedCount} itens`}</Small>
            </View>
            <Body size={14} weight="semibold">{formatMoney(fixed)}</Body>
            <Icon name="next" size={16} color={colors.muted} />
          </View>
          <View style={styles.shareLine}>
            <ShareBar share={shareOfMonth(data, month, fixed, data.worstCase)} color={colors.mutedOnGrape} />
          </View>
        </Pressable>
      ) : null}

      {data.cards.length === 0 ? (
        <Button title="Cadastrar um cartão" kind="dashed" icon="plus" onPress={() => router.push('/cartoes/novo')} />
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  cardsButton: {
    height: 44, paddingHorizontal: 14, borderRadius: 14, borderWidth: 1, borderColor: colors.border,
    backgroundColor: colors.surface, flexDirection: 'row', alignItems: 'center', gap: 8,
  },
  chart: { flexDirection: 'row', gap: GAP, height: BAR_MAX + LABEL + 6 },
  bubble: {
    position: 'absolute', width: BUBBLE_WIDTH, height: BUBBLE_HEIGHT, borderRadius: 10, backgroundColor: colors.background, borderWidth: 1, borderColor: colors.border,
    alignItems: 'center', justifyContent: 'center', elevation: 4,
  },
  column: { flex: 1, gap: 4 },
  card: { backgroundColor: colors.surface, borderRadius: 20, padding: 14, gap: 12 },
  cardTop: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  shareLine: { borderTopWidth: 1, borderTopColor: colors.line, paddingTop: 10 },
  pill: { backgroundColor: colors.ice, paddingHorizontal: 10, height: 26, borderRadius: 13, justifyContent: 'center' },
});
