import { fireEvent, render, screen } from '@testing-library/react-native';

import ChangeLogScreen from '@/app/admin/log';
import AdminRolesScreen from '@/app/admin/roles';
import ClubTeamScreen from '@/app/club/[id]/team';

const mockSetRole = jest.fn();
const mockUpdateStudentId = jest.fn();
const mockSetTeam = jest.fn();
let mockAccess: Record<string, unknown> = {};
let mockPerson: Record<string, unknown> = {};
let mockClub: Record<string, unknown> = {};
let mockPeople: Record<string, unknown>[] = [];
let mockLog: Record<string, unknown>[] = [];

jest.mock('expo-router', () => ({
  router: { push: jest.fn(), back: jest.fn(), replace: jest.fn(), canGoBack: () => false },
  useLocalSearchParams: () => ({ id: 'club-1' }),
}));

jest.mock('@/lib/api/profile', () => ({
  useInstitutes: () => ({ data: [{ id: 1, name: 'PIET' }] }),
  useMyProfile: () => ({ data: { id: 'u1' } }),
  useAdminSetBatch: () => ({ mutate: jest.fn(), isPending: false, error: null }),
}));

jest.mock('@/lib/api/roles', () => ({
  useListAdmins: () => ({ isPending: false, data: [], error: null }),
  useGrantAdmin: () => ({ mutate: jest.fn(), isPending: false, error: null }),
  useRevokeAdmin: () => ({ mutate: jest.fn(), isPending: false, error: null }),
}));

jest.mock('@/lib/api/admin', () => ({
  useIsAdmin: () => !!mockAccess.isAdmin,
  useAdminFindProfiles: () => ({ isPending: false, data: [mockPerson] }),
  useSetRole: () => ({ mutate: mockSetRole }),
  useUpdateStudentId: () => ({ mutate: mockUpdateStudentId, reset: jest.fn(), isPending: false }),
  useDepartments: () => ({ data: [{ id: 7, label: 'CSE' }] }),
  useAddDepartment: () => ({ mutate: jest.fn() }),
  useChangeLog: () => ({ isPending: false, data: { pages: [mockLog] } }),
}));

jest.mock('@/lib/api/portal', () => ({
  usePortalAccess: () => mockAccess,
  useClubs: () => ({ isPending: false, data: [mockClub] }),
  useClubPeople: () => ({ isPending: false, data: mockPeople }),
  useSetClubTeam: () => ({ mutate: mockSetTeam }),
  useSetClubDepartment: () => ({ mutate: jest.fn() }),
}));

beforeEach(() => {
  mockSetRole.mockReset();
  mockUpdateStudentId.mockReset();
  mockSetTeam.mockReset();
  mockAccess = {};
  mockPerson = {
    id: 'u9',
    full_name: 'Asha Rao',
    student_id: '25UG030303',
    role: 'faculty',
    verification_status: 'verified',
    department_id: null,
  };
  mockClub = { id: 'club-1', name: 'Code Club', status: 'approved', onTeam: true, department_id: null };
  mockPeople = [
    { user_id: 'u1', full_name: 'Ravi Shah', id_ending: '1401', on_team: true },
    { user_id: 'u2', full_name: 'Mira Jain', id_ending: '1402', on_team: false },
  ];
});

