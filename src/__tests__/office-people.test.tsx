import { act, fireEvent, render, screen } from '@testing-library/react-native';

import AdminRolesRoute from '@/app/admin/roles';
import { OfficeLook } from '@/hooks/use-theme';
import { strings } from '@/lib/strings';

const mockSetRole = jest.fn();
const mockGrant = jest.fn();
const mockRevoke = jest.fn();
const mockUpdateId = jest.fn();
const mockFind = jest.fn();
let mockRole: string | undefined;
let mockPerson: Record<string, unknown>;

jest.mock('expo-router', () => ({ router: { push: jest.fn(), navigate: jest.fn(), back: jest.fn() } }));
jest.mock('@/lib/api/profile', () => ({
  useInstitutes: () => ({ data: [{ id: 1, name: 'PIET' }, { id: 9, name: 'Other', is_other: true }] }),
  useMyProfile: () => ({ data: mockRole ? { id: 'me', role: mockRole } : undefined }),
}));
jest.mock('@/lib/api/admin', () => ({
  useIsAdmin: () => false,
  useAdminFindProfiles: (query: string) => {
    mockFind(query);
    return { isPending: false, error: null, data: [mockPerson] };
  },
  useSetRole: () => ({ mutateAsync: mockSetRole }),
  useUpdateStudentId: () => ({ mutateAsync: mockUpdateId }),
  useDepartments: () => ({ data: [{ id: 7, label: 'CSE' }] }),
  useAddDepartment: () => ({ mutate: jest.fn() }),
}));
jest.mock('@/lib/api/roles', () => ({
  useGrantAdmin: () => ({ mutateAsync: mockGrant }),
  useRevokeAdmin: () => ({ mutateAsync: mockRevoke }),
  useListAdmins: () => ({
    isPending: false,
    error: null,
    data: [
      {
        scope_id: 5,
        user_id: 'u2',
        full_name: 'Mira Jain',
        parul_email: 'mira@paruluniversity.ac.in',
        institute_id: 1,
        department_id: null,
        scope_name: 'PIET',
      },
    ],
  }),
}));

const t = strings.office.people;
const roles = strings.office.roles;

const open = async () => {
  await render(
    <OfficeLook value>
      <AdminRolesRoute />
    </OfficeLook>
  );
};
const search = () => fireEvent.changeText(screen.getByLabelText(strings.admin.searchLabel), 'asha');
const change = async () => {
  await search();
  await fireEvent.press(screen.getByRole('button', { name: t.changeFor('Asha Rao') }));
};
const pick = (name: string) => fireEvent.press(screen.getByRole('radio', { name }));
const press = (name: string) => fireEvent.press(screen.getByRole('button', { name }));

beforeEach(() => {
  jest.clearAllMocks();
  mockSetRole.mockResolvedValue({});
  mockGrant.mockResolvedValue(1);
  mockRevoke.mockResolvedValue(null);
  mockRole = 'super_admin';
  mockPerson = {
    id: 'u9',
    full_name: 'Asha Rao',
    student_id: '25UG030303',
    parul_email: 'asha@paruluniversity.ac.in',
    role: 'student',
    verification_status: 'verified',
    department_id: null,
  };
});

it('is closed to everyone but university and super admins', async () => {
  for (const role of ['student', 'faculty', 'ad', 'club_lead']) {
    mockRole = role;
    await open();
    expect(screen.getByText(strings.office.states.blocked)).toBeTruthy();
    expect(screen.queryByLabelText(strings.admin.searchLabel)).toBeNull();
    await screen.unmount();
  }
});

it('shows no form while the profile loads', async () => {
  mockRole = undefined;
  await open();
  expect(screen.queryByLabelText(strings.admin.searchLabel)).toBeNull();
  expect(screen.queryByText(strings.office.states.blocked)).toBeNull();
});

it('lets the super admin give a department admin role for one more department', async () => {
  await open();
  await change();
  await pick(roles.ad);
  expect(screen.getByRole('button', { name: t.give })).toBeDisabled();
  await pick('CSE');
  await press(t.give);
  expect(mockGrant).toHaveBeenCalledWith({ userId: 'u9', departmentId: 7 });
  expect(mockSetRole).not.toHaveBeenCalled();
  expect(screen.getByText(t.gave('Asha Rao', roles.ad))).toBeTruthy();
});

it('lets the super admin give institute admin and university admin', async () => {
  await open();
  await change();
  await pick(roles.institute);
  expect(screen.queryByRole('radio', { name: 'Other' })).toBeNull();
  await pick('PIET');
  await press(t.give);
  expect(mockGrant).toHaveBeenCalledWith({ userId: 'u9', instituteId: 1 });

  await press(t.changeFor('Asha Rao'));
  await pick(roles.admin);
  await press(t.give);
  expect(mockSetRole).toHaveBeenCalledWith({ userId: 'u9', role: 'admin' });
});

it('offers a university admin only faculty and department admin', async () => {
  mockRole = 'admin';
  await open();
  await change();
  expect(screen.queryByRole('radio', { name: roles.institute })).toBeNull();
  expect(screen.queryByRole('radio', { name: roles.admin })).toBeNull();
  expect(screen.queryByText(t.admins)).toBeNull();
  await pick(roles.ad);
  await pick('CSE');
  await press(t.give);
  expect(mockSetRole).toHaveBeenCalledWith({ userId: 'u9', role: 'ad', departmentId: 7 });
  expect(mockGrant).not.toHaveBeenCalled();
});

