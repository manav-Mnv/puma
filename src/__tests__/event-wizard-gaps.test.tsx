import { fireEvent, render, screen } from '@testing-library/react-native';

import { EventWizard } from '@/components/event-wizard';
import { OfficeLook } from '@/hooks/use-theme';

const calls: [string, unknown][] = [];
const dayReads: string[] = [];
const questionReads: string[] = [];
let mockRole = 'faculty';
let mockProfile: { role: string; department_id: number | null; institute_id: number | null } = {
  role: 'faculty',
  department_id: 4,
  institute_id: null,
};
let mockRoles: {
  role: string;
  scope_type: string;
  scope_id: string | null;
  scope_name: string | null;
  is_team_lead?: boolean;
}[] = [];
let mockAdminDepartments: number[] = [];
let mockAdminInstitutes: number[] = [];
let mockClubs: { id: string; name: string }[] = [];
let mockMyEvents: Record<string, unknown>[] = [];
let mockDaysByEvent: Record<string, unknown[] | undefined> = {};
let mockQuestionsByEvent: Record<string, unknown[] | undefined> = {};
let mockUuid = 0;

const record = (name: string, result: (input: unknown) => unknown) => ({
  mutateAsync: async (input: unknown) => {
    calls.push([name, input]);
    return result(input);
  },
});
const mockRead = (data: unknown) => ({
  data,
  error: null,
  isPending: data === undefined,
  refetch: jest.fn(),
});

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
  useEvent: () => mockRead(null),
  useCreateEventDraft: () => record('create', () => ({ status: 'draft' })),
  useUpdateEvent: () => record('update', () => ({ status: 'draft' })),
  useSubmitEvent: () => record('submit', () => ({ status: mockRole === 'ad' ? 'published' : 'pending' })),
}));
jest.mock('@/lib/api/days', () => ({
  useEventDays: (eventId: string) => {
    if (eventId) dayReads.push(eventId);
    return mockRead(eventId ? mockDaysByEvent[eventId] : undefined);
  },
  useSetEventDays: () => record('days', () => []),
}));
jest.mock('@/lib/api/questions', () => ({
  useEventQuestions: (eventId: string) => {
    if (eventId) questionReads.push(eventId);
    return mockRead(eventId ? mockQuestionsByEvent[eventId] : undefined);
  },
  useSetEventQuestions: () => record('questions', () => []),
}));
jest.mock('@/lib/api/portal', () => ({
  useClubs: () => mockRead([]),
  useMyApprovedClubs: () => mockClubs,
  useMyEvents: () => mockRead(mockMyEvents),
}));
jest.mock('@/lib/api/profile', () => ({
  useMyProfile: () => ({ data: mockProfile }),
  useInstitutes: () => mockRead([{ id: 2, name: 'PIET' }]),
}));
jest.mock('@/lib/api/admin', () => ({
  useDepartments: () => mockRead([{ id: 4, label: 'Computer Science' }]),
}));
jest.mock('@/lib/api/roles', () => ({
  useMyRoles: () => mockRead(mockRoles),
  useMyAdminDepartments: () => mockRead(mockAdminDepartments),
  useMyAdminInstitutes: () => mockRead(mockAdminInstitutes),
}));
jest.mock('@/lib/api/session', () => ({ useSession: () => ({ session: { user: { id: 'me' } } }) }));
jest.mock('@/lib/api/tickets', () => ({ useIsEventOrganizer: () => mockRead(true) }));

beforeEach(() => {
  calls.length = 0;
  dayReads.length = 0;
  questionReads.length = 0;
  mockRole = 'faculty';
  mockProfile = { role: 'faculty', department_id: 4, institute_id: null };
  mockRoles = [];
  mockAdminDepartments = [];
  mockAdminInstitutes = [];
  mockClubs = [];
  mockMyEvents = [];
  mockDaysByEvent = {};
  mockQuestionsByEvent = {};
  mockUuid = 0;
});

const show = (club?: string) =>
  render(
    <OfficeLook value>
      <EventWizard club={club} />
    </OfficeLook>,
  );
