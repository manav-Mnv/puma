import { fireEvent, render, screen } from '@testing-library/react-native';
import { router } from 'expo-router';

import ClubsScreen from '@/app/(tabs)/clubs';
import ClubScreen from '@/app/club/[id]/index';
import AddClubScreen from '@/app/manage/add-club';

const mockToggle = jest.fn();
const mockCreate = jest.fn();
let mockAccess: Record<string, unknown> = {};
let mockClub: Record<string, unknown> = {};
let mockEvents: Record<string, unknown>[] = [];
let mockPast: Record<string, unknown>[] = [];
let mockMore: Record<string, unknown>[] = [];
let mockPlaces: Record<string, unknown> = {};
const placesData = {
  institutes: [{ id: 1, name: 'PIET' }],
  departments: [
    { id: 7, name: 'CSE', institute_id: 1 },
    { id: 8, name: 'Tinkering Hub', institute_id: null },
  ],
  clubs: [],
};

jest.mock('expo-router', () => ({
  Link: ({ children }: { children: React.ReactNode }) => children,
  router: { push: jest.fn(), back: jest.fn(), replace: jest.fn(), canGoBack: () => false },
  useLocalSearchParams: () => ({ id: 'c1' }),
}));
jest.mock('@/lib/api/profile', () => ({
  useInstitutes: () => ({ data: [{ id: 1, name: 'PIET' }, { id: 2, name: 'PIT' }] }),
}));
jest.mock('@/lib/api/admin', () => ({
  useDepartments: () => ({ data: [{ id: 7, label: 'CSE' }, { id: 9, label: 'AI' }] }),
  useAddDepartment: () => ({ mutate: jest.fn() }),
}));
jest.mock('@/lib/api/explore', () => ({
  usePlaces: () => mockPlaces,
}));
jest.mock('@/lib/api/roles', () => ({
  useCreateClub: () => ({ mutate: mockCreate, isPending: false, error: null }),
}));
jest.mock('@/lib/api/portal', () => ({
  usePortalAccess: () => mockAccess,
  useClubs: () => ({ isPending: false, data: [mockClub, ...mockMore] }),
  useClubEvents: () => ({ isPending: false, data: mockEvents }),
  useClubMemberCount: () => ({ data: 12 }),
  useClubPastEvents: () => ({ data: mockPast }),
  useToggleMembership: () => ({ mutate: mockToggle }),
}));

const event = {
  id: 'e1', club_id: 'c1', title: 'Robot Sumo', venue: 'Lab 1', registered_count: 5,
  starts_at: '2027-01-09T05:30:00Z', ends_at: '2027-01-09T07:30:00Z',
};

beforeEach(() => {
  jest.clearAllMocks();
  mockAccess = {};
  mockMore = [];
  mockPlaces = { data: placesData, isPending: false, error: null };
  mockClub = { id: 'c1', name: 'Robotics Club', description: 'Robots', status: 'approved', department_id: 7, joined: false, onTeam: false };
  mockEvents = [event, { ...event, id: 'e2', club_id: 'other', title: 'Not ours' }];
  mockPast = [{ id: 'p1', title: 'Demo Day', starts_at: '2026-11-28T05:30:00Z', came: 142 }];
});

describe('Clubs tab', () => {
  it('shows the next event, joins, and has no form to start a club', async () => {
    await render(<ClubsScreen />);
    expect(screen.getByText(/^Robot Sumo, /)).toBeTruthy();
    expect(screen.queryByText(/start a club/i)).toBeNull();
    expect(screen.queryByText('Add a club')).toBeNull();
    await fireEvent.press(screen.getByRole('button', { name: 'Join Robotics Club' }));
    expect(mockToggle).toHaveBeenCalledWith({ clubId: 'c1', join: true });
  });

  it('offers Add a club to approvers and Admins', async () => {
    mockAccess = { isReviewer: true };
    await render(<ClubsScreen />);
    await fireEvent.press(screen.getByRole('button', { name: 'Add a club' }));
    expect(router.push).toHaveBeenCalledWith('/manage/add-club');
  });
});

