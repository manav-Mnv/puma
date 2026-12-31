import { fireEvent, render, screen } from '@testing-library/react-native';
import { router } from 'expo-router';

import ClubsRoute from '@/app/(tabs)/clubs';
import ClubRoute from '@/app/club/[id]/index';
import TeamRoute from '@/app/club/[id]/team';
import AddClubRoute from '@/app/manage/add-club';
import { OfficeLook } from '@/hooks/use-theme';
import { strings } from '@/lib/strings';

jest.mock('expo-router', () => ({
  router: { push: jest.fn(), navigate: jest.fn(), back: jest.fn(), replace: jest.fn(), canGoBack: () => false },
  useLocalSearchParams: () => ({ id: 'c1' }),
  Link: ({ children }: { children: React.ReactNode }) => children,
}));

let mockAccess: object = {};
let mockClubs: Record<string, unknown>[] = [];
let mockPeople: object = {};
let mockScopeAdmin = false;
const mockToggle = jest.fn();
const mockCreate = jest.fn();
const mockSetTeam = jest.fn();
const mockPeopleAsked = jest.fn();

jest.mock('@/lib/api/portal', () => ({
  usePortalAccess: () => mockAccess,
  useClubs: () => ({ data: mockClubs, isPending: false, error: null, fetchStatus: 'idle', refetch: jest.fn() }),
  useClubEvents: () => ({
    data: [{ id: 'e1', club_id: 'c1', title: 'Robot Sumo', starts_at: '2027-01-09T05:30:00Z', ends_at: '2027-01-09T07:30:00Z' }],
    isPending: false,
    error: null,
  }),
  useClubMemberCount: () => ({ data: 12 }),
  useClubPastEvents: () => ({ data: [{ id: 'p1', title: 'Demo Day', starts_at: '2026-11-28T05:30:00Z', came: 142 }], error: null }),
  useToggleMembership: () => ({ mutate: mockToggle, isPending: false, error: null }),
  useClubPeople: (_id: string, enabled: boolean) => {
    mockPeopleAsked(enabled);
    return mockPeople;
  },
  useSetClubTeam: () => ({ mutateAsync: mockSetTeam }),
  useSetClubDepartment: () => ({ mutate: jest.fn(), error: null }),
}));
jest.mock('@/lib/api/roles', () => ({
  useCreateClub: () => ({ mutateAsync: mockCreate }),
  useIsScopeAdmin: () => ({ data: mockScopeAdmin }),
}));
jest.mock('@/lib/api/admin', () => ({
  useDepartments: () => ({ data: [{ id: 7, label: 'CSE' }, { id: 9, label: 'AI' }] }),
  useAddDepartment: () => ({ mutate: jest.fn() }),
}));
jest.mock('@/lib/api/profile', () => ({
  useInstitutes: () => ({ data: [{ id: 1, name: 'PIET' }] }),
  useMyProfile: () => ({ data: { id: 'me' } }),
}));

const t = strings.office.clubs;
const club = {
  id: 'c1',
  name: 'Robotics Club',
  description: 'We build robots.',
  status: 'approved',
  department_id: 7,
  institute_id: null,
  joined: false,
  onTeam: false,
  remarks: null,
};
const person = (user_id: string, full_name: string, on_team: boolean) => ({ user_id, full_name, on_team, id_ending: '0001' });

const open = (page: React.ReactElement) => render(<OfficeLook value>{page}</OfficeLook>);
const press = (name: string | RegExp) => fireEvent.press(screen.getByRole('button', { name }));
const type = (label: string, text: string) => fireEvent.changeText(screen.getByLabelText(label), text);

beforeEach(() => {
  jest.clearAllMocks();
  mockAccess = { role: 'faculty', isReviewer: false, isAdmin: false };
  mockClubs = [club];
  mockScopeAdmin = false;
  mockPeople = { data: [person('me', 'Asha', true), person('u2', 'Dev', true), person('u3', 'Mira', false)], isPending: false, error: null };
  mockCreate.mockResolvedValue({ id: 'c2', name: 'AI Club' });
  mockSetTeam.mockResolvedValue(undefined);
});

