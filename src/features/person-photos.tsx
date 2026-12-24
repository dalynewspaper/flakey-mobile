import { Image } from 'expo-image';
import { useState } from 'react';
import { ActionSheetIOS, ActivityIndicator, Alert, FlatList, Modal, Platform, Pressable, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { pickContactPhoto } from '@/lib/phoneContacts';
import { Avatar, Button, Card, SectionLabel, Text } from '@/ui';

import type { Person } from './data';
import {
  pickPhotos,
  pickProfilePhoto,
  useAddPersonPhotos,
  useDeletePersonPhoto,
  usePersonPhotos,
  useRemoveProfilePhoto,
  useSetProfilePhoto,
  type PersonPhoto,
} from './photos';

const fail = (title: string) => (e: unknown) => Alert.alert(title, e instanceof Error ? e.message : 'Please try again.');

type Option = { label: string; destructive?: boolean; run: () => void };

/** iOS action sheet, or a plain alert with buttons elsewhere. */
function chooseFrom(title: string, options: Option[]) {
  if (Platform.OS === 'ios') {
    const labels = [...options.map((o) => o.label), 'Cancel'];
    const destructive = options.findIndex((o) => o.destructive);
    ActionSheetIOS.showActionSheetWithOptions(
      { title, options: labels, cancelButtonIndex: labels.length - 1, destructiveButtonIndex: destructive >= 0 ? destructive : undefined },
      (i) => options[i]?.run(),
    );
  } else {
    Alert.alert(title, undefined, [
      ...options.map((o) => ({ text: o.label, style: o.destructive ? ('destructive' as const) : ('default' as const), onPress: o.run })),
      { text: 'Cancel', style: 'cancel' as const },
    ]);
  }
}

/** The big avatar on someone's page. Tap to choose, change or remove their photo. */
export function ProfilePhoto({ person, name }: { person: Person; name: string }) {
  const t = useTheme();
  const set = useSetProfilePhoto();
  const remove = useRemoveProfilePhoto();
  const busy = set.isPending || remove.isPending;

  const fromLibrary = async () => {
    try {
      const source = await pickProfilePhoto();
      if (source) set.mutate({ person, source }, { onError: fail("Couldn't save the photo") });
    } catch (e) {
      fail("Couldn't open your photos")(e);
    }
  };

  const fromContact = async () => {
    try {
      const result = await pickContactPhoto();
      if (result === 'none') Alert.alert('No photo on that contact', 'Choose one from your photos instead.');
      else if (result) set.mutate({ person, source: result }, { onError: fail("Couldn't save the photo") });
    } catch (e) {
      fail("Couldn't open contacts")(e);
    }
  };

  const open = () => {
    const options: Option[] = [{ label: 'Choose from Photos', run: fromLibrary }];
    if (Platform.OS !== 'web') options.push({ label: 'Use their contact photo', run: fromContact });
    if (person.avatar_url) {
      options.push({
        label: 'Remove photo',
        destructive: true,
        run: () => remove.mutate(person, { onError: fail("Couldn't remove the photo") }),
      });
    }
    chooseFrom(person.avatar_url ? `Photo of ${name}` : `Add a photo of ${name}`, options);
  };

  return (
    <Pressable
      onPress={open}
      disabled={busy}
      accessibilityRole="button"
      accessibilityLabel={person.avatar_url ? `Change ${name}'s photo` : `Add a photo of ${name}`}
      style={({ pressed }) => ({ opacity: pressed ? 0.8 : 1 })}>
      <Avatar person={person} size={96} />
      <View
        style={{
          position: 'absolute',
          right: -4,
          bottom: -2,
          minWidth: 28,
          height: 28,
          paddingHorizontal: 8,
          borderRadius: 14,
          alignItems: 'center',
          justifyContent: 'center',
          backgroundColor: t.primary,
          borderWidth: 2,
          borderColor: t.background,
        }}>
        {busy ? (
          <ActivityIndicator size="small" color={t.onPrimary} />
        ) : (
          <Text variant="caption" style={{ color: t.onPrimary, fontSize: 11, lineHeight: 14 }}>
            {person.avatar_url ? 'Edit' : '+'}
          </Text>
        )}
      </View>
    </Pressable>
  );
}

const COLUMNS = 3;
const GAP = 6;
const PREVIEW_COUNT = 9;

/** Photos you keep of someone: private to you, added with the system picker. */
export function PersonPhotos({ person, name }: { person: Person; name: string }) {
  const t = useTheme();
  const { width } = useWindowDimensions();
  const photos = usePersonPhotos(person.id);
  const add = useAddPersonPhotos();
  const [showAll, setShowAll] = useState(false);
  const [viewing, setViewing] = useState<number | null>(null);
  const [adding, setAdding] = useState(0);

  const list = photos.data ?? [];
  const shown = showAll ? list : list.slice(0, PREVIEW_COUNT);
  const tile = Math.floor((Math.min(width, 640) - Spacing.lg * 2 - GAP * (COLUMNS - 1)) / COLUMNS);

  const addPhotos = async () => {
    try {
      const sources = await pickPhotos();
      if (sources.length === 0) return;
      setAdding(sources.length);
      add.mutate({ personId: person.id, sources }, { onError: fail("Couldn't add every photo"), onSettled: () => setAdding(0) });
    } catch (e) {
      fail("Couldn't open your photos")(e);
    }
  };

  return (
    <View style={{ gap: Spacing.sm }}>
      <SectionLabel>Photos</SectionLabel>
      {list.length > 0 ? (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: GAP }}>
          {shown.map((photo, i) => (
            <Pressable
              key={photo.id}
              onPress={() => setViewing(i)}
              accessibilityRole="imagebutton"
              accessibilityLabel={`Photo ${i + 1} of ${name}`}
              style={({ pressed }) => ({ opacity: pressed ? 0.8 : 1 })}>
              <Image
                source={{ uri: photo.url, cacheKey: photo.path }}
                style={{ width: tile, height: tile, borderRadius: Radius.sm, backgroundColor: t.surface }}
                contentFit="cover"
                transition={150}
                accessibilityIgnoresInvertColors
              />
            </Pressable>
          ))}
        </View>
      ) : !photos.isPending ? (
        <Card tone="surface" style={{ gap: Spacing.xs }}>
          <Text variant="label">Keep a few photos of {name}</Text>
          <Text variant="caption" muted>
            Handy for a birthday message. Only you can see them.
          </Text>
        </Card>
      ) : null}
      {list.length > PREVIEW_COUNT ? (
        <Button title={showAll ? 'Show fewer' : `Show all ${list.length}`} variant="ghost" onPress={() => setShowAll((s) => !s)} />
      ) : null}
      <Button
        title={adding ? `Adding ${adding} ${adding === 1 ? 'photo' : 'photos'}…` : '+ Add photos'}
        variant="ghost"
        onPress={addPhotos}
        disabled={add.isPending}
      />
      <PhotoViewer person={person} name={name} photos={list} index={viewing} onClose={() => setViewing(null)} />
    </View>
  );
}

