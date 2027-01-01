import { fireEvent, render, screen } from '@testing-library/react-native';
import { router } from 'expo-router';
import { StyleSheet } from 'react-native';

import ClubsRoute from '@/app/(tabs)/clubs';
import ClubRoute from '@/app/club/[id]/index';
import TeamRoute from '@/app/club/[id]/team';
import AddClubRoute from '@/app/manage/add-club';
import { ChipGroup } from '@/components/chip-group';
import { Themes } from '@/constants/theme';
import { OfficeLook } from '@/hooks/use-theme';
import { strings } from '@/lib/strings';

jest.mock('@/lib/api/explore', () => ({ usePlaces: () => ({}) }));
jest.mock('expo-router', () => ({
  router: { push: jest.fn(), navigate: jest.fn(), back: jest.fn(), replace: jest.fn(), canGoBack: () => false },
  useLocalSearchParams: () => ({ id: 'c1' }),
  Link: ({ children }: { children: React.ReactNode }) => children,
}));

let mockAccess: object = {};
let mockClubs: Record<string, unknown>[] = [];
let mockPeople: object = {};
let mockScopeAdmin: { data?: boolean; error?: Error | null; refetch?: () => void } = { data: false };
let mockClubsState: object = {};
let mockEventsState: object = {};
const mockScopeAsked = jest.fn();
const mockRefetch = jest.fn();
const mockToggle = jest.fn();
const mockCreate = jest.fn();
const mockSetTeam = jest.fn();
const mockPeopleAsked = jest.fn();

