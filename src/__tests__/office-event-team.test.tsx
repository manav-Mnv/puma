import { act, fireEvent, render, screen } from '@testing-library/react-native';

import EventScreen from '@/app/event/[id]/index';
import { OfficeLook } from '@/hooks/use-theme';

const mockNavigate = jest.fn();
// The page's own sections have their own tests (event-page-content.test.tsx).
jest.mock('@/components/team-consent', () => ({ TeamConsent: () => null }));
jest.mock('@/components/event-page-editor', () => ({ EventPageEditor: () => null }));
jest.mock('@/components/event-page-content', () => ({ EventPageContent: () => null }));

jest.mock('expo-router', () => ({
  router: { push: jest.fn(), navigate: (href: unknown) => mockNavigate(href), back: jest.fn() },
  useFocusEffect: () => {},
  useLocalSearchParams: () => ({ id: 'evt-1' }),
  Link: ({ children }: { children: React.ReactNode }) => children,
}));

const mockQuery = (data: unknown, extra: object = {}) => ({
  data,
  error: null,
  isPending: false,
  fetchStatus: 'idle',
  refetch: jest.fn(),
  ...extra,
});

const event = {
  id: 'evt-1',
  title: 'Swift Workshop',
  status: 'published',
  organizer_name: 'Prof Mehta',
  registered_count: 0,
  waiting_count: 0,
  seat_limit: null,
  starts_at: '2027-01-02T04:30:00Z',
  ends_at: '2027-01-02T06:30:00Z',
  institute_id: 1,
  department_id: 2,
  club_id: null as string | null,
  creator_id: 'someone',
  helper_limit: 10,
};

const member = (user_id: string, full_name: string | null, role: string, over: object = {}) => ({
  user_id,
  full_name,
  id_ending: '0042',
  role,
  is_team_lead: false,
  ...over,
});

let mockEvent = event;
let mockRuns = true;
let mockScope = false;
let mockTeam: unknown[] = [];
let mockRoles: unknown[] | undefined = [];
const mockTeamCall = jest.fn();
const mockSetRole = jest.fn();
const mockSetLimit = jest.fn();
const mockRemove = jest.fn();

jest.mock('@/lib/api/session', () => ({ useSession: () => ({ session: { user: { id: 'me' } } }) }));
jest.mock('@/lib/api/tickets', () => ({
  useIsEventOrganizer: () => mockQuery(mockRuns),
  useCanCheckIn: () => mockQuery(false),
  useRemoveEventHelper: () => ({ mutateAsync: mockRemove }),
}));
jest.mock('@/lib/api/roles', () => ({
  useCanSeeRegistrations: () => mockQuery(true),
  useCanReviewEvent: () => mockQuery(false),
  useIsScopeAdmin: () => mockQuery(mockScope),
  useMyRoles: () => mockQuery(mockRoles),
  useEventTeam: () => {
    mockTeamCall();
    return mockQuery(mockTeam);
  },
  useSetEventRole: () => ({ mutateAsync: mockSetRole }),
  useSetEventHelperLimit: () => ({ mutateAsync: mockSetLimit }),
}));
jest.mock('@/hooks/use-staff-menu', () => ({ useStaffMenu: () => ({ items: [] }) }));
jest.mock('@/lib/api/portal', () => ({ useStaffEvents: () => mockQuery([]) }));
jest.mock('@/lib/api/events', () => ({ useEvent: () => mockQuery(mockEvent), useEventRoster: () => mockQuery([]) }));
jest.mock('@/lib/api/days', () => ({ useEventDays: () => mockQuery([]), useEventDayCounts: () => mockQuery([]) }));
jest.mock('@/lib/api/questions', () => ({
  useEventQuestions: () => mockQuery([]),
  useEventRegistrations: () => mockQuery([]),
  useExportEventRegistrations: () => ({}),
}));
jest.mock('@/components/stage-page', () => ({ StagePage: () => null, StageTitle: () => null }));
jest.mock('@/lib/api/profile', () => ({ useMyProfile: () => ({ data: undefined }), hasRegistrationDetails: () => false }));
jest.mock('@/lib/api/certificates', () => ({ useCompleteEvent: () => ({}) }));

