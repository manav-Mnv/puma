import AsyncStorage from '@react-native-async-storage/async-storage';
import { act, fireEvent, render, renderHook, screen } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';

import ProfileScreen from '@/app/(tabs)/profile';
import { Badge } from '@/components/badge';
import { CertificateView } from '@/components/certificate-view';
import { Screen } from '@/components/screen';
import { TextField } from '@/components/text-field';
import { night, officeNight, Paint, Themes, type Theme, type ThemeColor } from '@/constants/theme';
import { loadDarkMode, setDarkMode } from '@/hooks/use-dark-mode';
import { OfficeLook, useTheme } from '@/hooks/use-theme';
import { badgeFor } from '@/lib/design/badge';
import { strings } from '@/lib/strings';

jest.mock('expo-router', () => ({
  router: { push: jest.fn(), replace: jest.fn(), back: jest.fn(), canGoBack: () => false },
}));
jest.mock('@/lib/api/auth', () => ({
  useSignOut: () => ({ mutate: jest.fn(), isPending: false }),
  useDeleteMyAccount: () => ({ mutate: jest.fn(), reset: jest.fn(), isPending: false, error: null }),
}));
jest.mock('@/lib/api/badges', () => ({ useMyBadges: () => ({ isPending: false, titles: [] }) }));
jest.mock('@/lib/api/inbox', () => ({ useUnreadCount: () => 0 }));
jest.mock('@/lib/api/portal', () => ({
  useLinkParulEmail: () => ({ mutate: jest.fn(), isPending: false, error: null, isSuccess: false }),
  usePortalAccess: () => ({ isAD: false, isStaff: false }),
}));
jest.mock('@/lib/api/profile', () => ({
  useMyProfile: () => ({ data: { full_name: 'Ravi Shah', verification_status: 'verified' } }),
}));

const KEY = 'edge.dark';
const theSwitch = () => screen.getByRole('switch', { name: strings.profile.darkMode });
const currentTheme = async () => (await renderHook(() => useTheme())).result.current;
const colorOf = (element: { props: { style?: unknown } }) =>
  (StyleSheet.flatten(element.props.style as never) as { color?: string }).color;

beforeEach(async () => {
  await act(async () => setDarkMode(false));
  await AsyncStorage.clear();
});

describe('the switch', () => {
  it('is off and the app is light by default', async () => {
    await act(async () => loadDarkMode());
    await render(<ProfileScreen />);
    expect(theSwitch().props.accessibilityState).toEqual({ checked: false });
    expect(await currentTheme()).toBe(Themes.day);
  });

  it('turns dark on at once and saves it', async () => {
    let theme: Theme | undefined;
    // Rendered beside the screen: a second render would replace the screen.
    function Probe() {
      theme = useTheme();
      return null;
    }
    await render(
      <>
        <ProfileScreen />
        <Probe />
      </>
    );
    await fireEvent.press(theSwitch());
    expect(theSwitch().props.accessibilityState).toEqual({ checked: true });
    expect(theme).toBe(night);
    expect(await AsyncStorage.getItem(KEY)).toBe('1');

    await fireEvent.press(theSwitch());
    expect(theSwitch().props.accessibilityState).toEqual({ checked: false });
    expect(theme).toBe(Themes.day);
    expect(await AsyncStorage.getItem(KEY)).toBe('0');
  });
});

describe('the saved choice', () => {
  it('is used on the next start', async () => {
    await AsyncStorage.setItem(KEY, '1');
    await act(async () => loadDarkMode());
    expect(await currentTheme()).toBe(night);
  });

  it('falls back to light when storage cannot be read', async () => {
    jest.mocked(AsyncStorage.getItem).mockRejectedValueOnce(new Error('no storage'));
    await act(async () => loadDarkMode());
    expect(await currentTheme()).toBe(Themes.day);
  });

  it('still switches when storage cannot be written', async () => {
    jest.mocked(AsyncStorage.setItem).mockRejectedValueOnce(new Error('full'));
    await act(async () => setDarkMode(true));
    expect(await currentTheme()).toBe(night);
  });
});

