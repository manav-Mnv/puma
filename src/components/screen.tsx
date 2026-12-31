import { router, type Href } from 'expo-router';
import type { PropsWithChildren } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Icon } from './icon';
import { ThemedText } from './themed-text';
import { ThemedView } from './themed-view';

import { Radius, ReadingWidth, Spacing, Themes } from '@/constants/theme';
import { ThemeScope, useTheme } from '@/hooks/use-theme';
import { strings } from '@/lib/strings';

export function BackButton({ backTo = '/' }: { backTo?: Href }) {
  const theme = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={strings.events.back}
      onPress={() => (router.canGoBack() ? router.back() : router.replace(backTo))}
      style={({ pressed }) => [styles.back, { backgroundColor: theme.primary }, pressed && styles.pressed]}>
      <Icon name="back" color={theme.onPrimary} />
    </Pressable>
  );
}

type ScreenProps = PropsWithChildren<{ title: string; backTo?: Href; width?: number; look?: keyof typeof Themes }>;

/** Standard stack screen: back button, title, scrollable column. `look` recolours all of it. */
export function Screen({ title, backTo = '/profile', width = ReadingWidth, look = 'day', children }: ScreenProps) {
  return (
    <ThemeScope value={look === 'day' ? null : Themes[look]}>
    <ThemedView style={styles.flex}>
      <SafeAreaView style={styles.flex}>
        <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
          <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
            <View style={[styles.content, { maxWidth: width }]}>
              <BackButton backTo={backTo} />
              {title ? (
                <ThemedText type="title" accessibilityRole="header">
                  {title}
                </ThemedText>
              ) : null}
              {children}
            </View>
          </ScrollView>
        </KeyboardAvoidingView>
      </SafeAreaView>
    </ThemedView>
    </ThemeScope>
  );
}

export function Card({ children }: PropsWithChildren) {
  const theme = useTheme();
  return <View style={[styles.card, { backgroundColor: theme.backgroundElement }]}>{children}</View>;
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
  scroll: { padding: 20, paddingBottom: Spacing.six },
  content: { width: '100%', alignSelf: 'center', gap: Spacing.three },
  back: { width: 46, height: 46, borderRadius: 23, alignItems: 'center', justifyContent: 'center' },
  pressed: { opacity: 0.6 },
  card: { padding: 20, borderRadius: Radius.surface, gap: Spacing.two },
  section: { marginTop: Spacing.three },
  notice: { paddingVertical: 12, paddingHorizontal: Spacing.three, borderRadius: Radius.control },
});
