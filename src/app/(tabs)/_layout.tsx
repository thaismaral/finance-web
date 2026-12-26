import { Pressable, StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { Tabs, type BottomTabBarProps } from 'expo-router/tabs';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Icon, type IconName } from '@/components/Icon';
import { Body } from '@/components/ui';
import { colors } from '@/theme';

/** The four main screens, with the bottom bar and the round "+" in the middle (new installment or purchase). */
export default function TabsLayout() {
  return (
    <Tabs tabBar={(props) => <BottomBar {...props} />}
      screenOptions={{ headerShown: false, sceneStyle: { backgroundColor: colors.background } }}>
      <Tabs.Screen name="index" options={{ title: 'Início' }} />
      <Tabs.Screen name="parcelas" options={{ title: 'Cartões' }} />
      <Tabs.Screen name="fixos" options={{ title: 'Fixos' }} />
      <Tabs.Screen name="projecao" options={{ title: 'Projeção' }} />
    </Tabs>
  );
}

const ICONS: Record<string, IconName> = { index: 'home', parcelas: 'card', fixos: 'calendar', projecao: 'trend' };

function BottomBar({ state, descriptors, navigateToTab }: BottomTabBarProps) {
  const insets = useSafeAreaInsets();

  const tab = (index: number) => {
    const route = state.routes[index];
    const focused = state.index === index;
    const title = descriptors[route.key].options.title ?? route.name;
    const color = focused ? colors.accent : colors.muted;
    return (
      <Pressable key={route.key} style={styles.tab} accessibilityRole="tab" accessibilityState={{ selected: focused }}
        accessibilityLabel={title}
        onPress={() => {
          if (!focused) navigateToTab(route.key);
        }}>
        {/* collapsable={false}: without it, Android sometimes redraws this pill without its round corners
            after switching tabs (it ends up as a square). */}
        <View collapsable={false}
          style={[styles.pill, { backgroundColor: focused ? colors.tint : 'transparent' }]}>
          <Icon name={ICONS[route.name] ?? 'home'} size={22} color={color} />
        </View>
        <Body size={11} weight={focused ? 'semibold' : 'regular'} color={color}>{title}</Body>
      </Pressable>
    );
  };

  return (
    <View style={[styles.bar, { paddingBottom: insets.bottom + 8 }]}>
      {tab(0)}
      {tab(1)}
      <View style={styles.tab}>
        <Pressable onPress={() => router.push({ pathname: '/novo', params: { tipo: 'parcela' } })}
          accessibilityRole="button" accessibilityLabel="Novo gasto"
          style={({ pressed }) => [styles.plus, { opacity: pressed ? 0.8 : 1 }]}>
          <Icon name="plus" size={26} color={colors.dark} width={2.5} />
        </Pressable>
      </View>
      {tab(2)}
      {tab(3)}
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    flexDirection: 'row', alignItems: 'center', backgroundColor: colors.bar, paddingTop: 10,
    borderTopWidth: 1, borderTopColor: colors.line,
  },
  tab: { flex: 1, alignItems: 'center', gap: 4 },
  // Fixed size, so the rounded shape is always a pill (a very big radius looks square on some phones).
  pill: { width: 60, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  plus: {
    width: 58, height: 58, marginTop: -30, borderRadius: 20, backgroundColor: colors.accent,
    alignItems: 'center', justifyContent: 'center', elevation: 6,
  },
});
