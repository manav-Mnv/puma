// The few parts the pages of the staff website are built from.
import { router } from 'expo-router';
import type { PropsWithChildren, ReactNode } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';

import { Badge } from '@/components/badge';
import { Button } from '@/components/button';
import { ThemedText } from '@/components/themed-text';
import { MenuPaint, Paint, Spacing } from '@/constants/theme';
import { useDarkMode } from '@/hooks/use-dark-mode';
import { useTheme } from '@/hooks/use-theme';
import { strings } from '@/lib/strings';

export function Page({ title, action, children }: PropsWithChildren<{ title: string; action?: ReactNode }>) {
  const theme = useTheme();
  return (
    <ScrollView
      style={[styles.page, { backgroundColor: theme.background }]}
      contentContainerStyle={styles.scroll}
      keyboardShouldPersistTaps="handled">
      <View style={styles.head}>
        <ThemedText type="title" accessibilityRole="header" style={ui.flex}>
          {title}
        </ThemedText>
        {action}
      </View>
      {children}
    </ScrollView>
  );
}

/** A yellow band for the one thing that needs this person now. */
export function Band({ text, children }: PropsWithChildren<{ text: string }>) {
  const dark = useDarkMode();
  return (
    <View style={[styles.band, { backgroundColor: dark ? MenuPaint.dark.hover : Paint.yellow }]} accessibilityRole="alert">
      <ThemedText type="heading" style={[ui.flex, { color: dark ? MenuPaint.dark.ink : Paint.ink }]}>
        {text}
      </ThemedText>
      {children}
    </View>
  );
}

/** A label over its value. */
export function Fact({ label, children }: PropsWithChildren<{ label: string }>) {
  return (
    <View style={styles.fact}>
      <ThemedText type="small" themeColor="textSecondary">
        {label}
      </ThemedText>
      <ThemedText style={ui.medium}>{children}</ThemedText>
    </View>
  );
}

export function Meter({ part, whole }: { part: number; whole: number }) {
  const theme = useTheme();
  const dark = useDarkMode();
  const width = whole ? Math.min(100, Math.round((part / whole) * 100)) : 0;
  return (
    <View style={[styles.meter, { backgroundColor: theme.backgroundElement }]} aria-hidden>
      <View style={[styles.meterFill, { width: `${width}%`, backgroundColor: MenuPaint[dark ? 'dark' : 'light'].chosen }]} />
    </View>
  );
}

export function Empty({ title, body, children }: PropsWithChildren<{ title: string; body: string }>) {
  return (
    <View style={styles.empty}>
      <Badge badge={{ shape: 'flower', fill: Paint.yellow, ink: Paint.ink, glyph: 'smile' }} size={96} />
      <ThemedText type="subtitle">{title}</ThemedText>
      <ThemedText themeColor="textSecondary">{body}</ThemedText>
      {children}
    </View>
  );
}

/** Shown in place of a form that belongs to someone else. */
export function NotAllowed() {
  const t = strings.office.states;
  return (
    <Empty title={t.blocked} body={t.blockedBody}>
      <Button label={t.toEvents} onPress={() => router.navigate('/')} />
    </Empty>
  );
}

/** Where a staff website page sits, so every page starts at the same line. */
const pagePlace = { width: '100%', maxWidth: 1180, paddingHorizontal: 44, paddingTop: 36 } as const;

export const ui = StyleSheet.create({
  place: { ...pagePlace, alignSelf: 'flex-start' },
  flex: { flex: 1, minWidth: 0 },
  row: { flexDirection: 'row', alignItems: 'center', gap: Spacing.three },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: Spacing.two },
  form: { gap: 20, maxWidth: 620, width: '100%' },
  bold: { fontWeight: 700 },
  medium: { fontWeight: 500 },
});

const styles = StyleSheet.create({
  page: { flex: 1 },
  scroll: { ...pagePlace, paddingBottom: 64, gap: 24 },
  head: { flexDirection: 'row', alignItems: 'center', gap: 20 },
  band: { flexDirection: 'row', alignItems: 'center', gap: 20, borderRadius: 24, paddingVertical: 16, paddingLeft: 26, paddingRight: 16 },
  fact: { gap: 2, minWidth: 180, flexGrow: 1, flexBasis: 180 },
  meter: { height: 8, borderRadius: 4, overflow: 'hidden', width: '100%' },
  meterFill: { height: 8, borderRadius: 4 },
  empty: { alignItems: 'flex-start', gap: Spacing.two, paddingVertical: Spacing.four },
});
