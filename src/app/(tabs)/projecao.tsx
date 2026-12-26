import { useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { router } from 'expo-router';

import { categoryLook } from '@/components/categoryStyle';
import { Body, Header, IconBadge, IconButton, List, Panel, Screen, SectionTitle, Small, Stat, Tip, Title } from '@/components/ui';
import { moneyLeftNote, monthSoFar, projection, spendDetail, type SpendItem } from '@/lib/budget';
import { formatMoney } from '@/lib/money';
import { addMonths, currentMonth, monthName, shortLabel, tinyLabel, titleLabel } from '@/lib/month';
import { useFinance } from '@/lib/store';
import { colors, palette } from '@/theme';

const UP = 130; // height of the chart above zero
const DOWN = 64; // height below zero
const GAP = 6; // space between the bars
const BUBBLE_WIDTH = 92; // the little box with the value, shown for a moment when you tap a bar
const BUBBLE_HEIGHT = 36;
const BUBBLE_TIME = 2000; // milliseconds

/** "dezembro" → "Dezembro". */
const capital = (text: string) => text[0].toUpperCase() + text.slice(1);

/** Projeção: how the month is going to end, what is still going to leave, and the next months. */
export default function ProjectionScreen() {
  const data = useFinance();
  const today = currentMonth();
  const [month, setMonth] = useState(today);
  const split = monthSoFar(data, month);
  const name = monthName(month);
  const rows = projection(data, today);
  const note = moneyLeftNote(rows);

  // Hero bar: what already left and what is still going to leave, out of what comes in.
  const scale = Math.max(split.income, split.spent + split.pending, 1);

  function openItem(item: SpendItem) {
    router.push({ pathname: '/novo', params: item.kind === 'plan' ? { plan: item.id } : { fixed: item.id } });
  }

  function detail(item: SpendItem): string {
    if (item.estimate) return 'estimativa pela média';
    if (item.kind === 'fixed') return month > today ? 'fixo' : 'fixo · ainda não cobrado';
    return spendDetail(data, item);
  }

  return (
    <Screen tabs>
      <Header
        eyebrow="Projeção"
        title={titleLabel(month)}
        right={
          <View style={{ flexDirection: 'row', gap: 6 }}>
            <IconButton small icon="back" label="Mês anterior" onPress={() => setMonth(addMonths(month, -1))} />
            <IconButton small icon="next" label="Próximo mês" onPress={() => setMonth(addMonths(month, 1))} />
          </View>
        }
      />

      {note ? (
        <Tip>
          {note.kind === 'never'
            ? `A partir de ${monthName(note.row.month)} falta dinheiro todo mês, até ${shortLabel(note.last.month)}.`
            : <>
                {capital(monthName(note.row.month))} {note.kind === 'first' ? 'é o primeiro mês que sobra dinheiro' : 'é o primeiro mês que volta a sobrar dinheiro'}:{' '}
                <Body size={13} weight="bold" color={colors.ice}>{formatMoney(note.row.balance, { sign: true })}</Body>.
              </>}
        </Tip>
      ) : null}

      <Panel color={colors.grape}>
        <View style={{ gap: 2 }}>
          <Body size={13} color={colors.mutedOnGrape}>{month < today ? `Sobrou em ${name}` : 'Sobra prevista no fim do mês'}</Body>
          <Title size={38}>{formatMoney(split.balance)}</Title>
        </View>
        <View style={styles.bar}>
          <View style={{ width: `${(split.spent / scale) * 100}%`, backgroundColor: colors.onHero }} />
          <View style={{ width: `${(split.pending / scale) * 100}%`, backgroundColor: palette.butter }} />
        </View>
        <View style={{ flexDirection: 'row', gap: 8 }}>
          <Stat label="Entra" value={formatMoney(split.income)} />
          <Stat label="Já gastou" value={formatMoney(split.spent)} dot={colors.onHero} />
          <Stat label="Ainda vai sair" value={formatMoney(split.pending)} dot={palette.butter} />
        </View>
      </Panel>

      {split.later.length > 0 ? (
        <>
          <SectionTitle title={`Ainda vai sair em ${name}`} />
          <List>
            {split.later.map((item) => {
              const look = categoryLook(data, item.category);
              return (
                <Pressable key={item.key} onPress={() => openItem(item)} accessibilityRole="button"
                  accessibilityLabel={`${item.name}, ${formatMoney(item.cents)}`}
                  style={({ pressed }) => [styles.row, { opacity: pressed ? 0.7 : 1 }]}>
                  <IconBadge icon={look.icon} color={look.color} iconColor={colors.dark} />
                  <View style={{ flex: 1, gap: 1 }}>
                    <Body size={14} weight="semibold" lines={1}>{item.name}</Body>
                    <Small>{detail(item)}</Small>
                  </View>
                  <Body size={14} weight="semibold">{formatMoney(item.cents)}</Body>
                </Pressable>
              );
            })}
          </List>
        </>
      ) : null}

      <SectionTitle title="Próximos meses" />
      <MonthsChart rows={rows} />
    </Screen>
  );
}

/** The money left in each month ahead: bars up (left) or down in pink (missing). Tap a bar to see its value. */
function MonthsChart({ rows }: { rows: { month: string; balance: number }[] }) {
  const highest = Math.max(1, ...rows.map((row) => row.balance));
  const lowest = Math.max(1, ...rows.map((row) => -row.balance));
  const anyDown = rows.some((row) => row.balance < 0);
  const anyUp = rows.some((row) => row.balance > 0);
  const up = anyUp ? (anyDown ? UP : UP + DOWN) : 0;
  const down = anyDown ? (anyUp ? DOWN : UP + DOWN) : 0;

  const [picked, setPicked] = useState<number | undefined>();
  const [width, setWidth] = useState(0);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);
  function pick(index: number) {
    clearTimeout(timer.current);
    setPicked(index);
    timer.current = setTimeout(() => setPicked(undefined), BUBBLE_TIME);
  }

  // Where the little box goes: above a bar with money left, below a bar with money missing
  // (or on the other side of the zero line when there is no room).
  const shown = picked !== undefined ? rows[picked] : undefined;
  let bubble: { left: number; top: number } | undefined;
  if (shown && width > 0) {
    const column = (width - GAP * (rows.length - 1)) / rows.length;
    const center = picked! * (column + GAP) + column / 2;
    const left = Math.min(Math.max(center - BUBBLE_WIDTH / 2, 0), width - BUBBLE_WIDTH);
    const above = up - (shown.balance / highest) * (up - 4) - BUBBLE_HEIGHT - 4;
    const below = up + (-shown.balance / lowest) * (down - 4) + 4;
    const top = shown.balance > 0
      ? (above >= 0 ? above : up + 4)
      : (below + BUBBLE_HEIGHT <= up + down + 16 ? below : Math.max(0, up - BUBBLE_HEIGHT - 4));
    bubble = { left, top };
  }

  return (
    <Panel>
      <View style={styles.chartHead}>
        <Body size={14} lines={1} style={{ flex: 1 }}>Quanto sobra em cada mês</Body>
        <View style={styles.legend}>
          <View style={styles.legendItem}>
            <View style={[styles.legendDot, { backgroundColor: colors.ice }]} />
            <Body size={12} color={colors.muted}>sobra</Body>
          </View>
          <View style={styles.legendItem}>
            <View style={[styles.legendDot, { backgroundColor: colors.negative }]} />
            <Body size={12} color={colors.muted}>falta</Body>
          </View>
        </View>
      </View>
      <View style={{ flexDirection: 'row', gap: GAP }} onLayout={(event) => setWidth(event.nativeEvent.layout.width)}>
        {rows.map((row, index) => {
          const on = index === picked;
          const color = row.balance < 0 ? colors.negative : colors.ice;
          return (
            <Pressable key={row.month} onPress={() => pick(index)} hitSlop={{ top: 8, bottom: 8 }}
              accessibilityRole="button"
              accessibilityLabel={`${shortLabel(row.month)}: ${row.balance < 0 ? 'falta' : 'sobra'} ${formatMoney(Math.abs(row.balance))}`}
              style={{ flex: 1, alignItems: 'center', gap: 6 }}>
              <View style={{ width: '100%' }}>
                {up > 0 ? (
                  <View style={[styles.upper, { height: up }, anyDown && styles.zero]}>
                    {row.balance > 0 ? (
                      <View style={[styles.barUp, { height: Math.max(3, (row.balance / highest) * (up - 4)), backgroundColor: color, opacity: on || picked === undefined ? 1 : 0.45 }]} />
                    ) : null}
                  </View>
                ) : null}
                {down > 0 ? (
                  <View style={{ height: down }}>
                    {row.balance < 0 ? (
                      <View style={[styles.barDown, { height: Math.max(3, (-row.balance / lowest) * (down - 4)), backgroundColor: color, opacity: on || picked === undefined ? 1 : 0.45 }]} />
                    ) : null}
                  </View>
                ) : null}
              </View>
              <Body size={11} weight={on ? 'bold' : 'regular'} color={on ? colors.text : colors.muted}>{tinyLabel(row.month)}</Body>
            </Pressable>
          );
        })}
        {shown && bubble ? (
          <View pointerEvents="none" style={[styles.bubble, bubble]}>
            <Body size={10} color={colors.mutedOnGrape}>{shortLabel(shown.month)}</Body>
            <Body size={12} weight="bold" color={shown.balance < 0 ? colors.negative : colors.ice}>
              {formatMoney(shown.balance, { sign: true })}
            </Body>
          </View>
        ) : null}
      </View>
    </Panel>
  );
}

const styles = StyleSheet.create({
  bar: { flexDirection: 'row', height: 10, borderRadius: 5, overflow: 'hidden', backgroundColor: 'rgba(255,255,255,0.35)' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 56, paddingVertical: 8 },
  chartHead: { flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 8 },
  legend: { flexDirection: 'row', gap: 10 },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  legendDot: { width: 10, height: 10, borderRadius: 3 },
  upper: { justifyContent: 'flex-end' },
  zero: { borderBottomWidth: 1, borderBottomColor: colors.border },
  barUp: { width: '100%', borderTopLeftRadius: 6, borderTopRightRadius: 6, borderBottomLeftRadius: 2, borderBottomRightRadius: 2 },
  barDown: { width: '100%', borderBottomLeftRadius: 6, borderBottomRightRadius: 6, borderTopLeftRadius: 2, borderTopRightRadius: 2 },
  bubble: {
    position: 'absolute', width: BUBBLE_WIDTH, height: BUBBLE_HEIGHT, borderRadius: 10, backgroundColor: colors.background, borderWidth: 1, borderColor: colors.border,
    alignItems: 'center', justifyContent: 'center', elevation: 4,
  },
});
