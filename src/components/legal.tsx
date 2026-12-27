import { router, type Href } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';

import { Button } from './button';
import { Card, Notice, Screen } from './screen';
import { ThemedText } from './themed-text';

import { Spacing } from '@/constants/theme';
import { strings } from '@/lib/strings';

const PRIVACY_HREF = '/privacy' as Href;
const TERMS_HREF = '/terms' as Href;

type LegalSection = {
  readonly heading: string;
  readonly items: readonly string[];
};

export type LegalDoc = {
  readonly title: string;
  readonly intro: string;
  readonly sections: readonly LegalSection[];
};

/** Compact links to Terms of Use and Privacy Policy (works on yellow and light surfaces). */
export function LegalLinks() {
  return (
    <View style={styles.linksRow}>
      <Pressable
        accessibilityRole="link"
        accessibilityLabel={strings.legal.termsLabel}
        onPress={() => router.push(TERMS_HREF)}
        style={({ pressed }) => [styles.linkTarget, pressed && styles.pressed]}>
        <ThemedText type="smallBold" themeColor="link" style={styles.linkText}>
          {strings.legal.termsLabel}
        </ThemedText>
      </Pressable>
      <ThemedText type="small" themeColor="textSecondary" accessible={false}>
        ·
      </ThemedText>
      <Pressable
        accessibilityRole="link"
        accessibilityLabel={strings.legal.privacyLabel}
        onPress={() => router.push(PRIVACY_HREF)}
        style={({ pressed }) => [styles.linkTarget, pressed && styles.pressed]}>
        <ThemedText type="smallBold" themeColor="link" style={styles.linkText}>
          {strings.legal.privacyLabel}
        </ThemedText>
      </Pressable>
    </View>
  );
}

/** Public legal document screen (reachable without sign-in). */
export function LegalDocument({
  doc,
  otherLabel,
  otherHref,
}: {
  doc: LegalDoc;
  otherLabel: string;
  otherHref: '/privacy' | '/terms';
}) {
  return (
    <Screen title={doc.title} backTo="/">
      <ThemedText type="small" themeColor="textSecondary">
        {strings.legal.updated}
      </ThemedText>
      <Notice tone="info">{doc.intro}</Notice>
      {doc.sections.map((section) => (
        <Card key={section.heading}>
          <ThemedText type="heading" accessibilityRole="header">
            {section.heading}
          </ThemedText>
          <View style={styles.items}>
            {section.items.map((item) => (
              <ThemedText key={item} type="small">
                • {item}
              </ThemedText>
            ))}
          </View>
        </Card>
      ))}
      <Button label={otherLabel} variant="secondary" onPress={() => router.push(otherHref as Href)} />
      <ThemedText type="small" themeColor="textSecondary">
        {strings.legal.draftNote}
      </ThemedText>
      <ThemedText type="smallBold">
        {strings.appName}, {strings.university}
      </ThemedText>
    </Screen>
  );
}

const styles = StyleSheet.create({
  linksRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: Spacing.two,
  },
  linkTarget: {
    minHeight: 44,
    justifyContent: 'center',
    paddingVertical: Spacing.one,
  },
  linkText: {
    textDecorationLine: 'underline',
  },
  pressed: {
    opacity: 0.6,
  },
  items: {
    gap: Spacing.two,
  },
});
