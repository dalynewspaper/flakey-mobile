import { widgetTimeline, type WidgetSourceEvent } from '@/lib/widgetData';

import { upcomingWidget } from './upcoming-widget';

/** Pushes a week of daily entries to the home and lock screen widgets. */
export function updateWidgets(events: WidgetSourceEvent[]): void {
  try {
    upcomingWidget.updateTimeline(widgetTimeline(events));
  } catch (e) {
    console.warn('Widget update failed', e);
  }
}
