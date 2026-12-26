import { isRunningInExpoGo } from 'expo';
import Constants from 'expo-constants';
import * as Device from 'expo-device';
import type * as NotificationsT from 'expo-notifications';
import { router, type Href } from 'expo-router';
import { useEffect } from 'react';
import { Platform } from 'react-native';

import { supabase } from '@/lib/supabase';

type NotificationsModule = typeof NotificationsT;

let cachedNotifications: NotificationsModule | null = null;

/**
 * Loads `expo-notifications` only on native builds outside Expo Go.
 * Expo Go v57 lacks `ExpoTopicSubscriptionModule`, which throws on static import.
 */
function getNotifications(): NotificationsModule | null {
  if (Platform.OS === 'web' || isRunningInExpoGo()) return null;
  if (cachedNotifications) return cachedNotifications;
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const mod = require('expo-notifications') as NotificationsModule;
    mod.setNotificationHandler({
      handleNotification: async () => ({
        shouldShowBanner: true,
        shouldShowList: true,
        shouldPlaySound: true,
        shouldSetBadge: false,
      }),
    });
    cachedNotifications = mod;
    return mod;
  } catch {
    return null;
  }
}

/** What this phone registered, so signing out can take it back. */
let registeredToken: string | null = null;

async function registerDevice() {
  if (Platform.OS === 'web' || !Device.isDevice) return;
  const projectId = Constants.expoConfig?.extra?.eas?.projectId as string | undefined;
  if (!projectId) return;

  const Notifications = getNotifications();
  if (!Notifications) return;

  if (Platform.OS === 'android') {
    await Notifications.setNotificationChannelAsync('default', {
      name: 'EDGE',
      importance: Notifications.AndroidImportance.HIGH,
    });
  }

  let { status } = await Notifications.getPermissionsAsync();
  if (status !== 'granted') status = (await Notifications.requestPermissionsAsync()).status;
  if (status !== 'granted') return;

  const { data: token } = await Notifications.getExpoPushTokenAsync({ projectId });
  const { error } = await supabase.rpc('register_push_token', { p_token: token });
  if (!error) registeredToken = token;
}

/** Call before signing out, or the next person on this phone gets this student's alerts. */
export async function unregisterDevice() {
  if (!registeredToken) return;
  const token = registeredToken;
  registeredToken = null;
  await supabase.rpc('unregister_push_token', { p_token: token });
}

/** Registers this phone for push once the user is signed in, and opens links from tapped notifications. */
export function usePushNotifications(enabled: boolean) {
  useEffect(() => {
    if (!enabled) return;
    registerDevice().catch(() => {
      // Push is best-effort; the in-app inbox always has the notification.
    });
  }, [enabled]);

  useEffect(() => {
    const Notifications = getNotifications();
    if (!Notifications) return;
    const subscription = Notifications.addNotificationResponseReceivedListener((response) => {
      const link = response.notification.request.content.data?.link;
      if (typeof link === 'string' && link.startsWith('/')) router.push(link as Href);
    });
    return () => subscription.remove();
  }, []);
}
