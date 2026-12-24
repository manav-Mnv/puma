import { StyleSheet, View } from 'react-native';

import { Icon } from './icon';
import { ThemedText } from './themed-text';

import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { strings } from '@/lib/strings';

// Shape + text, never colour alone (NFR-3).
export function VerifiedBadge() {
  const theme = useTheme();
  return (
    <View
      style={[styles.badge, { backgroundColor: theme.successSoft }]}
      accessible
      accessibilityLabel={`${strings.events.verified}. ${strings.events.verifiedHint}`}>
      <Icon name="shield" size={15} themeColor="success" />
      <ThemedText type="smallBold" themeColor="success" style={styles.text}>
        {strings.events.verified}
      </ThemedText>
    </View>
  );
}

const styles = StyleSheet.create({
  badge: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    borderRadius: Radius.small,
    paddingHorizontal: Spacing.two,
    paddingVertical: 3,
  },
  text: { fontSize: 14, lineHeight: 18 },
});
