import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import * as ImagePicker from 'expo-image-picker';

import { base64ToArrayBuffer, fitWithin, storagePathFromPublicUrl } from '@/lib/base64';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/providers/auth';

import type { Person } from './data';

/** Public bucket the web app already uses for profile photos, so they show on flakey.app too. */
const AVATAR_BUCKET = 'people-images';
/** Private bucket for the photos you keep of someone: read through short-lived signed links only. */
const PHOTO_BUCKET = 'person-photos';
const AVATAR_SIZE = 600;
const PHOTO_SIZE = 1600;
const SIGNED_URL_SECONDS = 60 * 60;

export interface PersonPhoto {
  id: string;
  path: string;
  url: string;
  width: number | null;
  height: number | null;
}

type Source = { uri: string; width?: number; height?: number };

/** Shrinks to `max` on the long side and re-encodes as JPEG (also turns HEIC into JPEG). */
async function prepare(source: Source, max: number): Promise<{ body: ArrayBuffer; width: number; height: number }> {
  const ctx = ImageManipulator.manipulate(source.uri);
  const size = fitWithin(source.width ?? 0, source.height ?? 0, max);
  // Unknown size (contact photos): bound the width, which is enough for square or portrait shots.
  if (size) ctx.resize(size);
  else if (!source.width) ctx.resize({ width: max });
  const image = await ctx.renderAsync();
  const saved = await image.saveAsync({ format: SaveFormat.JPEG, compress: 0.82, base64: true });
  if (!saved.base64) throw new Error("Couldn't read that photo.");
  return { body: base64ToArrayBuffer(saved.base64), width: saved.width, height: saved.height };
}

