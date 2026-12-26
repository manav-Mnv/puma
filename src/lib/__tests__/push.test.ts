import { render } from '@testing-library/react-native';
import { createElement } from 'react';

import { usePushNotifications } from '@/lib/push';

const mockRpc = jest.fn().mockResolvedValue({ error: null });
jest.mock('@/lib/supabase', () => ({ supabase: { rpc: (...args: unknown[]) => mockRpc(...args) } }));

const mockIsRunningInExpoGo = jest.fn(() => false);
jest.mock('expo', () => ({
  isRunningInExpoGo: () => mockIsRunningInExpoGo(),
}));

jest.mock('expo-constants', () => ({
  __esModule: true,
  default: { expoConfig: { extra: { eas: { projectId: 'proj-1' } } } },
}));

jest.mock('expo-device', () => ({ isDevice: true }));

const mockRemove = jest.fn();
const mockSetHandler = jest.fn();
const mockSetChannel = jest.fn().mockResolvedValue(undefined);
const mockGetPermissions = jest.fn().mockResolvedValue({ status: 'granted' });
const mockRequestPermissions = jest.fn().mockResolvedValue({ status: 'granted' });
const mockGetToken = jest.fn().mockResolvedValue({ data: 'ExponentPushToken[abc]' });
const mockAddListener = jest.fn().mockReturnValue({ remove: mockRemove });
let mockThrowOnLoad = false;

jest.mock('expo-notifications', () => {
  if (mockThrowOnLoad) throw new Error("Cannot find native module 'ExpoTopicSubscriptionModule'");
  return {
    AndroidImportance: { HIGH: 4 },
    setNotificationHandler: mockSetHandler,
    setNotificationChannelAsync: mockSetChannel,
    getPermissionsAsync: mockGetPermissions,
    requestPermissionsAsync: mockRequestPermissions,
    getExpoPushTokenAsync: mockGetToken,
    addNotificationResponseReceivedListener: mockAddListener,
  };
});

jest.mock('expo-router', () => ({
  router: { push: jest.fn() },
}));

function Harness({ enabled }: { enabled: boolean }) {
  usePushNotifications(enabled);
  return null;
}

const flush = () => new Promise((r) => setTimeout(r, 0));

beforeEach(() => {
  jest.clearAllMocks();
  mockThrowOnLoad = false;
  mockIsRunningInExpoGo.mockReturnValue(false);
});

it('skips loading expo-notifications in Expo Go', async () => {
  mockIsRunningInExpoGo.mockReturnValue(true);
  mockThrowOnLoad = true;
  await render(createElement(Harness, { enabled: true }));
  await flush();
  expect(mockSetHandler).not.toHaveBeenCalled();
  expect(mockAddListener).not.toHaveBeenCalled();
  expect(mockRpc).not.toHaveBeenCalled();
});

it('survives missing native notification module outside Expo Go', async () => {
  mockThrowOnLoad = true;
  await render(createElement(Harness, { enabled: true }));
  await flush();
  expect(mockSetHandler).not.toHaveBeenCalled();
  expect(mockRpc).not.toHaveBeenCalled();
});

it('registers handler, listener, and push token on standalone builds', async () => {
  const view = await render(createElement(Harness, { enabled: true }));
  await flush();
  expect(mockSetHandler).toHaveBeenCalledTimes(1);
  expect(mockAddListener).toHaveBeenCalledTimes(1);
  expect(mockGetToken).toHaveBeenCalledWith({ projectId: 'proj-1' });
  expect(mockRpc).toHaveBeenCalledWith('register_push_token', { p_token: 'ExponentPushToken[abc]' });
  await view.unmount();
  expect(mockRemove).toHaveBeenCalledTimes(1);
});
