import { useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Button } from '@/components/button';
import { EdgeMark } from '@/components/edge-mark';
import { OpenInApp } from '@/components/open-in-app';
import { Notice } from '@/components/screen';
import { TextField } from '@/components/text-field';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Tilt, TiltLayer } from '@/components/tilt';
import { WeavePattern } from '@/components/weave-pattern';
import { Radius, Spacing } from '@/constants/theme';
import { useEmailSignIn, useEmailSignUp, useGoogleSignIn } from '@/lib/api/auth';
import { errorMessage, strings } from '@/lib/strings';

// Parul mail is Google Workspace, so students sign in with Google only.
// Email + password stays available for automated tests (EXPO_PUBLIC_ENABLE_EMAIL_LOGIN=true in CI).
const EMAIL_LOGIN = process.env.EXPO_PUBLIC_ENABLE_EMAIL_LOGIN === 'true';

/** The hero: an EDGE pass you can pick up and turn, over the cloth it is woven from. */
function Pass() {
  return (
    <Tilt sway style={styles.pass}>
      <WeavePattern seed="edge-pass-7" cols={32} rows={20} style={styles.passCloth} />
      <TiltLayer depth={46} style={styles.passMark}>
        <EdgeMark size={104} />
      </TiltLayer>
      <View style={styles.passStub}>
        <TiltLayer depth={18}>
          <ThemedText style={styles.passName}>{strings.appName}</ThemedText>
          <ThemedText type="small" style={styles.passUni}>
            {strings.university}
          </ThemedText>
        </TiltLayer>
      </View>
      <View style={[styles.notch, styles.notchLeft]} />
      <View style={[styles.notch, styles.notchRight]} />
    </Tilt>
  );
}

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
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const wide = width >= 900;
  const heroHeight = Math.min(430, Math.max(300, height * 0.46)) + insets.top;

  return (
    <ThemedView style={styles.flex}>
      <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView
          contentContainerStyle={[styles.page, wide && styles.pageWide]}
          keyboardShouldPersistTaps="handled">
          <View style={[styles.hero, wide ? styles.heroWide : { height: heroHeight, paddingTop: insets.top }]}>
            <WeavePattern seed="edge-loom-3" cols={48} rows={48} style={[StyleSheet.absoluteFill, styles.heroCloth]} />
            <View style={wide ? styles.passWide : null}>
              <Pass />
            </View>
          </View>

          <View style={[styles.form, wide && styles.formWide, { paddingBottom: Spacing.four + insets.bottom }]}>
            <View style={styles.column}>
              <ThemedText type="title" accessibilityRole="header">
                {strings.signIn.title}
              </ThemedText>
              <ThemedText themeColor="textSecondary">{strings.signIn.subtitle}</ThemedText>
              <Button
                label={strings.signIn.google}
                variant={EMAIL_LOGIN ? 'secondary' : 'primary'}
                loading={google.isPending}
                onPress={() => google.mutate()}
              />
              {google.error ? <Notice tone="danger">{errorMessage(google.error)}</Notice> : null}
              <OpenInApp />
              {EMAIL_LOGIN ? <EmailForm busy={google.isPending} /> : null}
              <ThemedText type="small" themeColor="textSecondary">
                {strings.signIn.noParulMail}
              </ThemedText>
            </View>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </ThemedView>
  );
}

const PASS_WIDTH = 224;

const styles = StyleSheet.create({
  flex: { flex: 1 },
  page: { flexGrow: 1 },
  pageWide: { flexDirection: 'row' },
  hero: { alignItems: 'center', justifyContent: 'center', overflow: 'hidden', backgroundColor: '#1B1446' },
  heroWide: { width: '50%', minHeight: '100%' },
  heroCloth: { opacity: 0.38 },
  form: { flexGrow: 1, padding: Spacing.four, alignItems: 'center' },
  formWide: { width: '50%', justifyContent: 'center' },
  column: { width: '100%', maxWidth: 400, gap: Spacing.three },
  pass: {
    width: PASS_WIDTH,
    height: 292,
    borderRadius: Radius.surface,
    backgroundColor: '#FFFFFF',
    boxShadow: '0 24px 40px rgba(10, 4, 40, 0.55)',
  },
  passWide: { transform: [{ scale: 1.45 }] },
  passCloth: { height: 196, borderTopLeftRadius: Radius.surface, borderTopRightRadius: Radius.surface },
  passMark: { position: 'absolute', top: 46, left: (PASS_WIDTH - 104) / 2, boxShadow: '0 14px 22px rgba(10, 4, 40, 0.5)', borderRadius: 19 },
  passStub: { flex: 1, justifyContent: 'center', paddingHorizontal: Spacing.four },
  passName: { fontSize: 34, lineHeight: 36, fontWeight: 800, color: '#1B1446', letterSpacing: -0.8 },
  passUni: { color: '#5F5A80' },
  notch: { position: 'absolute', top: 186, width: 10, height: 20, backgroundColor: '#2A1748' },
  notchLeft: { left: 0, borderTopRightRadius: 10, borderBottomRightRadius: 10 },
  notchRight: { right: 0, borderTopLeftRadius: 10, borderBottomLeftRadius: 10 },
});
