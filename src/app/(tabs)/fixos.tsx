import { Pressable, StyleSheet, View } from 'react-native';
import { router } from 'expo-router';

import { Icon } from '@/components/Icon';
import {
  Body, Button, Header, IconBadge, List, Row, Screen, SectionTitle, Small, Title,
} from '@/components/ui';
import {
  collectedIn, collectsPurchases, fixedCardId, fixedForecast, fixedIn, fixedMonthValue, fixedLimit, fixedTotal, incomeTotal, incomesIn,
} from '@/lib/budget';
import { formatMoney } from '@/lib/money';
import { currentMonth, monthName, shortLabel } from '@/lib/month';
import { useFinance } from '@/lib/store';
import { colors } from '@/theme';

/** Fixos e ganhos: what comes in and what you pay every month. */
export default function FixedScreen() {
  const data = useFinance();
  const month = currentMonth();
  const incomes = incomesIn(data, month);
  const fixed = fixedIn(data, month);
  const low = fixedTotal(data, month, 'min');
  const high = fixedTotal(data, month, 'max');

  return (
    <Screen tabs>
      <Header eyebrow="Todo mês" title="Fixos e ganhos" />

      <View style={styles.incomeCard}>
        <View style={styles.incomeTop}>
          <View style={{ flex: 1, gap: 2 }}>
            <Body size={13} color="#E1ECFF">Ganhos de {monthName(month)}</Body>
            <Title size={26}>{formatMoney(incomeTotal(data, month))}</Title>
          </View>
          <Pressable onPress={() => router.push({ pathname: '/novo', params: { tipo: 'ganho' } })}
            accessibilityRole="button" accessibilityLabel="Novo ganho"
            style={({ pressed }) => [styles.addIncome, { opacity: pressed ? 0.7 : 1 }]}>
            <Icon name="plus" size={20} />
          </Pressable>
        </View>
        {incomes.map((income) => (
          <Pressable key={income.id} onPress={() => router.push({ pathname: '/novo', params: { income: income.id } })}
            accessibilityRole="button" accessibilityLabel={`Editar ${income.name}`}
            style={({ pressed }) => [styles.incomeRow, { opacity: pressed ? 0.7 : 1 }]}>
            <View style={{ flex: 1, gap: 2 }}>
              <Body weight="semibold" lines={1}>{income.name}</Body>
              <Small color="#E1ECFF">
                {income.monthly ? (income.until ? `Todo mês, até ${shortLabel(income.until)}` : 'Todo mês') : `Só em ${shortLabel(income.from)}`}
              </Small>
            </View>
            <Body weight="semibold">{formatMoney(income.cents)}</Body>
            <Icon name="pencil" size={17} color="#E1ECFF" />
          </Pressable>
        ))}
        {incomes.length === 0 ? (
          <View style={styles.incomeRow}><Small color="#E1ECFF">Nenhum ganho neste mês. Toque no + pra adicionar.</Small></View>
        ) : null}
      </View>

      <SectionTitle title="Gastos fixos" right={low === high ? formatMoney(low) : `${formatMoney(low)} – ${formatMoney(high).replace(/^R\$\s/, '')}`} />

      <List>
        {fixed.map((item) => {
          return (
            <View key={item.id}>
              <Row
                left={<IconBadge icon={item.icon} />}
                title={item.name}
                subtitle={[
                  fixedCardId(item) ? data.cards.find((card) => card.id === item.cardId)?.name ?? '' : '',
                  fixedCardId(item) ? (item.payKind === 'debit' ? 'Débito' : 'Crédito') : '',
                  item.until ? `até ${shortLabel(item.until)}` : '',
                ].filter(Boolean).join(' · ') || undefined}
                onPress={() => router.push({ pathname: '/novo', params: { fixed: item.id } })}
                right={
                  <View style={styles.rowRight}>
                    {collectsPurchases(item) || item.varies ? (
                      // The average and its value together in the blue tag: one thing.
                      <View style={styles.tag}>
                        <Body size={11} weight="semibold" color={colors.dark}>média</Body>
                        <Body size={14} weight="bold" color={colors.dark}>
                          {formatMoney(collectsPurchases(item) ? fixedForecast(data, item, month) : fixedMonthValue(data, item, month))}
                        </Body>
                      </View>
                    ) : (
                      <Body weight="semibold">{formatMoney(fixedMonthValue(data, item, month))}</Body>
                    )}
                  </View>
                }
              />
              {collectsPurchases(item) ? <SpentBar spent={collectedIn(data, item, month)} average={fixedForecast(data, item, month)} limit={fixedLimit(item)} /> : null}
            </View>
          );
        })}
      </List>
      {fixed.length === 0 ? <Small>Nenhum gasto fixo ainda.</Small> : null}

      <Button title="Adicionar gasto fixo" kind="dashed" icon="plus"
        onPress={() => router.push({ pathname: '/novo', params: { tipo: 'fixo' } })} />
    </Screen>
  );
}

/**
 * Under a cost that your purchases fill: the bar fills with what you spent this month,
 * the little circle marks your average (the forecast), and on the right is the limit you set.
 */
function SpentBar({ spent, average, limit }: { spent: number; average: number; limit: number }) {
  const scale = Math.max(limit, spent, average, 1);
  const over = spent > limit;
  return (
    <View style={styles.range} accessible
      accessibilityLabel={`Gastou ${formatMoney(spent)} de um limite de ${formatMoney(limit)}. Média ${formatMoney(average)}.`}>
      <Small color={over ? colors.negative : colors.muted}>{formatMoney(spent)}</Small>
      <View style={styles.track}>
        <View style={[styles.fill, { width: `${(spent / scale) * 100}%`, backgroundColor: over ? colors.negative : colors.ice }]} />
        <View style={[styles.knob, { left: `${(average / scale) * 100}%` }]} />
      </View>
      <Small>{formatMoney(limit)}</Small>
    </View>
  );
}

const styles = StyleSheet.create({
  incomeCard: { backgroundColor: colors.dusk, borderRadius: 22, paddingHorizontal: 16, paddingVertical: 12 },
  incomeTop: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingBottom: 10 },
  addIncome: {
    width: 44, height: 44, borderRadius: 14, borderWidth: 1, borderColor: colors.border,
    alignItems: 'center', justifyContent: 'center',
  },
  incomeRow: {
    flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 52, paddingVertical: 8,
    borderTopWidth: 1, borderTopColor: 'rgba(47,150,204,0.18)',
  },
  rowRight: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  tag: {
    flexDirection: 'row', alignItems: 'baseline', gap: 6, backgroundColor: colors.ice, borderRadius: 999,
    paddingHorizontal: 10, paddingVertical: 3,
  },
  // Pulled up close to the name (the row above keeps some empty space under one line of text).
  range: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingLeft: 48, marginTop: -12, paddingBottom: 12 },
  track: { flex: 1, height: 6, borderRadius: 3, backgroundColor: colors.line },
  fill: { height: 6, borderRadius: 3 },
  knob: {
    position: 'absolute', top: -4, width: 14, height: 14, marginLeft: -7, borderRadius: 7,
    backgroundColor: colors.accent, borderWidth: 2, borderColor: colors.surface,
  },
});
