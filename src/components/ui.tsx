import { createContext, useContext, useState } from 'react';
import {
  Modal, Pressable, ScrollView, StyleSheet, Switch, Text, TextInput, View,
  type KeyboardTypeOptions, type ScrollViewInstance, type StyleProp, type TextStyle, type ViewStyle,
} from 'react-native';
import { router } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { addMonths, currentMonth, shortLabel, type Month } from '@/lib/month';
import type { Card } from '@/lib/types';
import { cardColor, colors, fonts } from '@/theme';
import { SvgXml } from 'react-native-svg';

import { cardIconSvg } from './cardIcons';
import { Icon, Sparkle, type IconName } from './Icon';

/** Building blocks reused by every screen. */

/** The text colors of where the text is: dark on white, white on the coral cards. */
const Ink = createContext<{ text: string; muted: string }>({ text: colors.text, muted: colors.muted });

// ---------- Text ----------

export function Title({ children, size = 26, style, lines }: { children: React.ReactNode; size?: number; style?: StyleProp<TextStyle>; lines?: number }) {
  // With "lines", a text too long gets a little smaller instead of breaking into another line.
  const ink = useContext(Ink);
  return (
    <Text numberOfLines={lines} adjustsFontSizeToFit={!!lines} minimumFontScale={0.8}
      style={[{ fontFamily: fonts.title, fontSize: size, color: ink.text }, style]}>{children}</Text>
  );
}

export function Body({ children, size = 15, color, weight = 'regular', style, lines }: {
  children: React.ReactNode;
  size?: number;
  color?: string;
  weight?: 'regular' | 'semibold' | 'bold';
  style?: StyleProp<TextStyle>;
  lines?: number;
}) {
  const ink = useContext(Ink);
  return (
    <Text numberOfLines={lines} style={[{ fontFamily: fonts[weight], fontSize: size, color: color ?? ink.text }, style]}>
      {children}
    </Text>
  );
}

export function Small({ children, color, style }: { children: React.ReactNode; color?: string; style?: StyleProp<TextStyle> }) {
  const ink = useContext(Ink);
  return <Body size={12} color={color ?? ink.muted} style={style}>{children}</Body>;
}

// ---------- Screens ----------

/**
 * A scrolling screen with the app's background.
 * `tabs`: screens of the bottom bar (the bar already keeps clear of the phone's buttons).
 */
export function Screen({ children, tabs, scrollRef }: { children: React.ReactNode; tabs?: boolean; scrollRef?: React.Ref<ScrollViewInstance> }) {
  const insets = useSafeAreaInsets();
  return (
    <ScrollView
      ref={scrollRef}
      style={{ flex: 1, backgroundColor: colors.background }}
      contentContainerStyle={{ paddingTop: insets.top + 20, paddingHorizontal: 20, paddingBottom: tabs ? 40 : insets.bottom + 24, gap: 16 }}
      keyboardShouldPersistTaps="handled"
    >
      {children}
    </ScrollView>
  );
}

/** Small text on top and the screen's name below it, with something optional on the right. */
export function Header({ eyebrow, title, right, back }: { eyebrow?: string; title: string; right?: React.ReactNode; back?: boolean }) {
  return (
    <View style={styles.headerRow}>
      {back && <IconButton icon="back" label="Voltar" onPress={() => goBack()} />}
      <View style={{ flex: 1, gap: 2 }}>
        {eyebrow ? <Body size={13} color={colors.muted}>{eyebrow}</Body> : null}
        <Title lines={1}>{title}</Title>
      </View>
      {right}
    </View>
  );
}

/** Goes back, or to the home screen when there is nowhere to go back to (opened from the widget). */
export function goBack() {
  if (router.canGoBack()) router.back();
  else router.replace('/');
}

// ---------- Boxes ----------

