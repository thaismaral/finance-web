import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { useLocalSearchParams } from 'expo-router';

import { CATEGORY_COLORS, CATEGORY_ICONS } from '@/components/categoryStyle';
import { Icon, type IconName } from '@/components/Icon';
import { Button, ConfirmDialog, Field, Header, IconBadge, Screen, Small, goBack } from '@/components/ui';
import { categoryList } from '@/lib/categories';
import { useFinance } from '@/lib/store';
import { newId } from '@/lib/types';
import { colors } from '@/theme';

/**
 * Create a category, or change one (opened by holding it down): name, drawing and color.
 * Deleting moves its expenses to "Outros" ("Outros" itself can't be deleted).
 */
export default function CategoryEditScreen() {
  const params = useLocalSearchParams<{ id?: string }>();
  const data = useFinance();
  const existing = categoryList(data).find((item) => item.id === params.id);
  const [name, setName] = useState(existing?.name ?? '');
  const [icon, setIcon] = useState<IconName>((existing?.icon as IconName) ?? 'dots');
  const [color, setColor] = useState(existing?.color ?? CATEGORY_COLORS[0]);
  const [askDelete, setAskDelete] = useState(false);

  const taken = categoryList(data).some((item) => item.id !== existing?.id && item.name.trim().toLowerCase() === name.trim().toLowerCase());
  const used = existing ? data.plans.filter((plan) => plan.category === existing.id).length : 0;

  function save() {
    data.saveCategory({ id: existing?.id ?? `c-${newId()}`, name: name.trim(), icon, color });
    goBack();
  }

  return (
    <Screen>
      <Header back title={existing ? 'Editar categoria' : 'Nova categoria'} />

      <View style={styles.preview}>
        <IconBadge icon={icon} color={color} iconColor={colors.dark} />
      </View>

      <Field label="Nome" value={name} onChange={setName} autoFocus={!existing}
        error={taken ? 'Já existe uma categoria com esse nome' : undefined} />

      <Small>Desenho</Small>
      <View style={styles.grid}>
        {CATEGORY_ICONS.map((option) => {
          const on = option === icon;
          return (
            <Pressable key={option} onPress={() => setIcon(option)} accessibilityRole="radio" accessibilityState={{ selected: on }}
              accessibilityLabel={option} style={[styles.iconBox, on && { backgroundColor: color, borderColor: color }]}>
              <Icon name={option} size={20} color={on ? colors.dark : colors.text} />
            </Pressable>
          );
        })}
      </View>

      <Small>Cor</Small>
      <View style={styles.grid}>
        {CATEGORY_COLORS.map((option) => (
          <Pressable key={option} onPress={() => setColor(option)} accessibilityRole="radio" accessibilityState={{ selected: option === color }}
            accessibilityLabel={`Cor ${option}`}
            style={[styles.swatch, { backgroundColor: option }, option === color && styles.swatchOn]} />
        ))}
      </View>

      <Button title="Salvar" onPress={save} disabled={!name.trim() || taken} />
      {existing && existing.id !== 'other' ? (
        <Button title="Excluir categoria" kind="danger" icon="trash" onPress={() => setAskDelete(true)} />
      ) : null}

      <ConfirmDialog
        visible={askDelete}
        title={`Excluir ${existing?.name ?? 'categoria'}?`}
        message={used > 0 ? `${used === 1 ? 'O gasto dela vai' : `Os ${used} gastos dela vão`} para Outros.` : 'Ela sai da lista.'}
        confirmLabel="Excluir"
        onCancel={() => setAskDelete(false)}
        onConfirm={() => {
          setAskDelete(false);
          if (existing) data.deleteCategory(existing.id);
          goBack();
        }}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  preview: { alignItems: 'center', paddingVertical: 4 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  iconBox: {
    width: 48, height: 48, borderRadius: 16, borderWidth: 1, borderColor: colors.border,
    alignItems: 'center', justifyContent: 'center',
  },
  swatch: { width: 36, height: 36, borderRadius: 18 },
  swatchOn: { borderWidth: 3, borderColor: colors.text },
});