const PERSON = 'Enrolment number, staff ID or Parul email';
const button = (name: string | RegExp) => screen.queryByRole('button', { name });
const press = (name: string) => fireEvent.press(screen.getByRole('button', { name }));

async function openTeam() {
  await render(
    <OfficeLook value>
      <EventScreen />
    </OfficeLook>,
  );
  await fireEvent.press(screen.getByRole('radio', { name: 'Team' }));
}

beforeEach(() => {
  jest.clearAllMocks();
  mockEvent = event;
  mockRuns = true;
  mockScope = false;
  mockRoles = [];
  mockTeam = [
    member('org', 'Other Organiser', 'event_admin'),
    member('co', 'Asha Coordinator', 'coordinator', { is_team_lead: true }),
    member('vol', null, 'volunteer', { id_ending: null }),
  ];
  mockSetRole.mockResolvedValue({ full_name: 'Ravi Shah', role: 'volunteer', is_team_lead: false, already: false });
  mockSetLimit.mockResolvedValue(undefined);
  mockRemove.mockResolvedValue(undefined);
});

test('an organiser who is not the owner cannot name or remove another organiser', async () => {
  await openTeam();
  expect(screen.getByText('2 of 10 helpers')).toBeTruthy();
  expect(screen.getByText('Coordinator, team lead')).toBeTruthy();
  expect(screen.getByText('No name')).toBeTruthy();
  expect(screen.getAllByText('ID ends in 0042')).toHaveLength(2);
  expect(button('Add an organiser')).toBeNull();
  expect(button('Remove Other Organiser')).toBeNull();
  expect(button('Leave')).toBeNull();
  expect(button('Remove Asha Coordinator')).toBeTruthy();
  expect(button('Change helper limit')).toBeNull();
});

test('roles that have not loaded mean not the owner', async () => {
  mockRoles = undefined;
  await openTeam();
  expect(button('Add an organiser')).toBeNull();
  expect(button('Remove Other Organiser')).toBeNull();
});

test.each([
  ['the creator of a non-club event', { creator_id: 'me' }, []],
  ['the club admin', { club_id: 'c1' }, [{ role: 'club_admin', scope_type: 'club', scope_id: 'c1' }]],
  ['a university admin', {}, [{ role: 'admin', scope_type: 'university', scope_id: null }]],
])('%s can name and remove organisers', async (_who, over, roles) => {
  mockEvent = { ...event, ...over };
  mockRoles = roles;
  mockSetRole.mockResolvedValue({ full_name: 'Ravi Shah', role: 'event_admin', already: false });
  await openTeam();
  expect(button('Remove Other Organiser')).toBeTruthy();
  await press('Add an organiser');
  await fireEvent.changeText(screen.getByLabelText(PERSON), ' 25UG001 ');
  await press('Add as organiser');
  expect(mockSetRole).toHaveBeenCalledWith({ person: '25UG001', role: 'event_admin', isTeamLead: false });
  expect(screen.getByText('Ravi Shah is now in the team as organiser.')).toBeTruthy();
});

test('an organiser who is not the owner leaves after a confirmation', async () => {
  mockTeam = [member('me', 'Me', 'event_admin')];
  await openTeam();
  await press('Leave');
  expect(mockRemove).not.toHaveBeenCalled();
  await press('Yes, leave');
  expect(mockRemove).toHaveBeenCalledWith('me');
  expect(mockNavigate).toHaveBeenCalledWith('/');
});

test('removing asks first', async () => {
  await openTeam();
  await press('Remove Asha Coordinator');
  await press('Cancel');
  expect(mockRemove).not.toHaveBeenCalled();
  await press('Remove Asha Coordinator');
  await press('Yes, remove');
  expect(mockRemove).toHaveBeenCalledWith('co');
  expect(screen.getByText('Asha Coordinator is no longer in the team.')).toBeTruthy();
  expect(mockNavigate).not.toHaveBeenCalled();
});

