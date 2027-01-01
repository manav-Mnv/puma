// Adding a department, also one directly under the university, with the real hooks.
import { onlineManager, QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, renderHook, screen, waitFor } from '@testing-library/react-native';

import { DepartmentPicker } from '@/components/department-picker';
import { useAddDepartment, useDepartments } from '@/lib/api/admin';
import { strings } from '@/lib/strings';

const mockRpc = jest.fn();
let mockRows: object[] = [];
let mockInstitutes: object = {};
jest.mock('@/lib/supabase', () => ({
  supabase: {
    rpc: (...args: unknown[]) => mockRpc(...args),
    from: () => ({ select: () => ({ order: () => Promise.resolve({ data: mockRows, error: null }) }) }),
  },
}));
jest.mock('@/lib/api/session', () => ({ useSession: () => ({ session: { user: { id: 'me' } } }) }));
jest.mock('@/lib/api/profile', () => ({
  useInstitutes: () => mockInstitutes,
  useMyProfile: () => ({ data: { id: 'me' } }),
}));

const t = strings.admin;
const onChange = jest.fn();
let client: QueryClient;
const wrapper = ({ children }: { children: React.ReactNode }) => (
  <QueryClientProvider client={client}>{children}</QueryClientProvider>
);

const press = (name: string) => fireEvent.press(screen.getByRole('button', { name }));
const choose = (name: string) => fireEvent.press(screen.getByRole('radio', { name }));
const type = (text: string) => fireEvent.changeText(screen.getByLabelText(t.departmentName), text);
const disabled = () => screen.getByRole('button', { name: t.save }).props.accessibilityState?.disabled;

async function openForm() {
  await render(<DepartmentPicker label="Department" value={null} onChange={onChange} />, { wrapper });
  await press(t.addDepartment);
}

beforeEach(() => {
  jest.clearAllMocks();
  // The usual five minute clean-up timer would keep Jest from closing.
  client = new QueryClient({ defaultOptions: { mutations: { gcTime: Infinity } } });
  mockInstitutes = { data: [{ id: 1, name: 'PIET' }] };
  mockRows = [{ id: 7, name: 'CSE', institute_id: 1, institutes: { name: 'PIET' } }];
  mockRpc.mockResolvedValue({ data: { id: 8, name: 'Tinkering Hub', institute_id: null }, error: null });
});
afterEach(async () => {
  await act(async () => onlineManager.setOnline(true));
  client.clear();
});

describe('add a department', () => {
  it.each([
    [t.underUniversity, null],
    ['PIET', 1],
  ])('sends the chosen place: %s', async (place, id) => {
    await openForm();
    await choose(place);
    await type('Tinkering Hub');
    await press(t.save);
    await waitFor(() =>
      expect(mockRpc).toHaveBeenCalledWith('add_department', { p_institute_id: id, p_name: 'Tinkering Hub' }),
    );
  });

  it('needs a place and a name of 2 letters or more', async () => {
    await openForm();
    await type('AI');
    expect(disabled()).toBe(true);
    await choose(t.underUniversity);
    await type(' A ');
    expect(disabled()).toBe(true);
    await type('AI');
    expect(disabled()).toBeFalsy();
  });

  it('offers no place, but a retry, when the institutes cannot be loaded', async () => {
    const refetch = jest.fn();
    mockInstitutes = { data: undefined, error: new Error('boom'), refetch };
    await openForm();
    expect(screen.queryByRole('radio', { name: t.underUniversity })).toBeNull();
    await press(strings.common.retry);
    expect(refetch).toHaveBeenCalled();
  });

  it('says the returned name was added, without choosing it, until the form opens again', async () => {
    await openForm();
    await choose(t.underUniversity);
    await type('tinkering hub');
    await press(t.save);
    expect(await screen.findByText(t.added('Tinkering Hub'))).toBeTruthy();
    expect(screen.queryByLabelText(t.departmentName)).toBeNull();
    expect(onChange).not.toHaveBeenCalled();
    await press(t.addDepartment);
    expect(screen.queryByText(t.added('Tinkering Hub'))).toBeNull();
  });

  it('shows a refusal, keeps the text, and forgets the error after Cancel', async () => {
    mockRpc.mockResolvedValue({ data: null, error: { message: 'not_admin' } });
    await openForm();
    await choose(t.underUniversity);
    await type('Tinkering Hub');
    await press(t.save);
    expect(await screen.findByText(strings.errors.not_admin)).toBeTruthy();
    expect(screen.getByLabelText(t.departmentName).props.value).toBe('Tinkering Hub');
    await press(strings.office.team.cancel);
    expect(screen.queryByLabelText(t.departmentName)).toBeNull();
    await press(t.addDepartment);
    await waitFor(() => expect(screen.queryByText(strings.errors.not_admin)).toBeNull());
  });
});

describe('department hooks', () => {
  it('names the university for a shared name with no institute', async () => {
    mockRows = [
      { id: 7, name: 'CSE', institutes: { name: 'PIET' } },
      { id: 8, name: 'CSE', institutes: null },
      { id: 9, name: 'Hub', institutes: null },
    ];
    const { result } = await renderHook(() => useDepartments(), { wrapper });
    await waitFor(() => expect(result.current.data).toBeDefined());
    expect(result.current.data?.map((d) => d.label)).toEqual([
      'CSE, PIET',
      `CSE, ${strings.office.numbers.university}`,
      'Hub',
    ]);
  });

  it('reloads the departments and the change log', async () => {
    const spy = jest.spyOn(client, 'invalidateQueries');
    const { result } = await renderHook(() => useAddDepartment(), { wrapper });
    await act(async () => {
      await result.current.mutateAsync({ instituteId: null, name: 'Hub' });
    });
    expect(spy.mock.calls.map(([filters]) => filters?.queryKey)).toEqual([['departments'], ['change-log']]);
  });

  it('refuses at once with no internet', async () => {
    mockRpc.mockResolvedValue({ data: null, error: { message: 'Failed to fetch' } });
    const { result } = await renderHook(() => useAddDepartment(), { wrapper });
    await act(async () => onlineManager.setOnline(false));
    await act(async () => result.current.mutate({ instituteId: null, name: 'Hub' }));
    await waitFor(() => expect(result.current.isError).toBe(true));
  });
});
