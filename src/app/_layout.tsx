import { Rubik_400Regular } from '@expo-google-fonts/rubik/400Regular';
import { Rubik_500Medium } from '@expo-google-fonts/rubik/500Medium';
import { Rubik_700Bold } from '@expo-google-fonts/rubik/700Bold';
import { Rubik_900Black } from '@expo-google-fonts/rubik/900Black';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { DefaultTheme, router, Stack, ThemeProvider, type ErrorBoundaryProps } from 'expo-router';
import { useFonts } from 'expo-font';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useState, type ReactNode } from 'react';
import { Platform } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { useReducedMotion } from 'react-native-reanimated';

import { INTRO_MS, LEAVING_MS, LoadingPage } from '@/components/loading-page';
import { OfficeFrame } from '@/components/office-menu';
import { StatusScreen } from '@/components/status-screen';
import { night, Themes, type Theme } from '@/constants/theme';
import { useDarkMode } from '@/hooks/use-dark-mode';
import { useSignOut } from '@/lib/api/auth';
import { useMyProfile } from '@/lib/api/profile';
import { SessionProvider, useSession } from '@/lib/api/session';
import { usePendingLink } from '@/lib/pending-link';
import { usePushNotifications } from '@/lib/push';
import { useSavedData } from '@/lib/saved-data';
import { saveSite } from '@/lib/saved-site';
import { initSentry, Sentry } from '@/lib/sentry';
import { errorMessage, strings } from '@/lib/strings';

initSentry();
SplashScreen.preventAutoHideAsync();

/** Keep what was seen today: it is also what gets saved on the device. */
const DAY = 24 * 60 * 60 * 1000;

const navigationTheme = ({ primary, background, text, border }: Theme) => ({
  ...DefaultTheme,
  colors: { ...DefaultTheme.colors, primary, background, card: background, text, border },
});

/** Without children EDGE is still loading. Holds briefly so the falling EDGE intro finishes, then falls away. */
function WithLoadingPage({ children }: { children?: ReactNode }) {
  const reduced = useReducedMotion();
  const [introDone, setIntroDone] = useState(false);
  const ready = !!children && introDone;
  const [covered, setCovered] = useState(true);
  if (!ready && !covered) setCovered(true);
  useEffect(() => {
    const timer = setTimeout(() => setIntroDone(true), reduced ? 0 : INTRO_MS);
    return () => clearTimeout(timer);
  }, [reduced]);
  useEffect(() => {
    if (!ready) return;
    const timer = setTimeout(() => setCovered(false), LEAVING_MS);
    return () => clearTimeout(timer);
  }, [ready]);
  return (
    <>
      {children}
      {covered ? <LoadingPage key="loading" leaving={ready} /> : null}
    </>
  );
}

function RootNavigator({ restored }: { restored: boolean }) {
  const { session, isLoading } = useSession();
  const profile = useMyProfile();
  const signOut = useSignOut();
  const profileLoading = !restored || (!!session && profile.isPending);
  const onboarded = !!profile.data?.onboarded_at;
  // "Signed out" only once we know: while the session loads, keeping the link would
  // send this page, or another tab, back to it later.
  usePendingLink(!isLoading && !profileLoading && !!session && onboarded, !isLoading && !session);
  usePushNotifications(!!session && onboarded);

  // The letters are ready to fall: they take over from the splash picture.
  useEffect(() => {
    SplashScreen.hideAsync();
  }, []);

  if (isLoading || profileLoading) return <WithLoadingPage />;
  // With a saved profile the app opens without internet too.
  if (session && profile.error && !profile.data) {
    return (
      <WithLoadingPage>
        <StatusScreen
          message={errorMessage(profile.error)}
          actions={[
            { label: strings.common.retry, onPress: () => profile.refetch() },
            { label: strings.profile.signOut, variant: 'secondary', onPress: () => signOut.mutate() },
          ]}
        />
      </WithLoadingPage>
    );
  }

  return (
    <WithLoadingPage>
      <OfficeFrame>
        <Stack screenOptions={{ headerShown: false }}>
          <Stack.Protected guard={!!session && onboarded}>
            <Stack.Screen name="(tabs)" />
            <Stack.Screen name="event/[id]/index" />
            <Stack.Screen name="event/[id]/scan" />
            <Stack.Screen name="admin/roles" />
            <Stack.Screen name="admin/log" />
            <Stack.Screen name="certificates/index" />
            <Stack.Screen name="certificates/[serial]" />
            <Stack.Screen name="manage/index" />
            <Stack.Screen name="ad" />
            <Stack.Screen name="super" />
            <Stack.Screen name="manage/add-club" />
            <Stack.Screen name="club/[id]/index" />
            <Stack.Screen name="club/[id]/team" />
            <Stack.Screen name="inbox" />
            <Stack.Screen name="event/[id]/display" />
            <Stack.Screen name="checkin/index" />
            <Stack.Screen name="checkin/[id]" />
            <Stack.Screen name="event/[id]/edit" />
            <Stack.Screen name="event/[id]/page" />
          </Stack.Protected>
          <Stack.Protected guard={!!session && !onboarded}>
            <Stack.Screen name="onboarding" />
          </Stack.Protected>
          <Stack.Protected guard={!session}>
            <Stack.Screen name="sign-in" />
          </Stack.Protected>
          {/* Public: anyone can verify a certificate from its QR or read Terms/Privacy/Deletion info, signed in or not. */}
          <Stack.Screen name="verify/[serial]" />
          <Stack.Screen name="privacy" />
          <Stack.Screen name="terms" />
          <Stack.Screen name="delete-account" />
        </Stack>
      </OfficeFrame>
    </WithLoadingPage>
  );
}

/** Any crash lands here instead of on a blank page. */
export function ErrorBoundary({ error, retry }: ErrorBoundaryProps) {
  useEffect(() => {
    Sentry.captureException(error);
  }, [error]);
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
  const [queryClient] = useState(() => new QueryClient({ defaultOptions: { queries: { gcTime: DAY } } }));
  const restored = useSavedData(queryClient);
  useEffect(saveSite, []);
  const dark = useDarkMode();
  const [fontsLoaded, fontError] = useFonts({
    Rubik_400Regular,
    Rubik_500Medium,
    Rubik_700Bold,
    Rubik_900Black,
  });
  // Phones wait behind the splash for the font; the website shows text at once.
  if (Platform.OS !== 'web' && !fontsLoaded && !fontError) return null;

  return (
    <GestureHandlerRootView>
    <QueryClientProvider client={queryClient}>
      <SessionProvider>
        <ThemeProvider value={navigationTheme(dark ? night : Themes.day)}>
          <StatusBar style={dark ? 'light' : 'dark'} />
          <RootNavigator restored={restored} />
        </ThemeProvider>
      </SessionProvider>
    </QueryClientProvider>
    </GestureHandlerRootView>
  );
}
