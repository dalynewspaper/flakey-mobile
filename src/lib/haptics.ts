import * as Haptics from 'expo-haptics';
import { Platform } from 'react-native';

/**
 * One vocabulary for touch feedback, so the app feels consistent:
 * select for choices and tabs, tick for a gesture crossing its threshold,
 * success when something is saved or sent, warning before anything is removed.
 * iOS only: Android's haptics vary too much by device to feel deliberate.
 */
const on = Platform.OS === 'ios';
const quiet = () => undefined;

export const haptics = {
  select: () => (on ? Haptics.selectionAsync().catch(quiet) : undefined),
  tick: () => (on ? Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(quiet) : undefined),
  press: () => (on ? Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(quiet) : undefined),
  success: () => (on ? Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(quiet) : undefined),
  warning: () => (on ? Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning).catch(quiet) : undefined),
};
