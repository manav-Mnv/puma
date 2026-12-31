import { useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Button } from '@/components/button';
import { LegalLinks } from '@/components/legal';
import { OpenInApp } from '@/components/open-in-app';
import { Pile } from '@/components/pile';
import { Notice } from '@/components/screen';
import { TextField } from '@/components/text-field';
import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { useWide } from '@/hooks/use-wide';
import { useEmailSignIn, useEmailSignUp, useGoogleSignIn } from '@/lib/api/auth';
import { badgeFor, WORDMARK } from '@/lib/design/badge';
import { errorMessage, strings } from '@/lib/strings';

// Parul mail is Google Workspace, so students sign in with Google only.
// Email + password stays available for automated tests (EXPO_PUBLIC_ENABLE_EMAIL_LOGIN=true in CI).
const EMAIL_LOGIN = process.env.EXPO_PUBLIC_ENABLE_EMAIL_LOGIN === 'true';

// The kinds of event EDGE is for, as badges, with the name among them.
const samplePile = () => [
  ...['Hackathon', 'Robotics day', 'Machine learning lab', 'Night sky watch', 'Physics show', 'Chemistry live', 'Cyber security', 'Solar car talk'].map((x) => badgeFor(x)),
  ...WORDMARK,
];

function EmailForm({ busy }: { busy: boolean }) {
  const [mode, setMode] = useState<'signIn' | 'signUp'>('signIn');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [notice, setNotice] = useState<string | null>(null);
  const signIn = useEmailSignIn();
  const signUp = useEmailSignUp();
  const isSignIn = mode === 'signIn';
  const pending = signIn.isPending || signUp.isPending;
  const error = signIn.error ?? signUp.error;

  function reset() {
    signIn.reset();
    signUp.reset();
    setNotice(null);
  }

  function submit() {
    reset();
    if (isSignIn) signIn.mutate({ email, password });
    else
      signUp.mutate(
        { email, password },
        { onSuccess: (needsConfirmation) => needsConfirmation && setNotice(strings.signIn.checkEmail) }
      );
  }

  return (
    <>
      <TextField
        label={strings.signIn.email}
        value={email}
        onChangeText={setEmail}
        autoCapitalize="none"
        autoComplete="email"
        keyboardType="email-address"
        inputMode="email"
      />
      <TextField
        label={strings.signIn.password}
        value={password}
        onChangeText={setPassword}
        secureTextEntry
        autoComplete={isSignIn ? 'current-password' : 'new-password'}
        onSubmitEditing={submit}
      />
      {error ? <Notice tone="danger">{errorMessage(error)}</Notice> : null}
      {notice ? <Notice tone="success">{notice}</Notice> : null}
      <Button
        label={isSignIn ? strings.signIn.submitSignIn : strings.signIn.submitSignUp}
        loading={pending}
        disabled={busy || pending || !email || password.length < 8}
        onPress={submit}
      />
      <Button
        label={isSignIn ? strings.signIn.toggleToSignUp : strings.signIn.toggleToSignIn}
        variant="plain"
        disabled={busy || pending}
        onPress={() => {
          reset();
          setMode(isSignIn ? 'signUp' : 'signIn');
        }}
      />
    </>
  );
}

export default function SignInScreen() {
  const google = useGoogleSignIn();
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const wide = useWide();
  const [pile] = useState(samplePile);

  return (
    <View style={[styles.page, { backgroundColor: theme.background }]}>
      <Pile items={pile.map((badge, i) => ({ badge, size: (wide ? 140 : 74) + ((i * 7) % 5) * 7 }))} style={StyleSheet.absoluteFill} />
      <KeyboardAvoidingView style={styles.through} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView
          style={styles.through}
          contentContainerStyle={[
            styles.column,
            wide && styles.columnWide,
            { paddingTop: insets.top + (wide ? Spacing.six : Spacing.five) },
          ]}
          keyboardShouldPersistTaps="handled">
          <ThemedText type="title" accessibilityRole="header" style={wide ? styles.giant : styles.big}>
            {strings.signIn.title}
          </ThemedText>
          <ThemedText style={styles.medium}>{strings.signIn.subtitle}</ThemedText>
          <View style={styles.form}>
            <Button
              label={strings.signIn.google}
              variant={EMAIL_LOGIN ? 'secondary' : 'primary'}
              loading={google.isPending}
              onPress={() => google.mutate()}
            />
            {google.error ? <Notice tone="danger">{errorMessage(google.error)}</Notice> : null}
            <OpenInApp />
            {EMAIL_LOGIN ? <EmailForm busy={google.isPending} /> : null}
            <ThemedText type="small">{strings.signIn.noParulMail}</ThemedText>
            <LegalLinks />
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </View>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1 },
  // The page is over the pile. Only the words and the form catch touches.
  through: { flex: 1, pointerEvents: 'box-none' },
  column: { padding: Spacing.four, gap: Spacing.three, pointerEvents: 'box-none' },
  columnWide: { paddingHorizontal: 72 },
  big: { fontSize: 54, lineHeight: 51, letterSpacing: -2.7 },
  giant: { fontSize: 124, lineHeight: 110, letterSpacing: -7, maxWidth: 900 },
  medium: { fontWeight: 500 },
  form: { width: '100%', maxWidth: 400, gap: Spacing.three },
});
