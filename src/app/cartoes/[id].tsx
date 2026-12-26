import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useLocalSearchParams } from 'expo-router';

import { CARD_ICONS } from '@/components/cardIcons';
import { Icon } from '@/components/Icon';
import {
  Body, Button, CardBadge, Chips, ConfirmDialog, Field, Header, IconButton, Panel, Screen, Small, SwitchRow, goBack,
} from '@/components/ui';
import { monthForInvoice, invoiceNameFor } from '@/lib/invoice';
import { shortLabel } from '@/lib/month';
import { useFinance } from '@/lib/store';
import { newId, type Card, type CardIcon, type InvoiceRule } from '@/lib/types';
import { cardColors, colors } from '@/theme';

type CardType = 'credit' | 'checking' | 'agreement';

const RULES: { value: InvoiceRule; title: string; example: string }[] = [
  { value: 'same', title: 'No mesmo mês do nome', example: 'Fatura de jan → sai em jan' },
  { value: 'before', title: 'Um mês antes do nome', example: 'Fatura de jan → sai em dez' },
  { value: 'after', title: 'Um mês depois do nome', example: 'Fatura de jan → sai em fev' },
];

/** Two letters for the colored square, from the name ("Mercado Pago" → "MP", "Nubank" → "Nu"). */
function shortFrom(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return '';
  if (words.length === 1) return words[0].slice(0, 2);
  return (words[0][0] + words[1][0]).toUpperCase();
}

function dayOrUndefined(text: string): number | undefined {
  const day = parseInt(text, 10);
  return day >= 1 && day <= 31 ? day : undefined;
}