export function Panel({ children, color = colors.surface, style }: { children: React.ReactNode; color?: string; style?: StyleProp<ViewStyle> }) {
  const box = <View style={[styles.panel, { backgroundColor: color }, color === colors.surface && styles.panelLine, style]}>{children}</View>;
  // On the coral cards the text is white.
  return color === colors.grape ? <Ink.Provider value={{ text: colors.onHero, muted: colors.mutedOnGrape }}>{box}</Ink.Provider> : box;
}

/** A list inside a rounded box, with thin lines between the rows. */
export function List({ children }: { children: React.ReactNode }) {
  const rows = (Array.isArray(children) ? children.flat() : [children]).filter(Boolean);
  return (
    <View style={styles.list}>
      {rows.map((row, index) => (
        <View key={index} style={index < rows.length - 1 ? styles.listLine : undefined}>{row}</View>
      ))}
    </View>
  );
}

/** A row: thing on the left, texts in the middle, things on the right. */
export function Row({ left, title, subtitle, right, onPress, label }: {
  left?: React.ReactNode;
  title: string;
  subtitle?: string;
  right?: React.ReactNode;
  onPress?: () => void;
  label?: string;
}) {
  const content = (
    <View style={styles.row}>
      {left}
      <View style={{ flex: 1, gap: 2 }}>
        <Body weight="semibold" lines={2}>{title}</Body>
        {subtitle ? <Small>{subtitle}</Small> : null}
      </View>
      {right}
    </View>
  );
  if (!onPress) return content;
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={label ?? title}
      style={({ pressed }) => ({ opacity: pressed ? 0.7 : 1 })}>
      {content}
    </Pressable>
  );
}

/** The colored square of a card: its drawing, or its two letters. */
export function CardBadge({ card, size = 36 }: { card: Pick<Card, 'short' | 'color' | 'icon'>; size?: number }) {
  const color = cardColor(card.color);
  const svg = cardIconSvg(card.icon, color.icon);
  return (
    <View style={[styles.badge, { width: size, height: size, borderRadius: size / 3, backgroundColor: color.background }]}>
      {svg ? <SvgXml xml={svg} width={size * 0.56} height={size * 0.56} />
        : <Body size={size / 3} weight="bold" color={color.text}>{card.short}</Body>}
    </View>
  );
}

/** An icon inside a small square. */
export function IconBadge({ icon, color = colors.tint, iconColor = colors.accent }: { icon: IconName; color?: string; iconColor?: string }) {
  return (
    <View style={[styles.badge, { width: 36, height: 36, borderRadius: 12, backgroundColor: color }]}>
      <Icon name={icon} size={18} color={iconColor} />
    </View>
  );
}

/** A label above a big value. */
export function Stat({ label, value, dot, color = colors.mutedOnGrape }: { label: string; value: string; dot?: string; color?: string }) {
  return (
    <View style={{ flex: 1, gap: 2 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
        {dot ? <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: dot }} /> : null}
        <Body size={11} color={color}>{label}</Body>
      </View>
      <Body weight="semibold" lines={1}>{value}</Body>
    </View>
  );
}

/** A thin bar showing a part of the month, with "39% do mês" (or another label) on the right. */
export function ShareBar({ share, color, label = 'do mês', compact }: { share: number; color: string; label?: string; compact?: boolean }) {
  const percent = Math.round(share * 100);
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}
      accessible accessibilityLabel={`${percent}% ${label}`}>
      <View style={styles.shareTrack}>
        <View style={{ width: `${Math.min(100, Math.max(share * 100, 1.5))}%`, height: 6, borderRadius: 3, backgroundColor: color }} />
      </View>
      {compact ? (
        <Body size={12} color={colors.muted} style={{ minWidth: 34, textAlign: 'right' }}>{percent}%</Body>
      ) : (
        <Body size={12} color={colors.muted}>
          <Body size={12} weight="semibold">{percent}%</Body> {label}
        </Body>
      )}
    </View>
  );
}

