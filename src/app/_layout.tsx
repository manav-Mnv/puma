import { AnekLatin_400Regular } from '@expo-google-fonts/anek-latin/400Regular';
import { AnekLatin_500Medium } from '@expo-google-fonts/anek-latin/500Medium';
import { AnekLatin_600SemiBold } from '@expo-google-fonts/anek-latin/600SemiBold';
import { AnekLatin_700Bold } from '@expo-google-fonts/anek-latin/700Bold';
import { AnekLatin_800ExtraBold } from '@expo-google-fonts/anek-latin/800ExtraBold';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { DarkTheme, DefaultTheme, router, Stack, ThemeProvider, type ErrorBoundaryProps } from 'expo-router';
import { useFonts } from 'expo-font';
import * as SplashScreen from 'expo-splash-screen';
import { useEffect, useState } from 'react';
import { Platform } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';

import { StatusScreen } from '@/components/status-screen';
import { Colors } from '@/constants/theme';
import { useColorScheme } from '@/hooks/use-color-scheme';
import { useSignOut } from '@/lib/api/auth';
import { useMyProfile } from '@/lib/api/profile';
import { SessionProvider, useSession } from '@/lib/api/session';
import { usePendingLink } from '@/lib/pending-link';
import { usePushNotifications } from '@/lib/push';
import { errorMessage, strings } from '@/lib/strings';

SplashScreen.preventAutoHideAsync();

const navigationTheme = (scheme: 'light' | 'dark') => {
  const base = scheme === 'dark' ? DarkTheme : DefaultTheme;
  const c = Colors[scheme];
  return {
    ...base,
    colors: { ...base.colors, primary: c.primary, background: c.background, card: c.background, text: c.text, border: c.border },
  };
};

function RootNavigator() {
  const { session, isLoading } = useSession();
  const profile = useMyProfile();
  const signOut = useSignOut();
  const profileLoading = !!session && profile.isPending;
  const onboarded = !!profile.data?.onboarded_at;
  // "Signed out" only once we know: while the session loads, keeping the link would
  // send this page, or another tab, back to it later.
  usePendingLink(!isLoading && !profileLoading && !!session && onboarded, !isLoading && !session);
  usePushNotifications(!!session && onboarded);

  useEffect(() => {
    if (!isLoading && !profileLoading) SplashScreen.hideAsync();
  }, [isLoading, profileLoading]);

  if (isLoading || profileLoading) return <StatusScreen message={strings.signIn.loading} />;
  if (session && profile.error) {
    return (
      <StatusScreen
        message={errorMessage(profile.error)}
        actions={[
          { label: strings.common.retry, onPress: () => profile.refetch() },
          { label: strings.profile.signOut, variant: 'secondary', onPress: () => signOut.mutate() },
        ]}
      />
    );
  }

  return (
    <Stack screenOptions={{ headerShown: false }}>
      <Stack.Protected guard={!!session && onboarded}>
        <Stack.Screen name="(tabs)" />
        <Stack.Screen name="event/[id]/index" />
        <Stack.Screen name="event/[id]/scan" />
        <Stack.Screen name="admin/roles" />
        <Stack.Screen name="certificates/index" />
        <Stack.Screen name="certificates/[serial]" />
        <Stack.Screen name="manage/index" />
        <Stack.Screen name="super" />
        <Stack.Screen name="clubs" />
        <Stack.Screen name="inbox" />
        <Stack.Screen name="event/[id]/display" />
        <Stack.Screen name="checkin/index" />
        <Stack.Screen name="checkin/[id]" />
        <Stack.Screen name="event/[id]/edit" />
      </Stack.Protected>
      <Stack.Protected guard={!!session && !onboarded}>
        <Stack.Screen name="onboarding" />
      </Stack.Protected>
      <Stack.Protected guard={!session}>
        <Stack.Screen name="sign-in" />
      </Stack.Protected>
      {/* Public: anyone can verify a certificate from its QR, signed in or not. */}
      <Stack.Screen name="verify/[serial]" />
    </Stack>
  );
}

/** Any crash lands here instead of on a blank page. */
export function ErrorBoundary({ retry }: ErrorBoundaryProps) {
  return (
    <StatusScreen
      message={strings.common.crashed}
      actions={[
        { label: strings.common.retry, onPress: retry },
        { label: strings.common.home, variant: 'secondary', onPress: () => router.replace('/') },
      ]}
    />
  );
}

export default function RootLayout() {
  const colorScheme = useColorScheme();
  const [queryClient] = useState(() => new QueryClient());
  const [fontsLoaded, fontError] = useFonts({
    AnekLatin_400Regular,
    AnekLatin_500Medium,
    AnekLatin_600SemiBold,
    AnekLatin_700Bold,
    AnekLatin_800ExtraBold,
  });
  // Phones wait behind the splash for the font; the website shows text at once.
  if (Platform.OS !== 'web' && !fontsLoaded && !fontError) return null;

  return (
    <GestureHandlerRootView>
    <QueryClientProvider client={queryClient}>
      <SessionProvider>
        <ThemeProvider value={navigationTheme(colorScheme === 'dark' ? 'dark' : 'light')}>
          <RootNavigator />
        </ThemeProvider>
      </SessionProvider>
    </QueryClientProvider>
    </GestureHandlerRootView>
  );
}
