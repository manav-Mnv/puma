import { act } from '@testing-library/react-native';
import { router, Stack, Tabs, useLocalSearchParams } from 'expo-router';
import { renderRouter, screen } from 'expo-router/testing-library';
import { Text } from 'react-native';

import CreateScreen from '@/app/(tabs)/create';

// The form is only a stand-in that says it has finished, as after "Publish now".
jest.mock('@/components/event-wizard', () => ({
  EventWizard: ({ onDone }: { onDone: () => void }) => {
    const { useEffect } = jest.requireActual('react');
    useEffect(() => onDone(), [onDone]);
    return null;
  },
}));
jest.mock('@/lib/api/events', () => ({ useCanCreateEvents: () => true }));
jest.mock('@/lib/api/portal', () => ({
  useClubs: () => ({ isPending: false }),
  useMyApprovedClubs: () => [],
  usePortalAccess: () => ({ isStaff: true }),
}));
jest.mock('@/lib/api/profile', () => ({ useMyProfile: () => ({ isFetching: false }) }));
jest.mock('@/hooks/use-wide', () => ({ useWide: () => false }));

function EventPage() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  return <Text>{`event ${id}`}</Text>;
}

it('keeps the event page’s id when leaving a finished form', async () => {
  await renderRouter(
    {
      _layout: () => <Stack />,
      '(tabs)/_layout': () => <Tabs />,
      '(tabs)/index': () => null,
      '(tabs)/create': CreateScreen,
      'event/[id]': EventPage,
    },
    { initialUrl: '/create' },
  );
  await act(async () => router.navigate('/event/abc'));
  await act(async () => {
    jest.advanceTimersByTime(500);
  });
  expect(screen.getByText('event abc')).toBeTruthy();
});
