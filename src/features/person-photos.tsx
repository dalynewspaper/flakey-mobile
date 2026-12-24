import { Image } from 'expo-image';
import { Link, Stack, useLocalSearchParams, usePreventZoomTransitionDismissal, useRouter } from 'expo-router';
import { useState } from 'react';
import {
  ActionSheetIOS,
  ActivityIndicator,
  Alert,
  FlatList,
  Platform,
  Pressable,
  StyleSheet,
  useWindowDimensions,
  View,
} from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { getPersonDisplayName } from '@/lib/people';
import { pickContactPhoto } from '@/lib/phoneContacts';
import { haptics } from '@/lib/haptics';
import { Avatar, Button, Card, SectionLabel, Text } from '@/ui';
import { ZoomableImage } from '@/ui/zoomable-image';

import { usePerson, type Person } from './data';
import {
  pickPhotos,
  pickProfilePhoto,
  useAddPersonPhotos,
  useDeletePersonPhoto,
  usePersonPhotos,
  useRemoveProfilePhoto,
  useSetProfilePhoto,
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
      if (source) set.mutate({ person, source }, { onSuccess: () => haptics.success(), onError: fail("Couldn't save the photo") });
    } catch (e) {
      fail("Couldn't open your photos")(e);
    }
  };

  const fromContact = async () => {
    try {
      const result = await pickContactPhoto();
      if (result === 'none') Alert.alert('No photo on that contact', 'Choose one from your photos instead.');
      else if (result)
        set.mutate({ person, source: result }, { onSuccess: () => haptics.success(), onError: fail("Couldn't save the photo") });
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
      {/* Where a person's avatar in the People list zooms to (iOS 18+). */}
      <Link.AppleZoomTarget>
        <Avatar person={person} size={96} />
      </Link.AppleZoomTarget>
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
  const [adding, setAdding] = useState(0);

  const list = photos.data ?? [];
  const shown = showAll ? list : list.slice(0, PREVIEW_COUNT);
  const tile = Math.floor((Math.min(width, 640) - Spacing.lg * 2 - GAP * (COLUMNS - 1)) / COLUMNS);

  const addPhotos = async () => {
    try {
      const sources = await pickPhotos();
      if (sources.length === 0) return;
      setAdding(sources.length);
      add.mutate(
        { personId: person.id, sources },
        { onSuccess: () => haptics.success(), onError: fail("Couldn't add every photo"), onSettled: () => setAdding(0) },
      );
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
            // On iOS 18+ the thumbnail zooms open into the viewer, and swiping down zooms it back.
            <Link key={photo.id} href={{ pathname: '/person/photos', params: { id: person.id, index: String(i) } }} asChild>
              <Link.Trigger withAppleZoom>
                <Pressable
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
              </Link.Trigger>
            </Link>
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
    </View>
  );
}

/** iOS 18 brings its own zoom transition, with swipe down to close. */
const NATIVE_ZOOM = Platform.OS === 'ios' && parseInt(String(Platform.Version), 10) >= 18;

/**
 * Full-screen photos of someone: swipe between them, pinch or double-tap to
 * zoom, swipe down to close; make one their profile photo or delete it.
 */
export function PhotoViewerScreen() {
  const { id, index: indexParam } = useLocalSearchParams<{ id: string; index?: string }>();
  const router = useRouter();
  const { width, height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const person = usePerson(id);
  const photosQuery = usePersonPhotos(id);
  const photos = photosQuery.data ?? [];
  const setProfile = useSetProfilePhoto();
  const remove = useDeletePersonPhoto();
  const start = Math.max(0, Math.min(Number(indexParam ?? 0) || 0, Math.max(photos.length - 1, 0)));
  const [current, setCurrent] = useState(start);
  const [zoomed, setZoomed] = useState(false);
  const backdrop = useSharedValue(1);
  const backdropStyle = useAnimatedStyle(() => ({ opacity: backdrop.get() }));
  // The buttons fade faster than the backdrop while the photo is pulled away.
  const chromeStyle = useAnimatedStyle(() => ({ opacity: Math.max(0, backdrop.get() * 2 - 1) }));

  // While zoomed in, a downward drag pans the photo instead of closing the viewer.
  usePreventZoomTransitionDismissal(zoomed ? { unstable_dismissalBoundsRect: { minY: height * 2 } } : undefined);

  const close = () => (router.canGoBack() ? router.back() : router.replace({ pathname: '/person/[id]', params: { id } }));
  const photo = photos[current];
  const p = person.data;
  const name = p ? getPersonDisplayName(p) : '';

  const useAsProfile = () =>
    photo &&
    p &&
    setProfile.mutate(
      { person: p, fromPhotoPath: photo.path },
      { onSuccess: () => haptics.success(), onError: fail("Couldn't set the profile photo") },
    );

  const confirmDelete = () => {
    if (!photo) return;
    haptics.warning();
    Alert.alert('Delete this photo?', `It's removed from ${name || 'their'}'s page. The original stays in your photo library.`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: () =>
          remove.mutate(
            { personId: id, photo },
            {
              onSuccess: () => {
                if (photos.length <= 1) close();
                else setCurrent((c) => Math.min(c, photos.length - 2));
              },
              onError: fail("Couldn't delete the photo"),
            },
          ),
      },
    ]);
  };

  return (
    <View style={{ flex: 1 }}>
      <Stack.Screen options={{ headerShown: false }} />
      <Animated.View style={[StyleSheet.absoluteFill, { backgroundColor: '#000' }, backdropStyle]} />
      <Link.AppleZoomTarget>
        <View style={{ width, height }}>
          {photos.length > 0 ? (
            <FlatList
              data={photos}
              keyExtractor={(item) => item.id}
              horizontal
              pagingEnabled
              scrollEnabled={!zoomed}
              showsHorizontalScrollIndicator={false}
              initialScrollIndex={start}
              getItemLayout={(_, i) => ({ length: width, offset: width * i, index: i })}
              onMomentumScrollEnd={(e) => setCurrent(Math.round(e.nativeEvent.contentOffset.x / width))}
              renderItem={({ item }) => (
                <ZoomableImage
                  uri={item.url}
                  cacheKey={item.path}
                  width={width}
                  height={height}
                  backdrop={backdrop}
                  swipeToDismiss={!NATIVE_ZOOM}
                  onZoomChange={setZoomed}
                  onDismiss={close}
                />
              )}
            />
          ) : null}
        </View>
      </Link.AppleZoomTarget>
      {/* Hidden while zoomed, so nothing sits on top of the photo. */}
      <Animated.View
        pointerEvents={zoomed ? 'none' : 'box-none'}
        style={[StyleSheet.absoluteFill, chromeStyle, zoomed ? { opacity: 0 } : null]}>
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
          <Pressable onPress={close} hitSlop={12} accessibilityRole="button" accessibilityLabel="Close">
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
      </Animated.View>
    </View>
  );
}