const press = (name: string | RegExp) => fireEvent.press(screen.getByRole('button', { name }));
const pick = (name: string | RegExp) => fireEvent.press(screen.getByRole('radio', { name }));
const type = (label: string, text: string) => fireEvent.changeText(screen.getByLabelText(label), text);
const lastInput = (name: string) => calls.filter(([n]) => n === name).at(-1)![1];

describe('copying an old event in the new event form', () => {
  const oldCompleted = {
    id: 'old-1',
    title: 'Spring Hack',
    description: 'Build in 24 hours.',
    venue: 'Auditorium',
    seat_limit: 120,
    status: 'completed',
  };

  const oldDays = [
    { starts_at: '2026-03-10T04:30:00+00:00', ends_at: '2026-03-10T06:30:00+00:00', label: 'Heats' },
    { starts_at: '2026-03-11T09:00:00+00:00', ends_at: '2026-03-11T11:30:00+00:00', label: 'Finals' },
  ];

  const oldQuestions = [
    {
      id: 'old-q-1',
      kind: 'short_text',
      label: 'Team name',
      help: 'Up to 20 chars',
      options: null,
      required: true,
      archived_at: null,
    },
    {
      id: 'old-q-2',
      kind: 'single_choice',
      label: 'Track',
      help: null,
      options: ['Web', 'AI'],
      required: false,
      archived_at: null,
    },
    {
      id: 'old-q-archived',
      kind: 'short_text',
      label: 'Old T-shirt size',
      help: null,
      options: null,
      required: false,
      archived_at: '2026-03-12T00:00:00+00:00',
    },
  ];

  it('offers only completed events and copies days without dates and questions with new ids', async () => {
    mockMyEvents = [
      oldCompleted,
      { id: 'draft-1', title: 'Unfinished Draft', description: 'Nope', venue: 'Lab', status: 'draft' },
      { id: 'live-1', title: 'Current Talk', description: 'Nope', venue: 'Lab', status: 'published' },
      { id: 'old-2', title: 'Old Two', description: 'Two', venue: 'Hall 1', status: 'completed' },
      { id: 'old-3', title: 'Old Three', description: 'Three', venue: 'Hall 2', status: 'completed' },
      { id: 'old-4', title: 'Old Four', description: 'Four', venue: 'Hall 3', status: 'completed' },
    ];
    mockDaysByEvent = { 'old-1': oldDays };
    mockQuestionsByEvent = { 'old-1': oldQuestions };

    await show();
    expect(screen.getByRole('radio', { name: 'Spring Hack' })).toBeTruthy();
    expect(screen.getByRole('radio', { name: 'Old Two' })).toBeTruthy();
    expect(screen.getByRole('radio', { name: 'Old Three' })).toBeTruthy();
    expect(screen.queryByRole('radio', { name: 'Old Four' })).toBeNull();
    expect(screen.queryByRole('radio', { name: 'Unfinished Draft' })).toBeNull();
    expect(screen.queryByRole('radio', { name: 'Current Talk' })).toBeNull();

    await pick('Spring Hack');
    expect(dayReads).toContain('old-1');
    expect(questionReads).toContain('old-1');
    expect(screen.getByLabelText('Name of the event').props.value).toBe('Spring Hack');
    expect(screen.getByLabelText('What happens there?').props.value).toBe('Build in 24 hours.');

    await press('Next');
    const dates = screen.getAllByLabelText('Date');
    const starts = screen.getAllByLabelText('Starts');
    const ends = screen.getAllByLabelText('Ends');
    expect(dates.map((d) => d.props.value)).toEqual(['', '']);
    expect(starts.map((s) => s.props.value)).toEqual(['10:00', '14:30']);
    expect(ends.map((e) => e.props.value)).toEqual(['12:00', '17:00']);
    expect(screen.getByLabelText('Place').props.value).toBe('Auditorium');

    // Empty copied dates block moving forward until new dates are chosen.
    await press('Next');
    expect(screen.getByText(/Choose a date for every day/)).toBeTruthy();

    await fireEvent.changeText(dates[0], '2099-06-01');
    await fireEvent.changeText(dates[1], '2099-06-02');
    await press('Next');
    expect(screen.getByLabelText('Number of seats').props.value).toBe('120');
    expect(screen.getByText('Team name')).toBeTruthy();
    expect(screen.getByText('Track')).toBeTruthy();
    expect(screen.queryByText('Old T-shirt size')).toBeNull();

    await press('Next');
    await press('Send for approval');

    const sentDays = lastInput('days') as { starts_at: string; ends_at: string; label?: string }[];
    expect(sentDays).toEqual([
      { starts_at: '2099-06-01T04:30:00.000Z', ends_at: '2099-06-01T06:30:00.000Z', label: 'Heats' },
      { starts_at: '2099-06-02T09:00:00.000Z', ends_at: '2099-06-02T11:30:00.000Z', label: 'Finals' },
    ]);

    const sentQuestions = lastInput('questions') as { id: string; label: string; kind: string; required: boolean; help?: string; options?: string[] }[];
    expect(sentQuestions).toHaveLength(2);
    expect(sentQuestions[0]).toEqual({
      id: 'uuid-2',
      kind: 'short_text',
      label: 'Team name',
      help: 'Up to 20 chars',
      required: true,
    });
    expect(sentQuestions[1]).toEqual({
      id: 'uuid-3',
      kind: 'single_choice',
      label: 'Track',
      options: ['Web', 'AI'],
      required: false,
    });
    expect(sentQuestions.map((q) => q.id)).not.toContain('old-q-1');
    expect(sentQuestions.map((q) => q.id)).not.toContain('old-q-2');
    expect(new Set(sentQuestions.map((q) => q.id)).size).toBe(2);
  });

  it('fills copied days and questions after they finish loading, without overwriting later edits', async () => {
    mockMyEvents = [oldCompleted];
    mockDaysByEvent = { 'old-1': undefined };
    mockQuestionsByEvent = { 'old-1': undefined };

    const view = await render(
      <OfficeLook value>
        <EventWizard />
      </OfficeLook>,
    );
    await pick('Spring Hack');

    mockDaysByEvent = { 'old-1': [oldDays[0]] };
    mockQuestionsByEvent = { 'old-1': [oldQuestions[0]] };
    await view.rerender(
      <OfficeLook value>
        <EventWizard />
      </OfficeLook>,
    );

    await press('Next');
    expect(screen.getByLabelText('Date').props.value).toBe('');
    expect(screen.getByLabelText('Starts').props.value).toBe('10:00');
    await type('Date', '2099-07-01');
    await type('Ends', '13:00');

    await view.rerender(
      <OfficeLook value>
        <EventWizard />
      </OfficeLook>,
    );
    expect(screen.getByLabelText('Date').props.value).toBe('2099-07-01');
    expect(screen.getByLabelText('Ends').props.value).toBe('13:00');

    await press('Next');
    await press('Next');
    await press('Send for approval');
    expect(lastInput('questions')).toEqual([
      expect.objectContaining({ id: 'uuid-2', label: 'Team name', required: true }),
    ]);
  });

  it('replaces copied days and generates fresh question ids when switching to a second old event', async () => {
    mockMyEvents = [
      oldCompleted,
      { id: 'old-2', title: 'Winter Quiz', description: 'Trivia.', venue: 'Hall 5', seat_limit: null, status: 'completed' },
    ];
    mockDaysByEvent = {
      'old-1': [oldDays[0]],
      'old-2': [oldDays[1]],
    };
    mockQuestionsByEvent = {
      'old-1': [oldQuestions[0]],
      'old-2': [{ ...oldQuestions[0], id: 'old-q-9', label: 'Partner name', help: null }],
    };

    await show();
    await pick('Spring Hack');
    await pick('Winter Quiz');

    await press('Next');
    expect(screen.getByLabelText('Date').props.value).toBe('');
    expect(screen.getByLabelText('Starts').props.value).toBe('14:30');
    await type('Date', '2099-08-01');
    await press('Next');
    expect(screen.getByText('Partner name')).toBeTruthy();
    expect(screen.queryByText('Team name')).toBeNull();
    await press('Next');
    await press('Send for approval');
    expect(lastInput('questions')).toEqual([
      expect.objectContaining({ id: 'uuid-3', label: 'Partner name', required: true }),
    ]);
  });
});

