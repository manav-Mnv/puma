import { fireEvent, render, screen } from '@testing-library/react-native';

import { EventWizard } from '@/components/event-wizard';
import { OfficeLook } from '@/hooks/use-theme';

const calls: [string, unknown][] = [];
let mockStatus = 'draft';
let mockRole = 'faculty';
let mockFail: string | null = null;
let mockExisting: Record<string, unknown> | null = null;
let mockQuestionRows: unknown[] = [];
let mockRuns = true;
let mockDayRows: unknown[] = [];
let mockUuid = 0;
let mockClubs: { id: string; name: string }[] = [];
let mockOld: unknown[] = [];

const record = (name: string, result: (input: unknown) => unknown) => ({
  mutateAsync: async (input: unknown) => {
    calls.push([name, input]);
    if (mockFail === name) {
      mockFail = null;
      throw new Error('offline');
    }
    return result(input);
  },
});
const mockRead = (data: unknown) => ({ data, error: null, isPending: false, refetch: jest.fn() });

jest.mock('expo-crypto', () => ({ randomUUID: () => `uuid-${++mockUuid}` }));
jest.mock('expo-router', () => ({ router: { push: jest.fn(), navigate: jest.fn() } }));
jest.mock('@/components/date-time-field', () => {
  const { TextInput } = jest.requireActual('react-native');
  const Field = ({ label, value, onChange }: { label: string; value: string; onChange: (v: string) => void }) => (
    <TextInput accessibilityLabel={label} value={value} onChangeText={onChange} />
  );
  return { DateField: Field, TimeField: Field };
});
jest.mock('@/lib/api/events', () => ({
  useCanCreateEvents: () => true,
  useEvent: () => mockRead(mockExisting),
  useCreateEventDraft: () => record('create', () => ({ status: 'draft' })),
  useUpdateEvent: () => record('update', () => ({ status: mockStatus })),
  useSubmitEvent: () => record('submit', () => ({ status: mockRole === 'ad' ? 'published' : 'pending' })),
}));
jest.mock('@/lib/api/days', () => ({
  useEventDays: () => mockRead(mockDayRows),
  useSetEventDays: () => record('days', () => []),
}));
jest.mock('@/lib/api/questions', () => ({
  useEventQuestions: () => mockRead(mockQuestionRows),
  useSetEventQuestions: () => record('questions', () => []),
}));
jest.mock('@/lib/api/portal', () => ({
  useClubs: () => mockRead([]),
  useMyApprovedClubs: () => mockClubs,
  useMyEvents: () => mockRead(mockOld),
}));
jest.mock('@/lib/api/profile', () => ({
  useMyProfile: () => ({ data: { role: mockRole, department_id: 4, institute_id: null } }),
  useInstitutes: () => mockRead([]),
}));
jest.mock('@/lib/api/admin', () => ({ useDepartments: () => mockRead([{ id: 4, label: 'Computer Science' }]) }));
jest.mock('@/lib/api/roles', () => ({
  useMyRoles: () =>
    mockRead([{ role: 'admin', scope_type: 'department', scope_id: '4', scope_name: 'Computer Science' }]),
  useMyAdminDepartments: () => mockRead(mockRole === 'ad' ? [4] : []),
  useMyAdminInstitutes: () => mockRead([]),
}));
jest.mock('@/lib/api/session', () => ({ useSession: () => ({ session: { user: { id: 'me' } } }) }));
jest.mock('@/lib/api/tickets', () => ({ useIsEventOrganizer: () => mockRead(mockRuns) }));

beforeEach(() => {
  calls.length = 0;
  mockStatus = 'draft';
  mockRole = 'faculty';
  mockFail = null;
  mockExisting = null;
  mockQuestionRows = [];
  mockRuns = true;
  mockDayRows = [];
  mockUuid = 0;
  mockClubs = [];
  mockOld = [];
});

const show = (eventId?: string) =>
  render(
    <OfficeLook value>
      <EventWizard eventId={eventId} />
    </OfficeLook>,
  );
const press = (name: string | RegExp) => fireEvent.press(screen.getByRole('button', { name }));
const type = (label: string, text: string) => fireEvent.changeText(screen.getByLabelText(label), text);
const names = () => calls.map(([name]) => name);
const input = (name: string) => calls.filter(([n]) => n === name).at(-1)![1] as Record<string, unknown>;

async function aboutAndPlace() {
  await type('Name of the event', 'Robo Race');
  await type('What happens there?', 'Bring a bot.');
  await press('Next');
  await type('Date', '2099-05-01');
  await type('Starts', '10:00');
  await type('Ends', '12:00');
  await type('Place', 'Hall 2');
  await press('Next');
}