const newId = () => `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;

// ---------- Picking ----------

/** The system photo picker for one photo, cropped square. No library permission needed. */
export async function pickProfilePhoto(): Promise<Source | null> {
  const result = await ImagePicker.launchImageLibraryAsync({
    mediaTypes: ['images'],
    allowsEditing: true,
    aspect: [1, 1],
    quality: 1,
  });
  if (result.canceled || !result.assets[0]) return null;
  const a = result.assets[0];
  return { uri: a.uri, width: a.width, height: a.height };
}

/** The system photo picker for several photos. No library permission needed. */
export async function pickPhotos(): Promise<Source[]> {
  const result = await ImagePicker.launchImageLibraryAsync({
    mediaTypes: ['images'],
    allowsMultipleSelection: true,
    selectionLimit: 20,
    orderedSelection: true,
    quality: 1,
  });
  if (result.canceled) return [];
  return result.assets.map((a) => ({ uri: a.uri, width: a.width, height: a.height }));
}

// ---------- Profile photo ----------

function useAvatarCacheUpdate() {
  const qc = useQueryClient();
  return (person: Person) => {
    qc.setQueryData(['person', person.id], person);
    qc.invalidateQueries({ queryKey: ['people'] });
    qc.invalidateQueries({ queryKey: ['events'] });
  };
}

/** Removes the old profile photo file once it's been replaced, if it was one of ours. */
export async function removeOldAvatar(previous: string | null | undefined) {
  const path = storagePathFromPublicUrl(previous, AVATAR_BUCKET);
  if (path) await supabase.storage.from(AVATAR_BUCKET).remove([path]);
}

/** Uploads a photo of yourself to share with a group. Returns its public address. */
export async function uploadMyPhoto(userId: string, source: Source): Promise<string> {
  const { body } = await prepare(source, AVATAR_SIZE);
  const path = `${userId}/me-${newId()}.jpg`;
  const { error } = await supabase.storage.from(AVATAR_BUCKET).upload(path, body, { contentType: 'image/jpeg' });
  if (error) throw error;
  return supabase.storage.from(AVATAR_BUCKET).getPublicUrl(path).data.publicUrl;
}

async function saveAvatarUrl(userId: string, personId: string, url: string | null): Promise<Person> {
  const { data, error } = await supabase
    .from('people')
    .update({ avatar_url: url })
    .eq('id', personId)
    .eq('user_id', userId)
    .select()
    .single();
  if (error) throw error;
  return data;
}

/** Sets a person's profile photo from a picked or contact photo, or from one of their saved photos. */
export function useSetProfilePhoto() {
  const userId = useAuth().user?.id;
  const update = useAvatarCacheUpdate();
  return useMutation({
    mutationFn: async ({ person, source, fromPhotoPath }: { person: Person; source?: Source; fromPhotoPath?: string }): Promise<Person> => {
      if (!userId) throw new Error('Not signed in');
      const path = `${userId}/${person.id}-${newId()}.jpg`;
      if (fromPhotoPath) {
        const { error } = await supabase.storage.from(PHOTO_BUCKET).copy(fromPhotoPath, path, { destinationBucket: AVATAR_BUCKET });
        if (error) throw error;
      } else if (source) {
        const { body } = await prepare(source, AVATAR_SIZE);
        const { error } = await supabase.storage.from(AVATAR_BUCKET).upload(path, body, { contentType: 'image/jpeg' });
        if (error) throw error;
      } else {
        throw new Error('No photo chosen');
      }
      const url = supabase.storage.from(AVATAR_BUCKET).getPublicUrl(path).data.publicUrl;
      const saved = await saveAvatarUrl(userId, person.id, url);
      await removeOldAvatar(person.avatar_url).catch(() => undefined);
      return saved;
    },
    onSuccess: update,
  });
}

export function useRemoveProfilePhoto() {
  const userId = useAuth().user?.id;
  const update = useAvatarCacheUpdate();
  return useMutation({
    mutationFn: async (person: Person): Promise<Person> => {
      if (!userId) throw new Error('Not signed in');
      const saved = await saveAvatarUrl(userId, person.id, null);
      await removeOldAvatar(person.avatar_url).catch(() => undefined);
      return saved;
    },
    onSuccess: update,
  });
}

// ---------- Photos of someone ----------

export function usePersonPhotos(personId: string | undefined) {
  const userId = useAuth().user?.id;
  return useQuery({
    queryKey: ['person-photos', personId],
    enabled: !!userId && !!personId,
    // Signed links last an hour; refresh well before they run out.
    staleTime: 30 * 60 * 1000,
    queryFn: async (): Promise<PersonPhoto[]> => {
      const { data, error } = await supabase
        .from('person_photos')
        .select('id, storage_path, width, height')
        .eq('person_id', personId!)
        .order('created_at', { ascending: false });
      if (error) throw error;
      if (data.length === 0) return [];
      const signed = await supabase.storage.from(PHOTO_BUCKET).createSignedUrls(
        data.map((r) => r.storage_path),
        SIGNED_URL_SECONDS,
      );
      if (signed.error) throw signed.error;
      const urls = new Map(signed.data.map((s) => [s.path, s.signedUrl]));
      return data
        .map((r) => ({ id: r.id, path: r.storage_path, url: urls.get(r.storage_path) ?? '', width: r.width, height: r.height }))
        .filter((p) => p.url);
    },
  });
}

/** Uploads photos one at a time, so a failure part-way keeps the ones already saved. */
export function useAddPersonPhotos() {
  const userId = useAuth().user?.id;
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ personId, sources }: { personId: string; sources: Source[] }) => {
      if (!userId) throw new Error('Not signed in');
      let added = 0;
      for (const source of sources) {
        const { body, width, height } = await prepare(source, PHOTO_SIZE);
        const path = `${userId}/${personId}/${newId()}.jpg`;
        const up = await supabase.storage.from(PHOTO_BUCKET).upload(path, body, { contentType: 'image/jpeg' });
        if (up.error) throw up.error;
        const { error } = await supabase
          .from('person_photos')
          .insert({ user_id: userId, person_id: personId, storage_path: path, width, height });
        if (error) {
          await supabase.storage.from(PHOTO_BUCKET).remove([path]);
          throw error;
        }
        added++;
        qc.invalidateQueries({ queryKey: ['person-photos', personId] });
      }
      return added;
    },
    onSettled: (_r, _e, { personId }) => qc.invalidateQueries({ queryKey: ['person-photos', personId] }),
  });
}

export function useDeletePersonPhoto() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ photo }: { personId: string; photo: PersonPhoto }) => {
      const { error } = await supabase.from('person_photos').delete().eq('id', photo.id);
      if (error) throw error;
      await supabase.storage.from(PHOTO_BUCKET).remove([photo.path]);
    },
    onSuccess: (_r, { personId }) => qc.invalidateQueries({ queryKey: ['person-photos', personId] }),
  });
}

/** Deletes the files behind someone's photos, before the person (and so their photo rows) is removed. */
export async function removeAllPhotosOf(person: Pick<Person, 'id' | 'avatar_url'>) {
  const { data } = await supabase.from('person_photos').select('storage_path').eq('person_id', person.id);
  const paths = (data ?? []).map((r) => r.storage_path);
  if (paths.length) await supabase.storage.from(PHOTO_BUCKET).remove(paths);
  await removeOldAvatar(person.avatar_url);
}
