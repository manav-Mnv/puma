import { TabList, TabSlot, TabTrigger, Tabs, type TabListProps, type TabTriggerSlotProps } from 'expo-router/ui';
import { use } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { Icon, type IconName } from './icon';
import { ThemedText } from './themed-text';

import { MaxContentWidth, Paint, Radius, Spacing } from '@/constants/theme';
import { OfficeLook, useTheme } from '@/hooks/use-theme';
import { useWide } from '@/hooks/use-wide';
import { usePortalAccess } from '@/lib/api/portal';
import { strings } from '@/lib/strings';

export default function AppTabs() {
  const wide = useWide();
  const { isStaff } = usePortalAccess();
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
          {/* The tab stays, so the address still works: the screen sends students back itself. */}
          <TabButton icon="plus" wide={wide} hidden={!isStaff}>
            {strings.tabs.create}
          </TabButton>
        </TabTrigger>
        <TabTrigger name="clubs" href="/clubs" asChild>
          <TabButton icon="users" wide={wide}>
            {strings.tabs.clubs}
          </TabButton>
        </TabTrigger>
        <TabTrigger name="profile" href="/profile" asChild>
          <TabButton icon="pile" wide={wide}>
            {strings.tabs.profile}
          </TabButton>
        </TabTrigger>
      </TabBar>
    </TabList>
  );

  // A floating bar under the thumb on phones, a header on computers.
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
  hidden,
  ...props
}: TabTriggerSlotProps & { icon: IconName; wide: boolean; hidden?: boolean }) {
  const theme = useTheme();
  if (hidden) return null;
  // The phone bar is black in both looks. The computer header sits on the page, so it follows the look.
  const color = isFocused ? (wide ? theme.onPrimary : Paint.ink) : wide ? theme.text : Paint.white;
  return (
    <Pressable
      {...props}
      style={({ pressed }) => [
        wide ? styles.wideTab : styles.tab,
        isFocused && { backgroundColor: wide ? theme.primary : Paint.yellow },
        pressed && styles.pressed,
      ]}>
      {wide ? null : <Icon name={icon} size={23} color={color} />}
      <ThemedText style={[wide ? styles.wideLabel : styles.tabLabel, { color }]}>{children}</ThemedText>
    </Pressable>
  );
}

function TabBar({ wide, children, ...props }: TabListProps & { wide: boolean }) {
  const theme = useTheme();
  // Beside the staff left menu the header is only hidden: the tabs need their list to exist.
  const hidden = use(OfficeLook);
  return (
    <View
      {...props}
      role="navigation"
      style={hidden ? styles.hidden : wide ? [styles.barTop, { backgroundColor: theme.background }] : styles.barBottom}>
      <View style={wide ? styles.innerWide : styles.inner}>
        {wide ? <ThemedText style={styles.brand}>{strings.appName}</ThemedText> : null}
        {children}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  column: { flex: 1, flexDirection: 'column' },
  columnReverse: { flex: 1, flexDirection: 'column-reverse' },
  slot: { flex: 1 },
  hidden: { display: 'none' },
  barBottom: {
    position: 'absolute',
    left: 12,
    right: 12,
    bottom: 'calc(12px + env(safe-area-inset-bottom))' as never,
    alignItems: 'center',
    pointerEvents: 'box-none',
  },
  barTop: { width: '100%', alignItems: 'center' },
  inner: { width: '100%', maxWidth: 460, height: 70, padding: 6, borderRadius: 35, flexDirection: 'row', backgroundColor: Paint.ink },
  innerWide: {
    width: '100%',
    maxWidth: MaxContentWidth,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.one,
    paddingHorizontal: 20,
    paddingVertical: Spacing.three,
  },
  brand: { fontSize: 32, lineHeight: 36, fontWeight: 900, letterSpacing: -1.9, marginRight: 'auto' },
  tab: { flex: 1, borderRadius: 29, alignItems: 'center', justifyContent: 'center', gap: 1 },
  tabLabel: { fontSize: 12, lineHeight: 15, fontWeight: 500 },
  wideTab: { height: 44, justifyContent: 'center', paddingHorizontal: 18, borderRadius: Radius.pill },
  wideLabel: { fontWeight: 500 },
  pressed: { opacity: 0.7 },
});
