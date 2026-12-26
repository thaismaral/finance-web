import { useState } from 'react';
import { Platform, Pressable, StyleSheet, ToastAndroid, View } from 'react-native';
import * as DocumentPicker from 'expo-document-picker';
import { File } from 'expo-file-system';

import { Icon } from '@/components/Icon';
import { CategoryChips } from '@/components/CategoryChips';
import { Body, Button, Field, Header, List, Screen, Small, goBack } from '@/components/ui';
import { categoryInfo } from '@/lib/categories';
import { formatMoney } from '@/lib/money';
import { dayLabel, shortLabel } from '@/lib/month';
import { fixedActuals, planImport, readStatement, type ImportItem, type Statement } from '@/lib/statement';
import { useFinance } from '@/lib/store';
import type { Card, PlanCategory, PurchaseCategory } from '@/lib/types';
import { colors } from '@/theme';

/** The card of a bank, created by the import when the app doesn't have it. */
const NEW_CARD: Record<Statement['bank'], Card> = {
  // Itaú: the bill closes on the 25th and is due on the 1st, so it is paid with the month before's money.
  itau: { id: 'itau', name: 'Itaú', short: 'It', color: 2, credit: true, checking: true, agreement: false, rule: 'before', closingDay: 25, dueDay: 1, icon: 'bank' },
  nubank: { id: 'nubank', name: 'Nubank', short: 'Nu', color: 1, credit: true, checking: false, agreement: false, rule: 'before', icon: 'moon' },
};

/** The bytes of a picked file (by the phone's file system, or by fetch when that doesn't work). */
async function fileBytes(uri: string): Promise<Uint8Array> {
  try {
    return await new File(uri).bytes();
  } catch {
    return new Uint8Array(await (await fetch(uri)).arrayBuffer());
  }
}

/**
 * Importar fatura: pick the bills you downloaded (Itaú .xlsx, Nubank .csv, many at once),
 * see what is new, and add it. The bank and the month come from the files themselves.
 */
