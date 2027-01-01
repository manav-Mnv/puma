import type { Href } from 'expo-router';
import type { PropsWithChildren, ReactNode } from 'react';
import { StatusBar } from 'expo-status-bar';
import { ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Badge } from './badge';
import { Motion } from './motion';
import { BackButton } from './screen';
import { ThemedText } from './themed-text';
import { ThemedView } from './themed-view';

import { MaxContentWidth, Paint, ReadingWidth, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { useWide } from '@/hooks/use-wide';
import { badgeFor, inkOn, panelFor } from '@/lib/design/badge';

type StagePageProps = PropsWithChildren<{
  /** The badge is drawn from it. Empty while loading. */
  title?: string;
  backTo?: Href;
  /** The main button. On phones it stays at the bottom of the screen; on laptops place it in `children`. */
  action?: ReactNode;
}>;

/** One event or one club: its badge on a coloured stage, on top on phones and beside the words on laptops. */
export function StagePage({ title, backTo, action, children }: StagePageProps) {
  const theme = useTheme();
  const wide = useWide();
  const insets = useSafeAreaInsets();

  const stage = (
    <View
      style={[
        wide ? styles.stageWide : [styles.stage, { height: 246 + insets.top }],
        { backgroundColor: title ? panelFor(title) : theme.backgroundElement },
      ]}>
      {title ? (
        <Motion kind="roll" style={wide ? null : styles.badge}>
          <Badge badge={badgeFor(title)} size={wide ? 380 : 256} />
        </Motion>
      ) : null}
    </View>
  );

  return (
    <ThemedView style={styles.flex}>
      {/* The panel sits behind the phone's clock and battery. */}
      {!wide && title ? <StatusBar style={inkOn(panelFor(title)) === Paint.ink ? 'dark' : 'light'} /> : null}
      <ScrollView
        contentContainerStyle={wide ? [styles.split, { paddingTop: insets.top + Spacing.four }] : styles.scroll}
        // Fields on the page: one tap sends, and iOS scrolls them above the keyboard.
        keyboardShouldPersistTaps="handled"
        automaticallyAdjustKeyboardInsets>
        {wide ? null : stage}
        {wide ? null : (
          <View style={[styles.back, { top: insets.top + Spacing.three }]}>
            <BackButton backTo={backTo} />
          </View>
        )}
        <View style={[styles.content, wide && styles.contentWide]}>
          {wide ? <BackButton backTo={backTo} /> : null}
          {children}
        </View>
        {wide ? stage : null}
      </ScrollView>

      {!wide && action ? (
        <View style={[styles.footer, { backgroundColor: theme.background, paddingBottom: Spacing.three + insets.bottom }]}>
          {action}
        </View>
      ) : null}
    </ThemedView>
  );
}

/** The page's name, in the size that fits beside the stage. */
export function StageTitle({ children }: PropsWithChildren) {
  const wide = useWide();
  return (
    <ThemedText type="title" accessibilityRole="header" style={wide ? styles.titleWide : null}>
      {children}
    </ThemedText>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  scroll: { paddingBottom: Spacing.four },
  split: {
    width: '100%',
    maxWidth: MaxContentWidth,
    alignSelf: 'center',
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 48,
    paddingHorizontal: 20,
    paddingBottom: Spacing.five,
  },
  stage: { width: '100%', alignItems: 'center', justifyContent: 'flex-end', overflow: 'hidden' },
  stageWide: { flex: 1, height: 560, borderRadius: 44, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  badge: { marginBottom: -34, marginLeft: 72 },
  back: { position: 'absolute', left: 20 },
  content: { width: '100%', maxWidth: ReadingWidth + 40, alignSelf: 'center', padding: 20, gap: Spacing.three },
  contentWide: { flex: 1, alignSelf: 'flex-start', padding: 0, maxWidth: undefined },
  titleWide: { fontSize: 72, lineHeight: 68, letterSpacing: -3.6 },
  footer: { paddingTop: Spacing.three, paddingHorizontal: 20, alignItems: 'center' },
});
