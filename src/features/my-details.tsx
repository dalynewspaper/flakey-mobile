import { useState } from 'react';
import { Alert, Switch, View } from 'react-native';

import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { isBirthYearUnknown } from '@/lib/dates';
import { whatGroupSees, type GroupKind } from '@/lib/groups';
import { useAuth } from '@/providers/auth';
import { Avatar, Button, Card, Field, Text } from '@/ui';
import { DateField } from '@/ui/date-field';

import { useProfile } from './data';
import { useGroups, type GroupMember, type MyDetails } from './groups';
import { pickProfilePhoto } from './photos';

/**
 * What to start the form with: what this group already has, else what you
 * shared with another group, else the name on your account.
 */
export function useMyStartingDetails(groupId?: string): { ready: boolean; start: MyDetails } {
  const userId = useAuth().user?.id;
  const groups = useGroups();
  const profile = useProfile();
  const mine = (groups.data ?? []).flatMap((g) => g.members).filter((m) => m.user_id === userId);
  const here = mine.find((m) => m.group_id === groupId);
  // A group that has the year beats a coworkers group that never does.
  const known: GroupMember | undefined = here ?? mine.find((m) => m.birthday && !isBirthYearUnknown(m.birthday)) ?? mine[0];
  const [first = '', ...rest] = (profile.data?.name ?? '').trim().split(/\s+/);
  return {
    ready: !groups.isPending && !profile.isPending,
    start: {
      firstName: known?.first_name ?? first,
      lastName: known ? (known.last_name ?? '') : rest.join(' '),
      birthday: known?.birthday ?? '',
      yearKnown: known?.birthday ? !isBirthYearUnknown(known.birthday) : true,
      photoUrl: known?.photo_url ?? null,
    },
  };
}

/** Your name, birthday and photo for a group, with exactly who sees what. */
export function MyDetailsFields({ kind, value, onChange }: { kind: GroupKind; value: MyDetails; onChange: (next: MyDetails) => void }) {
  const t = useTheme();
  const [picking, setPicking] = useState(false);
  const set = (patch: Partial<MyDetails>) => onChange({ ...value, ...patch });
  const photo = value.newPhoto?.uri ?? value.photoUrl;

  const choosePhoto = async () => {
    setPicking(true);
    try {
      const picked = await pickProfilePhoto();
      if (picked) set({ newPhoto: picked });
    } catch (e) {
      Alert.alert("Couldn't open your photos", e instanceof Error ? e.message : 'Please try again.');
    } finally {
      setPicking(false);
    }
  };

  return (
    <View style={{ gap: Spacing.lg }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: Spacing.md }}>
        <Avatar person={{ first_name: value.firstName, avatar_url: photo }} size={56} localFile />
        <Button
          title={photo ? 'Change photo' : 'Add your photo'}
          variant="secondary"
          onPress={choosePhoto}
          loading={picking}
          style={{ flex: 1 }}
        />
        {photo ? <Button title="Remove" variant="ghost" onPress={() => set({ newPhoto: null, photoUrl: null })} /> : null}
      </View>
      <Field
        label="Your first name"
        value={value.firstName}
        onChangeText={(firstName) => set({ firstName })}
        autoCapitalize="words"
        autoCorrect={false}
        textContentType="givenName"
        maxLength={60}
        returnKeyType="done"
      />
      <Field
        label="Your last name (optional)"
        value={value.lastName}
        onChangeText={(lastName) => set({ lastName })}
        autoCapitalize="words"
        autoCorrect={false}
        textContentType="familyName"
        maxLength={60}
        returnKeyType="done"
      />
      <DateField
        label="Your birthday"
        value={value.birthday || null}
        onChange={(birthday) => set({ birthday })}
        placeholder="Add your birthday"
      />
      {kind !== 'coworkers' ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: Spacing.md }}>
          <Text muted style={{ flex: 1 }}>
            Share the year I was born
          </Text>
          <Switch
            value={value.yearKnown}
            onValueChange={(yearKnown) => set({ yearKnown })}
            trackColor={{ true: t.primary }}
            thumbColor={value.yearKnown ? t.onPrimary : undefined}
            accessibilityLabel="Share the year I was born"
          />
        </View>
      ) : null}
      <Card tone="surface">
        <Text variant="caption" muted>
          {whatGroupSees(kind)}
        </Text>
      </Card>
    </View>
  );
}

/** The first thing missing, in plain words. */
export function missingDetail(me: MyDetails, kind: GroupKind): string | null {
  if (!me.firstName.trim()) return 'Add your name.';
  if (!me.birthday) return 'Add your birthday.';
  // Turning the year on over a stored "unknown" year needs the real date picked.
  if (kind !== 'coworkers' && me.yearKnown && isBirthYearUnknown(me.birthday))
    return 'Pick your birthday again, with the year, or turn the year off.';
  return null;
}
