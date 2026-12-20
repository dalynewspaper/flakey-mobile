import { useMemo, useState } from 'react';
import { Alert, FlatList, Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import type { ImportCandidate, ImportScan } from '@/lib/contactImport';
import { describeDaysUntil, formatDayMonth, parseDateOnly } from '@/lib/dates';
import { Avatar, Button, Divider, Screen, Text } from '@/ui';
import { CheckIcon } from '@/ui/icons';

import { useImportPeople } from './data';

/** The list of contacts with birthdays, each ticked by default, and the "Add N people" bar. */
export function Results({ scan, limited, onDone }: { scan: ImportScan; limited: boolean; onDone: (added: number) => void }) {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const importPeople = useImportPeople();
  const [selected, setSelected] = useState<Set<string>>(() => new Set(scan.candidates.map((c) => c.contactId)));
  const allSelected = selected.size === scan.candidates.length;

  const toggle = (id: string) =>
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  const summary = useMemo(() => {
    const parts = [`${scan.candidates.length} new ${scan.candidates.length === 1 ? 'birthday' : 'birthdays'} found`];
    if (scan.alreadyAdded) parts.push(`${scan.alreadyAdded} already in Flakey`);
    return parts.join(' · ');
  }, [scan]);

  const submit = () => {
    const chosen = scan.candidates.filter((c) => selected.has(c.contactId));
    importPeople.mutate(
      chosen.map((c) => ({ firstName: c.firstName, lastName: c.lastName, birthday: c.birthday, phone: c.phone })),
      {
        onSuccess: onDone,
        onError: (e) => Alert.alert("Couldn't add everyone", e instanceof Error ? e.message : 'Please try again.'),
      },
    );
  };

  if (scan.candidates.length === 0) {
    return (
      <Screen contentContainerStyle={{ gap: Spacing.lg, paddingTop: Spacing.xl }}>
        <Text variant="title">No new birthdays</Text>
        <Text muted>
          {scan.alreadyAdded
            ? `Everyone in your contacts with a birthday is already in Flakey (${scan.alreadyAdded}).`
            : 'None of your contacts have a birthday saved. You can add birthdays in your Contacts app, or add people here one by one.'}
        </Text>
        {limited ? <LimitedNote /> : null}
      </Screen>
    );
  }

  return (
    <View style={{ flex: 1, backgroundColor: t.background }}>
      <FlatList
        data={scan.candidates}
        keyExtractor={(c) => c.contactId}
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={{ padding: Spacing.lg, paddingBottom: 120 + insets.bottom }}
        ItemSeparatorComponent={Divider}
        ListHeaderComponent={
          <View style={{ gap: Spacing.md, marginBottom: Spacing.md }}>
            <Text variant="eyebrow" muted>
              {summary}
            </Text>
            {limited ? <LimitedNote /> : null}
            <Pressable
              accessibilityRole="button"
              onPress={() => setSelected(allSelected ? new Set() : new Set(scan.candidates.map((c) => c.contactId)))}
              hitSlop={8}>
              <Text variant="label" style={{ textDecorationLine: 'underline' }}>
                {allSelected ? 'Deselect all' : 'Select all'}
              </Text>
            </Pressable>
          </View>
        }
        renderItem={({ item }) => <CandidateRow candidate={item} selected={selected.has(item.contactId)} onToggle={() => toggle(item.contactId)} />}
      />
      <View style={[styles.footer, { paddingBottom: Math.max(insets.bottom, Spacing.lg), backgroundColor: t.background, borderTopColor: t.border }]}>
        <Button
          title={selected.size === 0 ? 'Choose people to add' : `Add ${selected.size} ${selected.size === 1 ? 'person' : 'people'}`}
          onPress={submit}
          disabled={selected.size === 0}
          loading={importPeople.isPending}
        />
      </View>
    </View>
  );
}

function CandidateRow({ candidate, selected, onToggle }: { candidate: ImportCandidate; selected: boolean; onToggle: () => void }) {
  const t = useTheme();
  const name = [candidate.firstName, candidate.lastName].filter(Boolean).join(' ');
  const when = `${formatDayMonth(parseDateOnly(candidate.birthday))} · ${describeDaysUntil(candidate.daysUntil).toLowerCase()}`;
  return (
    <Pressable
      accessibilityRole="checkbox"
      accessibilityState={{ checked: selected }}
      accessibilityLabel={`${name}, birthday ${when}`}
      onPress={onToggle}
      style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: Spacing.md, paddingVertical: Spacing.md, opacity: pressed ? 0.6 : 1 })}>
      <Avatar person={{ first_name: candidate.firstName, last_name: candidate.lastName }} size={40} />
      <View style={{ flex: 1, gap: 2 }}>
        <Text variant="label" numberOfLines={1} style={{ color: t.textStrong }}>
          {name}
        </Text>
        <Text variant="caption" muted numberOfLines={1}>
          {when}
        </Text>
      </View>
      <View
        style={{
          width: 26,
          height: 26,
          borderRadius: Radius.pill,
          borderWidth: 1.5,
          borderColor: selected ? t.textStrong : t.border,
          backgroundColor: selected ? t.accent : 'transparent',
          alignItems: 'center',
          justifyContent: 'center',
        }}>
        {selected ? <CheckIcon color={t.onAccent} /> : null}
      </View>
    </Pressable>
  );
}

/** iOS 18 lets people share only some contacts. */
function LimitedNote() {
  return (
    <Text variant="caption" muted>
      You&apos;ve shared only some contacts with Flakey. To look through all of them, allow full access in Settings › Flakey ›
      Contacts.
    </Text>
  );
}

const styles = StyleSheet.create({
  footer: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    paddingHorizontal: Spacing.lg,
    paddingTop: Spacing.md,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
});