test('a coordinator never asks for the team', async () => {
  mockRuns = false;
  await render(
    <OfficeLook value>
      <EventScreen />
    </OfficeLook>,
  );
  expect(screen.queryByRole('radio', { name: 'Team' })).toBeNull();
  expect(mockTeamCall).not.toHaveBeenCalled();
});

test('an area admin who does not run the event sees the list and the limit, but no add or remove', async () => {
  mockRuns = false;
  mockScope = true;
  mockRoles = [{ role: 'admin', scope_type: 'university', scope_id: null }];
  await openTeam();
  expect(screen.getByText('Asha Coordinator')).toBeTruthy();
  expect(button('Add a helper')).toBeNull();
  expect(button('Add an organiser')).toBeNull();
  expect(button(/^Remove/)).toBeNull();
  await press('Change helper limit');
  await fireEvent.changeText(screen.getByLabelText('How many helpers may this event have?'), '25');
  await press('Save the number');
  expect(mockSetLimit).toHaveBeenCalledWith(25);
  expect(screen.getByText('This event may have 25 helpers now.')).toBeTruthy();
});

test('a limit below the helper count, below 10, above 200 or not whole is not sent', async () => {
  mockScope = true;
  mockEvent = { ...event, helper_limit: 20 };
  mockTeam = Array.from({ length: 12 }, (_, i) => member(`v${i}`, `Helper ${i}`, 'volunteer'));
  await openTeam();
  await press('Change helper limit');
  for (const bad of ['11', '9', '201', '12.5', '']) {
    await fireEvent.changeText(screen.getByLabelText('How many helpers may this event have?'), bad);
    await press('Save the number');
  }
  expect(screen.getByText('Write a number from 12 to 200.')).toBeTruthy();
  expect(mockSetLimit).not.toHaveBeenCalled();
});

test('a server refusal is shown and the typed text stays', async () => {
  mockSetRole.mockRejectedValue(new Error('helper_limit_reached'));
  await openTeam();
  await press('Add a helper');
  await fireEvent.changeText(screen.getByLabelText(PERSON), '25UG001');
  await press('Add to the team');
  expect(screen.getByText('This event has reached its helper limit.')).toBeTruthy();
  expect(screen.getByLabelText(PERSON).props.value).toBe('25UG001');
});

test('team lead is sent only for a coordinator, and "already" says so', async () => {
  mockSetRole.mockResolvedValue({ full_name: 'Ravi Shah', role: 'volunteer', already: true });
  await openTeam();
  await press('Add a helper');
  await fireEvent.changeText(screen.getByLabelText(PERSON), '25UG001');
  await fireEvent.press(screen.getByRole('radio', { name: 'Coordinator' }));
  await fireEvent.press(screen.getByRole('radio', { name: 'Yes, team lead' }));
  await fireEvent.press(screen.getByRole('radio', { name: 'Volunteer' }));
  await press('Add to the team');
  expect(mockSetRole).toHaveBeenCalledWith({ person: '25UG001', role: 'volunteer', isTeamLead: false });
  expect(screen.getByText('Ravi Shah is already in the team as volunteer.')).toBeTruthy();
});

test.each(['completed', 'cancelled'])('a %s event has no controls', async (status) => {
  mockEvent = { ...event, status, creator_id: 'me' };
  mockScope = true;
  await openTeam();
  expect(screen.getByText('Asha Coordinator')).toBeTruthy();
  expect(button(/^(Add|Remove|Leave|Change helper)/)).toBeNull();
});

test('a double press sends once', async () => {
  let done: (result: unknown) => void = () => {};
  mockSetRole.mockReturnValue(new Promise((resolve) => (done = resolve)));
  await openTeam();
  await press('Add a helper');
  await fireEvent.changeText(screen.getByLabelText(PERSON), '25UG001');
  const save = screen.getByRole('button', { name: 'Add to the team' });
  await fireEvent.press(save);
  await fireEvent.press(save);
  expect(mockSetRole).toHaveBeenCalledTimes(1);
  await act(async () => done({ full_name: null, role: 'volunteer', already: false }));
  expect(screen.getByText('No name is now in the team as volunteer.')).toBeTruthy();
});