/** A tip with the little star. */
export function Tip({ children, color = colors.dusk, onPress }: { children: React.ReactNode; color?: string; onPress?: () => void }) {
  const box = (
    <View style={[styles.tip, { backgroundColor: color }]}>
      <Sparkle size={20} color={colors.ice} />
      <Body size={13} style={{ flex: 1, lineHeight: 19 }}>{children}</Body>
    </View>
  );
  return onPress ? <Pressable onPress={onPress} accessibilityRole="button">{box}</Pressable> : box;
}

export function Note({ children }: { children: React.ReactNode }) {
  return (
    <View style={{ flexDirection: 'row', gap: 10, paddingHorizontal: 4 }}>
      <Sparkle size={16} color={colors.accent} />
      <Small style={{ flex: 1, lineHeight: 18 }}>{children}</Small>
    </View>
  );
}

export function SectionTitle({ title, right }: { title: string; right?: string }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between' }}>
      <Title size={19}>{title}</Title>
      {right ? <Small>{right}</Small> : null}
    </View>
  );
}

// ---------- Buttons ----------

export function IconButton({ icon, label, onPress, color = colors.surface, iconColor, small }: {
  icon: IconName; label: string; onPress: () => void; color?: string; iconColor?: string;
  /** A smaller button, for headers with many of them. */
  small?: boolean;
}) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={label} hitSlop={small ? 6 : 4}
      style={({ pressed }) => [styles.iconButton, small && styles.iconButtonSmall, { backgroundColor: color, opacity: pressed ? 0.7 : 1 }]}>
      <Icon name={icon} size={small ? 17 : 20} color={iconColor} />
    </Pressable>
  );
}

export function Button({ title, onPress, kind = 'primary', icon, disabled }: {
  title: string;
  onPress: () => void;
  kind?: 'primary' | 'secondary' | 'dashed' | 'danger';
  icon?: IconName;
  disabled?: boolean;
}) {
  const look = {
    primary: { box: { backgroundColor: colors.accent }, text: colors.dark },
    secondary: { box: { backgroundColor: colors.surface }, text: colors.text },
    dashed: { box: { borderWidth: 1.5, borderStyle: 'dashed' as const, borderColor: colors.border }, text: colors.accent },
    danger: { box: {}, text: colors.negative },
  }[kind];
  return (
    <Pressable onPress={onPress} disabled={disabled} accessibilityRole="button" accessibilityState={{ disabled }}
      style={({ pressed }) => [styles.button, look.box, { opacity: disabled ? 0.45 : pressed ? 0.75 : 1 }]}>
      {icon ? <Icon name={icon} size={19} color={look.text} /> : null}
      <Body size={16} weight="bold" color={look.text}>{title}</Body>
    </Pressable>
  );
}

/** The round "paid" button of each bill. */
export function PaidCircle({ paid, onPress, label }: { paid: boolean; onPress: () => void; label: string }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="checkbox" accessibilityState={{ checked: paid }}
      accessibilityLabel={label} hitSlop={10}
      style={[styles.paid, paid && { backgroundColor: colors.ice, borderColor: colors.ice }]}>
      {paid ? <Icon name="check" size={15} color={colors.dark} width={3} /> : null}
    </Pressable>
  );
}

/** Pills you pick one (or more) of. */
export function Chips<T extends string>({ options, selected, onToggle, extra }: {
  options: { value: T; label: string }[];
  selected: T[];
  onToggle: (value: T) => void;
  extra?: { label: string; onPress: () => void };
}) {
  return (
    <View style={styles.chips}>
      {options.map((option) => {
        const on = selected.includes(option.value);
        return (
          <Pressable key={option.value} onPress={() => onToggle(option.value)} accessibilityRole="button"
            accessibilityState={{ selected: on }}
            style={[styles.chip, on ? { backgroundColor: colors.accent, borderColor: colors.accent } : null]}>
            <Body size={13} weight={on ? 'bold' : 'regular'} color={on ? colors.dark : colors.text}>{option.label}</Body>
          </Pressable>
        );
      })}
      {extra ? (
        <Pressable onPress={extra.onPress} accessibilityRole="button" style={[styles.chip, { borderStyle: 'dashed' }]}>
          <Body size={13} color={colors.ice}>{extra.label}</Body>
        </Pressable>
      ) : null}
    </View>
  );
}

