import * as Haptics from 'expo-haptics';
import { Platform } from 'react-native';

/** A tap on the wrist for results people act on without looking, like a door scan. */
export function buzz(kind: 'success' | 'warning' | 'error') {
  if (Platform.OS === 'web') return;
  const type = {
    success: Haptics.NotificationFeedbackType.Success,
    warning: Haptics.NotificationFeedbackType.Warning,
    error: Haptics.NotificationFeedbackType.Error,
  }[kind];
  Promise.resolve(Haptics.notificationAsync(type)).catch(() => {});
}