describe('switching the host on the new event form', () => {
  beforeEach(() => {
    mockRole = 'ad';
    mockProfile = { role: 'ad', department_id: 4, institute_id: 2 };
    mockRoles = [
      { role: 'admin', scope_type: 'department', scope_id: '4', scope_name: 'Computer Science' },
      { role: 'admin', scope_type: 'institute', scope_id: '2', scope_name: 'PIET' },
    ];
    mockAdminDepartments = [4];
    mockAdminInstitutes = [2];
    mockClubs = [{ id: 'club-1', name: 'Robotics Club' }];
  });

  async function fillEventDetails() {
    await type('Name of the event', 'Bot Expo');
    await type('What happens there?', 'Show your robots.');
    await press('Next');
    await type('Date', '2099-05-10');
    await type('Starts', '10:00');
    await type('Ends', '12:00');
    await type('Place', 'Hall 2');
    await press('Next');
    await press('Next');
  }

  it('updates the submit button wording as the host switches between department, institute and club', async () => {
    await show();
    await fillEventDetails();
    expect(screen.getByRole('button', { name: 'Publish now' })).toBeTruthy();

    await press('Change About');
    await pick('PIET');
    await press('Step 4: Check and send');
    expect(screen.getByRole('button', { name: 'Publish now' })).toBeTruthy();
    expect(screen.getByText(/You do not need approval/)).toBeTruthy();

    await press('Change About');
    await pick('Robotics Club');
    await press('Step 4: Check and send');
    expect(screen.getByRole('button', { name: 'Send for approval' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Publish now' })).toBeNull();
    expect(screen.getByText(/An admin looks at it first/)).toBeTruthy();

    await press('Change About');
    await pick('Computer Science');
    await press('Step 4: Check and send');
    expect(screen.getByRole('button', { name: 'Publish now' })).toBeTruthy();
  });

  it('sends only department_id when switched back to a department host', async () => {
    await show('club-1');
    await fillEventDetails();
    expect(screen.getByRole('button', { name: 'Send for approval' })).toBeTruthy();

    await press('Change About');
    await pick('Computer Science');
    await press('Step 4: Check and send');
    await press('Publish now');

    const sent = lastInput('create') as Record<string, unknown>;
    expect(sent.department_id).toBe(4);
    expect(sent).not.toHaveProperty('institute_id');
    expect(sent).not.toHaveProperty('club_id');
  });

  it('sends only institute_id when switched to an institute host', async () => {
    await show();
    await pick('Robotics Club');
    await pick('PIET');
    await fillEventDetails();
    await press('Publish now');

    const sent = lastInput('create') as Record<string, unknown>;
    expect(sent.institute_id).toBe(2);
    expect(sent).not.toHaveProperty('department_id');
    expect(sent).not.toHaveProperty('club_id');
  });

  it('sends only club_id when switched to a club host', async () => {
    await show();
    await pick('PIET');
    await pick('Robotics Club');
    await fillEventDetails();
    await press('Send for approval');

    const sent = lastInput('create') as Record<string, unknown>;
    expect(sent.club_id).toBe('club-1');
    expect(sent).not.toHaveProperty('department_id');
    expect(sent).not.toHaveProperty('institute_id');
  });

  it('sends no area or club id and asks for approval when an admin switches to Whole university', async () => {
    mockRole = 'admin';
    mockProfile = { role: 'admin', department_id: 4, institute_id: null };
    mockAdminDepartments = [];
    mockAdminInstitutes = [];

    await show();
    await pick('Whole university');
    await fillEventDetails();
    expect(screen.getByRole('button', { name: 'Send for approval' })).toBeTruthy();
    await press('Send for approval');

    const sent = lastInput('create') as Record<string, unknown>;
    expect(sent).not.toHaveProperty('club_id');
    expect(sent).not.toHaveProperty('department_id');
    expect(sent).not.toHaveProperty('institute_id');
  });
});