/** Buttons side by side where only one is on. */
export function Segmented<T extends string>({ options, value, onChange }: {
  options: { value: T; label: string }[];
  value: T;
  onChange: (value: T) => void;
}) {
  return (
    <View style={styles.segmented}>
      {options.map((option) => {
        const on = option.value === value;
        return (
          <Pressable key={option.value} onPress={() => onChange(option.value)} accessibilityRole="button"
            accessibilityState={{ selected: on }}
            style={[styles.segment, on && { backgroundColor: colors.accent }]}>
            <Body size={14} weight={on ? 'bold' : 'regular'} color={on ? colors.dark : colors.muted} lines={1}>{option.label}</Body>
          </Pressable>
        );
      })}
    </View>
  );
}

/** A row with an on/off switch. */
export function SwitchRow({ title, subtitle, value, onChange }: { title: string; subtitle?: string; value: boolean; onChange: (value: boolean) => void }) {
  return (
    <Pressable onPress={() => onChange(!value)} accessibilityRole="switch" accessibilityState={{ checked: value }}
      style={[styles.panel, styles.switchRow]}>
      <View style={{ flex: 1, gap: 2 }}>
        <Body size={14} weight="semibold">{title}</Body>
        {subtitle ? <Small>{subtitle}</Small> : null}
      </View>
      <Switch value={value} onValueChange={onChange}
        trackColor={{ false: colors.grape, true: colors.accent }} thumbColor={value ? colors.text : colors.muted} />
    </Pressable>
  );
}

// ---------- Fields ----------

/** A text field with its label. `grow`: shares the width with the fields beside it (in a row). */
export function Field({ label, value, onChange, placeholder, keyboard, big, autoFocus, error, grow }: {
  label: string;
  value: string;
  onChange: (text: string) => void;
  placeholder?: string;
  keyboard?: KeyboardTypeOptions;
  big?: boolean;
  autoFocus?: boolean;
  error?: string;
  grow?: boolean;
}) {
  const [focused, setFocused] = useState(false);
  return (
    <View style={grow ? { gap: 6, flex: 1 } : { gap: 6 }}>
      {label ? <Small>{label}</Small> : null}
      <TextInput
        value={value}
        onChangeText={onChange}
        placeholder={placeholder}
        placeholderTextColor="#A897C4"
        keyboardType={keyboard}
        autoFocus={autoFocus}
        accessibilityLabel={label || placeholder}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        style={[
          styles.input,
          big && { height: 60, fontFamily: fonts.title, fontSize: 26 },
          focused && { borderColor: colors.accent },
          error ? { borderColor: colors.negative } : null,
        ]}
      />
      {error ? <Small color={colors.negative}>{error}</Small> : null}
    </View>
  );
}

/** Picks a month with arrows: ‹ jan/27 ›. */
export function MonthPicker({ label, value, onChange, emptyLabel, allowEmpty }: {
  label: string;
  value: Month | undefined;
  onChange: (month: Month | undefined) => void;
  emptyLabel?: string;
  allowEmpty?: boolean;
}) {
  return (
    <View style={{ gap: 6, flex: 1 }}>
      <Small>{label}</Small>
      <View style={[styles.input, styles.monthPicker]}>
        <Pressable accessibilityLabel="Mês anterior" hitSlop={8} disabled={!value}
          onPress={() => value && onChange(addMonths(value, -1))}>
          <Icon name="back" size={20} color={value ? colors.text : colors.grape} />
        </Pressable>
        <Pressable onPress={() => allowEmpty && value && onChange(undefined)} style={{ flex: 1, alignItems: 'center' }}>
          <Body>{value ? shortLabel(value) : emptyLabel ?? '—'}</Body>
        </Pressable>
        <Pressable accessibilityLabel="Próximo mês" hitSlop={8}
          onPress={() => onChange(value ? addMonths(value, 1) : currentMonth())}>
          <Icon name="next" size={20} />
        </Pressable>
      </View>
    </View>
  );
}