/** Editar cartão (or a new one, with id "novo"), and its "Fatura e datas" part. */
export default function CardEditScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const data = useFinance();
  const existing = data.cards.find((card) => card.id === id);

  const [step, setStep] = useState<'main' | 'invoice'>('main');
  const [name, setName] = useState(existing?.name ?? '');
  const [types, setTypes] = useState<CardType[]>(
    existing ? (['credit', 'checking', 'agreement'] as CardType[]).filter((type) => existing[type]) : ['credit'],
  );
  const [color, setColor] = useState(existing?.color ?? 1);
  const [icon, setIcon] = useState<CardIcon>(existing?.icon ?? 'letters');
  const [closing, setClosing] = useState(existing?.closingDay ? String(existing.closingDay) : '');
  const [due, setDue] = useState(existing?.dueDay ? String(existing.dueDay) : '');
  const [rule, setRule] = useState<InvoiceRule>(existing?.rule ?? 'same');
  const [inWidget, setInWidget] = useState(!existing?.hideInWidget);
  const [error, setError] = useState('');

  // The letters come from the name: "Mercado Pago" → "MP", "Nubank" → "Nu".
  const shown = shortFrom(name) || '?';
  const draft: Card = {
    id: existing?.id ?? newId(), name: name.trim(), short: shown, color,
    credit: types.includes('credit'), checking: types.includes('checking'), agreement: types.includes('agreement'),
    closingDay: dayOrUndefined(closing), dueDay: dayOrUndefined(due), rule, icon,
    hideInWidget: !inWidget,
  };
  const planCount = data.plans.filter((plan) => plan.cardId === existing?.id).length;
  const ruleTitle = RULES.find((item) => item.value === rule)!.title;

  function save() {
    if (!name.trim()) {
      setError('Dê um nome ao cartão.');
      setStep('main');
      return;
    }
    data.saveCard(draft);
    goBack();
  }

  const [askDelete, setAskDelete] = useState(false);
  const deleteMessage = planCount > 0
    ? `Os ${planCount} lançamentos desse cartão também somem das contas e da projeção. Não dá pra desfazer.`
    : 'Não dá pra desfazer.';

  if (step === 'invoice') {
    const invoiceName = invoiceNameFor(draft, new Date());
    return (
      <Screen>
        <View style={styles.headerRow}>
          <IconButton icon="back" label="Voltar" onPress={() => setStep('main')} />
          <View style={{ flex: 1 }}>
            <Body size={13} color={colors.muted}>{draft.name || 'Cartão'}</Body>
            <Body size={26} style={{ fontFamily: 'Fraunces-SemiBold' }}>Fatura e datas</Body>
          </View>
        </View>

        <View style={{ flexDirection: 'row', gap: 10 }}>
          <Field grow label="Fatura fecha no dia" value={closing} onChange={(text) => setClosing(text.replace(/\D/g, ''))}
            keyboard="number-pad" placeholder="Ex.: 3" />
          <Field grow label="Vence no dia" value={due} onChange={(text) => setDue(text.replace(/\D/g, ''))}
            keyboard="number-pad" placeholder="Ex.: 10" />
        </View>

        <View style={{ gap: 8 }}>
          <Body size={14} weight="semibold">Em que mês o dinheiro sai de verdade?</Body>
          {RULES.map((item) => {
            const on = item.value === rule;
            return (
              <Pressable key={item.value} onPress={() => setRule(item.value)} accessibilityRole="radio"
                accessibilityState={{ checked: on }} style={[styles.radio, on && styles.radioOn]}>
                <View style={[styles.dot, on && { borderWidth: 6 }]} />
                <View style={{ flex: 1, gap: 2 }}>
                  <Body size={14} weight="semibold">{item.title}</Body>
                  <Small>{item.example}</Small>
                </View>
              </Pressable>
            );
          })}
        </View>

        <Panel color={colors.grape}>
          <Small color={colors.mutedOnGrape}>
            {invoiceName ? 'Uma compra no crédito hoje' : 'Exemplo (coloque os dias pra ver o seu caso)'}
          </Small>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
            <View style={[styles.box, { backgroundColor: colors.background }]}>
              <Small color={colors.muted}>Nome no banco</Small>
              <Body weight="bold" size={14} lines={1} color={colors.text}>Fatura de {shortLabel(invoiceName ?? '2027-01')}</Body>
            </View>
            <Icon name="next" size={22} color={colors.onHero} />
            <View style={[styles.box, { backgroundColor: colors.background }]}>
              <Small color={colors.dark}>Entra nas contas de</Small>
              <Body weight="bold" color={colors.dark}>{shortLabel(monthForInvoice(draft, invoiceName ?? '2027-01'))}</Body>
            </View>
          </View>
        </Panel>

        <Button title="Pronto" onPress={() => setStep('main')} />
      </Screen>
    );
  }

  return (
    <Screen>
      <Header back title={existing ? 'Editar cartão' : 'Novo cartão'} />

      <View style={{ flexDirection: 'row', gap: 12, alignItems: 'flex-end' }}>
        <CardBadge card={{ short: shown, color, icon }} size={50} />
        <Field grow label="Nome" value={name} onChange={(text) => { setName(text); setError(''); }} placeholder="Ex.: Nubank" error={error} />
      </View>

      <View style={{ gap: 8 }}>
        <Small>Como você usa (pode marcar os dois)</Small>
        <Chips<CardType>
          options={[{ value: 'credit', label: 'Crédito' }, { value: 'checking', label: 'Débito' }]}
          selected={types}
          onToggle={(type) => setTypes((old) => (old.includes(type) ? old.filter((item) => item !== type) : [...old, type]))}
        />
      </View>

      <View style={{ gap: 8 }}>
        <Small>Cor</Small>
        <View style={{ flexDirection: 'row', gap: 12 }} accessibilityRole="radiogroup">
          {cardColors.map((item, index) => (
            <Pressable key={item.name} onPress={() => setColor(index)} accessibilityRole="radio"
              accessibilityLabel={item.name} accessibilityState={{ checked: color === index }}
              style={[styles.swatch, { backgroundColor: item.background }, color === index && styles.swatchOn]} />
          ))}
        </View>
      </View>

      <View style={{ gap: 8 }}>
        <Small>Ícone</Small>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} accessibilityRole="radiogroup"
          contentContainerStyle={styles.iconRow} style={styles.iconScroll}>
          {CARD_ICONS.map((item) => (
            <Pressable key={item.value} onPress={() => setIcon(item.value)} accessibilityRole="radio"
              accessibilityLabel={item.label} accessibilityState={{ checked: icon === item.value }}
              style={[styles.iconOption, icon === item.value && styles.iconOptionOn]}>
              <CardBadge card={{ short: shown, color, icon: item.value }} size={40} />
            </Pressable>
          ))}
        </ScrollView>
      </View>

      <SwitchRow title="Aparece no widget" subtitle="O widget grande da tela inicial mostra até 3 cartões"
        value={inWidget} onChange={setInWidget} />

      <Pressable onPress={() => setStep('invoice')} accessibilityRole="button" style={styles.invoiceRow}>
        <View style={styles.invoiceIcon}><Icon name="calendar" size={18} color={colors.ice} /></View>
        <View style={{ flex: 1, gap: 2 }}>
          <Body weight="semibold">Fatura e datas</Body>
          <Small>
            {ruleTitle}
            {draft.closingDay && draft.dueDay ? ` · fecha dia ${draft.closingDay}, vence dia ${draft.dueDay}` : ''}
          </Small>
        </View>
        <Icon name="next" size={22} color={colors.muted} />
      </Pressable>

      <Button title="Salvar" onPress={save} />
      {existing ? <Button title="Apagar cartão" kind="danger" icon="trash" onPress={() => setAskDelete(true)} /> : null}
      <ConfirmDialog
        visible={askDelete}
        title={`Apagar o ${existing?.name ?? 'cartão'}?`}
        message={deleteMessage}
        onCancel={() => setAskDelete(false)}
        onConfirm={() => { setAskDelete(false); if (existing) data.deleteCard(existing.id); goBack(); }}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  headerRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  swatch: { width: 44, height: 44, borderRadius: 22, borderWidth: 1, borderColor: colors.border },
  swatchOn: { borderWidth: 3, borderColor: colors.text },
  // One line of icons; swipe sideways to see the rest. It reaches the screen edges so the next icon peeks in.
  iconScroll: { marginHorizontal: -20 },
  iconRow: { flexDirection: 'row', gap: 8, paddingHorizontal: 20 },
  iconOption: { padding: 4, borderRadius: 18, borderWidth: 2, borderColor: 'transparent' },
  iconOptionOn: { borderColor: colors.text },
  invoiceRow: { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: colors.surface, borderRadius: 16, padding: 14 },
  invoiceIcon: { width: 36, height: 36, borderRadius: 12, backgroundColor: colors.tint, alignItems: 'center', justifyContent: 'center' },
  radio: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 60, padding: 12, borderRadius: 16, borderWidth: 1, borderColor: colors.border },
  radioOn: { borderWidth: 2, borderColor: colors.accent, backgroundColor: colors.surface },
  dot: { width: 20, height: 20, borderRadius: 10, borderWidth: 2, borderColor: colors.accent },
  box: { flex: 1, borderRadius: 14, padding: 10, gap: 2 },
});