describe('the new event form', () => {
  it('does not move on while something is missing', async () => {
    await show();
    await press('Next');
    expect(screen.getByText(/Give the event a name/)).toBeTruthy();
    expect(screen.queryByLabelText('Place')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Save as draft' })).toBeNull();
  });

  it('writes the draft, its days and questions, then sends it, keeping unadded question text', async () => {
    await show();
    await aboutAndPlace();
    await type('Your question', 'Team name');
    await press('Next');
    expect(screen.getByText('Team name (Optional)')).toBeTruthy();
    expect(screen.getByText('An admin looks at it first. Students see it once it is approved.')).toBeTruthy();

    await press('Send for approval');
    expect(names()).toEqual(['create', 'days', 'questions', 'submit']);
    expect(input('create')).toMatchObject({ id: 'uuid-1', title: 'Robo Race', department_id: 4, seat_limit: null });
    expect(input('questions')).toEqual([{ id: 'uuid-2', kind: 'short_text', label: 'Team name', required: false }]);
    expect(screen.getByText('Sent for approval')).toBeTruthy();
  });

  it('sends whether a question needs an answer', async () => {
    await show();
    await aboutAndPlace();
    await type('Your question', 'Team name');
    await press('Add question');
    await fireEvent.press(screen.getByRole('radio', { name: 'Required' }));
    await press('Next');
    await press('Send for approval');
    expect(input('questions')).toEqual([expect.objectContaining({ required: true })]);
  });

  it('can be retried after a failure without making a second event, and stores changed text', async () => {
    await show();
    await aboutAndPlace();
    await press('Next');
    mockFail = 'days';
    await press('Send for approval');
    expect(names()).toEqual(['create', 'days']);
    expect(screen.queryByText('Sent for approval')).toBeNull();

    await press('Change About');
    await type('Name of the event', 'Robo Race 2');
    await press('Step 4: Check and send');
    calls.length = 0;
    await press('Send for approval');
    expect(names()).toEqual(['days', 'update', 'submit']);
    expect(input('update')).toMatchObject({ title: 'Robo Race 2' });
    expect(screen.getByText('Sent for approval')).toBeTruthy();
  });

  it('publishes a department admin’s own event at once, going by the server’s answer', async () => {
    mockRole = 'ad';
    await show();
    await aboutAndPlace();
    await press('Next');
    expect(screen.getByText(/You do not need approval/)).toBeTruthy();
    await press('Publish now');
    expect(screen.getByText('Your event is open')).toBeTruthy();
  });

  it('changes an existing event: days before texts, unchanged questions left alone', async () => {
    mockStatus = 'published';
    mockExisting = {
      id: 'e1',
      title: 'Robo Race',
      description: 'Bring a bot.',
      venue: 'Hall 2',
      status: 'published',
      creator_id: 'me',
      starts_at: '2099-05-01T04:30:00+00:00',
      ends_at: '2099-05-01T06:30:00+00:00',
      seat_limit: 30,
      organizer_name: 'Prof Mehta',
    };
    mockDayRows = [{ starts_at: '2099-05-01T04:30:00+00:00', ends_at: '2099-05-01T06:30:00+00:00', label: null }];
    await show('e1');
    await press('Step 4: Check and send');
    await press('Save changes');
    expect(names()).toEqual(['update']);
    expect(input('update')).toMatchObject({ seat_limit: 30, starts_at: '2099-05-01T04:30:00+00:00' });
    expect(screen.getByText('Your changes are saved')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Save as draft' })).toBeNull();
  });

  it('warns that a change to an open event needs approval again, unless this person can publish at once', async () => {
    mockExisting = {
      id: 'e1',
      title: 'Robo Race',
      status: 'published',
      creator_id: 'me',
      starts_at: '2099-05-01T04:30:00+00:00',
      ends_at: '2099-05-01T06:30:00+00:00',
      organizer_name: 'Prof Mehta',
    };
    await show('e1');
    expect(screen.getByText(/sends it back for approval/)).toBeTruthy();
    await press('Step 4: Check and send');
    expect(screen.queryByText(/The event stays open/)).toBeNull();
  });

  it('keeps the host once a create has been tried', async () => {
    mockClubs = [{ id: 'c1', name: 'Robotics' }];
    await show();
    await aboutAndPlace();
    await press('Next');
    mockFail = 'create';
    await press('Send for approval');
    await press('Change About');
    expect(screen.queryByRole('radio', { name: 'Robotics' })).toBeNull();
  });

  it('copies the host of an old event', async () => {
    mockClubs = [{ id: 'c1', name: 'Robotics' }];
    mockOld = [{ id: 'old', title: 'Last year', status: 'completed', club_id: 'c1' }];
    await show();
    await fireEvent.press(screen.getByRole('radio', { name: 'Last year' }));
    expect(screen.getByRole('radio', { name: 'Robotics' }).props.accessibilityState).toMatchObject({ checked: true });
  });

  it('refuses fewer seats than are taken before writing anything', async () => {
    mockExisting = {
      id: 'e1',
      title: 'Robo Race',
      description: 'Bring a bot.',
      venue: 'Hall 2',
      status: 'published',
      creator_id: 'me',
      starts_at: '2099-05-01T04:30:00+00:00',
      ends_at: '2099-05-01T06:30:00+00:00',
      seat_limit: 30,
      registered_count: 12,
    };
    await show('e1');
    await press('Step 3: Sign-up');
    await type('Number of seats', '5');
    await press('Step 4: Check and send');
    expect(screen.getByText(/fewer seats than the students already registered/)).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Save changes' })).toBeNull();
    expect(calls).toEqual([]);
  });

  it('does not open an event this person does not run', async () => {
    mockExisting = { id: 'e1', status: 'published' };
    mockRuns = false;
    await show('e1');
    expect(screen.queryByLabelText('Name of the event')).toBeNull();
    expect(screen.getByRole('button', { name: /events/i })).toBeTruthy();
  });
});
