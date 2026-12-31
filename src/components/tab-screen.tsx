import type { PropsWithChildren, ReactElement } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  View,
  type RefreshControlProps,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ThemedText } from './themed-text';
import { ThemedView } from './themed-view';

import { BottomTabInset, ReadingWidth, Spacing } from '@/constants/theme';

type TabScreenProps = PropsWithChildren<{
  title: string;
  /** Something small at the end of the title line. */
  aside?: ReactElement;
  width?: number;
  /** Changes to the page's padding and place. */
  style?: StyleProp<ViewStyle>;
  refreshControl?: ReactElement<RefreshControlProps>;
}>;

/** A screen behind the tab bar: big title, scrolling page, room for the bar. */
export function TabScreen({ title, aside, width = ReadingWidth, style, refreshControl, children }: TabScreenProps) {
  return (
    <ThemedView style={styles.flex}>
      <SafeAreaView style={styles.flex} edges={['top']}>
        <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
          <ScrollView
            contentContainerStyle={[styles.scroll, { maxWidth: width }, style]}
            keyboardShouldPersistTaps="handled"
            refreshControl={refreshControl}>
            <View style={styles.top}>
              <ThemedText type="title" accessibilityRole="header" style={styles.title}>
                {title}
              </ThemedText>
              {aside}
            </View>
            {children}
          </ScrollView>
        </KeyboardAvoidingView>
      </SafeAreaView>
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  scroll: {
    width: '100%',
    alignSelf: 'center',
    padding: 20,
    paddingTop: Spacing.four,
    paddingBottom: BottomTabInset + Spacing.four,
    gap: Spacing.three,
  },
  top: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: Spacing.three },
  title: { flexShrink: 1 },
});