const chess = {
  id: 'c2', name: 'Chess Club', description: 'Boards', status: 'approved',
  department_id: null, institute_id: null, joined: true, onTeam: false,
};

describe('Finding a club', () => {
  it('says where each club belongs', async () => {
    mockMore = [chess];
    await render(<ClubsScreen />);
    expect(screen.getByText('CSE')).toBeTruthy();
    expect(screen.getByText('University-wide')).toBeTruthy();
  });

  it('searches by name, and by the institute it sits under', async () => {
    mockMore = [chess];
    await render(<ClubsScreen />);
    await fireEvent.changeText(screen.getByLabelText('Search clubs'), 'chess');
    expect(screen.queryByText('Robotics Club')).toBeNull();
    expect(screen.getByText('Chess Club')).toBeTruthy();
    await fireEvent.changeText(screen.getByLabelText('Search clubs'), 'piet');
    expect(screen.getByText('Robotics Club')).toBeTruthy();
    expect(screen.queryByText('Chess Club')).toBeNull();
    await fireEvent.changeText(screen.getByLabelText('Search clubs'), 'zzz');
    expect(screen.getByText('No clubs match that.')).toBeTruthy();
  });

  it('narrows by level, and offers only levels that have a club', async () => {
    mockMore = [chess];
    await render(<ClubsScreen />);
    expect(screen.queryByRole('radio', { name: 'Institute' })).toBeNull();
    await fireEvent.press(screen.getByRole('radio', { name: 'University' }));
    expect(screen.queryByText('Robotics Club')).toBeNull();
    expect(screen.getByText('Chess Club')).toBeTruthy();
  });

  it('names an institute club and a club of a department under the university', async () => {
    mockClub = { ...mockClub, department_id: 8 };
    mockMore = [{ ...chess, department_id: null, institute_id: 1 }];
    await render(<ClubsScreen />);
    expect(screen.getByText('Tinkering Hub')).toBeTruthy();
    expect(screen.getByText('PIET')).toBeTruthy();
  });

  it('drops a chosen level once its last club is gone', async () => {
    mockMore = [chess];
    const view = await render(<ClubsScreen />);
    await fireEvent.press(screen.getByRole('radio', { name: 'University' }));
    mockMore = [];
    await view.rerender(<ClubsScreen />);
    expect(screen.getByText('Robotics Club')).toBeTruthy();
  });

  it('says so when the places could not be loaded, not that nothing matches', async () => {
    mockPlaces = { isPending: false, error: new Error('network') };
    await render(<ClubsScreen />);
    expect(screen.getByText(/something went wrong|try again/i)).toBeTruthy();
    mockPlaces = { isPending: true };
    await render(<ClubsScreen />);
    await fireEvent.changeText(screen.getByLabelText('Search clubs'), 'piet');
    expect(screen.queryByText('No clubs match that.')).toBeNull();
  });

  it('has no level choice when every club is at one level', async () => {
    await render(<ClubsScreen />);
    expect(screen.queryByRole('radio', { name: 'Department' })).toBeNull();
  });
});

