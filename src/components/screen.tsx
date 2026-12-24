import { router, type Href } from 'expo-router';
import type { PropsWithChildren } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Icon } from './icon';
import { ThemedText } from './themed-text';
import { ThemedView } from './themed-view';

import { Radius, ReadingWidth, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { strings } from '@/lib/strings';

export function BackButton({ backTo = '/' }: { backTo?: Href }) {
  const theme = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={strings.events.back}
      onPress={() => (router.canGoBack() ? router.back() : router.replace(backTo))}
      style={({ pressed }) => [styles.back, { backgroundColor: theme.backgroundElement }, pressed && styles.pressed]}>
      <Icon name="back" />
    </Pressable>
  );
}

type ScreenProps = PropsWithChildren<{ title: string; backTo?: Href; width?: number }>;

/** Standard stack screen: back button, title, scrollable column. */
export function Screen({ title, backTo = '/profile', width = ReadingWidth, children }: ScreenProps) {
  return (
    <ThemedView style={styles.flex}>
      <SafeAreaView style={styles.flex}>
        <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
          <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
            <View style={[styles.content, { maxWidth: width }]}>
              <BackButton backTo={backTo} />
              <ThemedText type="subtitle" accessibilityRole="header">
                {title}
              </ThemedText>
              {children}
            </View>
          </ScrollView>
        </KeyboardAvoidingView>
      </SafeAreaView>
    </ThemedView>
  );
}

export function Card({ children }: PropsWithChildren) {
  const theme = useTheme();
  // An outline, not a fill: text fields are filled, and must stand out inside it.
  return <View style={[styles.card, { borderColor: theme.border }]}>{children}</View>;
}

export function SectionTitle({ children }: PropsWithChildren) {
  return (
    <ThemedText type="heading" accessibilityRole="header" style={styles.section}>
      {children}
    </ThemedText>
  );
}

/** Says what happened and, for an empty list, what to do next. */
export function Notice({
  tone = 'info',
  children,
}: PropsWithChildren<{ tone?: 'info' | 'success' | 'warning' | 'danger' }>) {
  const theme = useTheme();
  const look = {
    info: { backgroundColor: theme.backgroundElement, color: theme.text },
    success: { backgroundColor: theme.successSoft, color: theme.success },
    warning: { backgroundColor: theme.warningSoft, color: theme.warning },
    danger: { backgroundColor: theme.dangerSoft, color: theme.danger },
  }[tone];
  return (
    <View style={[styles.notice, { backgroundColor: look.backgroundColor }]}>
      <ThemedText type="small" accessibilityRole={tone === 'info' ? undefined : 'alert'} style={{ color: look.color }}>
        {children}
      </ThemedText>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  scroll: { padding: Spacing.three, paddingBottom: Spacing.six },
  content: { width: '100%', alignSelf: 'center', gap: Spacing.three },
  back: { width: 44, height: 44, borderRadius: Radius.control, alignItems: 'center', justifyContent: 'center' },
  pressed: { opacity: 0.6 },
  card: {
    borderWidth: 1, padding: Spacing.three, borderRadius: Radius.surface, gap: Spacing.two },
  section: { marginTop: Spacing.three },
  notice: { paddingVertical: 12, paddingHorizontal: Spacing.three, borderRadius: Radius.control },
});
