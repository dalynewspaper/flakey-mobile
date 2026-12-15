/// <reference types="node" />
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { widgetPropsFor, widgetTimeline, type WidgetSourceEvent } from '../widgetData';

const ev = (over: Partial<WidgetSourceEvent>): WidgetSourceEvent => ({
  title: "Mum's Birthday",
  date_value: '1958-12-16',
  date_type: 'recurring_annual',
  event_type: 'birthday',
  personName: 'Mum',
  ...over,
});

const events = [
  ev({}),
  ev({ title: "Sarah's Birthday", date_value: '1991-12-23', personName: 'Sarah' }),
  ev({ title: 'Move to Lisbon', date_value: '2027-01-01', date_type: 'exact_date', event_type: 'custom', personName: null }),
  ev({ title: "Leo's Birthday", date_value: '1988-01-23', personName: 'Leo' }),
  ev({ title: 'Old trip', date_value: '2020-05-01', date_type: 'exact_date', event_type: 'custom', personName: null }),
];

describe('widgetPropsFor', () => {
  it('lists the next three dates with ready-made strings', () => {
    const { items } = widgetPropsFor(events, new Date(2026, 11, 15));
    assert.deepEqual(items, [
      { name: 'Mum', label: 'Birthday', when: 'Tomorrow', day: '16', month: 'DEC', soon: true },
      { name: 'Sarah', label: 'Birthday', when: 'In 8 days', day: '23', month: 'DEC', soon: false },
      { name: 'Move to Lisbon', label: 'Key date', when: 'In 2 weeks', day: '1', month: 'JAN', soon: false },
    ]);
  });

  it('skips past one-off dates and rolls birthdays into next year', () => {
    const { items } = widgetPropsFor(events, new Date(2027, 0, 2), 5);
    assert.ok(!items.some((i) => i.name === 'Old trip' || i.name === 'Move to Lisbon'));
    assert.equal(items[0].name, 'Leo');
  });
});

describe('widgetTimeline', () => {
  it('has an entry now and at each of the next 7 midnights, counting down', () => {
    const t = widgetTimeline(events, new Date(2026, 11, 15, 14, 30));
    assert.equal(t.length, 8);
    assert.deepEqual(t[1].date, new Date(2026, 11, 16));
    assert.equal(t[0].props.items[0].when, 'Tomorrow');
    assert.equal(t[1].props.items[0].when, 'Today');
    assert.equal(t[2].props.items[0].name, 'Sarah');
  });
});
