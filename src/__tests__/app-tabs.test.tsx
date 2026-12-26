import { render, screen } from '@testing-library/react-native';

import AppTabs from '@/components/app-tabs';

let mockStaff = false;
jest.mock('@/lib/api/portal', () => ({ usePortalAccess: () => ({ isStaff: mockStaff }) }));
jest.mock('expo-router/unstable-native-tabs', () => {
  const { Text, View } = jest.requireActual('react-native');
  function Trigger({ hidden, children }: { hidden?: boolean; children: React.ReactNode }) {
    return hidden ? null : <View>{children}</View>;
  }
  Trigger.Label = Text;
  Trigger.Icon = function Icon() {
    return null;
  };
  function NativeTabs({ children }: { children: React.ReactNode }) {
    return <View>{children}</View>;
  }
  NativeTabs.Trigger = Trigger;
  return { NativeTabs };
});

it.each([
  ['students', false, 0],
  ['hosts and staff', true, 1],
])('Create tab for %s', async (_who, staff, count) => {
  mockStaff = staff;
  await render(<AppTabs />);
  expect(screen.getByText('Tickets')).toBeTruthy();
  expect(screen.getByText('Clubs')).toBeTruthy();
  expect(screen.queryAllByText('Create')).toHaveLength(count);
});
