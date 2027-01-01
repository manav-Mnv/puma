import { StyleSheet, View } from 'react-native';

import { ThemedText } from './themed-text';

import { useTheme } from '@/hooks/use-theme';

/** A short state word, such as "Pending approval". */
export function Tag({ label, tone = 'info' }: { label: string; tone?: 'info' | 'success' | 'warning' | 'danger' }) {
  const theme = useTheme();
  const look = {
    info: [theme.backgroundSelected, theme.text],
    success: [theme.successSoft, theme.success],
    warning: [theme.warningSoft, theme.warning],
    danger: [theme.dangerSoft, theme.danger],
  }[tone];
  return (
    <View style={[styles.tag, { backgroundColor: look[0] }]}>
      <ThemedText type="smallBold" style={{ color: look[1], fontSize: 14, lineHeight: 18 }}>
        {label}
      </ThemedText>
    </View>
  );
}

const styles = StyleSheet.create({
  // Half the height of one line, so a long name that wraps stays a box and not a blob.
  tag: { alignSelf: 'flex-start', borderRadius: 13, paddingHorizontal: 10, paddingVertical: 4 },
});
