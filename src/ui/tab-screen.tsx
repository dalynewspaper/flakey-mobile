import { useScrollToTop } from 'expo-router';
import { useRef, type ComponentRef, type ReactNode } from 'react';
import { RefreshControl, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Spacing, TAB_BAR_GAP, TAB_BAR_HEIGHT } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { haptics } from '@/lib/haptics';

import { Screen, Text } from './index';

/**
 * Top-level tab screen: large editorial title, pull to refresh (with a tick
 * when it catches), and tapping the current tab again scrolls back to the top.
 */
export function TabScreen({
  title,
  eyebrow,
  action,
  refreshing,
  onRefresh,
  children,
}: {
  /** A string, or Text runs (e.g. an italic word) rendered inside the hero line. */
  title: ReactNode;
  eyebrow?: string;
  action?: ReactNode;
  refreshing?: boolean;
  onRefresh?: () => void;
  children: ReactNode;
}) {
  const insets = useSafeAreaInsets();
  const t = useTheme();
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  useScrollToTop(scroll);
  return (
    <Screen
      ref={scroll}
      contentInsetAdjustmentBehavior="never"
      // Leave room for the floating tab bar.
      contentContainerStyle={{
        paddingTop: insets.top + Spacing.lg,
        paddingBottom: Math.max(insets.bottom, TAB_BAR_GAP) + TAB_BAR_HEIGHT + Spacing.xxl,
      }}
      refreshControl={
        onRefresh ? (
          <RefreshControl
            refreshing={!!refreshing}
            onRefresh={() => {
              haptics.tick();
              onRefresh();
            }}
            tintColor={t.textMuted}
          />
        ) : undefined
      }>
      <View style={{ flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', gap: Spacing.md }}>
        <View style={{ flex: 1, gap: Spacing.xs }}>
          {eyebrow ? (
            <Text variant="eyebrow" muted>
              {eyebrow}
            </Text>
          ) : null}
          <Text variant="hero" accessibilityRole="header">
            {title}
          </Text>
        </View>
        {action}
      </View>
      {children}
    </Screen>
  );
}
