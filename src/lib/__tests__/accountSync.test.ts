/// <reference types="node" />
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { mergePins, syncAccount, type StatusRow, type SyncRemote, type SyncStore } from '../accountSync';

const NOW = new Date(2026, 11, 20, 9);

function account(rows: StatusRow[] = [], pins: string[] = []) {
  const state = { rows: [...rows], pins: [...pins], online: true };
  const check = () => {
    if (!state.online) throw new Error('offline');
  };
  const drop = (id: string, day: string) => state.rows.filter((r) => !(r.event_id === id && r.occurrence_date === day));
  const remote: SyncRemote = {
    saveStatus: async (row) => {
      check();
      if (row.event_id === 'deleted') return false;
      state.rows = [...drop(row.event_id, row.occurrence_date), row];
      return true;
    },
    clearStatus: async (id, day) => {
      check();
      state.rows = drop(id, day);
    },
    loadStatuses: async (from) => {
      check();
      return state.rows.filter((r) => r.occurrence_date >= from);
    },
    savePins: async (ids) => {
      check();
      state.pins = ids;
    },
    loadPins: async () => {
      check();
      return state.pins;
    },
  };
  return { state, remote };
}

function phone(over: Partial<SyncStore> = {}) {
  let store: SyncStore = { handled: {}, pendingHandled: {}, pins: [], pinsPending: false, joined: true, ...over };
  return { read: () => store, write: (patch: Partial<SyncStore>) => void (store = { ...store, ...patch }) };
}

const done = (id: string): StatusRow => ({ event_id: id, occurrence_date: '2026-12-25', status: 'done', snoozed_until: null });

describe('account sync', () => {
  it('sends choices made before syncing existed, and keeps both sets of pins', async () => {
    const a = account([], ['p1', 'p2']);
    const p = phone({ joined: false, handled: { 'e1@2026-12-25': { done: true } }, pins: ['p2', 'p3'] });
    await syncAccount(p.read, p.write, a.remote, NOW);
    assert.deepEqual(a.state.rows, [done('e1')]);
    assert.deepEqual(a.state.pins, ['p1', 'p2', 'p3']);
    assert.deepEqual(p.read().pins, ['p1', 'p2', 'p3']);
    assert.equal(p.read().joined, true);
  });

  it('carries done, snooze and undo from one phone to another', async () => {
    const a = account();
    const one = phone({
      handled: { 'e1@2026-12-25': { done: true }, 'e2@2026-12-28': { until: '2026-12-21' } },
      pendingHandled: { 'e1@2026-12-25': { done: true }, 'e2@2026-12-28': { until: '2026-12-21' } },
    });
    const two = phone();
    await syncAccount(one.read, one.write, a.remote, NOW);
    await syncAccount(two.read, two.write, a.remote, NOW);
    assert.deepEqual(two.read().handled, { 'e1@2026-12-25': { done: true }, 'e2@2026-12-28': { until: '2026-12-21' } });
    two.write({ handled: { 'e2@2026-12-28': { until: '2026-12-21' } }, pendingHandled: { 'e1@2026-12-25': null } });
    await syncAccount(two.read, two.write, a.remote, NOW);
    await syncAccount(one.read, one.write, a.remote, NOW);
    assert.deepEqual(one.read().handled, { 'e2@2026-12-28': { until: '2026-12-21' } });
  });

  it('keeps everything while offline and sends it later', async () => {
    const a = account();
    a.state.online = false;
    const p = phone({
      handled: { 'e1@2026-12-25': { done: true } },
      pendingHandled: { 'e1@2026-12-25': { done: true } },
      pins: ['p1'],
      pinsPending: true,
    });
    await assert.rejects(syncAccount(p.read, p.write, a.remote, NOW));
    assert.deepEqual(p.read().handled, { 'e1@2026-12-25': { done: true } });
    assert.deepEqual(p.read().pins, ['p1']);
    a.state.online = true;
    await syncAccount(p.read, p.write, a.remote, NOW);
    assert.deepEqual(a.state.rows, [done('e1')]);
    assert.deepEqual(a.state.pins, ['p1']);
    assert.deepEqual(p.read().pendingHandled, {});
    assert.equal(p.read().pinsPending, false);
  });

  it('does not lose an undo tapped while the first choice is being sent', async () => {
    const a = account();
    const p = phone({ handled: { 'e1@2026-12-25': { done: true } }, pendingHandled: { 'e1@2026-12-25': { done: true } } });
    const save = a.remote.saveStatus;
    a.remote.saveStatus = async (row) => {
      p.write({ handled: {}, pendingHandled: { 'e1@2026-12-25': null } });
      return save(row);
    };
    await syncAccount(p.read, p.write, a.remote, NOW);
    assert.deepEqual(p.read().handled, {});
    await syncAccount(p.read, p.write, a.remote, NOW);
    assert.deepEqual(a.state.rows, []);
  });

  it('forgets a choice about a date that was deleted, instead of getting stuck', async () => {
    const a = account();
    const p = phone({ pendingHandled: { 'deleted@2026-12-25': { done: true }, 'e1@2026-12-25': { done: true } } });
    await syncAccount(p.read, p.write, a.remote, NOW);
    assert.deepEqual(a.state.rows, [done('e1')]);
    assert.deepEqual(p.read().pendingHandled, {});
  });

  it('takes unpinning from another device', async () => {
    const a = account([], ['p1']);
    const p = phone({ pins: ['p1', 'p2'] });
    await syncAccount(p.read, p.write, a.remote, NOW);
    assert.deepEqual(p.read().pins, ['p1']);
  });

  it('caps merged pins', () => {
    assert.equal(mergePins(['a', 'b', 'c', 'd', 'e'], ['f', 'g', 'h', 'i']).length, 8);
  });
});
