import { useEffect } from 'react';
import { AppState } from 'react-native';

import { syncAccount, type PendingHandled, type SyncRemote, type SyncStore } from '@/lib/accountSync';
import { loadDeviceValue, readDeviceValue, writeDeviceValue } from '@/lib/device-store';
import type { HandledEntry, HandledMap } from '@/lib/handled';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/providers/auth';

export const syncKeys = (userId: string) => ({
  handled: `flakey.handled.${userId}`,
  pendingHandled: `flakey.handled.pending.${userId}`,
  pins: `flakey.pins.${userId}`,
  pinsPending: `flakey.pins.pending.${userId}`,
  joined: `flakey.sync.joined.${userId}`,
});

function readStore(userId: string): SyncStore {
  const k = syncKeys(userId);
  return {
    handled: readDeviceValue<HandledMap>(k.handled, {}),
    pendingHandled: readDeviceValue<PendingHandled>(k.pendingHandled, {}),
    pins: readDeviceValue<string[]>(k.pins, []),
    pinsPending: readDeviceValue(k.pinsPending, false),
    joined: readDeviceValue(k.joined, false),
  };
}

function writeStore(userId: string, patch: Partial<SyncStore>) {
  const k = syncKeys(userId);
  for (const [name, value] of Object.entries(patch)) writeDeviceValue(k[name as keyof typeof k], value);
}

// The date (or its owner) is gone, or the account refuses the row: retrying can't help.
const PERMANENT = new Set(['23503', '42501', '23514', '22P02']);

function remoteFor(userId: string): SyncRemote {
  return {
    saveStatus: async (row) => {
      const { error } = await supabase
        .from('event_status')
        .upsert({ ...row, user_id: userId, updated_at: new Date().toISOString() }, { onConflict: 'event_id,occurrence_date' });
      if (error && PERMANENT.has(error.code)) return false;
      if (error) throw error;
      return true;
    },
    clearStatus: async (eventId, occurrence) => {
      const { error } = await supabase
        .from('event_status')
        .delete()
        .eq('user_id', userId)
        .eq('event_id', eventId)
        .eq('occurrence_date', occurrence);
      if (error) throw error;
    },
    loadStatuses: async (fromDay) => {
      const { data, error } = await supabase
        .from('event_status')
        .select('event_id, occurrence_date, status, snoozed_until')
        .eq('user_id', userId)
        .gte('occurrence_date', fromDay);
      if (error) throw error;
      return data;
    },
    savePins: async (ids) => {
      const { error } = await supabase.from('profiles').update({ pinned_person_ids: ids }).eq('id', userId);
      if (error) throw error;
    },
    loadPins: async () => {
      const { data, error } = await supabase.from('profiles').select('pinned_person_ids').eq('id', userId).maybeSingle();
      if (error) throw error;
      return data?.pinned_person_ids ?? [];
    },
  };
}

let running: Promise<void> | null = null;
let again: string | null = null;
let stoppedFor: string | null = null;

/** Syncs now, or straight after the round in progress. Offline is fine: it tries again later. */
export function requestAccountSync(userId: string): void {
  if (stoppedFor === userId) return;
  if (running) {
    again = userId;
    return;
  }
  running = (async () => {
    // Never compare with the account before this phone's own copy has loaded.
    await Promise.all(Object.values(syncKeys(userId)).map(loadDeviceValue));
    await syncAccount(
      () => readStore(userId),
      (patch) => {
        if (stoppedFor !== userId) writeStore(userId, patch);
      },
      remoteFor(userId),
    );
  })()
    .catch((e) => console.warn('Account sync will retry', e instanceof Error ? e.message : e))
    .finally(() => {
      running = null;
      const next = again;
      again = null;
      if (next) requestAccountSync(next);
    });
}

/** After the account is deleted, nothing may be written back for it. */
export function stopAccountSync(userId: string): void {
  stoppedFor = userId;
}

export function saveHandled(userId: string, map: HandledMap, changes: Record<string, HandledEntry | null>): void {
  const { pendingHandled } = readStore(userId);
  writeStore(userId, { handled: map, pendingHandled: { ...pendingHandled, ...changes } });
  requestAccountSync(userId);
}

export function savePins(userId: string, pins: string[]): void {
  writeStore(userId, { pins, pinsPending: true });
  requestAccountSync(userId);
}

/** Picks up changes made on other devices at launch and whenever the app comes back. */
export function useAccountSync() {
  const userId = useAuth().user?.id;
  useEffect(() => {
    if (!userId) return;
    requestAccountSync(userId);
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') requestAccountSync(userId);
    });
    return () => sub.remove();
  }, [userId]);
}