export default function ImportScreen() {
  const data = useFinance();
  const [items, setItems] = useState<ImportItem[] | null>(null);
  const [summary, setSummary] = useState<string[]>([]);
  const [problems, setProblems] = useState<string[]>([]);
  const [skipped, setSkipped] = useState<Set<string>>(new Set());
  const [reading, setReading] = useState(false);
  // Changes you make before adding (tap a line to open it): name and category.
  const [edits, setEdits] = useState<Record<string, { name?: string; category?: PlanCategory }>>({});
  const [open, setOpen] = useState<string | null>(null);
  // Names marked "sempre colocar nessa categoria".
  const [always, setAlways] = useState<Set<string>>(new Set());
  // Cards the bills need that the app doesn't have yet: created when you add.
  const [newCards, setNewCards] = useState<Card[]>([]);

  /** The card of that bank in the app. */
  const cardOf = (bank: Statement['bank']): Card | undefined =>
    data.cards.find((card) => card.id === bank)
    ?? data.cards.find((card) => card.name.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().includes(bank));

  async function pick() {
    const result = await DocumentPicker.getDocumentAsync({ copyToCacheDirectory: true, multiple: true });
    if (result.canceled || !result.assets.length) return;
    setReading(true);
    const bills: Statement[] = [];
    const unknown: string[] = [];
    for (const asset of result.assets) {
      try {
        const bill = readStatement(asset.name, await fileBytes(asset.uri));
        if (bill) bills.push(bill);
        else unknown.push(asset.name);
      } catch {
        unknown.push(asset.name);
      }
    }

    const found: ImportItem[] = [];
    const lines: string[] = [];
    const missing: string[] = unknown.map((name) => `Não consegui ler ${name}.`);
    const created: Card[] = [];
    for (const bank of ['itau', 'nubank'] as const) {
      const ofBank = bills.filter((bill) => bill.bank === bank);
      if (!ofBank.length) continue;
      let card = cardOf(bank);
      if (!card) {
        card = NEW_CARD[bank];
        created.push(card);
      }
      const invoices = ofBank.filter((bill) => !bill.account);
      const months = invoices.map((bill) => bill.invoice).sort();
      if (invoices.length) {
        lines.push(`${card.name} · ${invoices.length === 1 ? `fatura de ${shortLabel(months[0])}` : `${invoices.length} faturas, de ${shortLabel(months[0])} a ${shortLabel(months.at(-1)!)}`}`);
      }
      for (const account of ofBank.filter((bill) => bill.account)) {
        const days = account.lines.map((line) => line.date).sort();
        lines.push(`${card.name} · extrato da conta, de ${dayLabel(`${days[0]}T12:00:00`)} a ${dayLabel(`${days.at(-1)}T12:00:00`)}`);
      }
      found.push(...planImport(data, card, ofBank));
    }
    setNewCards(created);
    setItems(found);
    setSummary(lines);
    setProblems(missing);
    setSkipped(new Set());
    setEdits({});
    setOpen(null);
    setReading(false);
  }

  // The lines with your changes.
  const fresh = (items ?? []).filter((item) => item.status === 'new').map((item) => {
    const change = edits[item.key];
    if (!change) return item;
    const plan = { ...item.plan, name: change.name ?? item.plan.name, category: change.category ?? item.plan.category };
    // A food purchase moved to another category leaves the fixed "Comida".
    if (change.category && change.category !== item.plan.category) delete plan.insideFixed;
    return { ...item, plan, asFixed: item.asFixed && { ...item.asFixed, name: change.name ?? item.asFixed.name } };
  });
  const chosen = fresh.filter((item) => !skipped.has(item.key));
  const known = (items ?? []).filter((item) => item.status === 'exists').length;
  const fixed = (items ?? []).filter((item) => item.status === 'fixed');
  // Fixed costs whose real value in the bill is not saved yet (a notification's value stays: it wins).
  const newActuals = fixedActuals(items ?? []).filter((actual) => {
    const old = data.fixed.find((item) => item.id === actual.id)?.actual?.[actual.month];
    return old?.source !== 'notification' && old?.cents !== actual.cents;
  });

  function toggle(key: string) {
    const next = new Set(skipped);
    if (next.has(key)) next.delete(key);
    else next.add(key);
    setSkipped(next);
  }

  /** A new category goes to every line with the same name that you didn't change yet (all the "Shopee"). */
  function setCategory(item: ImportItem, category: PurchaseCategory | undefined) {
    if (!category) return;
    const next = { ...edits };
    for (const other of fresh) {
      if (other.key === item.key || (other.plan.name === item.plan.name && !edits[other.key]?.category && !other.asFixed)) {
        next[other.key] = { ...next[other.key], category };
      }
    }
    setEdits(next);
  }

  function setName(item: ImportItem, name: string) {
    setEdits({ ...edits, [item.key]: { ...edits[item.key], name } });
  }

  function add() {
    for (const card of newCards) data.saveCard(card);
    for (const item of chosen) {
      if (item.asFixed) data.saveFixed(item.asFixed);
      else data.savePlan(item.plan);
    }
    // Fixed costs that came with another value: that is their real value in that month.
    for (const actual of fixedActuals(items ?? [])) data.setFixedActual(actual.id, actual.month, actual.cents, 'statement');
    // "Sempre colocar nessa categoria".
    for (const name of always) {
      const item = fresh.find((each) => each.plan.name === name);
      if (item?.plan.category) data.setCategoryRule(name, item.plan.category);
    }
    if (Platform.OS === 'android') {
      const message = chosen.length === 0 ? 'Valor dos fixos atualizado'
        : chosen.length === 1 ? '1 gasto adicionado' : `${chosen.length} gastos adicionados`;
      ToastAndroid.show(message, ToastAndroid.SHORT);
    }
    goBack();
  }

  return (
    <Screen>
      <Header back title="Importar" />

      <Button title={items ? 'Escolher outros arquivos' : 'Escolher arquivos'} kind={items ? 'secondary' : 'dashed'} icon="file"
        onPress={pick} disabled={reading} />
      {!items ? <Small>Faturas do Itaú (.xlsx) e do Nubank (.csv), e o extrato da conta do Itaú (.pdf). Pode escolher vários de uma vez.</Small> : null}
      {reading ? <Small>Lendo…</Small> : null}

      {summary.map((line) => <Body key={line} size={14} weight="semibold">{line}</Body>)}
      {problems.map((line) => <Small key={line} color={colors.negative}>{line}</Small>)}

      {items && fresh.length === 0 && !problems.length ? <Small>Nada novo: tudo isso já está no app.</Small> : null}

      {fresh.length > 0 ? (
        <List>
          {fresh.map((item) => {
            const on = !skipped.has(item.key);
            const count = item.plan.payments.length;
            const detail = item.asFixed
              ? `Gasto fixo até ${shortLabel(item.asFixed.until!)}`
              : count > 1
                ? `${count}x de ${formatMoney(item.plan.payments[0].cents)} · desde ${shortLabel(item.plan.payments[0].month)}`
                : [item.plan.createdAt ? dayLabel(item.plan.createdAt) : '', categoryInfo(data, item.plan.category ?? 'other').name].filter(Boolean).join(' · ');
            const cardName = data.cards.find((card) => card.id === item.plan.cardId)?.name;
            const shown = item.asFixed ? item.plan.payments[0].cents : item.plan.payments.reduce((sum, payment) => sum + payment.cents, 0);
            const opened = open === item.key;
            return (
              <View key={item.key} style={{ opacity: on ? 1 : 0.45 }}>
                <View style={styles.row}>
                  <Pressable onPress={() => toggle(item.key)} hitSlop={10} accessibilityRole="checkbox"
                    accessibilityState={{ checked: on }} accessibilityLabel={on ? `Deixar de fora ${item.plan.name}` : `Incluir ${item.plan.name}`}
                    style={[styles.check, on && styles.checkOn]}>
                    {on ? <Icon name="check" size={14} color={colors.dark} width={3} /> : null}
                  </Pressable>
                  <Pressable onPress={() => setOpen(opened ? null : item.key)} accessibilityRole="button"
                    accessibilityLabel={`Editar ${item.plan.name}, ${formatMoney(shown)}`}
                    style={({ pressed }) => [styles.rowBody, { opacity: pressed ? 0.7 : 1 }]}>
                    <View style={{ flex: 1, gap: 1 }}>
                      <Body size={14} weight="semibold" lines={1}>{item.asFixed?.name ?? item.plan.name}</Body>
                      <Small>{[cardName, detail].filter(Boolean).join(' · ')}</Small>
                    </View>
                    <Body size={14} weight="semibold">{formatMoney(shown)}</Body>
                    <Icon name={opened ? 'close' : 'pencil'} size={14} color={colors.muted} />
                  </Pressable>
                </View>
                {opened ? (
                  <View style={styles.editor}>
                    <Field label="Nome" value={item.asFixed?.name ?? item.plan.name} onChange={(text) => setName(item, text)} />
                    {!item.asFixed ? (
                      <CategoryChips value={item.plan.category === 'debt' ? undefined : item.plan.category}
                        onChange={(next) => setCategory(item, next)} label="Categoria"
                        ruleName={item.plan.name} always={always.has(item.plan.name)}
                        onAlways={(on) => {
                          const next = new Set(always);
                          if (on) next.add(item.plan.name);
                          else next.delete(item.plan.name);
                          setAlways(next);
                        }} />
                    ) : null}
                  </View>
                ) : null}
              </View>
            );
          })}
        </List>
      ) : null}

      {known > 0 ? <Small>{known === 1 ? '1 já estava no app.' : `${known} já estavam no app.`}</Small> : null}
      {fixed.length > 0 ? (
        <Small>Gastos fixos, que já contam: {[...new Set(fixed.map((item) => item.fixedName))].join(', ')}.</Small>
      ) : null}

      {fresh.length > 0 || newActuals.length > 0 ? (
        <Button
          title={chosen.length === 0 && newActuals.length > 0 ? 'Atualizar valor dos fixos'
            : chosen.length === 1 ? 'Adicionar 1 gasto' : `Adicionar ${chosen.length} gastos`}
          onPress={add} disabled={!chosen.length && !newActuals.length} />
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 56 },
  rowBody: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 8 },
  editor: { gap: 12, paddingBottom: 14, paddingLeft: 34 },
  check: {
    width: 22, height: 22, borderRadius: 7, borderWidth: 1.5, borderColor: colors.border,
    alignItems: 'center', justifyContent: 'center',
  },
  checkOn: { backgroundColor: colors.ice, borderColor: colors.ice },
});
