import * as Haptics from 'expo-haptics';
import type { BottomTabBarProps } from 'expo-router/js-tabs';
import { useEffect, useState, type ComponentType } from 'react';
import { Keyboard, Platform, Pressable, StyleSheet, View } from 'react-native';

import { Fonts, Radius, Spacing, TAB_BAR_GAP, TAB_BAR_HEIGHT } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

import { DatesIcon, PeopleIcon, SettingsIcon, TodayIcon } from './icons';
import { Text } from './index';

const ICONS: Record<string, ComponentType<{ color: string; size?: number }>> = {
  index: TodayIcon,
  people: PeopleIcon,
  dates: DatesIcon,
  settings: SettingsIcon,
};

/**
 * Floating black pill. Inactive tabs are quiet grey icons; the active one
 * sits on a lime disc with its label beside it.
 */
export function FlakeyTabBar({ state, descriptors, emitter, navigateToTab, insets }: BottomTabBarProps) {
  const t = useTheme();
  const keyboardOpen = useKeyboardOpen();
  if (keyboardOpen) return null;

  return (
    <View
      pointerEvents="box-none"
      style={[styles.wrap, { bottom: insets.bottom > 0 ? insets.bottom : TAB_BAR_GAP }]}>
      <View
        role="tablist"
        style={[
          styles.bar,
          { backgroundColor: t.tabBar, borderColor: t.border, borderWidth: t.tabBar === '#000000' ? 0 : StyleSheet.hairlineWidth },
        ]}>
        {state.routes.map((route, index) => {
          const focused = index === state.index;
          const { options } = descriptors[route.key];
          const label = typeof options.title === 'string' ? options.title : route.name;
          const Icon = ICONS[route.name] ?? TodayIcon;

          const onPress = () => {
            const event = emitter.emit({ type: 'tabPress', target: route.key, canPreventDefault: true });
            if (!focused && !event.defaultPrevented) {
              if (Platform.OS === 'ios') Haptics.selectionAsync();
              navigateToTab(route.key);
            }
          };

          return (
            <Pressable
              key={route.key}
              role="tab"
              accessibilityRole="tab"
              accessibilityLabel={label}
              accessibilityState={{ selected: focused }}
              onPress={onPress}
              onLongPress={() => emitter.emit({ type: 'tabLongPress', target: route.key })}
              hitSlop={4}
              style={({ pressed }) => [styles.item, focused && styles.itemFocused, { opacity: pressed && !focused ? 0.6 : 1 }]}>
              <View
                style={[
                  styles.pill,
                  focused && { backgroundColor: t.accent, paddingHorizontal: Spacing.lg, gap: Spacing.sm },
                ]}>
                <Icon color={focused ? t.onAccent : t.tabIcon} size={22} />
                {focused ? (
                  <Text numberOfLines={1} style={[styles.label, { color: t.onAccent }]}>
                    {label}
                  </Text>
                ) : null}
              </View>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

/** The bar floats over content, so hide it while typing on Android (iOS keyboards cover it anyway). */
function useKeyboardOpen(): boolean {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (Platform.OS !== 'android') return;
    const show = Keyboard.addListener('keyboardDidShow', () => setOpen(true));
    const hide = Keyboard.addListener('keyboardDidHide', () => setOpen(false));
    return () => {
      show.remove();
      hide.remove();
    };
  }, []);
  return open;
}

const styles = StyleSheet.create({
  wrap: {
    position: 'absolute',
    left: 0,
    right: 0,
    alignItems: 'center',
    paddingHorizontal: Spacing.xl,
  },
  bar: {
    height: TAB_BAR_HEIGHT,
    borderRadius: Radius.pill,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: Spacing.sm,
    width: '100%',
    maxWidth: 420,
    shadowColor: '#000',
    shadowOpacity: 0.18,
    shadowRadius: 18,
    shadowOffset: { width: 0, height: 8 },
    elevation: 12,
  },
  item: { flex: 1, alignItems: 'center', justifyContent: 'center', height: '100%' },
  itemFocused: { flex: 2.1 },
  pill: {
    height: 46,
    minWidth: 46,
    borderRadius: Radius.pill,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },
  label: { fontFamily: Fonts.bodySemiBold, fontSize: 14, lineHeight: 18 },
});