describe('what follows the look', () => {
  it('keeps the certificate light', async () => {
    await act(async () => setDarkMode(true));
    await render(<CertificateView certificate={{
      serial: 'EDGE-1',
      snapshot: {
        student_name: 'Ravi Shah', student_id: '1', event_title: 'Hackathon',
        event_starts_at: '2026-01-05T04:30:00Z', venue: 'Hall', issuer: 'Club',
      },
    } as never} />);
    expect(colorOf(screen.getByText('Ravi Shah'))).toBe(Themes.day.text);
  });

  it('recolours a stack screen, but keeps the camera screen and its fields as they are', async () => {
    await act(async () => setDarkMode(true));
    await render(<Screen title="Plain"><TextField label="Name" /></Screen>);
    expect(colorOf(screen.getByText('Plain'))).toBe(night.text);
    expect(colorOf(screen.getByLabelText('Name'))).toBe(night.text);
    await screen.rerender(<Screen title="Camera" look="camera"><TextField label="Name" /></Screen>);
    expect(colorOf(screen.getByText('Camera'))).toBe(Themes.camera.text);
    // The field on it is still white, so its text stays dark.
    expect(colorOf(screen.getByLabelText('Name'))).toBe(Themes.day.text);
  });
});

/** WCAG 2.1 contrast of two #RRGGBB colours. */
function contrast(a: string, b: string) {
  const light = (hex: string) => {
    const [r, g, bl] = [1, 3, 5].map((i) => {
      const c = parseInt(hex.slice(i, i + 2), 16) / 255;
      return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * r + 0.7152 * g + 0.0722 * bl;
  };
  const [hi, lo] = [light(a), light(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

const PAIRS: [ThemeColor, ThemeColor][] = [
  ['text', 'background'],
  ['text', 'card'],
  ['textSecondary', 'background'],
  ['onPrimary', 'primary'],
  ['danger', 'dangerSoft'],
  ['warning', 'warningSoft'],
  ['success', 'successSoft'],
  ['ink', 'card'],
  ['placeholder', 'card'],
];
const LOOKS: [string, Theme][] = [
  ['light', Themes.day],
  ['dark', night],
  ['staff light', Themes.office],
  ['staff dark', officeNight],
];

describe('both looks', () => {
  it('have the same keys', () => {
    expect(Object.keys(night).sort()).toEqual(Object.keys(Themes.day).sort());
  });

  it.each(LOOKS)('%s text reaches 4.5:1 on its background', (_name, theme) => {
    const failures = PAIRS.map(([fg, bg]) => [`${fg}/${bg}`, contrast(theme[fg], theme[bg])] as const).filter(
      ([, ratio]) => ratio < 4.5
    );
    expect(failures).toEqual([]);
  });
});

describe('fields in the dark look', () => {
  it('have an edge that reaches 3:1 on the page and on the field', () => {
    expect(contrast(night.fieldBorder, night.background)).toBeGreaterThanOrEqual(3);
    expect(contrast(night.fieldBorder, night.card)).toBeGreaterThanOrEqual(3);
    expect(contrast(night.fieldBorder, night.backgroundElement)).toBeGreaterThanOrEqual(3);
  });
});

describe('the empty badge', () => {
  // The drawing library turns '#RRGGBB' into a number.
  const drawn = (hex: string) => `"payload":${Number(`0xff${hex.slice(1)}`)}`;
  const picture = async (onWhite: boolean) => {
    await act(async () => setDarkMode(true));
    return JSON.stringify((await render(<Badge badge={badgeFor('')} size={100} ghost onWhite={onWhite} />)).toJSON());
  };

  it('is light on the dark page', async () => {
    const lines = await picture(false);
    expect(lines).toContain(drawn(night.text));
    expect(lines).not.toContain(drawn(Paint.ink));
  });

  it('stays black on the white ticket', async () => {
    const lines = await picture(true);
    expect(lines).toContain(drawn(Paint.ink));
    expect(lines).not.toContain(drawn(night.text));
  });
});

describe('the profile sheet', () => {
  const colour = () =>
    (StyleSheet.flatten(screen.getByTestId('profile-sheet').props.style) as { backgroundColor?: string }).backgroundColor;
  const beside = (menu: boolean) => (
    <OfficeLook value={menu}>
      <ProfileScreen />
    </OfficeLook>
  );

  it('is white beside the staff menu in the light look, so its circles and cards show', async () => {
    await render(beside(true));
    expect(colour()).toBe(Themes.paper.background);
  });

  it('keeps the card colour without the menu, and in the dark look', async () => {
    await render(beside(false));
    expect(colour()).toBe(Themes.day.card);
    await act(async () => setDarkMode(true));
    expect(colour()).toBe(night.card);
    await screen.rerender(beside(true));
    expect(colour()).toBe(officeNight.card);
  });
});
