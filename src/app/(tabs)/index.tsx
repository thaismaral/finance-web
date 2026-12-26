import { useEffect, useRef, useState } from 'react';
import { AppState, Platform, Pressable, StyleSheet, TextInput, View, useWindowDimensions, type ScrollViewInstance } from 'react-native';
import { router } from 'expo-router';

import { categoryLook } from '@/components/categoryStyle';
import { Icon, Sparkle } from '@/components/Icon';
import {
  Body, Chips, Header, IconBadge, IconButton, List, Panel, Screen, SectionTitle, ShareBar, Small, Stat, Tip, Title,
} from '@/components/ui';
import {
  byCategory, certainOf, expensesByDate, fixedAlerts, monthSoFar, onlyCard, searchExpenses, spendDetail, topSoFar, type SpendItem,
} from '@/lib/budget';
import { useBackup } from '@/lib/backup';
import { hasNotificationAccess, openNotificationAccess } from '@/lib/bankNotifications';
import { formatMoney } from '@/lib/money';
import { addMonths, currentMonth, dayLabel, monthName, titleLabel } from '@/lib/month';
import { useFinance } from '@/lib/store';
import { colors, palette } from '@/theme';

/** Início: only what really happened in the month: how much you already spent and where it went. */
export default function HomeScreen() {
  const data = useFinance();
  const [month, setMonth] = useState(currentMonth());
  // The bank filter: everything, or only what goes through one card or account.
  const [bank, setBank] = useState<string>('all');
  const bankCard = data.cards.find((card) => card.id === bank);
  const view = bankCard ? onlyCard(data, bankCard.id) : data;

  // What already happened (the forecast is in Projeção). A month ahead shows what is planned for it.
  const today = currentMonth();
  const ahead = month > today;
  const split = monthSoFar(view, month);
  const spent = ahead ? split.pending : split.spent;
  // In alphabetical order, with "Outros" last.
  const groups = byCategory(ahead ? split.later : split.done).sort((a, b) =>
    a.category === 'other' ? 1 : b.category === 'other' ? -1 : categoryLook(data, a.category).name.localeCompare(categoryLook(data, b.category).name, 'pt-BR'));
  const top = topSoFar(view, month);
  const byDate = expensesByDate(view, month);
  // The little magnifier of "Todos os gastos": search a purchase, a day ("19") or a value.
  const [searching, setSearching] = useState(false);
  const [query, setQuery] = useState('');
  const found = searching ? searchExpenses(data, byDate, query) : byDate;
  // Opening the search scrolls "Todos os gastos" to the top of the screen, so the keyboard doesn't cover the search box
  // and the screen doesn't jump while the list gets shorter.
  const scroll = useRef<ScrollViewInstance>(null);
  const allTitleY = useRef(0);
  const { height: screenHeight } = useWindowDimensions();
  function toggleSearch() {
    const opening = !searching;
    setSearching(opening);
    setQuery('');
    if (opening) setTimeout(() => scroll.current?.scrollTo({ y: Math.max(0, allTitleY.current - 12), animated: true }), 50);
  }
  // Warnings only for the month you are in.
  const alerts = month === currentMonth() && !bankCard ? fixedAlerts(data) : [];

  // Whether Finance can read the bank notifications (checked again every time the app comes back).
  const [access, setAccess] = useState(hasNotificationAccess);
  const backup = useBackup();
  const backupLabel = Platform.OS === 'web'
    ? 'Backup'
    : !backup.uri ? 'Backup desligado · ligar' : backup.failed ? 'O backup não funcionou · ver' : 'Backup no Google Drive';
  useEffect(() => {
    const watch = AppState.addEventListener('change', (state) => {
      if (state === 'active') setAccess(hasNotificationAccess());
    });
    return () => watch.remove();
  }, []);

  // How much of what you earn that is (the bar can't go past the end).
  const share = split.income > 0 ? spent / split.income : 0;
  // A month ahead: the part already on the bills (installments and agreements) and the part that is only a forecast.
  const certain = ahead ? certainOf(split.later) : 0;
  const scale = Math.max(split.income, spent, 1);
  const name = monthName(month);
  const where = bankCard ? ` no ${bankCard.name}` : '';
  const heroLabel = ahead ? `Previsto${where} para ${name}` : month < today ? `Gastou${where} em ${name}` : `Já gastou${where} em ${name}`;

  function openItem(item: SpendItem) {
    router.push({ pathname: '/novo', params: item.kind === 'plan' ? { plan: item.id } : { fixed: item.id } });
  }

  return (
    <Screen tabs scrollRef={scroll}>
      <Header
        eyebrow={data.userName ? `Oi, ${data.userName}` : 'Oi'}
        title={titleLabel(month)}
        right={
          <View style={{ flexDirection: 'row', gap: 6 }}>
            {/* The backup (Google Drive): the cloud turns pink when it is off or didn't work. */}
            {Platform.OS === 'android' || Platform.OS === 'web' ? (
              <IconButton small icon="cloud" label={backupLabel} onPress={() => router.push('/backup')}
                iconColor={(Platform.OS === 'web' ? !backup.last : !backup.uri || backup.failed) ? colors.negative : undefined} />
            ) : null}
            <IconButton small icon="back" label="Mês anterior" onPress={() => setMonth(addMonths(month, -1))} />
            <IconButton small icon="next" label="Próximo mês" onPress={() => setMonth(addMonths(month, 1))} />
          </View>
        }
      />

      {data.cards.length > 1 ? (
        <Chips options={[{ value: 'all', label: 'Todos' }, ...data.cards.map((card) => ({ value: card.id, label: card.name }))]}
          selected={[bank]} onToggle={(value) => setBank(value === bank ? 'all' : value)} />
      ) : null}

      <Panel color={colors.grape} style={{ overflow: 'hidden' }}>
        <View style={styles.bigStar} pointerEvents="none">
          <Sparkle size={120} color="rgba(255,255,255,0.22)" />
        </View>
        <View style={{ gap: 2 }}>
          <Body size={13} color={colors.mutedOnGrape}>{heroLabel}</Body>
          <Title size={38}>{formatMoney(spent)}</Title>
          <Body size={13} color={colors.mutedOnGrape}>de {formatMoney(split.income)} que você ganha</Body>
        </View>
        {ahead ? (
          <>
            <View style={styles.barFull}>
              <View style={{ width: `${(certain / scale) * 100}%`, backgroundColor: colors.onHero }} />
              <View style={{ width: `${((spent - certain) / scale) * 100}%`, backgroundColor: palette.butter }} />
            </View>
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <Stat label="Já nas faturas" value={formatMoney(certain)} dot={colors.onHero} color={colors.mutedOnGrape} />
              <Stat label="Previsão (fixos e médias)" value={formatMoney(spent - certain)} dot={palette.butter} color={colors.mutedOnGrape} />
            </View>
          </>
        ) : (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
            <View style={styles.bar}>
              <View style={{ width: `${Math.min(share, 1) * 100}%`, borderRadius: 5, backgroundColor: share > 1 ? palette.butter : colors.onHero }} />
            </View>
            <Body size={14} weight="bold">{Math.round(share * 100)}%</Body>
          </View>
        )}
      </Panel>

      {/* iPhone: opened in Safari instead of the icon on the home screen (there the data is kept apart). */}
      {inSafariTab ? (
        <Tip>Pra usar como app: toque em Compartilhar e depois em “Adicionar à Tela de Início”. Depois abra sempre pelo ícone.</Tip>
      ) : null}
      {data.incomes.length === 0 && data.fixed.length === 0 && data.plans.length === 0 ? (
        <Tip onPress={() => router.navigate('/fixos')}>Comece por Fixos: coloque quanto você ganha e os gastos de todo mês.</Tip>
      ) : null}

      {Platform.OS === 'android' && !access ? (
        <Tip onPress={openNotificationAccess}>
          Toque aqui e ligue o Finance em “Acesso às notificações”: assim eu lanço sozinha as compras do Itaú.
        </Tip>
      ) : null}

      {alerts.map((alert) => (
        <Tip key={alert.item.id} color={ALERT_COLOR} onPress={() => router.navigate('/fixos')}>
          {alert.kind === 'over'
            ? `${alert.item.name}: você já gastou ${formatMoney(alert.spent)}, passou do limite de ${formatMoney(alert.limit)}.`
            : `${alert.item.name}: no ritmo de agora, o mês fecha em ~${formatMoney(alert.pace)}, acima do limite de ${formatMoney(alert.limit)}.`}
        </Tip>
      ))}

      {groups.length > 0 ? (
        <>
          <SectionTitle title={ahead ? 'Para onde vai' : 'Para onde foi'} right={month === today ? 'até hoje' : ahead ? 'previsto' : name} />
          <List>
            {groups.map((group) => {
              const look = categoryLook(data, group.category);
              const label = look.name;
              return (
                <Pressable key={group.category}
                  onPress={() => router.push({ pathname: '/categoria/[id]', params: { id: group.category, month, ...(bankCard ? { card: bankCard.id } : {}) } })}
                  accessibilityRole="button" accessibilityLabel={`${label}, ${formatMoney(group.cents)}`}
                  style={({ pressed }) => [styles.categoryRow, { opacity: pressed ? 0.7 : 1 }]}>
                  <IconBadge icon={look.icon} color={look.color} iconColor={colors.dark} />
                  <View style={{ flex: 1, gap: 6 }}>
                    <View style={styles.categoryTop}>
                      <Body weight="semibold" lines={1} style={{ flex: 1 }}>{label}</Body>
                      <Body size={14} weight="semibold">{formatMoney(group.cents)}</Body>
                    </View>
                    <ShareBar share={group.share} color={look.color} compact />
                  </View>
                  <Icon name="next" size={16} color={colors.muted} />
                </Pressable>
              );
            })}
          </List>

          {top.length > 0 ? <SectionTitle title="Maiores gastos" /> : null}
          {top.length > 0 ? <List>
            {top.map((item, index) => (
              <Pressable key={item.key} onPress={() => openItem(item)} accessibilityRole="button"
                accessibilityLabel={`${item.name}, ${formatMoney(item.cents)}`}
                style={({ pressed }) => [styles.topRow, { opacity: pressed ? 0.7 : 1 }]}>
                <Body size={13} weight="bold" color={colors.accent} style={{ width: 18 }}>{index + 1}</Body>
                <View style={{ flex: 1, gap: 1 }}>
                  <Body size={14} weight="semibold" lines={1}>{item.name}</Body>
                  <Small>{spendDetail(data, item)}</Small>
                </View>
                <Body size={14} weight="semibold">{formatMoney(item.cents)}</Body>
              </Pressable>
            ))}
          </List> : null}

          {byDate.length > 0 ? (
            <>
              <View style={styles.allTitle} onLayout={(event) => { allTitleY.current = event.nativeEvent.layout.y; }}>
                <Title size={19}>Todos os gastos</Title>
                <View style={{ flex: 1 }} />
                <Small>{found.length === 1 ? '1 gasto' : `${found.length} gastos`}</Small>
                <Pressable onPress={toggleSearch} hitSlop={8}
                  accessibilityRole="button" accessibilityLabel={searching ? 'Fechar a busca' : 'Buscar um gasto'}
                  style={({ pressed }) => [styles.searchButton, searching && styles.searchButtonOn, { opacity: pressed ? 0.7 : 1 }]}>
                  <Icon name={searching ? 'close' : 'search'} size={16} color={searching ? colors.dark : colors.text} />
                </Pressable>
              </View>
              {searching ? (
                <View style={styles.searchBox}>
                  <Icon name="search" size={16} color={colors.muted} />
                  <TextInput value={query} onChangeText={setQuery} autoFocus placeholder="Nome, dia ou valor"
                    placeholderTextColor={colors.muted} style={styles.searchInput} returnKeyType="search"
                    accessibilityLabel="Buscar nos gastos do mês" />
                </View>
              ) : null}
              {found.length === 0 ? <Small>Nada encontrado.</Small> : null}
              {found.length > 0 ? <List>
                {found.map((item) => (
                  <Pressable key={item.key} onPress={() => openItem(item)} accessibilityRole="button"
                    accessibilityLabel={`${item.name}, ${formatMoney(item.cents)}`}
                    style={({ pressed }) => [styles.topRow, { opacity: pressed ? 0.7 : 1 }]}>
                    <View style={styles.dateBox}>
                      <Body size={12} weight="semibold" color={item.createdAt ? colors.text : colors.muted}>
                        {item.createdAt ? dayLabel(item.createdAt) : '—'}
                      </Body>
                    </View>
                    <View style={{ flex: 1, gap: 1 }}>
                      <Body size={14} weight="semibold" lines={1}>{item.name}</Body>
                      <Small>{spendDetail(data, item)}</Small>
                    </View>
                    <Body size={14} weight="semibold">{formatMoney(item.cents)}</Body>
                  </Pressable>
                ))}
              </List> : null}
              {/* Room below the list while searching, so it can stay at the top even when few expenses are found. */}
              {searching ? <View style={{ height: screenHeight }} /> : null}
            </>
          ) : null}
        </>
      ) : (
        <Small>{ahead ? 'Nada previsto pra este mês.' : 'Nenhum gasto ainda.'}</Small>
      )}

      {Platform.OS === 'android' && access ? (
        <Pressable onPress={() => router.push('/notificacoes')} accessibilityRole="link" style={styles.logLink}>
          <Small>Notificações dos bancos que eu li</Small>
        </Pressable>
      ) : null}
    </Screen>
  );
}

