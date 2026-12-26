import { useState } from 'react';
import { View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';

import { CategoryChips } from '@/components/CategoryChips';
import {
  Body, Button, Chips, ConfirmDialog, Field, Header, IconButton, MonthPicker, Panel, Screen, Segmented, Small, SwitchRow, Tip, goBack,
} from '@/components/ui';
import { equalPayments, sortedPayments } from '@/lib/budget';
import { canGatherPurchases, categoryInfo, fixedCategory, ruledCategory } from '@/lib/categories';
import { formatMoney, moneyForInput, parseMoney } from '@/lib/money';
import { addMonths, currentMonth, shortLabel, type Month } from '@/lib/month';
import { useFinance } from '@/lib/store';
import { newId, type FixedIcon, type PayKind, type PlanCategory, type PurchaseCategory } from '@/lib/types';
import { colors } from '@/theme';

type Kind = 'ganho' | 'fixo' | 'parcela';

const PAY_KINDS: { value: PayKind; label: string }[] = [
  { value: 'credit', label: 'Crédito' },
  { value: 'debit', label: 'Débito' },
];

/** Old expenses saved as "Conta corrente" or "Acordo" keep that type (shown only while editing them). */
const OLD_KINDS: Partial<Record<PayKind, string>> = { checking: 'Conta corrente', agreement: 'Acordo' };

/** Picks an icon from the name of a fixed cost. */
function guessIcon(name: string): FixedIcon {
  const text = name.toLowerCase();
  const rules: [FixedIcon, string[]][] = [
    ['heart', ['academia', 'terapia', 'nutri', 'saúde', 'saude', 'médico', 'medico', 'plano']],
    ['bus', ['transporte', 'ônibus', 'onibus', 'uber', 'gasolina', 'metrô', 'carro']],
    ['music', ['spotify', 'música', 'musica', 'deezer', 'netflix', 'streaming']],
    ['phone', ['vivo', 'claro', 'tim', 'celular', 'internet', 'telefone']],
    ['food', ['comida', 'mercado', 'ifood', 'restaurante', 'almoço', 'almoco']],
    ['cloud', ['google', 'icloud', 'drive', 'nuvem', 'dropbox', 'claude', 'chatgpt', 'assinatura']],
    ['home', ['aluguel', 'casa', 'condomínio', 'condominio', 'luz', 'água', 'agua']],
  ];
  return rules.find(([, words]) => words.some((word) => text.includes(word)))?.[0] ?? 'calendar';
}

/**
 * Novo lançamento: adds (or edits) an income, a fixed cost or an installment plan.
 * Opened with ?tipo=ganho|fixo|parcela to start on a type,
 * or with ?plan=, ?income= or ?fixed= to edit one that exists.
 */
export default function EntryScreen() {
  const params = useLocalSearchParams<{ tipo?: Kind; plan?: string; income?: string; fixed?: string; card?: string }>();
  const data = useFinance();
  const today = currentMonth();

  const editingPlan = params.plan ? data.plans.find((plan) => plan.id === params.plan) : undefined;
  const editingIncome = params.income ? data.incomes.find((income) => income.id === params.income) : undefined;
  const editingFixed = params.fixed ? data.fixed.find((item) => item.id === params.fixed) : undefined;
  const editing = editingPlan ?? editingIncome ?? editingFixed;

  const firstKind: Kind = editingPlan ? 'parcela' : editingIncome ? 'ganho' : editingFixed ? 'fixo' : params.tipo ?? 'parcela';
  const planPayments = editingPlan ? sortedPayments(editingPlan) : [];
  const planVaries = planPayments.some((payment) => payment.cents !== planPayments[0].cents);

  const [kind, setKind] = useState<Kind>(firstKind);
  const [step, setStep] = useState<'form' | 'months'>('form');
  const [name, setName] = useState(editing?.name ?? '');
  const [value, setValue] = useState(() => {
    if (editingPlan) return moneyForInput(planPayments[0]?.cents ?? 0);
    if (editingIncome) return moneyForInput(editingIncome.cents);
    if (editingFixed && !editingFixed.varies) return moneyForInput(editingFixed.cents);
    return '';
  });
  const [errors, setErrors] = useState<Record<string, string>>({});

  // Income
  const [monthly, setMonthly] = useState(editingIncome?.monthly ?? true);
  const [from, setFrom] = useState<Month>(editingIncome?.from ?? today);
  const [until, setUntil] = useState<Month | undefined>(editingIncome?.until);

  // Fixed cost
  const [varies, setVaries] = useState(editingFixed?.varies ?? false);
  const [min, setMin] = useState(editingFixed?.varies ? moneyForInput(editingFixed.minCents) : '');
  const [max, setMax] = useState(editingFixed?.varies ? moneyForInput(editingFixed.maxCents) : '');
  const [fixedCard, setFixedCard] = useState<string | undefined>(editingFixed?.cardId);
  const [fixedPay, setFixedPay] = useState<'credit' | 'debit'>(editingFixed?.payKind ?? 'credit');
  const [collects, setCollects] = useState<boolean | undefined>(editingFixed?.collects);
  const [fixedPick, setFixedPick] = useState<PurchaseCategory | undefined>(editingFixed?.category === 'debt' ? undefined : editingFixed?.category);

  // Installments
  const [cardId, setCardId] = useState(editingPlan?.cardId ?? params.card ?? data.cards[0]?.id ?? '');
  const [payKind, setPayKind] = useState<PayKind>(editingPlan?.kind ?? 'credit');
  const [category, setCategory] = useState<PlanCategory | undefined>(editingPlan?.category);
  // "Sempre colocar <nome> nessa categoria".
  const [always, setAlways] = useState(false);
  // A fixed cost that ends ("só por 4 meses"): after this month it leaves the accounts by itself.
  const [fixedUntil, setFixedUntil] = useState<Month | undefined>(editingFixed?.until);
  const payKinds = editingPlan && OLD_KINDS[editingPlan.kind]
    ? [...PAY_KINDS, { value: editingPlan.kind, label: OLD_KINDS[editingPlan.kind]! }]
    : PAY_KINDS;
  const [count, setCount] = useState(String(planPayments.length || 1));
  const [first, setFirst] = useState<Month>(planPayments[0]?.month ?? today);
  const [perMonth, setPerMonth] = useState(planVaries);
  const [monthValues, setMonthValues] = useState<string[]>(planPayments.map((payment) => moneyForInput(payment.cents)));

  const countNumber = Math.min(120, Math.max(1, parseInt(count, 10) || 1));
  const months = Array.from({ length: countNumber }, (_, index) => addMonths(first, index));
  // "Valor muda a cada mês" only counts with more than one installment.
  const variesNow = perMonth && countNumber > 1;

  // Opened from a specific button ("Adicionar gasto fixo", the + of incomes...): only that type, no type picker.
  const fixedKind = !!editing || !!params.tipo;
  const title = editing
    ? { ganho: 'Editar ganho', fixo: 'Editar gasto fixo', parcela: 'Editar gasto' }[kind]
    : fixedKind
      ? { ganho: 'Novo ganho', fixo: 'Novo gasto fixo', parcela: 'Novo gasto' }[kind]
      : 'Novo lançamento';

  // Fixed cost: its drawing (from the name) says its category. Costs of a category you buy in (food, transport...)
  // can be filled by your purchases of that category.
  const fixedIcon = editingFixed && editingFixed.name === name.trim() ? editingFixed.icon : guessIcon(name);
  const fixedCat = fixedCategory(fixedIcon);
  const canCollect = canGatherPurchases(fixedCat);
  const gathers = canCollect && (collects ?? varies);
  // A cost with a set value goes in the category you pick; the drawing gives the first guess.
  const fixedChosen: PurchaseCategory = fixedPick ?? (fixedCat as PurchaseCategory);

  // ---------- Saving ----------

  function save() {
    const problems: Record<string, string> = {};
    if (!name.trim()) problems.name = 'Dê um nome.';
    const cents = parseMoney(value);

    if (kind === 'ganho') {
      if (cents === null || cents === 0) problems.value = 'Digite um valor, como 2.568,00.';
      if (monthly && until && until < from) problems.until = 'Tem que ser depois do início.';
      setErrors({ ...problems });
      if (Object.keys(problems).length) return;
      data.saveIncome({
        id: editingIncome?.id ?? newId(), name: name.trim(), cents: cents!, monthly, from,
        until: monthly ? until : undefined,
      });
    }

    if (kind === 'fixo') {
      const minCents = parseMoney(min);
      const maxCents = parseMoney(max);
      if (varies) {
        if (minCents === null) problems.min = 'Digite o mínimo.';
        if (maxCents === null) problems.max = 'Digite o máximo.';
        if (minCents !== null && maxCents !== null && maxCents < minCents) problems.max = 'O máximo é menor que o mínimo.';
      } else if (cents === null || cents === 0) {
        problems.value = 'Digite um valor, como 100,00.';
      }
      if (fixedUntil && fixedUntil < (editingFixed?.from ?? today)) problems.fixedUntil = 'O fim tem que ser depois do começo.';
      setErrors({ ...problems });
      if (Object.keys(problems).length) return;
      data.saveFixed({
        id: editingFixed?.id ?? newId(),
        name: name.trim(),
        icon: fixedIcon,
        cents: varies ? Math.round((minCents! + maxCents!) / 2) : cents!,
        varies,
        minCents: varies ? minCents! : 0,
        maxCents: varies ? maxCents! : 0,
        from: editingFixed?.from ?? today,
        until: fixedUntil,
        cardId: gathers ? undefined : fixedCard,
        payKind: fixedCard && !gathers ? fixedPay : undefined,
        collects: canCollect ? collects ?? varies : undefined,
        // An agreement stays a debt unless you pick another category.
        category: gathers ? undefined : !fixedPick && editingFixed?.category === 'debt' ? 'debt' : fixedChosen,
      });
    }

    if (kind === 'parcela') {
      if (!cardId) problems.card = 'Escolha onde (ou cadastre um cartão).';
      let payments;
      if (variesNow) {
        const values = months.map((_, index) => parseMoney(monthValues[index] ?? ''));
        if (values.some((item) => item === null)) problems.months = 'Preencha o valor de todos os meses.';
        payments = months.map((month, index) => ({ month, cents: values[index] ?? 0 }));
      } else {
        if (cents === null || cents === 0) problems.value = 'Digite o valor da parcela.';
        payments = equalPayments(cents ?? 0, countNumber, first);
      }
      setErrors({ ...problems });
      if (problems.months) setStep('months');
      if (Object.keys(problems).length) return;
      // With no category picked, a rule you made for that name ("sempre colocar") decides.
      const chosen = category ?? ruledCategory(data, name);
      if (always && category && name.trim()) data.setCategoryRule(name, category);
      data.savePlan({
        // New expenses with no category go to "Outros". Old ones keep no category until you pick one.
        id: editingPlan?.id ?? newId(), name: name.trim(), cardId, kind: payKind, payments,
        category: chosen ?? (editingPlan ? undefined : 'other'),
        createdAt: editingPlan ? editingPlan.createdAt : new Date().toISOString(),
        insideFixed: editingPlan?.insideFixed,
      });
    }

    goBack();
  }

  const [askDelete, setAskDelete] = useState(false);

  function deleteNow() {
    setAskDelete(false);
    if (editingPlan) data.deletePlan(editingPlan.id);
    if (editingIncome) data.deleteIncome(editingIncome.id);
    if (editingFixed) data.deleteFixed(editingFixed.id);
    goBack();
  }

  function togglePerMonth(on: boolean) {
    setPerMonth(on);
    if (on) {
      setMonthValues(months.map((_, index) => monthValues[index] || value));
      setStep('months');
    }
  }

  // ---------- Month by month values ----------

  if (step === 'months') {
    const total = months.reduce((sum, _, index) => sum + (parseMoney(monthValues[index] ?? '') ?? 0), 0);
    return (
      <Screen>
        <Header eyebrow={name.trim() || 'Parcela'} title="Valor de cada mês"
          right={<IconButton icon="close" label="Voltar ao formulário" onPress={() => setStep('form')} />} />
        <Small>Digite mês a mês.</Small>
        <View style={{ gap: 10 }}>
          {months.map((month, index) => (
            <View key={month} style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
              <Body weight="semibold" style={{ width: 64 }}>{shortLabel(month)}</Body>
              <Field grow label="" value={monthValues[index] ?? ''} keyboard="decimal-pad" placeholder="R$ 0,00"
                onChange={(text) => setMonthValues((old) => {
                  const copy = [...old];
                  copy[index] = text;
                  return copy;
                })} />
            </View>
          ))}
        </View>
        {errors.months ? <Small color={colors.negative}>{errors.months}</Small> : null}
        <Panel color={colors.grape} style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
          <Body color={colors.mutedOnGrape}>Total</Body>
          <Body weight="bold">{formatMoney(total)}</Body>
        </Panel>
        <Button title="Pronto" onPress={() => setStep('form')} />
      </Screen>
    );
  }

  // ---------- The form ----------

  return (
    <Screen>
      <Header title={title} right={<IconButton icon="close" label="Fechar" onPress={goBack} />} />

      {!fixedKind ? (
        <Segmented value={kind} onChange={(next) => { setKind(next); setErrors({}); }}
          options={[{ value: 'ganho', label: 'Ganho' }, { value: 'fixo', label: 'Gasto fixo' }, { value: 'parcela', label: 'Gasto' }]} />
      ) : null}

      <Field label="Nome" value={name} onChange={setName} error={errors.name}
        placeholder={{ ganho: 'Ex.: Estágio', fixo: 'Ex.: Vivo, Transporte', parcela: 'Ex.: Notebook' }[kind]} />

      {kind === 'ganho' ? (
        <>
          <Field label="Valor" value={value} onChange={setValue} keyboard="decimal-pad" placeholder="R$ 0,00" big error={errors.value} />
          <SwitchRow title="Entra todo mês" subtitle={monthly ? undefined : 'Desligado: entra uma vez só'} value={monthly} onChange={setMonthly} />
          <View style={{ flexDirection: 'row', gap: 10 }}>
            <MonthPicker label={monthly ? 'A partir de' : 'Quando entra'} value={from} onChange={(month) => month && setFrom(month)} />
            {monthly ? (
              <MonthPicker label="Recebo até" value={until} onChange={setUntil} emptyLabel="Sem data" allowEmpty />
            ) : null}
          </View>
          {monthly ? <Small>{until ? 'Toque no mês do "Recebo até" pra tirar a data.' : 'Sem data de fim: conta em todos os meses.'}</Small> : null}
          {errors.until ? <Small color={colors.negative}>{errors.until}</Small> : null}
        </>
      ) : null}

      {kind === 'fixo' ? (
        <>
          {!varies ? (
            <Field label="Valor por mês" value={value} onChange={setValue} keyboard="decimal-pad" placeholder="R$ 0,00" big error={errors.value} />
          ) : null}
          <SwitchRow title="O valor varia" subtitle="Ligado: informe o mínimo e o máximo" value={varies} onChange={setVaries} />
          {varies ? (
            <View style={{ flexDirection: 'row', gap: 10 }}>
              <Field grow label="Mínimo" value={min} onChange={setMin} keyboard="decimal-pad" placeholder="R$ 200,00" error={errors.min} />
              <Field grow label="Máximo" value={max} onChange={setMax} keyboard="decimal-pad" placeholder="R$ 300,00" error={errors.max} />
            </View>
          ) : null}
          {varies ? <Small>Nas contas ele entra pelo meio da faixa.</Small> : null}
          {canCollect ? (
            <SwitchRow title={`Juntar aqui as compras de ${categoryInfo(data, fixedCat).name}`}
              subtitle={`Cada compra de ${categoryInfo(data, fixedCat).name} que você lançar vai somando neste gasto`}
              value={collects ?? varies} onChange={setCollects} />
          ) : null}
          {/* A cost filled by purchases is its category itself ("Comida"); the others go in the one you pick. */}
          {!gathers ? (
            <CategoryChips value={!fixedPick && editingFixed?.category === 'debt' ? undefined : fixedChosen}
              onChange={(next) => next && setFixedPick(next)} label="Categoria" />
          ) : null}
          {/* A cost filled by purchases (food, transport) has no card: each purchase can be on a different one. */}
          {/* With no card yet (all data erased), the button to create one shows in its place. */}
          {!gathers ? (
            <View style={{ gap: 12 }}>
              <Chips
                options={data.cards.map((card) => ({ value: card.id, label: card.name }))}
                selected={fixedCard ? [fixedCard] : []}
                onToggle={(id) => setFixedCard(id === fixedCard ? undefined : id)}
                extra={{ label: data.cards.length ? '+ Outro' : '+ Cadastrar cartão', onPress: () => router.push('/cartoes/novo') }}
              />
              {fixedCard ? (
                <Segmented<'credit' | 'debit'> value={fixedPay} onChange={setFixedPay}
                  options={[{ value: 'credit', label: 'Crédito' }, { value: 'debit', label: 'Débito' }]} />
              ) : null}
            </View>
          ) : null}
          <MonthPicker label="Até" value={fixedUntil} onChange={setFixedUntil} emptyLabel="Sem fim" allowEmpty />
          {errors.fixedUntil ? <Small color={colors.negative}>{errors.fixedUntil}</Small> : null}
        </>
      ) : null}

      {kind === 'parcela' ? (
        <>
          {!variesNow ? (
            <Field label={countNumber > 1 ? 'Valor de cada parcela' : 'Valor'} value={value} onChange={setValue} keyboard="decimal-pad" placeholder="R$ 0,00" big error={errors.value} />
          ) : null}
          <View style={{ gap: 8 }}>
            <Small>Onde</Small>
            <Chips
              options={data.cards.map((card) => ({ value: card.id, label: card.name }))}
              selected={[cardId]}
              onToggle={setCardId}
              extra={{ label: '+ Outro', onPress: () => router.push('/cartoes/novo') }}
            />
            {errors.card ? <Small color={colors.negative}>{errors.card}</Small> : null}
          </View>
          <View style={{ gap: 8 }}>
            <Small>Tipo</Small>
            <Chips options={payKinds} selected={[payKind]} onToggle={setPayKind} />
          </View>
          <CategoryChips value={category === 'debt' ? undefined : category} onChange={setCategory} label="Com o quê? (opcional)"
            ruleName={name} always={always} onAlways={setAlways} />
          <View style={{ flexDirection: 'row', gap: 10 }}>
            <Field grow label="Nº de parcelas" value={count} onChange={(text) => setCount(text.replace(/\D/g, ''))} keyboard="number-pad" placeholder="1" />
            <MonthPicker label="Primeira parcela" value={first} onChange={(month) => month && setFirst(month)} />
          </View>
          {/* Only for more than one installment: a single purchase has just one value. */}
          {countNumber > 1 ? (
            <SwitchRow title="Valor muda a cada mês" subtitle="Digite mês a mês" value={perMonth} onChange={togglePerMonth} />
          ) : null}
          {variesNow ? (
            <Button title={`Ver os ${countNumber} valores`} kind="secondary" onPress={() => setStep('months')} />
          ) : null}
          <Tip>
            {countNumber === 1
              ? `Compra única: entra nas contas de ${shortLabel(first)}.`
              : `${countNumber} parcelas, de ${shortLabel(first)} até ${shortLabel(months[months.length - 1])}.`}
          </Tip>
        </>
      ) : null}

      <Button title="Salvar" onPress={save} icon={undefined} />
      {editing ? <Button title="Apagar" kind="danger" icon="trash" onPress={() => setAskDelete(true)} /> : null}
      <ConfirmDialog
        visible={askDelete}
        title={`Apagar "${editing?.name ?? ''}"?`}
        message="Some das contas e da projeção. Não dá pra desfazer."
        onCancel={() => setAskDelete(false)}
        onConfirm={deleteNow}
      />
    </Screen>
  );
}
