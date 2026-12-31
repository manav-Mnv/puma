// The staff website's menu down the left side. Phones and the native apps never draw it.
import { Link, usePathname, type Href } from 'expo-router';
import { useState, type PropsWithChildren } from 'react';
import { Platform, Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { Badge } from './badge';
import { Icon, type IconName } from './icon';
import { ThemedText } from './themed-text';

import { MenuPaint, MenuWidth, Paint, Radius } from '@/constants/theme';
import { useDarkMode } from '@/hooks/use-dark-mode';
import { useStaffMenu } from '@/hooks/use-staff-menu';
import { OfficeLook } from '@/hooks/use-theme';
import { WORDMARK } from '@/lib/design/badge';
import { currentHref, type MenuItem, type MenuKey } from '@/lib/staff-menu';
import { strings } from '@/lib/strings';

const t = strings.office;

const ICONS: Record<MenuKey, IconName> = {
  events: 'calendar',
  approvals: 'check',
  people: 'user',
  create: 'plus',
  myClub: 'users',
  clubs: 'users',
  numbers: 'screen',
  log: 'clock',
  passes: 'ticket',
  profile: 'user',
};

// The badge letters are kept in the order they fall: G, E, E, D.
const EDGE = [1, 3, 0, 2].map((i) => WORDMARK[i]);

/** Pages that fill the whole window: the projector screen and the pages anyone may read. */
const NO_MENU = /^\/(sign-in|onboarding|verify|privacy|terms|delete-account)|\/display\/?$/;

export function OfficeFrame({ children }: PropsWithChildren) {
  // A device never changes its platform, so this never remounts the page.
  return Platform.OS === 'web' ? <WebFrame>{children}</WebFrame> : <>{children}</>;
}

function WebFrame({ children }: PropsWithChildren) {
  const path = usePathname();
  const { items, waiting, title, place } = useStaffMenu();
  const on = items.length > 0 && !NO_MENU.test(path);
  // Always the same tree, so a resized window keeps the page it was on.
  return (
    <OfficeLook value={on}>
      <View style={styles.frame}>
        {on ? <Menu path={path} items={items} waiting={waiting} title={title} place={place} /> : null}
        <View style={styles.page}>{children}</View>
      </View>
    </OfficeLook>
  );
}

type MenuProps = { path: string; items: MenuItem[]; waiting: number; title: string; place: string | null };

function Menu({ path, items, waiting, title, place }: MenuProps) {
  const paint = MenuPaint[useDarkMode() ? 'dark' : 'light'];
  const current = currentHref(path, items);
  return (
    <View style={[styles.menu, { backgroundColor: paint.ground }]} role="navigation" aria-label={t.menu}>
      <ScrollView contentContainerStyle={styles.scroll}>
        <View style={styles.brand} accessibilityRole="image" accessibilityLabel={strings.appName}>
          {EDGE.map((badge, i) => (
            <Badge key={i} badge={badge} size={50} style={i ? styles.overlap : null} />
          ))}
        </View>
        <View style={styles.who}>
          {title ? (
            <ThemedText type="heading" style={{ color: paint.ink }}>
              {title}
            </ThemedText>
          ) : null}
          {place ? (
            <ThemedText type="small" style={{ color: paint.ink }}>
              {place}
            </ThemedText>
          ) : null}
        </View>
        {items.map((item) => (
          <Entry
            key={item.href}
            item={item}
            current={item.href === current}
            count={item.key === 'approvals' ? waiting : 0}
          />
        ))}
      </ScrollView>
    </View>
  );
}

function Entry({ item, current, count }: { item: MenuItem; current: boolean; count: number }) {
  const paint = MenuPaint[useDarkMode() ? 'dark' : 'light'];
  const [hovered, setHovered] = useState(false);
  const ink = current ? paint.onChosen : paint.ink;
  const label = item.club ? `${t.items[item.key]}: ${item.club}` : t.items[item.key];
  // A real link, so it opens in a new tab too. The link's child takes one flat style only.
  return (
    <Link href={item.href as Href} asChild>
      <Pressable
        accessibilityRole="link"
        accessibilityLabel={count ? `${label}, ${count}` : label}
        aria-current={current ? 'page' : undefined}
        onHoverIn={() => setHovered(true)}
        onHoverOut={() => setHovered(false)}
        style={StyleSheet.flatten([
          styles.item,
          hovered && { backgroundColor: paint.hover },
          current && { backgroundColor: paint.chosen },
        ])}>
        <Icon name={ICONS[item.key]} size={22} color={ink} />
        <ThemedText style={[styles.label, { color: ink }]}>{label}</ThemedText>
        {count ? (
          <View style={styles.count}>
            <ThemedText type="smallBold" style={{ color: Paint.ink }}>
              {count}
            </ThemedText>
          </View>
        ) : null}
      </Pressable>
    </Link>
  );
}

const styles = StyleSheet.create({
  frame: { flex: 1, flexDirection: 'row' },
  page: { flex: 1, minWidth: 0 },
  menu: { width: MenuWidth },
  scroll: { paddingHorizontal: 14, paddingTop: 24, paddingBottom: 16, gap: 4 },
  brand: { flexDirection: 'row', paddingHorizontal: 6, alignSelf: 'flex-start' },
  overlap: { marginLeft: -5 },
  who: { paddingHorizontal: 10, paddingVertical: 18, gap: 2 },
  item: { flexDirection: 'row', alignItems: 'center', gap: 14, minHeight: 48, paddingHorizontal: 18, borderRadius: Radius.pill },
  label: { flex: 1, fontWeight: 500 },
  count: { minWidth: 28, height: 28, borderRadius: 14, paddingHorizontal: 8, alignItems: 'center', justifyContent: 'center', backgroundColor: Paint.red },
});