/** On the iPhone, opened as a page of Safari (not from the icon on the home screen). */
const inSafariTab = Platform.OS === 'web' && typeof navigator !== 'undefined'
  && /iPhone|iPad|iPod/.test(navigator.userAgent) && !(navigator as Navigator & { standalone?: boolean }).standalone;

/** A light pink, so the warning stands out from the blue tips. */
const ALERT_COLOR = '#FFE3EA';

const styles = StyleSheet.create({
  bigStar: { position: 'absolute', right: -24, top: -24 },
  bar: { flex: 1, flexDirection: 'row', height: 10, borderRadius: 5, overflow: 'hidden', backgroundColor: 'rgba(255,255,255,0.35)' },
  barFull: { flexDirection: 'row', height: 10, borderRadius: 5, overflow: 'hidden', backgroundColor: 'rgba(255,255,255,0.35)' },
  categoryRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12 },
  categoryTop: { flexDirection: 'row', alignItems: 'baseline', gap: 8 },
  logLink: { alignSelf: 'center', paddingVertical: 12, paddingHorizontal: 16 },
  allTitle: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  searchButton: { width: 30, height: 30, borderRadius: 15, backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center' },
  searchButtonOn: { backgroundColor: colors.ice },
  searchBox: {
    flexDirection: 'row', alignItems: 'center', gap: 8, height: 44, borderRadius: 14, paddingHorizontal: 14,
    backgroundColor: colors.surface, marginTop: -6,
  },
  searchInput: { flex: 1, color: colors.text, fontSize: 15, fontFamily: 'DMSans-Regular', paddingVertical: 0 },
  dateBox: { width: 46, height: 36, borderRadius: 11, backgroundColor: colors.tint, alignItems: 'center', justifyContent: 'center' },
  topRow: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 56, paddingVertical: 8 },
});
