import { Link, useRouter } from 'expo-router';
import { useMemo, useState } from 'react';
import { Platform, Pressable, ScrollView, View } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, { useAnimatedStyle, useSharedValue, withSpring, type SharedValue } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { readDeviceValue, useDeviceValue } from '@/lib/device-store';
import { haptics } from '@/lib/haptics';
import { getPersonDisplayName } from '@/lib/people';
import { livePins, movePin, togglePin } from '@/lib/pins';
import { useAuth } from '@/providers/auth';
import { Avatar, SectionLabel, Text } from '@/ui';

import { savePins, syncKeys } from './account-sync';
import { usePeople, type Person } from './data';

/** The people you pin, in your order. Shared between your devices. */
export function usePins() {
  const userId = useAuth().user?.id;
  const key = userId ? syncKeys(userId).pins : undefined;
  const [order] = useDeviceValue<string[]>(key, []);
  // From the latest saved order, not this render's, in case another device just changed it.
  const change = (next: (current: string[]) => string[]) => {
    if (userId && key) savePins(userId, next(readDeviceValue<string[]>(key, [])));
  };
  return {
    order,
    isPinned: (id: string) => order.includes(id),
    toggle: (id: string) => {
      haptics.select();
      change((current) => togglePin(current, id));
    },
    /** Reorders within `current` (the pins that still exist), saving the result. */
    move: (current: string[], id: string, to: number) => change(() => movePin(current, id, to)),
  };
}

const SLOT = 76;
const SPRING = { damping: 20, stiffness: 260 };

/**
 * Today's row of pinned people. Tap a face to open their page; press and
 * hold, then drag sideways to change the order.
 */
export function PinnedPeople() {
  const people = usePeople();
  const pins = usePins();
  const pinned = useMemo(() => {
    const byId = new Map((people.data ?? []).map((p) => [p.id, p]));
    return livePins(pins.order, new Set(byId.keys())).map((id) => byId.get(id)!);
  }, [people.data, pins.order]);
  const [dragging, setDragging] = useState(false);

  if (pinned.length === 0) return null;
  // Remount the strip when the set or order changes, so slots start in place.
  const key = pinned.map((p) => p.id).join(',');

  return (
    <View style={{ gap: Spacing.sm }}>
      <SectionLabel>Your people</SectionLabel>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        scrollEnabled={!dragging}
        contentContainerStyle={{ paddingRight: Spacing.lg }}
        style={{ marginHorizontal: -Spacing.lg }}>
        <SortableStrip
          key={key}
          people={pinned}
          onDragChange={setDragging}
          onMove={(id, to) =>
            pins.move(
              pinned.map((p) => p.id),
              id,
              to,
            )
          }
        />
      </ScrollView>
    </View>
  );
}

function SortableStrip({
  people,
  onDragChange,
  onMove,
}: {
  people: Person[];
  onDragChange: (dragging: boolean) => void;
  onMove: (id: string, to: number) => void;
}) {
  // Each person's current slot; updated live while dragging.
  const slots = useSharedValue<Record<string, number>>(Object.fromEntries(people.map((p, i) => [p.id, i])));
  return (
    <View style={{ width: people.length * SLOT + Spacing.lg, height: SLOT + 22 }}>
      {people.map((p) => (
        <SortableFace key={p.id} person={p} count={people.length} slots={slots} onDragChange={onDragChange} onMove={onMove} />
      ))}
    </View>
  );
}

function SortableFace({
  person,
  count,
  slots,
  onDragChange,
  onMove,
}: {
  person: Person;
  count: number;
  slots: SharedValue<Record<string, number>>;
  onDragChange: (dragging: boolean) => void;
  onMove: (id: string, to: number) => void;
}) {
  const t = useTheme();
  const router = useRouter();
  const id = person.id;
  const x = useSharedValue((slots.get()[id] ?? 0) * SLOT);
  const lifted = useSharedValue(0);
  const startX = useSharedValue(0);
  const name = getPersonDisplayName(person);

  const drag = Gesture.Pan()
    .activateAfterLongPress(280)
    .onStart(() => {
      startX.set(x.get());
      lifted.set(withSpring(1, SPRING));
      scheduleOnRN(haptics.press);
      scheduleOnRN(onDragChange, true);
    })
    .onUpdate((e) => {
      const nextX = Math.max(0, Math.min((count - 1) * SLOT, startX.get() + e.translationX));
      x.set(nextX);
      const to = Math.round(nextX / SLOT);
      const map = slots.get();
      const from = map[id];
      if (to !== from) {
        // Shift everyone between the old and new slot by one.
        const next: Record<string, number> = {};
        for (const [other, slot] of Object.entries(map)) {
          if (other === id) next[other] = to;
          else if (from < to && slot > from && slot <= to) next[other] = slot - 1;
          else if (from > to && slot < from && slot >= to) next[other] = slot + 1;
          else next[other] = slot;
        }
        slots.set(next);
        scheduleOnRN(haptics.tick);
      }
    })
    .onFinalize((_e, success) => {
      const slot = slots.get()[id] ?? 0;
      x.set(withSpring(slot * SLOT, SPRING));
      lifted.set(withSpring(0, SPRING));
      scheduleOnRN(onDragChange, false);
      if (success) scheduleOnRN(onMove, id, slot);
    });

  const style = useAnimatedStyle(() => {
    const isLifted = lifted.get() > 0.01;
    // Others glide to their slot; the dragged face follows the finger.
    const left = isLifted ? x.get() : withSpring((slots.get()[id] ?? 0) * SLOT, SPRING);
    return {
      position: 'absolute',
      top: 0,
      left: Spacing.lg,
      zIndex: isLifted ? 10 : 0,
      transform: [{ translateX: left }, { scale: 1 + lifted.get() * 0.12 }],
      shadowOpacity: lifted.get() * 0.2,
    };
  });

  const href = { pathname: '/person/[id]' as const, params: { id } };
  const face = (
    <Pressable
      // On iOS the Link around this opens the page (with the zoom); elsewhere, push.
      onPress={Platform.OS === 'ios' ? undefined : () => router.push(href)}
      accessibilityRole="button"
      accessibilityLabel={name}
      accessibilityHint="Opens their page. Press and hold, then drag, to reorder."
      style={{ width: SLOT, alignItems: 'center', gap: Spacing.xs }}>
      {Platform.OS === 'ios' ? (
        <Link.AppleZoom>
          <Avatar person={person} size={60} />
        </Link.AppleZoom>
      ) : (
        <Avatar person={person} size={60} />
      )}
      <Text variant="caption" numberOfLines={1} style={{ color: t.textStrong, maxWidth: SLOT - 8 }}>
        {name}
      </Text>
    </Pressable>
  );

  return (
    <GestureDetector gesture={drag}>
      <Animated.View style={[style, { shadowColor: '#000', shadowRadius: 10, shadowOffset: { width: 0, height: 6 } }]}>
        {Platform.OS === 'ios' ? (
          <Link href={href} asChild>
            <Link.Trigger>{face}</Link.Trigger>
          </Link>
        ) : (
          face
        )}
      </Animated.View>
    </GestureDetector>
  );
}
