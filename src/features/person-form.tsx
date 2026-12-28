import { useEffect, useRef, useState, type ComponentRef } from 'react';
import { Alert, Platform, Switch, TextInput, View } from 'react-native';

import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { contactToPrefill, matchContactsByName, type RawContact } from '@/lib/contactImport';
import { formatDayMonth, isBirthYearUnknown, parseDateOnly, withUnknownYear } from '@/lib/dates';
import { RELATIONSHIP_OPTIONS, type RelationshipType } from '@/lib/people';
import { formatPhone, phoneToSave } from '@/lib/phone';
import { contactsNamed, pickContact } from '@/lib/phoneContacts';
import { Button, Card, Chip, ChipRow, Field, Text } from '@/ui';
import { DateField } from '@/ui/date-field';

import { phoneRegion, type PersonInput } from './data';

export type PersonFormValues = PersonInput;

/**
 * Shared add/edit form. Birthday mirrors the web wizard: when the year is
 * unknown the date is stored against the current year.
 *
 * Can fill itself in from the phone's contacts: "Fill in from contacts" opens
 * the system picker, and (when adding, with contacts access already given) a
 * matching contact is suggested as you type the name.
 */
export function PersonForm({
  initial,
  submitLabel,
  submitting,
  onSubmit,
  suggestFromContacts = false,
}: {
  initial?: Partial<PersonFormValues>;
  submitLabel: string;
  submitting?: boolean;
  onSubmit: (values: PersonFormValues) => void;
  /** Look up a matching phone contact as the name is typed (used when adding). */
  suggestFromContacts?: boolean;
}) {
  const t = useTheme();
  const initialBirthday = initial?.birthday ?? null;
  const initialYearKnown = initialBirthday ? !isBirthYearUnknown(initialBirthday) : true;

  const [firstName, setFirstName] = useState(initial?.firstName ?? '');
  const [relationshipType, setRelationshipType] = useState<RelationshipType>(initial?.relationshipType ?? 'friend');
  const [birthday, setBirthday] = useState<string | null>(initialBirthday);
  const [yearKnown, setYearKnown] = useState(initialYearKnown);
  const [notes, setNotes] = useState(initial?.notes ?? '');
  const [phone, setPhone] = useState(initial?.phone ?? '');
  const [nameError, setNameError] = useState<string | null>(null);
  const [lastName, setLastName] = useState(initial?.lastName ?? null);
  const [linkedFrom, setLinkedFrom] = useState<string | null>(null);
  const [suggestion, setSuggestion] = useState<RawContact | null>(null);
  const [dismissed, setDismissed] = useState<string[]>([]);
  const phoneRef = useRef<ComponentRef<typeof TextInput>>(null);
  const notesRef = useRef<ComponentRef<typeof TextInput>>(null);

  // Suggest a contact that matches the typed name, a moment after typing stops.
  useEffect(() => {
    if (!suggestFromContacts || linkedFrom || Platform.OS === 'web') return;
    let cancelled = false;
    const timer = setTimeout(() => {
      contactsNamed(firstName)
        .then((found) => {
          if (cancelled) return;
          const best = matchContactsByName(found, firstName).find((c) => !dismissed.includes(c.id));
          const prefill = best ? contactToPrefill(best) : null;
          setSuggestion(best && prefill && (prefill.birthday || prefill.phone) ? best : null);
        })
        .catch(() => undefined);
    }, 500);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [firstName, suggestFromContacts, linkedFrom, dismissed]);

  /** Merges a phone contact in: fills what's empty, keeps what you typed. */
  const applyContact = (contact: RawContact) => {
    const prefill = contactToPrefill(contact);
    if (!prefill) return;
    if (!firstName.trim()) setFirstName(prefill.firstName);
    setLastName(prefill.lastName);
    if (prefill.birthday && !birthday) {
      setBirthday(prefill.birthday);
      setYearKnown(prefill.yearKnown);
    }
    if (prefill.phone && !phone.trim()) setPhone(prefill.phone);
    setLinkedFrom([prefill.firstName, prefill.lastName].filter(Boolean).join(' '));
    setSuggestion(null);
    setNameError(null);
  };

  const chooseContact = async () => {
    try {
      const contact = await pickContact();
      if (contact) applyContact(contact);
    } catch (e) {
      Alert.alert("Couldn't open contacts", e instanceof Error ? e.message : 'Please try again.');
    }
  };

  const submit = () => {
    if (!firstName.trim()) {
      setNameError('Add a name so you know who this is.');
      return;
    }
    const birthdayValue = birthday && !yearKnown ? withUnknownYear(birthday) : birthday;
    onSubmit({
      firstName: firstName.trim(),
      relationshipType,
      birthday: birthdayValue,
      notes: notes.trim() || null,
      phone: phone.trim() || null,
      lastName,
    });
  };

  return (
    <View style={{ gap: Spacing.xl }}>
      {Platform.OS !== 'web' ? (
        <View style={{ gap: Spacing.xs }}>
          <Button title="Fill in from contacts" variant="secondary" onPress={chooseContact} />
          {linkedFrom ? (
            <Text variant="caption" muted style={{ textAlign: 'center' }}>
              Details from {linkedFrom} in your contacts. Check them below.
            </Text>
          ) : null}
        </View>
      ) : null}

      <Field
        label="Name"
        value={firstName}
        onChangeText={(v) => {
          setFirstName(v);
          setNameError(null);
        }}
        placeholder="What you call them, e.g. Mum or Sarah"
        autoCapitalize="words"
        autoCorrect={false}
        textContentType="givenName"
        autoFocus={!initial?.firstName}
        onNext={() => phoneRef.current?.focus()}
        error={nameError}
      />

      {suggestion ? (
        <ContactSuggestion
          contact={suggestion}
          onUse={() => applyContact(suggestion)}
          onDismiss={() => {
            setDismissed((d) => [...d, suggestion.id]);
            setSuggestion(null);
          }}
        />
      ) : null}

      <View style={{ gap: Spacing.sm }}>
        <Text variant="label">Who are they to you?</Text>
        <ChipRow>
          {RELATIONSHIP_OPTIONS.map((o) => (
            <Chip key={o.value} label={o.label} selected={relationshipType === o.value} onPress={() => setRelationshipType(o.value)} />
          ))}
        </ChipRow>
      </View>

      <View style={{ gap: Spacing.sm }}>
        <DateField label="Birthday (optional)" value={birthday} onChange={setBirthday} placeholder="Add their birthday" />
        {birthday ? (
          <View
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: Spacing.md,
            }}>
            <Text muted style={{ flex: 1 }}>
              I know the year they were born
            </Text>
            <Switch
              value={yearKnown}
              onValueChange={setYearKnown}
              trackColor={{ true: t.primary }}
              thumbColor={yearKnown ? t.onPrimary : undefined}
              accessibilityLabel="I know their birth year"
            />
          </View>
        ) : null}
        {birthday ? <Button title="Remove birthday" variant="ghost" onPress={() => setBirthday(null)} /> : null}
      </View>

      <Field
        ref={phoneRef}
        label="Mobile number (optional)"
        onNext={() => notesRef.current?.focus()}
        value={phone}
        onChangeText={setPhone}
        placeholder="+353 87 123 4567"
        keyboardType="phone-pad"
        textContentType="telephoneNumber"
        autoComplete="tel"
        hint={phoneHint(phone)}
      />

      <Field
        ref={notesRef}
        label="Notes (optional)"
        value={notes}
        onChangeText={setNotes}
        placeholder="Little things worth remembering"
        multiline
        style={{ minHeight: 110, textAlignVertical: 'top' }}
      />

      <Button title={submitLabel} onPress={submit} loading={submitting} />
    </View>
  );
}

