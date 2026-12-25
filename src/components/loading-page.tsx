import { StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { SkeletonList } from './skeleton';
import { ThemedView } from './themed-view';

import { Paint, Radius, ReadingWidth, Spacing } from '@/constants/theme';

/**
 * The first thing the website shows: the page is already there, its content is still coming.
 * It is part of the HTML, so it appears before any of the app's code has arrived. That is why
 * the grey parts move with CSS (global.css), and why nothing here depends on the screen size.
 */
export function LoadingPage() {
  const insets = useSafeAreaInsets();
  return (
    <ThemedView style={styles.page}>
      <View style={[styles.column, { paddingTop: insets.top + Spacing.four }]}>
        <View style={styles.column} aria-busy>
          <ThemedView type="backgroundElement" style={styles.title} />
          <View style={styles.field} />
          <ThemedView type="backgroundElement" style={styles.poster} />
        </View>
        <SkeletonList cover rows={4} />
      </View>
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, overflow: 'hidden', alignItems: 'center', paddingHorizontal: 20 },
  column: { width: '100%', maxWidth: ReadingWidth, gap: Spacing.three },
  title: { width: '60%', height: 40, borderRadius: Radius.control },
  field: { height: 54, borderRadius: Radius.control, backgroundColor: Paint.white },
  poster: { height: 270, borderRadius: Radius.surface },
});
