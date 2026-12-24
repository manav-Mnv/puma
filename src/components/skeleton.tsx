import { StyleSheet, View } from 'react-native';

import { ThemedView } from './themed-view';

import { Radius, Spacing } from '@/constants/theme';
import { strings } from '@/lib/strings';

/** Placeholder lines while a list loads, in the shape of what is coming. */
export function SkeletonList({ rows = 3, cover }: { rows?: number; cover?: boolean }) {
  return (
    <View style={styles.list} accessible accessibilityLabel={strings.common.loading} accessibilityState={{ busy: true }}>
      {Array.from({ length: rows }, (_, i) => (
        <View key={i} style={styles.row}>
          {cover ? <ThemedView type="backgroundElement" style={styles.cover} /> : null}
          <View style={styles.lines}>
            <ThemedView type="backgroundElement" style={[styles.line, { width: '45%' }]} />
            <ThemedView type="backgroundElement" style={[styles.line, styles.big]} />
            <ThemedView type="backgroundElement" style={[styles.line, { width: '60%' }]} />
          </View>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  list: { gap: Spacing.four },
  row: { flexDirection: 'row', gap: Spacing.three, alignItems: 'center' },
  cover: { width: 92, height: 92, borderRadius: Radius.control },
  lines: { flex: 1, gap: Spacing.two },
  line: { height: 14, borderRadius: 4 },
  big: { height: 22, width: '85%' },
});
