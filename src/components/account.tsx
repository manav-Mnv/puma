// The parts of My profile that both the phone page and the staff website use.
import { router, type Href } from 'expo-router';
import { useState } from 'react';
import { Platform, Pressable, StyleSheet, View } from 'react-native';

import { Button } from '@/components/button';
import { Icon } from '@/components/icon';
import { Card, Notice } from '@/components/screen';
import { TextField } from '@/components/text-field';
import { ThemedText } from '@/components/themed-text';
import { Radius, Spacing } from '@/constants/theme';
import { setDarkMode, useDarkMode } from '@/hooks/use-dark-mode';
import { useTheme } from '@/hooks/use-theme';
import { useDeleteMyAccount } from '@/lib/api/auth';
import { useLinkParulEmail } from '@/lib/api/portal';
import { errorMessage, strings } from '@/lib/strings';

/** T17: unverified (temporary-ID) students link their Parul mailbox here. */
export function LinkParulEmail() {
  const link = useLinkParulEmail();
  const [email, setEmail] = useState('');
  const t = strings.link;

  return (
    <Card>
      <ThemedText type="heading">{t.title}</ThemedText>
      <ThemedText type="small">{t.body}</ThemedText>
      <TextField
        label={t.email}
        placeholder="2503031461401@paruluniversity.ac.in"
        value={email}
        onChangeText={setEmail}
        autoCapitalize="none"
        keyboardType="email-address"
        inputMode="email"
      />
      {link.isSuccess ? <Notice tone="success">{t.sent}</Notice> : null}
      {link.error ? <Notice tone="danger">{errorMessage(link.error)}</Notice> : null}
      <Button label={t.submit} disabled={!email.trim()} loading={link.isPending} onPress={() => link.mutate(email)} />
    </Card>
  );
}

/** Drawn like the rows above it. The whole row is the switch. */
export function DarkModeRow() {
  const dark = useDarkMode();
  const theme = useTheme();
  const toggle = () => setDarkMode(!dark);

  return (
    <Pressable
      accessibilityRole="switch"
      accessibilityState={{ checked: dark }}
      aria-checked={dark}
      accessibilityLabel={strings.profile.darkMode}
      onPress={toggle}
      // Browsers press a switch with Space too; React Native Web only does Enter by itself.
      {...(Platform.OS === 'web' && {
        onKeyDown: (e: { key: string; preventDefault: () => void }) => {
          if (e.key !== ' ') return;
          e.preventDefault();
          toggle();
        },
      })}
      style={({ pressed }) => [styles.row, pressed && { backgroundColor: theme.backgroundElement }]}>
      <View style={[styles.rowIcon, { backgroundColor: theme.backgroundElement }]}>
        <Icon name="moon" size={20} />
      </View>
      <ThemedText style={styles.rowLabel}>{strings.profile.darkMode}</ThemedText>
      <View style={[styles.track, { borderColor: theme.text, backgroundColor: dark ? theme.primary : 'transparent' }]}>
        <View style={[styles.knob, dark ? [styles.knobOn, { backgroundColor: theme.onPrimary }] : { backgroundColor: theme.text }]} />
      </View>
    </Pressable>
  );
}

export function DeleteAccountSection() {
  const [confirming, setConfirming] = useState(false);
  const del = useDeleteMyAccount();

  if (!confirming) {
    return (
      <Button
        label={strings.profile.deleteAccount}
        variant="plain"
        onPress={() => {
          del.reset();
          setConfirming(true);
        }}
      />
    );
  }

  return (
    <Card>
      <ThemedText type="heading">{strings.profile.deleteTitle}</ThemedText>
      <Notice tone="danger">{strings.profile.deleteWarning}</Notice>
      <Button
        label={strings.profile.deleteGuide}
        variant="plain"
        onPress={() => router.push('/delete-account' as Href)}
      />
      {del.error ? <Notice tone="danger">{errorMessage(del.error)}</Notice> : null}
      <Button
        label={strings.profile.deleteConfirm}
        variant="danger"
        loading={del.isPending}
        onPress={() => del.mutate()}
      />
      <Button
        label={strings.profile.deleteCancel}
        variant="secondary"
        disabled={del.isPending}
        onPress={() => setConfirming(false)}
      />
    </Card>
  );
}

const styles = StyleSheet.create({
  row: {
    minHeight: 60,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.three,
    borderRadius: Radius.control,
    paddingVertical: Spacing.two,
    paddingHorizontal: Spacing.two,
    marginHorizontal: -Spacing.two,
  },
  rowIcon: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  rowLabel: { flex: 1, fontWeight: 700 },
  track: { width: 52, height: 30, borderRadius: Radius.pill, borderWidth: 2, padding: 3 },
  knob: { width: 20, height: 20, borderRadius: 10 },
  knobOn: { alignSelf: 'flex-end' },
});
