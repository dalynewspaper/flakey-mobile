import { useRef, type ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import ReanimatedSwipeable, { type SwipeableMethods } from 'react-native-gesture-handler/ReanimatedSwipeable';
import Animated, { interpolate, useAnimatedStyle, type SharedValue } from 'react-native-reanimated';

import { Fonts, Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { haptics } from '@/lib/haptics';

import { Text } from './index';

export type SwipeAction = { label: string; onPress: () => void; tone?: 'accent' | 'ink' };

const ACTION_WIDTH = 92;

// Only one row open at a time, like Mail and Messages.
let openRow: SwipeableMethods | null = null;

/**
 * Swipe a row to reveal quick actions: `end` actions slide in from the right
 * (swipe left), `start` actions from the left (swipe right). A light tick
 * marks the moment the swipe commits, and opening one row closes the last.
 */
export function SwipeRow({
  start,
  end,
  background,
  children,
}: {
  start?: SwipeAction;
  end?: SwipeAction;
  /** What the row sits on, when that isn't a plain card. */
  background?: string;
  children: ReactNode;
}) {
  const t = useTheme();
  const ref = useRef<SwipeableMethods>(null);
  if (!start && !end) return <>{children}</>;

  const run = (action: SwipeAction) => {
    ref.current?.close();
    haptics.select();
    action.onPress();
  };

  return (
    <ReanimatedSwipeable
      ref={ref}
      friction={1.6}
      overshootFriction={8}
      leftThreshold={ACTION_WIDTH * 0.6}
      rightThreshold={ACTION_WIDTH * 0.6}
      containerStyle={{ overflow: 'visible' }}
      childrenContainerStyle={{ backgroundColor: background ?? t.card }}
      onSwipeableWillOpen={() => {
        haptics.tick();
        if (openRow && openRow !== ref.current) openRow.close();
        openRow = ref.current;
      }}
      onSwipeableClose={() => {
        if (openRow === ref.current) openRow = null;
      }}
      renderLeftActions={start ? (progress) => <ActionView action={start} progress={progress} side="start" onRun={run} /> : undefined}
      renderRightActions={end ? (progress) => <ActionView action={end} progress={progress} side="end" onRun={run} /> : undefined}>
      {children}
    </ReanimatedSwipeable>
  );
}

function ActionView({
  action,
  progress,
  side,
  onRun,
}: {
  action: SwipeAction;
  progress: SharedValue<number>;
  side: 'start' | 'end';
  onRun: (a: SwipeAction) => void;
}) {
  const t = useTheme();
  const bg = action.tone === 'ink' ? t.primary : t.accent;
  const fg = action.tone === 'ink' ? t.onPrimary : t.onAccent;
  // The pill grows into place as the row slides, rather than being uncovered.
  const style = useAnimatedStyle(() => ({
    opacity: interpolate(progress.value, [0, 0.4, 1], [0, 0.6, 1], 'clamp'),
    transform: [{ scale: interpolate(progress.value, [0, 1], [0.6, 1], 'clamp') }],
  }));
  return (
    <View style={[styles.slot, side === 'start' ? { paddingRight: Spacing.xs } : { paddingLeft: Spacing.xs }]}>
      <Animated.View style={style}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={action.label}
          onPress={() => onRun(action)}
          style={({ pressed }) => [styles.pill, { backgroundColor: bg, opacity: pressed ? 0.8 : 1 }]}>
          <Text style={{ fontFamily: Fonts.bodySemiBold, fontSize: 14, color: fg }}>{action.label}</Text>
        </Pressable>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  slot: { width: ACTION_WIDTH, justifyContent: 'center', alignItems: 'center' },
  pill: {
    height: 44,
    minWidth: ACTION_WIDTH - Spacing.sm * 2,
    paddingHorizontal: Spacing.md,
    borderRadius: Radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
