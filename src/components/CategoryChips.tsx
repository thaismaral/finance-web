import { Pressable, StyleSheet, View } from 'react-native';
import { router } from 'expo-router';

import { categoryList } from '@/lib/categories';
import { useFinance } from '@/lib/store';
import { colors } from '@/theme';
import { Icon, type IconName } from './Icon';
import { Body, Small } from './ui';

/**
 * "Com o quê?": the categories as buttons with a drawing. Tapping the chosen one again unselects it.
 * Holding one down opens it to rename, redraw or delete; "Nova" creates one.
 * With `ruleName`, a line under them offers "Sempre colocar <nome> em <categoria>".
 */
export function CategoryChips({ value, onChange, label = 'Com o quê?', ruleName, always, onAlways }: {
  value?: string;
  onChange: (value: string | undefined) => void;
  label?: string;
  /** The shop's name, to offer "sempre colocar nessa categoria". */
  ruleName?: string;
  always?: boolean;
  onAlways?: (value: boolean) => void;
}) {
  const data = useFinance();
  const list = categoryList(data);
  const chosen = list.find((item) => item.id === value);
  return (
    <View style={{ gap: 8 }}>
      <Small>{label}</Small>
      <View style={styles.chips}>
        {list.map((option) => {
          const on = option.id === value;
          return (
            <Pressable key={option.id} onPress={() => onChange(on ? undefined : option.id)}
              onLongPress={() => router.push({ pathname: '/categorias/editar', params: { id: option.id } })}
              accessibilityRole="button" accessibilityState={{ selected: on }}
              accessibilityHint="Segure para editar ou excluir"
              style={[styles.chip, on ? styles.chipOn : null]}>
              <Icon name={option.icon as IconName} size={16} color={on ? colors.dark : colors.text} />
              <Body size={13} weight={on ? 'bold' : 'regular'} color={on ? colors.dark : colors.text}>{option.name}</Body>
            </Pressable>
          );
        })}
        <Pressable onPress={() => router.push('/categorias/editar')} accessibilityRole="button" accessibilityLabel="Nova categoria"
          style={[styles.chip, styles.chipNew]}>
          <Icon name="plus" size={16} color={colors.ice} />
          <Body size={13} color={colors.ice}>Nova</Body>
        </Pressable>
      </View>
      {ruleName?.trim() && chosen && onAlways ? (
        <Pressable onPress={() => onAlways(!always)} accessibilityRole="checkbox" accessibilityState={{ checked: !!always }}
          style={({ pressed }) => [styles.always, { opacity: pressed ? 0.7 : 1 }]}>
          <View style={[styles.box, always && styles.boxOn]}>
            {always ? <Icon name="check" size={12} color={colors.dark} width={3} /> : null}
          </View>
          <Body size={13} style={{ flex: 1 }}>Sempre colocar “{ruleName.trim()}” em {chosen.name}</Body>
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: {
    height: 36, paddingHorizontal: 12, borderRadius: 18, borderWidth: 1, borderColor: colors.border,
    flexDirection: 'row', alignItems: 'center', gap: 6,
  },
  chipOn: { backgroundColor: colors.ice, borderColor: colors.ice },
  chipNew: { borderStyle: 'dashed', borderColor: colors.accent },
  always: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 6 },
  box: {
    width: 20, height: 20, borderRadius: 6, borderWidth: 1.5, borderColor: colors.border,
    alignItems: 'center', justifyContent: 'center',
  },
  boxOn: { backgroundColor: colors.ice, borderColor: colors.ice },
});
