import type { PropsWithChildren } from 'react';
import { StyleSheet, View } from 'react-native';

import { Badge } from './badge';
import { Motion } from './motion';
import { ThemedText } from './themed-text';

import { Paint, Spacing } from '@/constants/theme';

/** Nothing here yet: one lonely badge, what this place is for, and what to do. */
export function EmptyState({ title, body, children }: PropsWithChildren<{ title: string; body: string }>) {
  return (
    <View style={styles.box}>
      <Motion kind="rock">
        <Badge badge={{ shape: 'dot', fill: Paint.blue, ink: Paint.white, glyph: 'sad' }} size={124} />
      </Motion>
      <ThemedText type="subtitle">{title}</ThemedText>
      <ThemedText>{body}</ThemedText>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  box: { alignItems: 'flex-start', gap: Spacing.three, paddingVertical: Spacing.four },
});