describe('staff clubs list', () => {
  it('shows each club with its place, members and next event, and lets a person join', async () => {
    await open(<ClubsRoute />);
    expect(screen.getByText('Robotics Club')).toBeTruthy();
    expect(screen.getByText('CSE')).toBeTruthy();
    expect(screen.getByText('12 members')).toBeTruthy();
    expect(screen.getByText(/^Robot Sumo, /)).toBeTruthy();
    expect(screen.queryByRole('button', { name: strings.clubs.add })).toBeNull();
    await press('Join Robotics Club');
    expect(mockToggle).toHaveBeenCalledWith({ clubId: 'c1', join: true });
  });

  it('marks a club that still waits, without a Join button', async () => {
    mockClubs = [{ ...club, status: 'pending' }];
    await open(<ClubsRoute />);
    expect(screen.getByText(strings.clubs.statusPending)).toBeTruthy();
    expect(screen.queryByRole('button', { name: /^Join / })).toBeNull();
  });

  it('adds a club under the admin’s own department and says so', async () => {
    mockAccess = { role: 'ad', isReviewer: true, isAD: true, departmentIds: [7] };
    await open(<ClubsRoute />);
    await press(strings.clubs.add);
    await press(strings.addClub.submit);
    expect(screen.getByText(t.need)).toBeTruthy();
    expect(mockCreate).not.toHaveBeenCalled();

    await type(strings.addClub.name, 'AI Club');
    await type(strings.addClub.lead, '25UG000001');
    await press(strings.addClub.submit);
    expect(mockCreate).toHaveBeenCalledWith({
      name: 'AI Club',
      description: '',
      lead: '25UG000001',
      department_id: 7,
      institute_id: null,
    });
    expect(screen.getByText(t.added('AI Club'))).toBeTruthy();
    expect(screen.queryByLabelText(strings.addClub.name)).toBeNull();
  });

  it('asks an Admin where the club goes, and keeps the typed text when the database refuses', async () => {
    mockAccess = { role: 'admin', isReviewer: true, isAdmin: true };
    mockCreate.mockRejectedValue(new Error('person_not_found'));
    await open(<AddClubRoute />);
    await type(strings.addClub.name, 'AI Club');
    await type(strings.addClub.lead, 'nobody');
    await press(strings.addClub.submit);
    expect(screen.getByText(t.needPlace)).toBeTruthy();
    expect(mockCreate).not.toHaveBeenCalled();

    await fireEvent.press(screen.getByRole('radio', { name: 'AI' }));
    await press(strings.addClub.submit);
    expect(screen.getByText(strings.errors.person_not_found)).toBeTruthy();
    expect(screen.getByLabelText(strings.addClub.name).props.value).toBe('AI Club');
  });

  it('refuses the add page to someone who approves nothing', async () => {
    await open(<AddClubRoute />);
    expect(screen.getByText(strings.office.states.blocked)).toBeTruthy();
    expect(screen.queryByLabelText(strings.addClub.name)).toBeNull();
  });

  it('tells a department admin without a department to get one', async () => {
    mockAccess = { role: 'ad', isReviewer: true, isAD: true, needsDepartment: true };
    await open(<AddClubRoute />);
    expect(screen.getByText(strings.addClub.needsDepartment)).toBeTruthy();
    expect(screen.queryByLabelText(strings.addClub.name)).toBeNull();
  });
});

describe('staff club page', () => {
  beforeEach(() => {
    mockClubs = [{ ...club, joined: true, onTeam: true }];
  });

  it('shows the team its people, and takes one off only after asking', async () => {
    await open(<ClubRoute />);
    expect(screen.getByRole('header', { name: 'Robotics Club' })).toBeTruthy();
    expect(screen.getByText(strings.team.you('Asha'))).toBeTruthy();
    await press(`${strings.team.remove}: Dev`);
    expect(mockSetTeam).not.toHaveBeenCalled();
    await press(t.removeYes);
    expect(mockSetTeam).toHaveBeenCalledWith({ userId: 'u2', onTeam: false });
    expect(screen.getByText(t.removed('Dev'))).toBeTruthy();
  });

  it('puts a member on the team, and shows why the database refused', async () => {
    mockSetTeam.mockRejectedValueOnce(new Error('club_team_full'));
    await open(<TeamRoute />);
    await press(`${strings.team.add}: Mira`);
    expect(screen.getByText(strings.errors.club_team_full)).toBeTruthy();
    await press(`${strings.team.add}: Mira`);
    expect(mockSetTeam).toHaveBeenLastCalledWith({ userId: 'u3', onTeam: true });
    expect(screen.getByText(t.onTeam('Mira'))).toBeTruthy();
  });

  it('has events, and makes one for the club', async () => {
    await open(<ClubRoute />);
    expect(screen.getByText('Robot Sumo')).toBeTruthy();
    expect(screen.getByText(/142 came$/)).toBeTruthy();
    await press(strings.clubs.createEvent);
    expect(router.push).toHaveBeenCalledWith({ pathname: '/create', params: { club: 'c1' } });
  });

  it('keeps the team from everyone else, who can join', async () => {
    mockClubs = [club];
    await open(<TeamRoute />);
    expect(screen.queryByText(strings.team.onTeam)).toBeNull();
    expect(mockPeopleAsked).not.toHaveBeenCalledWith(true);
    await press('Join Robotics Club');
    expect(mockToggle).toHaveBeenCalledWith({ clubId: 'c1', join: true });
  });

  it('lets the admin above the club run its team', async () => {
    mockClubs = [club];
    mockScopeAdmin = true;
    await open(<ClubRoute />);
    expect(screen.getByRole('button', { name: `${strings.team.add}: Mira` })).toBeTruthy();
  });
});