it('removes a role only after the question is answered', async () => {
  mockPerson = { ...mockPerson, role: 'faculty' };
  await open();
  await change();
  await press(t.remove);
  await press(strings.office.team.cancel);
  expect(mockSetRole).not.toHaveBeenCalled();
  await press(t.remove);
  expect(screen.getByText(t.sure('Asha Rao', roles.faculty))).toBeTruthy();
  await press(t.yes);
  expect(mockSetRole).toHaveBeenCalledWith({ userId: 'u9', role: 'student' });
  expect(screen.getByText(t.removed('Asha Rao'))).toBeTruthy();
});

it('keeps the form and says why when the database refuses', async () => {
  mockSetRole.mockRejectedValue(new Error('not_allowed_to_set_role'));
  await open();
  await change();
  await pick(roles.faculty);
  await press(t.give);
  expect(screen.getByText(strings.errors.not_allowed_to_set_role)).toBeTruthy();
  expect(screen.getByRole('button', { name: t.give })).toBeTruthy();
});

it('does not offer what the database would refuse', async () => {
  mockRole = 'admin';
  for (const [role, words] of [
    ['super_admin', t.ownerOnly],
    ['admin', t.adminOnly],
  ]) {
    mockPerson = { ...mockPerson, role };
    await open();
    await change();
    expect(screen.getByText(words)).toBeTruthy();
    expect(screen.queryByRole('radio', { name: roles.faculty })).toBeNull();
    expect(screen.queryByRole('button', { name: strings.admin.editId })).toBeNull();
    await screen.unmount();
  }
  mockPerson = { ...mockPerson, role: 'student', verification_status: 'unverified' };
  await open();
  await change();
  expect(screen.getByText(t.needsEmail)).toBeTruthy();
  expect(screen.queryByRole('radio', { name: roles.faculty })).toBeNull();
});

it('lists department and institute admins for the super admin and removes one', async () => {
  await open();
  await press(t.removeFor('Mira Jain', 'PIET'));
  expect(screen.getByText(t.sureAt('Mira Jain', roles.institute, 'PIET'))).toBeTruthy();
  expect(mockRevoke).not.toHaveBeenCalled();
  await press(t.yes);
  expect(mockRevoke).toHaveBeenCalledWith(5);
  expect(screen.getByText(t.removedAt('Mira Jain', roles.institute, 'PIET'))).toBeTruthy();
});

it('fixes a student ID only with a reason', async () => {
  mockUpdateId.mockResolvedValue({ student_id: '25UG040404' });
  await open();
  await change();
  await press(strings.admin.editId);
  await fireEvent.changeText(screen.getByLabelText(strings.admin.studentIdLabel), ' 25UG040404 ');
  expect(screen.getByRole('button', { name: strings.admin.saveId })).toBeDisabled();
  await fireEvent.changeText(screen.getByLabelText(strings.admin.reasonLabel), 'typo at signup');
  await press(strings.admin.saveId);
  expect(mockUpdateId).toHaveBeenCalledWith({ userId: 'u9', studentId: '25UG040404', reason: 'typo at signup' });
  expect(screen.getByText(strings.admin.idSaved('Asha Rao', '25UG040404'))).toBeTruthy();
});

it('keeps an institute admin’s role for the super admin, but not their student ID', async () => {
  mockRole = 'admin';
  mockPerson = { ...mockPerson, role: 'ad' };
  await open();
  await change();
  expect(screen.getByText(t.instituteOnly)).toBeTruthy();
  expect(screen.queryByRole('radio', { name: roles.faculty })).toBeNull();
  expect(screen.queryByRole('button', { name: t.remove })).toBeNull();
  expect(screen.getByRole('button', { name: strings.admin.editId })).toBeTruthy();
});

it('says who keeps the role when the database refuses an Admin', async () => {
  mockRole = 'admin';
  mockPerson = { ...mockPerson, role: 'ad', department_id: 7 };
  mockSetRole.mockRejectedValue(new Error('not_allowed_to_set_role'));
  await open();
  await change();
  await pick(roles.ad);
  expect(screen.getByText(t.replaces)).toBeTruthy();
  await pick('CSE');
  await press(t.give);
  expect(screen.getByText(t.superOnly)).toBeTruthy();
});

it('warns that admin places are removed before a change that removes them', async () => {
  mockPerson = { ...mockPerson, role: 'ad', department_id: 7 };
  await open();
  await change();
  await pick(roles.ad);
  expect(screen.queryByText(t.stops(roles.ad))).toBeNull();
  await pick(roles.faculty);
  expect(screen.getByText(t.stops(roles.ad))).toBeTruthy();
  await pick(roles.admin);
  expect(screen.getByText(t.stops(roles.ad))).toBeTruthy();
  await press(t.remove);
  expect(screen.getByText(t.sureAll('Asha Rao', roles.ad))).toBeTruthy();
});

it('opens nothing else while a save runs', async () => {
  let finish = () => {};
  mockSetRole.mockReturnValue(new Promise<void>((resolve) => (finish = () => resolve())));
  mockRole = 'admin';
  await open();
  await change();
  await pick(roles.faculty);
  await press(t.give);
  expect(screen.getByRole('button', { name: t.close })).toBeDisabled();
  await act(async () => finish());
  expect(screen.getByText(t.gave('Asha Rao', roles.faculty))).toBeTruthy();
});
