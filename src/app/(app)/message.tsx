import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, KeyboardAvoidingView, Platform, Pressable, StyleSheet, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Fonts, Radius, Spacing } from '@/constants/theme';
import { useConnections, useEvents, useMessageDrafts, usePerson } from '@/features/data';
import { draftFor, sendMessage } from '@/features/messaging';
import { useTheme } from '@/hooks/use-theme';
import { birthdayFor, describeDaysUntil, EVENT_TYPE_META, getDaysUntil } from '@/lib/dates';
import { composeOptions } from '@/lib/messages';
import { getPersonDisplayName } from '@/lib/people';
import { haptics } from '@/lib/haptics';
import { Button, Loading, Screen, SectionLabel, Text, useKeyboardBar } from '@/ui';

/**
 * Message composer: personal drafts written from what you know about them,
 * plus the simple one, editable before it goes to WhatsApp (or SMS / share).
 * Opened with ?personId and/or ?eventId (the occasion; its person is used when no personId is given).
 */
export default function MessageScreen() {
  const params = useLocalSearchParams<{ personId?: string; eventId?: string }>();
  const eventId = params.eventId;
  const router = useRouter();
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const events = useEvents();
  // From a notification only the date is known; its person comes from the date.
  const personId = params.personId ?? events.data?.find((e) => e.id === eventId)?.person_id ?? undefined;
  const person = usePerson(personId);
  const connections = useConnections();
  // A child with no number of their own: the note goes to their parent.
  const contact = (personId && connections.via.get(personId)?.contact) || null;
  const drafts = useMessageDrafts(connections.isPending ? undefined : personId, eventId, contact?.id);
  const [chosen, setChosen] = useState<number>(0);
  const [edited, setEdited] = useState<string | null>(null);
  const keyboardBar = useKeyboardBar();

  const event = events.data?.find((e) => e.id === eventId) ?? null;
  const p = person.data;
  const name = p ? getPersonDisplayName(p) : '';
  const recipient = contact ?? { name, phone: p?.phone ?? null };
  const daysUntil = event?.date_value ? getDaysUntil(event) : undefined;

  const template = p
    ? draftFor({
        personName: name,
        eventType: event?.event_type,
        eventTitle: event?.title,
        daysUntil,
        birthday: p.birthday ?? (event ? birthdayFor(event) : null),
        to: contact?.name,
      })
    : '';
  const options = composeOptions(drafts.data, template);
  const selected = options[Math.min(chosen, options.length - 1)] ?? template;
  const text = edited ?? selected;

  if (events.isPending || (personId && person.isPending) || connections.isPending || !p) return <Loading />;

  const occasion = event
    ? `${event.event_type === 'custom' ? event.title : EVENT_TYPE_META[event.event_type].label} · ${describeDaysUntil(daysUntil ?? 0).toLowerCase()}`
    : 'Just checking in';

  const send = async () => {
    haptics.success();
    await sendMessage(text, recipient.phone);
    router.back();
  };

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: t.background }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <Stack.Screen options={{ title: `Message ${recipient.name}` }} />
      <Screen>
        <Text variant="eyebrow" muted>
          {contact && event ? `${name}: ${occasion}` : occasion}
        </Text>

        <View style={{ gap: Spacing.sm }}>
          <SectionLabel>Pick a starting point</SectionLabel>
          {options.map((option, i) => {
            const isSelected = edited === null && i === Math.min(chosen, options.length - 1);
            const isTemplate = option === template.trim();
            return (
              <Pressable
                key={option}
                accessibilityRole="radio"
                accessibilityState={{ selected: isSelected }}
                onPress={() => {
                  setChosen(i);
                  setEdited(null);
                }}
                style={({ pressed }) => ({
                  borderRadius: Radius.lg,
                  borderWidth: isSelected ? 2 : 1,
                  borderColor: isSelected ? t.textStrong : t.border,
                  backgroundColor: t.card,
                  padding: Spacing.lg,
                  gap: Spacing.xs,
                  opacity: pressed ? 0.7 : 1,
                })}>
                <Text variant="caption" muted>
                  {isTemplate ? 'Simple' : 'Written for ' + recipient.name}
                </Text>
                <Text>{option}</Text>
              </Pressable>
            );
          })}
          {drafts.isFetching ? (
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: Spacing.sm, paddingVertical: Spacing.sm }}>
              <ActivityIndicator color={t.textMuted} />
              <Text variant="caption" muted>
                Writing something personal for {name}…
              </Text>
            </View>
          ) : null}
          {!drafts.isFetching && (drafts.data?.length ?? 0) === 0 && !p.notes ? (
            <Text variant="caption" muted>
              Add a few notes about {name} (on their page) and Flakey can write drafts that sound like you know them.
            </Text>
          ) : null}
        </View>

        <View style={{ gap: Spacing.sm }}>
          <SectionLabel>Your message</SectionLabel>
          <TextInput
            value={text}
            onChangeText={setEdited}
            inputAccessoryViewID={keyboardBar.id}
            selectionColor={t.textStrong}
            multiline
            accessibilityLabel="Your message"
            style={{
              minHeight: 120,
              borderRadius: Radius.lg,
              borderWidth: 1,
              borderColor: t.border,
              backgroundColor: t.card,
              padding: Spacing.lg,
              fontFamily: Fonts.body,
              fontSize: 16,
              lineHeight: 23,
              color: t.textStrong,
              textAlignVertical: 'top',
            }}
          />
          {keyboardBar.bar}
        </View>
      </Screen>
      {/* Pinned, so Send is one tap away however many drafts there are. */}
      <View
        style={{
          paddingHorizontal: Spacing.lg,
          paddingTop: Spacing.md,
          paddingBottom: insets.bottom + Spacing.md,
          gap: Spacing.xs,
          borderTopWidth: StyleSheet.hairlineWidth,
          borderTopColor: t.border,
          backgroundColor: t.background,
        }}>
        <Button title="Send" variant="accent" onPress={send} disabled={!text.trim()} />
        <Text variant="caption" muted style={{ textAlign: 'center' }}>
          {recipient.phone
            ? `Opens your chat with ${recipient.name} in WhatsApp, or Messages.`
            : 'Opens WhatsApp to pick the chat, or your share sheet.'}
        </Text>
      </View>
    </KeyboardAvoidingView>
  );
}
