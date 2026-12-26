import { Pressable, StyleSheet, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';

import { categoryLook } from '@/components/categoryStyle';
import { Icon } from '@/components/Icon';
import { Body, CardBadge, Header, IconBadge, List, Panel, Screen, SectionTitle, Small, Title } from '@/components/ui';
import { categoryExpenses, collectsPurchases, fixedForecast, onlyCard, type SpendItem } from '@/lib/budget';
import { fixedCategory, knownCategory } from '@/lib/categories';
import { formatMoney } from '@/lib/money';
import { currentMonth, dayLabel, monthName, titleLabel, type Month } from '@/lib/month';
import { useFinance } from '@/lib/store';
import { colors } from '@/theme';

/**
 * One category of "Para onde vai": the real expenses of it that month (like "Lanchonete R$ 30,00"),
 * not the estimate of the fixed cost. Tap one to edit it.
 */
export default function CategoryScreen() {
  const params = useLocalSearchParams<{ id: string; month?: string; card?: string }>();
  const everything = useFinance();
  // Opened from Início filtered by a bank: only that bank.
  const data = params.card ? { ...everything, ...onlyCard(everything, params.card) } : everything;
  const month = (params.month ?? currentMonth()) as Month;
  const category = ['cards', 'debt', 'phone'].includes(params.id) ? params.id : knownCategory(data, params.id);
  const look = categoryLook(data, category);
  const items = categoryExpenses(data, month, category);
  const total = items.reduce((sum, item) => sum + item.cents, 0);
  // When a fixed cost collects this category (like "Comida"), its forecast is shown small, for comparison.
  const envelope = data.fixed.find((item) => collectsPurchases(item) && fixedCategory(item.icon) === category);
  const forecast = envelope ? fixedForecast(data, envelope, month) : undefined;

  function detail(item: SpendItem): string {
    const card = item.cardId ? data.cards.find((each) => each.id === item.cardId)?.name : undefined;
    return [
      item.createdAt ? dayLabel(item.createdAt) : '',
      item.kind === 'fixed' ? 'Gasto fixo' : '',
      card ?? '',
      item.count && item.count > 1 ? `${item.number} de ${item.count}` : '',
    ].filter(Boolean).join(' · ');
  }

  function open(item: SpendItem) {
    router.push({ pathname: '/novo', params: item.kind === 'plan' ? { plan: item.id } : { fixed: item.id } });
  }

  return (
    <Screen>
      <Header back eyebrow={titleLabel(month)} title={look.name} />

      <Panel style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
        <View style={[styles.bigBadge, { backgroundColor: look.color }]}>
          <Icon name={look.icon} size={24} color={colors.dark} />
        </View>
        <View style={{ flex: 1, gap: 2 }}>
          <Title size={28}>{formatMoney(total)}</Title>
          <Small>
            {items.length === 1 ? '1 gasto' : `${items.length} gastos`}
            {forecast !== undefined ? ` · previsão ~${formatMoney(forecast)}` : ''}
          </Small>
        </View>
      </Panel>

      {items.length > 0 ? (
        <>
          <SectionTitle title="Gastos" right={monthName(month)} />
          <List>
            {items.map((item) => {
              const card = item.cardId ? data.cards.find((each) => each.id === item.cardId) : undefined;
              return (
                <Pressable key={item.key} onPress={() => open(item)} accessibilityRole="button"
                  accessibilityLabel={`${item.name}, ${formatMoney(item.cents)}`}
                  style={({ pressed }) => [styles.row, { opacity: pressed ? 0.7 : 1 }]}>
                  {card ? <CardBadge card={card} /> : <IconBadge icon={look.icon} color={colors.grape} iconColor={colors.text} />}
                  <View style={{ flex: 1, gap: 1 }}>
                    <Body weight="semibold" lines={1}>{item.name}</Body>
                    <Small>{detail(item)}</Small>
                  </View>
                  <Body size={14} weight="semibold">{formatMoney(item.cents)}</Body>
                </Pressable>
              );
            })}
          </List>
        </>
      ) : (
        <Small>Nenhum gasto dessa categoria neste mês.</Small>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  bigBadge: { width: 48, height: 48, borderRadius: 15, alignItems: 'center', justifyContent: 'center' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 56, paddingVertical: 8 },
});