jest.mock('@/lib/api/portal', () => ({
  usePortalAccess: () => mockAccess,
  useClubs: () => ({ data: mockClubs, isPending: false, error: null, fetchStatus: 'idle', refetch: mockRefetch, ...mockClubsState }),
  useClubEvents: () => ({
    data: [{ id: 'e1', club_id: 'c1', title: 'Robot Sumo', starts_at: '2027-01-09T05:30:00Z', ends_at: '2027-01-09T07:30:00Z' }],
    isPending: false,
    error: null,
    refetch: jest.fn(),
    ...mockEventsState,
  }),
  useClubMemberCount: () => ({ data: 12 }),
  useClubPastEvents: () => ({ data: [{ id: 'p1', title: 'Demo Day', starts_at: '2026-11-28T05:30:00Z', came: 142 }], error: null }),
  useToggleMembership: () => ({ mutate: mockToggle, isPending: false, error: null }),
  useClubPeople: (_id: string, enabled: boolean) => {
    mockPeopleAsked(enabled);
    return mockPeople;
  },
  useSetClubTeam: () => ({ mutateAsync: mockSetTeam }),
  useAddClubMember: () => ({ mutateAsync: jest.fn() }),
  useRemoveClubMember: () => ({ mutateAsync: jest.fn() }),
  useSetClubDepartment: () => ({ mutate: jest.fn(), error: null }),
}));
jest.mock('@/lib/api/roles', () => ({
  useCreateClub: () => ({ mutateAsync: mockCreate }),
  useIsScopeAdmin: (institute: number | null, department: number | null) => {
    mockScopeAsked(institute, department);
    return mockScopeAdmin;
  },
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
  mockScopeAdmin = { data: false };
  mockClubsState = {};
  mockEventsState = {};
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

  it('keeps the typed text when a later check of the admin’s scope fails', async () => {
    mockAccess = { role: 'ad', isReviewer: true, isAD: true, departmentIds: [7] };
    const view = await open(<AddClubRoute />);
    await type(strings.addClub.name, 'AI Club');
    mockAccess = { ...mockAccess, scopeError: new Error('boom') };
    await view.rerender(
      <OfficeLook value>
        <AddClubRoute />
      </OfficeLook>,
    );
    expect(screen.getByRole('button', { name: strings.common.retry })).toBeTruthy();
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

describe('staff clubs list, by place', () => {
  const other = { ...club, id: 'c2', name: 'AI Club', department_id: 9 };
  const central = { ...club, id: 'c3', name: 'Music Club', department_id: null, institute_id: 1 };
  const lost = { ...club, id: 'c4', name: 'Lost Club', department_id: null, institute_id: null };
  const pick = (name: string) => fireEvent.press(screen.getByRole('radio', { name }));

  it('shows only the clubs of the chosen place', async () => {
    mockClubs = [club, other, central, lost];
    await open(<ClubsRoute />);
    expect(screen.getByLabelText(t.showOf)).toBeTruthy();
    expect(screen.getAllByRole('radio').map((r) => r.props.accessibilityLabel)).toEqual([t.all, 'AI', 'CSE', t.wholeInstitute('PIET')]);
    await pick('CSE');
    expect(screen.getByText('Robotics Club')).toBeTruthy();
    expect(screen.queryByText('AI Club')).toBeNull();
    expect(screen.queryByText('Music Club')).toBeNull();
    expect(screen.queryByText('Lost Club')).toBeNull();
    await pick(t.wholeInstitute('PIET'));
    expect(screen.getByText('Music Club')).toBeTruthy();
    expect(screen.queryByText('Robotics Club')).toBeNull();
    await pick(t.all);
    expect(screen.getByText('Lost Club')).toBeTruthy();
  });

  it('has no filter when the clubs are in one place', async () => {
    mockClubs = [club, lost];
    await open(<ClubsRoute />);
    expect(screen.queryByLabelText(t.showOf)).toBeNull();
    expect(screen.getByText('Lost Club')).toBeTruthy();
  });

  it('shows everything when the chosen place has no clubs left', async () => {
    mockClubs = [club, other, central];
    const view = await open(<ClubsRoute />);
    await pick('AI');
    mockClubs = [club, central];
    await view.rerender(
      <OfficeLook value>
        <ClubsRoute />
      </OfficeLook>,
    );
    expect(screen.getByText('Robotics Club')).toBeTruthy();
    expect(screen.getByText('Music Club')).toBeTruthy();
  });

  it('goes back to All after adding a club', async () => {
    mockAccess = { role: 'ad', isReviewer: true, isAD: true, departmentIds: [7] };
    mockClubs = [club, other];
    await open(<ClubsRoute />);
    await pick('AI');
    await press(strings.clubs.add);
    await type(strings.addClub.name, 'New Club');
    await type(strings.addClub.lead, '25UG000001');
    await press(strings.addClub.submit);
    expect(screen.getByRole('radio', { name: t.all }).props.accessibilityState.checked).toBe(true);
    expect(screen.getByText('Robotics Club')).toBeTruthy();
  });
});

describe('staff club page', () => {
  beforeEach(() => {
    mockClubs = [{ ...club, joined: true, onTeam: true }];
  });

  /** Three on the team, so one can be taken off. */
  const three = () => ({
    data: [person('me', 'Asha', true), person('u2', 'Dev', true), person('u4', 'Ravi', true)],
    isPending: false,
    error: null,
  });

  it('lets a scope admin take a team of 2 down to 1', async () => {
    mockClubs = [club];
    mockScopeAdmin = { data: true };
    await open(<ClubRoute />);
    expect(screen.getByRole('button', { name: `${strings.team.remove}: Dev` })).toBeEnabled();
  });

  it('does not hold an admin on the team to the limit of 2 while the admin check is open', async () => {
    mockScopeAdmin = { data: undefined };
    await open(<ClubRoute />);
    expect(screen.getByRole('button', { name: `${strings.team.remove}: Dev` })).toBeEnabled();
  });

  it('shows the team its people, and takes one off only after asking', async () => {
    mockPeople = three();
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
    mockScopeAdmin = { data: true };
    await open(<ClubRoute />);
    expect(screen.getByRole('button', { name: `${strings.team.add}: Mira` })).toBeTruthy();
    expect(mockScopeAsked).toHaveBeenCalledWith(null, 7);
  });

  it('gives an Admin the team and the department, even while the scope check fails', async () => {
    mockClubs = [club];
    mockAccess = { role: 'admin', isReviewer: true, isAdmin: true };
    mockScopeAdmin = { error: new Error('boom') };
    await open(<ClubRoute />);
    expect(screen.getByRole('button', { name: `${strings.team.add}: Mira` })).toBeTruthy();
    expect(screen.getByText(strings.team.departmentTitle)).toBeTruthy();
    expect(screen.queryByRole('button', { name: strings.common.retry })).toBeNull();
  });

  it('says so, with a retry, when it cannot tell whether someone runs the club', async () => {
    mockClubs = [club];
    mockAccess = { role: 'ad', isReviewer: true, isAD: true };
    const refetch = jest.fn();
    mockScopeAdmin = { error: new Error('boom'), refetch };
    await open(<ClubRoute />);
    await press(strings.common.retry);
    expect(refetch).toHaveBeenCalled();
  });

  it('forgets a refusal when the question is closed', async () => {
    mockPeople = three();
    mockSetTeam.mockRejectedValue(new Error('club_team_too_small'));
    await open(<ClubRoute />);
    await press(`${strings.team.remove}: Dev`);
    await press(t.removeYes);
    expect(screen.getByText(strings.errors.club_team_too_small)).toBeTruthy();
    await press(strings.office.team.cancel);
    expect(screen.queryByText(strings.errors.club_team_too_small)).toBeNull();
  });

  it('offers a retry when the club cannot be loaded', async () => {
    mockClubs = [];
    mockClubsState = { data: undefined, error: new Error('boom') };
    await open(<ClubRoute />);
    await press(strings.common.retry);
    expect(mockRefetch).toHaveBeenCalled();
  });

  it('says it is offline instead of loading the next events for ever', async () => {
    mockEventsState = { data: undefined, isPending: true, fetchStatus: 'paused' };
    await open(<ClubRoute />);
    expect(screen.getByText(strings.office.event.offline)).toBeTruthy();
  });
});

describe('chips', () => {
  const chips = (
    <ChipGroup label="Place" options={[{ value: 1, label: 'One' }, { value: 2, label: 'Two' }]} value={1} onChange={jest.fn()} />
  );
  const look = (name: string) => StyleSheet.flatten(screen.getByRole('radio', { name }).props.style);

  it('are outlined on the staff website, at the same size chosen or not', async () => {
    await open(chips);
    expect(look('Two')).toMatchObject({ borderWidth: 1, borderColor: Themes.office.fieldBorder });
    expect(look('One')).toMatchObject({ borderWidth: 1, borderColor: Themes.office.primary });
  });

  it('have no outline on phones and student pages', async () => {
    await render(chips);
    expect(look('One').borderWidth).toBeUndefined();
    expect(look('Two').borderWidth).toBeUndefined();
  });
});