describe('Club page', () => {
  it('shows only this club’s events, the turnout and Join', async () => {
    await render(<ClubScreen />);
    expect(screen.getByText('Robot Sumo')).toBeTruthy();
    expect(screen.queryByText('Not ours')).toBeNull();
    expect(screen.getByText(/28 Nov.*, 142 came$/)).toBeTruthy();
    expect(screen.getByText('12 members')).toBeTruthy();
    expect(screen.getByText('Parul University · PIET · CSE')).toBeTruthy();
    expect(screen.queryByText('Manage the team')).toBeNull();
    expect(screen.queryByText('Create event')).toBeNull();
    await fireEvent.press(screen.getByRole('button', { name: 'Join Robotics Club' }));
    expect(mockToggle).toHaveBeenCalledWith({ clubId: 'c1', join: true });
  });

  it('does not call a club university-wide while its places are unknown', async () => {
    mockPlaces = { isPending: true };
    await render(<ClubScreen />);
    expect(screen.queryByText('Parul University')).toBeNull();
  });

  it('shows the organiser tools to an Admin who is not on the team', async () => {
    mockAccess = { isAdmin: true };
    await render(<ClubScreen />);
    expect(screen.getByText('Organiser tools')).toBeTruthy();
  });

  it('says so when nothing is planned', async () => {
    mockEvents = [];
    mockPast = [];
    await render(<ClubScreen />);
    expect(screen.getByText('Nothing planned yet.')).toBeTruthy();
    expect(screen.queryByText('Already happened')).toBeNull();
  });

  it('lets the team create an event for this club', async () => {
    mockClub = { ...mockClub, joined: true, onTeam: true };
    await render(<ClubScreen />);
    expect(screen.getByText('Organiser tools')).toBeTruthy();
    expect(screen.getByText('Manage the team')).toBeTruthy();
    expect(screen.queryByRole('button', { name: /^Leave/ })).toBeNull();
    await fireEvent.press(screen.getByRole('button', { name: 'Create event' }));
    expect(router.push).toHaveBeenCalledWith({ pathname: '/create', params: { club: 'c1' } });
  });

  it('has no page for a club that is not approved', async () => {
    mockClub = { ...mockClub, status: 'pending' };
    await render(<ClubScreen />);
    expect(screen.getByText(/doesn’t exist or isn’t open/)).toBeTruthy();
  });
});

describe('Add a club', () => {
  const fill = async () => {
    await fireEvent.changeText(screen.getByLabelText('Club name'), 'AI Club');
    await fireEvent.changeText(screen.getByLabelText('First person on the team'), '25UG000001');
  };

  it('is closed to students, and to approvers without a department', async () => {
    await render(<AddClubScreen />);
    expect(screen.getByText('Only approvers and Admins can add clubs.')).toBeTruthy();
    mockAccess = { isReviewer: true, needsDepartment: true };
    await render(<AddClubScreen />);
    expect(screen.getByText(/You have no department yet/)).toBeTruthy();
    expect(screen.queryByLabelText('Club name')).toBeNull();
  });

  it('uses the approver’s own department', async () => {
    mockAccess = { isReviewer: true, departmentIds: [7] };
    await render(<AddClubScreen />);
    expect(screen.queryByRole('radio', { name: 'CSE' })).toBeNull();
    await fill();
    await fireEvent.press(screen.getByRole('button', { name: 'Add club' }));
    expect(mockCreate).toHaveBeenCalledWith(
      { name: 'AI Club', description: '', lead: '25UG000001', department_id: 7, institute_id: null },
      expect.anything(),
    );
  });

  it('lets an institute-only admin create an institute-wide club without a department', async () => {
    mockAccess = { isReviewer: true, isAD: true, departmentIds: [], instituteIds: [1], needsDepartment: false };
    await render(<AddClubScreen />);
    await fill();
    await fireEvent.press(screen.getByRole('button', { name: 'Add club' }));
    expect(mockCreate).toHaveBeenCalledWith(
      { name: 'AI Club', description: '', lead: '25UG000001', institute_id: 1, department_id: null },
      expect.anything(),
    );
  });

  it('shows a retry state when scope RPCs fail', async () => {
    const refetchScopes = jest.fn();
    mockAccess = { isReviewer: true, isAD: true, scopeError: new Error('network'), refetchScopes };
    await render(<AddClubScreen />);
    await fireEvent.press(screen.getByRole('button', { name: 'Try again' }));
    expect(refetchScopes).toHaveBeenCalled();
  });

  it('makes an Admin choose a department or institute', async () => {
    mockAccess = { isReviewer: true, isAdmin: true };
    await render(<AddClubScreen />);
    await fill();
    await fireEvent.press(screen.getByRole('button', { name: 'Add club' }));
    expect(mockCreate).not.toHaveBeenCalled();
    await fireEvent.press(screen.getByRole('radio', { name: 'CSE' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Add club' }));
    expect(mockCreate).toHaveBeenCalledWith(
      expect.objectContaining({ department_id: 7, institute_id: null }),
      expect.anything(),
    );
  });
});