/** A question in the app's colors ("Apagar?"), with Cancelar and a red-ish button. */
export function ConfirmDialog({ visible, title, message, confirmLabel = 'Apagar', onCancel, onConfirm }: {
  visible: boolean;
  title: string;
  message: string;
  confirmLabel?: string;
  onCancel: () => void;
  onConfirm: () => void;
}) {
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onCancel} statusBarTranslucent>
      <View style={styles.dialogBackdrop}>
        <View style={styles.dialog} accessibilityRole="alert">
          <Title size={21}>{title}</Title>
          <Body size={14} color={colors.mutedOnGrape} style={{ lineHeight: 21 }}>{message}</Body>
          <View style={{ flexDirection: 'row', gap: 10, marginTop: 6 }}>
            <Pressable onPress={onCancel} accessibilityRole="button"
              style={({ pressed }) => [styles.dialogButton, styles.dialogCancel, { opacity: pressed ? 0.7 : 1 }]}>
              <Body weight="semibold">Cancelar</Body>
            </Pressable>
            <Pressable onPress={onConfirm} accessibilityRole="button"
              style={({ pressed }) => [styles.dialogButton, { backgroundColor: colors.negative, opacity: pressed ? 0.8 : 1 }]}>
              <Body weight="bold" color={colors.dark}>{confirmLabel}</Body>
            </Pressable>
          </View>
        </View>
      </View>
    </Modal>
  );
}

export function Label({ children }: { children: React.ReactNode }) {
  return <Small>{children}</Small>;
}

const styles = StyleSheet.create({
  headerRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  panel: { borderRadius: 22, padding: 18, gap: 12 },
  panelLine: { borderWidth: 1, borderColor: colors.line },
  list: { backgroundColor: colors.background, borderRadius: 20, paddingHorizontal: 14, borderWidth: 1, borderColor: colors.line },
  listLine: { borderBottomWidth: 1, borderBottomColor: colors.line },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 56, paddingVertical: 8 },
  badge: { alignItems: 'center', justifyContent: 'center' },
  shareTrack: { flex: 1, height: 6, borderRadius: 3, backgroundColor: colors.line, overflow: 'hidden' },
  tip: { flexDirection: 'row', alignItems: 'center', gap: 12, borderRadius: 18, paddingVertical: 14, paddingHorizontal: 16 },
  iconButton: { width: 44, height: 44, borderRadius: 14, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: colors.border },
  iconButtonSmall: { width: 36, height: 36, borderRadius: 12 },
  button: { height: 54, borderRadius: 18, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  paid: { width: 26, height: 26, borderRadius: 13, borderWidth: 2, borderColor: colors.accent, alignItems: 'center', justifyContent: 'center' },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: { height: 38, paddingHorizontal: 13, borderRadius: 19, borderWidth: 1, borderColor: colors.border, justifyContent: 'center' },
  segmented: { flexDirection: 'row', gap: 4, backgroundColor: colors.surface, borderRadius: 14, padding: 4 },
  segment: { flex: 1, height: 40, borderRadius: 11, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 4 },
  switchRow: { flexDirection: 'row', alignItems: 'center', backgroundColor: colors.surface, paddingVertical: 12, borderRadius: 16 },
  input: {
    height: 50, borderRadius: 14, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface,
    color: colors.text, paddingHorizontal: 14, fontFamily: fonts.regular, fontSize: 15,
  },
  monthPicker: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  dialogBackdrop: { flex: 1, backgroundColor: 'rgba(46,34,38,0.45)', alignItems: 'center', justifyContent: 'center', padding: 24 },
  dialog: { width: '100%', maxWidth: 420, backgroundColor: colors.background, borderRadius: 24, padding: 22, gap: 12 },
  dialogButton: { flex: 1, height: 48, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  dialogCancel: { borderWidth: 1, borderColor: colors.border },
});
