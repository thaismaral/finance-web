import { router } from 'expo-router';

import { Icon } from '@/components/Icon';
import { Button, CardBadge, Header, List, Row, Screen } from '@/components/ui';
import { useFinance } from '@/lib/store';
import { colors } from '@/theme';

const TYPES = (card: { credit: boolean; checking: boolean; agreement: boolean }) =>
  [card.credit && 'Cartão', card.checking && 'Conta corrente', card.agreement && 'Acordo'].filter(Boolean).join(' + ');

/** Meus cartões: add, edit and delete cards and accounts. */
export default function CardsScreen() {
  const data = useFinance();

  return (
    <Screen>
      <Header back eyebrow="Onde suas parcelas ficam" title="Meus cartões" />

      {data.cards.length > 0 ? (
        <List>
          {data.cards.map((card) => {
            const count = data.plans.filter((plan) => plan.cardId === card.id).length;
            return (
              <Row
                key={card.id}
                left={<CardBadge card={card} size={40} />}
                title={card.name}
                subtitle={`${TYPES(card) || 'Sem tipo'} · ${count} ${count === 1 ? 'lançamento' : 'lançamentos'}`}
                onPress={() => router.push({ pathname: '/cartoes/[id]', params: { id: card.id } })}
                label={`Editar ${card.name}`}
                right={<Icon name="pencil" size={18} color={colors.muted} />}
              />
            );
          })}
        </List>
      ) : null}

      <Button title="Adicionar cartão ou conta" kind="dashed" icon="plus"
        onPress={() => router.push({ pathname: '/cartoes/[id]', params: { id: 'novo' } })} />
    </Screen>
  );
}