/** Full-screen, swipe between photos; make one their profile photo or delete it. */
function PhotoViewer({
  person,
  name,
  photos,
  index,
  onClose,
}: {
  person: Person;
  name: string;
  photos: PersonPhoto[];
  index: number | null;
  onClose: () => void;
}) {
  const { width, height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const setProfile = useSetProfilePhoto();
  const remove = useDeletePersonPhoto();
  const [current, setCurrent] = useState(0);
  const photo = photos[current];

  const useAsProfile = () =>
    photo &&
    setProfile.mutate(
      { person, fromPhotoPath: photo.path },
      { onSuccess: () => Alert.alert('Profile photo updated'), onError: fail("Couldn't set the profile photo") },
    );

  const confirmDelete = () =>
    photo &&
    Alert.alert('Delete this photo?', `It's removed from ${name}'s page. The original stays in your photo library.`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: () =>
          remove.mutate(
            { personId: person.id, photo },
            {
              onSuccess: () => {
                if (photos.length <= 1) onClose();
                else setCurrent((c) => Math.min(c, photos.length - 2));
              },
              onError: fail("Couldn't delete the photo"),
            },
          ),
      },
    ]);

  return (
    <Modal
      visible={index !== null}
      animationType="fade"
      onRequestClose={onClose}
      onShow={() => setCurrent(index ?? 0)}
      statusBarTranslucent>
      <View style={{ flex: 1, backgroundColor: '#000' }}>
        {index !== null ? (
          <FlatList
            data={photos}
            keyExtractor={(p) => p.id}
            horizontal
            pagingEnabled
            showsHorizontalScrollIndicator={false}
            initialScrollIndex={Math.min(index, Math.max(photos.length - 1, 0))}
            getItemLayout={(_, i) => ({ length: width, offset: width * i, index: i })}
            onMomentumScrollEnd={(e) => setCurrent(Math.round(e.nativeEvent.contentOffset.x / width))}
            renderItem={({ item }) => (
              <Image
                source={{ uri: item.url, cacheKey: item.path }}
                style={{ width, height }}
                contentFit="contain"
                accessibilityIgnoresInvertColors
              />
            )}
          />
        ) : null}
        <View
          style={{
            position: 'absolute',
            top: insets.top + Spacing.sm,
            left: Spacing.lg,
            right: Spacing.lg,
            flexDirection: 'row',
            justifyContent: 'space-between',
            alignItems: 'center',
          }}>
          <Text variant="label" style={{ color: '#fff' }}>
            {photos.length > 1 ? `${current + 1} of ${photos.length}` : ''}
          </Text>
          <Pressable onPress={onClose} hitSlop={12} accessibilityRole="button" accessibilityLabel="Close">
            <Text variant="label" style={{ color: '#fff' }}>
              Done
            </Text>
          </Pressable>
        </View>
        <View
          style={{
            position: 'absolute',
            left: Spacing.lg,
            right: Spacing.lg,
            bottom: insets.bottom + Spacing.lg,
            flexDirection: 'row',
            gap: Spacing.sm,
          }}>
          <Button title="Use as profile photo" variant="accent" onPress={useAsProfile} loading={setProfile.isPending} style={{ flex: 1 }} />
          <Button title="Delete" variant="danger" onPress={confirmDelete} loading={remove.isPending} />
        </View>
      </View>
    </Modal>
  );
}
