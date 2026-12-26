import { router, useLocalSearchParams } from 'expo-router';

import { Body, Button, CardBadge, Header, List, Row, Screen, Small } from '@/components/ui';
import { planRemaining, sortedPayments } from '@/lib/budget';
import { formatMoney } from '@/lib/money';
import { currentMonth, shortLabel } from '@/lib/month';
import { useFinance } from '@/lib/store';
import { colors } from '@/theme';

const KIND_LABEL = { credit: 'Cartão', debit: 'Débito', checking: 'Conta corrente', agreement: 'Acordo' } as const;

/** Everything paid with one card. Tap one to edit or delete it. */
export default function CardPlansScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const data = useFinance();
  const card = data.cards.find((item) => item.id === id);
  const month = currentMonth();

  if (!card) {
    return (
      <Screen>
        <Header back title="Cartão" />
        <Small>Esse cartão foi apagado.</Small>
      </Screen>
    );
  }

  const plans = data.plans
    .filter((plan) => plan.cardId === card.id)
    .map((plan) => ({ plan, left: planRemaining(plan, month), first: sortedPayments(plan)[0]?.month ?? month }))
    .sort((a, b) => (b.left.cents > 0 ? 1 : 0) - (a.left.cents > 0 ? 1 : 0) || b.first.localeCompare(a.first));

  return (
    <Screen>
      <Header back eyebrow="Lançamentos" title={card.name}
        right={<CardBadge card={card} size={44} />} />

      {plans.length > 0 ? (
        <List>
          {plans.map(({ plan, left }) => {
            const count = plan.payments.length;
            const subtitle = left.cents > 0
              ? `${KIND_LABEL[plan.kind]} · ${count > 1 ? `faltam ${left.count} de ${count}, até ${shortLabel(left.last!)}` : `em ${shortLabel(left.last!)}`}`
              : `${KIND_LABEL[plan.kind]} · já terminou`;
            return (
              <Row key={plan.id} title={plan.name} subtitle={subtitle}
                onPress={() => router.push({ pathname: '/novo', params: { plan: plan.id } })}
                right={
                  <Body weight="semibold" color={left.cents > 0 ? colors.text : colors.muted}>
                    {formatMoney(left.cents > 0 ? left.cents : plan.payments.reduce((sum, item) => sum + item.cents, 0))}
                  </Body>
                } />
            );
          })}
        </List>
      ) : (
        <Small>Nada lançado nesse cartão ainda.</Small>
      )}
      <Small>O valor à direita é o que ainda falta pagar.</Small>

      <Button title="Novo gasto neste cartão" kind="dashed" icon="plus"
        onPress={() => router.push({ pathname: '/novo', params: { tipo: 'parcela', card: card.id } })} />
      <Button title="Editar cartão" kind="secondary" icon="pencil"
        onPress={() => router.push({ pathname: '/cartoes/[id]', params: { id: card.id } })} />
    </Screen>
  );
}