describe('Roles', () => {
  it('is closed to non-admins', async () => {
    await render(<AdminRolesScreen />);
    expect(screen.getByText('Only Admins can change roles.')).toBeTruthy();
    expect(screen.queryByLabelText('Search by name, email or student ID')).toBeNull();
  });

  it('saves an approver only after a department is chosen', async () => {
    mockAccess = { isAdmin: true };
    await render(<AdminRolesScreen />);
    await fireEvent.changeText(screen.getByLabelText('Search by name, email or student ID'), 'asha');
    await fireEvent.press(screen.getByRole('radio', { name: 'Approver (AD/HOD)' }));
    expect(mockSetRole).not.toHaveBeenCalled();
    await fireEvent.press(screen.getByRole('radio', { name: 'CSE' }));
    expect(mockSetRole).toHaveBeenCalledWith({ userId: 'u9', role: 'ad', departmentId: 7 }, expect.anything());
  });

  it('does not offer host as a role, and says where it comes from', async () => {
    mockAccess = { isAdmin: true };
    mockPerson = { ...mockPerson, role: 'club_lead' };
    await render(<AdminRolesScreen />);
    await fireEvent.changeText(screen.getByLabelText('Search by name, email or student ID'), 'asha');
    expect(screen.queryByRole('radio', { name: 'Host (club team)' })).toBeNull();
    expect(screen.getByText(/Host because of a club team/)).toBeTruthy();
  });

  it('requires a reason before an Admin can fix or free a student ID', async () => {
    mockAccess = { isAdmin: true };
    await render(<AdminRolesScreen />);
    await fireEvent.changeText(screen.getByLabelText('Search by name, email or student ID'), 'asha');
    await fireEvent.press(screen.getByRole('button', { name: 'Fix or free student ID' }));

    const freeBtn = screen.getByRole('button', { name: 'Free this ID' });
    expect(freeBtn.props.accessibilityState.disabled).toBe(true);

    await fireEvent.changeText(screen.getByLabelText('Reason (required)'), 'Typo on sign up');
    await fireEvent.press(screen.getByRole('button', { name: 'Free this ID' }));
    expect(mockUpdateStudentId).toHaveBeenCalledWith(
      { userId: 'u9', studentId: null, reason: 'Typo on sign up' },
      expect.anything()
    );
  });
});

describe('Club team', () => {
  it('asks for a second person and adds a member', async () => {
    await render(<ClubTeamScreen />);
    expect(screen.getByText(/needs at least 2/)).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: 'Add to team: Mira Jain' }));
    expect(mockSetTeam).toHaveBeenCalledWith({ userId: 'u2', onTeam: true });
    expect(screen.queryByText('Department')).toBeNull(); // Admins only
  });

  it('is closed to people outside the team, but open to Admins', async () => {
    mockClub = { ...mockClub, onTeam: false };
    await render(<ClubTeamScreen />);
    expect(screen.queryByText('Mira Jain')).toBeNull();
    mockAccess = { isAdmin: true };
    await render(<ClubTeamScreen />);
    expect(screen.getByText('Mira Jain')).toBeTruthy();
    expect(screen.getByText('Department')).toBeTruthy();
  });
});

describe('Change log', () => {
  it('is for the Super Admin only, and shows who changed what', async () => {
    mockLog = [
      { id: 3, created_at: '2027-01-05T12:00:00Z', actor_name: 'Admin One', action: 'student_id_changed', subject: null, person_name: null, details: { freed: true, from_ending: '0303', remarks: 'Wrong student ID' } },
      { id: 2, created_at: '2027-01-05T11:30:00Z', actor_name: 'Ravi Shah', action: 'event_edited', subject: 'Hack Night', person_name: null, details: { venue: { from: 'Lab 1', to: 'Lab 9' }, description: true } },
      { id: 1, created_at: '2027-01-05T11:00:00Z', actor_name: null, action: 'role_changed', subject: null, person_name: 'Asha Rao', details: { from: 'faculty', to: 'ad', department: 'CSE' } },
    ];
    mockAccess = { isAdmin: true };
    await render(<ChangeLogScreen />);
    expect(screen.queryByText('Hack Night')).toBeNull();

    mockAccess = { isSuperAdmin: true };
    await render(<ChangeLogScreen />);
    expect(screen.getByText('Place: Lab 1 to Lab 9')).toBeTruthy();
    expect(screen.getByText(/^Ravi Shah, 5 Jan/)).toBeTruthy();
    expect(screen.getByText('Faculty to Approver (AD/HOD)')).toBeTruthy();
    expect(screen.getByText(/^System or deleted account/)).toBeTruthy();
    expect(screen.getByText('Student ID cleared (account must sign up again)')).toBeTruthy();
    expect(screen.getByText('Wrong student ID')).toBeTruthy();
  });
});