/** Shows the country code we'll add, or asks for one. */
function phoneHint(typed: string): string {
  const saved = phoneToSave(typed, phoneRegion());
  if (!saved) return 'So you can message them in one tap and invite them to a group.';
  if (!saved.startsWith('+')) return 'Add the country code, such as +353, to message them on WhatsApp.';
  return typed.trim().startsWith('+') ? 'Message opens their WhatsApp chat directly.' : `Saved as ${formatPhone(saved)}.`;
}

/** "Found Rory Byrne in your contacts": shows what merging would add. */
function ContactSuggestion({ contact, onUse, onDismiss }: { contact: RawContact; onUse: () => void; onDismiss: () => void }) {
  const prefill = contactToPrefill(contact);
  if (!prefill) return null;
  const full = [prefill.firstName, prefill.lastName].filter(Boolean).join(' ');
  const details = [
    prefill.birthday ? `Birthday ${formatDayMonth(parseDateOnly(prefill.birthday))}` : null,
    prefill.phone ? formatPhone(prefill.phone) : null,
  ]
    .filter(Boolean)
    .join(' · ');
  return (
    <Card tone="surface" style={{ gap: Spacing.md }}>
      <View style={{ gap: 2 }}>
        <Text variant="label">Found {full} in your contacts</Text>
        <Text variant="caption" muted>
          {details}
        </Text>
      </View>
      <View style={{ flexDirection: 'row', gap: Spacing.sm }}>
        <Button title="Use their details" onPress={onUse} style={{ flex: 1, minHeight: 42 }} />
        <Button title="Not them" variant="ghost" onPress={onDismiss} style={{ minHeight: 42 }} />
      </View>
    </Card>
  );
}
