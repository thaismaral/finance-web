import { useState } from 'react';
import { KeyboardAvoidingView, Pressable, StyleSheet, View } from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { CategoryChips } from '@/components/CategoryChips';
import { Sparkle } from '@/components/Icon';
import { Body, Button, CardBadge, Chips, Field, IconButton, Segmented, Small, Title, goBack } from '@/components/ui';
import { lastPurchaseCents } from '@/lib/budget';
import { categoryInfo, categoryList, ruledCategory } from '@/lib/categories';
import { invoiceNameFor, monthForPurchase } from '@/lib/invoice';
import { moneyForInput, parseMoney } from '@/lib/money';
import { longLabel, shortLabel } from '@/lib/month';
import { useFinance } from '@/lib/store';
import type { PayKind, PurchaseCategory } from '@/lib/types';
import { colors } from '@/theme';

type Way = 'credit' | 'debit' | 'checking';

/**
 * Gasto rápido: a single purchase on one card, in the month you are in.
 * Opens from the widget (finance://rapido?card=ID) as a panel over the screen.
 */
export default function QuickExpenseScreen() {
  // The widgets can choose the card, the way you paid and the category (finance://rapido?card=itau&forma=credit&categoria=transport).
  const params = useLocalSearchParams<{ card?: string; forma?: string; categoria?: string }>();
  const data = useFinance();
  const insets = useSafeAreaInsets();

  const [cardId, setCardId] = useState(params.card ?? data.cards[0]?.id ?? '');
  const card = data.cards.find((item) => item.id === cardId);
  const startWay = params.forma === 'debit' || params.forma === 'checking' || params.forma === 'credit' ? params.forma : undefined;
  const [way, setWay] = useState<Way>(startWay ?? (card?.credit === false ? 'debit' : 'credit'));
  const startCategory = categoryList(data).find((item) => item.id === params.categoria)?.id;
  // Opened for a category (like the "Passagem" widget): the value of your last purchase of it comes filled in.
  const [value, setValue] = useState(() => {
    const last = startCategory ? lastPurchaseCents(data, startCategory) : undefined;
    return last ? moneyForInput(last) : '';
  });
  const [name, setName] = useState('');
  const [category, setCategory] = useState<PurchaseCategory | undefined>(startCategory);
  const [always, setAlways] = useState(false);
  const [error, setError] = useState('');

  const now = new Date();
  const month = card ? monthForPurchase(card, way as PayKind, now) : undefined;
  const invoice = card && way === 'credit' ? invoiceNameFor(card, now) : undefined;

  const where = way === 'credit'
    ? invoice
      ? `Vai pra fatura de ${shortLabel(invoice)} do ${card?.name}, que entra nas contas de ${month ? longLabel(month) : ''}.`
      : `Entra nas contas de ${month ? longLabel(month) : ''}.`
    : `Sai direto da conta e entra nas contas de ${month ? longLabel(month) : ''}.`;

  function save() {
    const cents = parseMoney(value);
    if (!card) return setError('Escolha um cartão.');
    if (cents === null || cents === 0) return setError('Digite o valor, como 25,00.');
    // With no category picked, a rule you made for that name ("sempre colocar") decides.
    const chosen = category ?? ruledCategory(data, name);
    if (always && category && name.trim()) data.setCategoryRule(name, category);
    data.addPurchase(card.id, way, cents, name.trim() || (chosen ? categoryInfo(data, chosen).name : ''), chosen ?? 'other');
    goBack();
  }

  return (
    <KeyboardAvoidingView behavior="height" style={{ flex: 1 }}>
      <Pressable style={styles.backdrop} onPress={goBack} accessibilityLabel="Fechar" />
      <View style={[styles.sheet, { paddingBottom: insets.bottom + 20 }]}>
        <View style={styles.handle} />
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          {card ? <CardBadge card={card} size={44} /> : null}
          <View style={{ flex: 1 }}>
            <Title size={22}>{card?.name ?? 'Gasto rápido'}</Title>
            <Small>Compra única</Small>
          </View>
          <IconButton icon="close" label="Fechar" onPress={goBack} />
        </View>

        {!params.card && data.cards.length > 1 ? (
          <Chips options={data.cards.map((item) => ({ value: item.id, label: item.name }))} selected={[cardId]} onToggle={setCardId} />
        ) : null}

        <View style={{ gap: 8 }}>
          <Small>Como você pagou?</Small>
          <Segmented<Way> value={way === 'checking' ? 'debit' : way} onChange={setWay}
            options={[{ value: 'credit', label: 'Crédito' }, { value: 'debit', label: 'Débito' }]} />
        </View>

        <Field label="Valor" value={value} onChange={(text) => { setValue(text); setError(''); }}
          keyboard="decimal-pad" placeholder="R$ 0,00" big autoFocus error={error} />
        <CategoryChips value={category} onChange={setCategory} ruleName={name} always={always} onAlways={setAlways} />

        <Field label="O que foi? (opcional)" value={name} onChange={setName} placeholder="Ex.: farmácia" />

        <View style={styles.where}>
          <Sparkle size={18} color={colors.ice} />
          <Body size={13} style={{ flex: 1, lineHeight: 19 }}>{where}</Body>
        </View>

        <Button title="Salvar" onPress={save} />
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(46,34,38,0.4)' },
  sheet: { backgroundColor: colors.bar, borderTopLeftRadius: 28, borderTopRightRadius: 28, padding: 20, paddingTop: 12, gap: 16 },
  handle: { alignSelf: 'center', width: 40, height: 4, borderRadius: 2, backgroundColor: colors.border },
  where: { flexDirection: 'row', gap: 10, backgroundColor: colors.dusk, borderRadius: 16, padding: 14 },
});
