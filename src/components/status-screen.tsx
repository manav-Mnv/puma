import { StyleSheet, View } from 'react-native';

import { Badge } from './badge';
import { Button } from './button';
import { Motion } from './motion';
import { EdgeLoader } from './pile';
import { ThemedText } from './themed-text';
import { ThemedView } from './themed-view';

import { Paint, Spacing } from '@/constants/theme';

type StatusScreenProps = {
  message: string;
  /** Shows the message as an error with actions instead of the falling letters. */
  actions?: { label: string; onPress: () => void; variant?: 'primary' | 'secondary' }[];
};

/** Full-screen loading / error state, so the app never shows a blank page. */
export function StatusScreen({ message, actions }: StatusScreenProps) {
  return (
    <ThemedView style={styles.container}>
      <View style={styles.content} accessibilityLiveRegion="polite">
        <View style={styles.mark}>
          {actions ? (
            <Motion kind="rock">
              <Badge badge={{ shape: 'block', fill: Paint.ink, ink: Paint.pink, glyph: 'sad' }} size={124} />
            </Motion>
          ) : (
            <EdgeLoader />
          )}
        </View>
        <ThemedText
          type={actions ? 'heading' : 'default'}
          style={styles.center}
          accessibilityRole={actions ? 'alert' : undefined}>
          {message}
        </ThemedText>
        {actions?.map((a) => (
          <Button key={a.label} label={a.label} variant={a.variant} onPress={a.onPress} />
        ))}
      </View>
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: Spacing.four },
  content: { width: '100%', maxWidth: 360, gap: Spacing.three, alignItems: 'stretch' },
  mark: { alignItems: 'center', marginBottom: Spacing.two },
  center: { textAlign: 'center' },
});
