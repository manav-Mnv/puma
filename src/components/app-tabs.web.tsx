import { TabList, TabSlot, TabTrigger, Tabs, type TabListProps, type TabTriggerSlotProps } from 'expo-router/ui';
import { Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';

import { EdgeMark } from './edge-mark';
import { Icon, type IconName } from './icon';
import { ThemedText } from './themed-text';

import { MaxContentWidth, Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { strings } from '@/lib/strings';

const WIDE = 760;

export default function AppTabs() {
  const wide = useWindowDimensions().width >= WIDE;
  const list = (
    <TabList asChild>
      <TabBar wide={wide}>
        <TabTrigger name="index" href="/" asChild>
          <TabButton icon="explore" wide={wide}>
            {strings.tabs.explore}
          </TabButton>
        </TabTrigger>
        <TabTrigger name="tickets" href="/tickets" asChild>
          <TabButton icon="ticket" wide={wide}>
            {strings.tabs.tickets}
          </TabButton>
        </TabTrigger>
        <TabTrigger name="create" href="/create" asChild>
          <TabButton icon="plus" wide={wide}>
            {strings.tabs.create}
          </TabButton>
        </TabTrigger>
        <TabTrigger name="profile" href="/profile" asChild>
          <TabButton icon="user" wide={wide}>
            {strings.tabs.profile}
          </TabButton>
        </TabTrigger>
      </TabBar>
    </TabList>
  );

  // Bottom bar under the thumb on phones, a header on computers.
  return (
    <Tabs style={wide ? styles.columnReverse : styles.column}>
      <TabSlot style={styles.slot} />
      {list}
    </Tabs>
  );
}

function TabButton({
  children,
  isFocused,
  icon,
  wide,
  ...props
}: TabTriggerSlotProps & { icon: IconName; wide: boolean }) {
  const theme = useTheme();
  return (
    <Pressable
      {...props}
      style={({ pressed }) => [
        wide ? styles.wideTab : styles.tab,
        wide && isFocused && { backgroundColor: theme.backgroundElement },
        pressed && styles.pressed,
      ]}>
      <Icon name={icon} size={wide ? 20 : 24} themeColor={isFocused ? 'primary' : 'textSecondary'} />
      <ThemedText type="smallBold" themeColor={isFocused ? 'text' : 'textSecondary'} style={wide ? null : styles.tabLabel}>
        {children}
      </ThemedText>
    </Pressable>
  );
}

function TabBar({ wide, children, ...props }: TabListProps & { wide: boolean }) {
  const theme = useTheme();
  return (
    <View
      {...props}
      role="navigation"
      style={[
        styles.bar,
        { backgroundColor: theme.background, borderColor: theme.border },
        wide ? styles.barTop : styles.barBottom,
      ]}>
      <View style={[styles.inner, wide && styles.innerWide]}>
        {wide ? (
          <View style={styles.brand}>
            <EdgeMark size={34} />
            <ThemedText type="heading">{strings.appName}</ThemedText>
          </View>
        ) : null}
        {children}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  column: { flex: 1, flexDirection: 'column' },
  columnReverse: { flex: 1, flexDirection: 'column-reverse' },
  slot: { flex: 1 },
  bar: { width: '100%', alignItems: 'center' },
  barBottom: { borderTopWidth: 1, paddingBottom: 'env(safe-area-inset-bottom)' as never },
  barTop: { borderBottomWidth: 1 },
  inner: { width: '100%', flexDirection: 'row', maxWidth: 520 },
  innerWide: { maxWidth: MaxContentWidth, paddingHorizontal: Spacing.three, paddingVertical: Spacing.two, gap: Spacing.one },
  brand: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two, marginRight: 'auto' },
  tab: { flex: 1, height: 64, alignItems: 'center', justifyContent: 'center', gap: 2 },
  tabLabel: { fontSize: 13, lineHeight: 17 },
  wideTab: {
    height: 44,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
    paddingHorizontal: Spacing.three,
    borderRadius: Radius.control,
  },
  pressed: { opacity: 0.6 },
});
