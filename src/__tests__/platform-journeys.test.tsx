import { defaultScheduler, notifyManager, QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@testing-library/react-native';
import type { PropsWithChildren } from 'react';

import {
  useCertificateList,
  useEventDayCounts,
  useEventDays,
  useSetCertificateDecision,
  useSetCertificateRule,
  useSetEventDays,
} from '@/lib/api/days';
import { useChangeLog, useAdminFindProfiles } from '@/lib/api/admin';
import { useCancelRegistration, useCreateEventDraft, useRegister, useRegisterWithAnswers, useReviewEvent, useSubmitEvent } from '@/lib/api/events';
import type { PlatformFunctions } from '@/lib/api/platform.types';
import { useDecide, usePortalAccess, useReviewQueue } from '@/lib/api/portal';
import { errorMessage, strings } from '@/lib/strings';
import {
  useAdminSetBatch,
  useCompleteGuestSignup,
  useCompleteSignup,
  useSignupDepartments,
  useSignupMissingFields,
  type SignupInput,
} from '@/lib/api/profile';
import {
  useAnswerEventQuestions,
  useEventQuestions,
  useEventRegistrations,
  useExportEventRegistrations,
  useMyPendingQuestions,
  useSetEventOptions,
  useSetEventQuestions,
} from '@/lib/api/questions';
import {
  useCanReviewEvent,
  useCanSeeRegistrations,
  useCreateClub,
  useGrantAdmin,
  useListAdmins,
  useMyRoles,
  useRevokeAdmin,
  useSetEventHelperLimit,
  useSetEventRole,
} from '@/lib/api/roles';
import { useCheckIn, useCheckinCode, useSelfCheckIn } from '@/lib/api/tickets';

// These tests run the hooks and cache. The local Postgres journey in e2e checks the rules themselves.
const mockRpc = jest.fn();
const mockFrom = jest.fn();
let mockUser: string | null;
jest.mock('@/lib/supabase', () => ({
  supabase: {
    rpc: (...args: unknown[]) => mockRpc(...args),
    from: (...args: unknown[]) => mockFrom(...args),
  },
}));
jest.mock('@/lib/api/session', () => ({
  useSession: () => ({ session: mockUser ? { user: { id: mockUser } } : null }),
}));

const eventId = 'workshop';
const ok = (data: unknown) => ({ data, error: null });
const denied = (message: string) => ({ data: null, error: { message } });
let client: QueryClient;

function Wrapper({ children }: PropsWithChildren) {
  return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
}

// Deliver React Query notifications within the test renderer's act() scope.
beforeAll(() => notifyManager.setScheduler(queueMicrotask));
afterAll(() => notifyManager.setScheduler(defaultScheduler));

beforeEach(() => {
  client = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: Infinity }, mutations: { retry: false, gcTime: Infinity } },
  });
  mockRpc.mockReset();
  mockFrom.mockReset();
  mockUser = 'student';
});

afterEach(() => client.clear());

it('sends all first sign-up fields together and caches only a confirmed profile', async () => {
  const input: SignupInput = {
    full_name: 'Sam Shah', student_id: '25UG123456', institute_id: 3, department_id: 7,
    gender: 'prefer_not_to_say', programme: 'Engineering', programme_years: 4,
    semester: 2, phone: '9876543210', residence: 'hosteller', consent: true,
  };
  const profile = { id: mockUser, full_name: input.full_name, batch: 2025 };
  mockRpc.mockResolvedValueOnce(denied('invalid_department')).mockResolvedValueOnce(ok(profile));
  client.setQueryData(['signup-missing', mockUser], ['department_id']);
  const { result } = await renderHook(useCompleteSignup, { wrapper: Wrapper });
  await act(async () => {
    await expect(result.current.mutateAsync(input)).rejects.toThrow('invalid_department');
    expect(client.getQueryData(['profile', mockUser])).toBeUndefined();
    await result.current.mutateAsync({ ...input, department_id: 8 });
  });
  expect(mockRpc).toHaveBeenLastCalledWith('complete_signup', { p: { ...input, department_id: 8 } });
  expect(client.getQueryData(['profile', mockUser])).toEqual(profile);
  expect(client.getQueryState(['signup-missing', mockUser])?.isInvalidated).toBe(true);
});

it('uses the guest sign-up RPC and propagates a guest restriction without caching a pass', async () => {
  const guest = { full_name: 'Test Guest', college: 'Visiting College', phone: '9876543210', consent: true };
  mockRpc.mockResolvedValueOnce(ok({ id: mockUser, is_guest: true })).mockResolvedValueOnce(denied('guests_not_allowed'));
  const { result } = await renderHook(() => ({
    signup: useCompleteGuestSignup(), register: useRegisterWithAnswers(),
  }), { wrapper: Wrapper });
  await act(async () => {
    await result.current.signup.mutateAsync(guest);
    await expect(result.current.register.mutateAsync({ eventId })).rejects.toThrow('guests_not_allowed');
  });
  expect(mockRpc.mock.calls).toEqual([
    ['complete_guest_signup', { p: guest }],
    ['register_with_answers', { p_event_id: eventId, p_answers: {} }],
  ]);
  expect(client.getQueryData(['registration', eventId, mockUser])).toBeUndefined();
});

it('submits event answers without profile fields, then refreshes late questions for a waiting student', async () => {
  const answers = { choice: ['one', 'two'], checkbox: false, text: 'Robotics' };
  const registration = { event_id: eventId, user_id: mockUser, status: 'waiting' };
  const late = { question_id: 'late', event_id: eventId, required: true };
  client.setQueryData(['tickets', mockUser], []);
  mockRpc.mockResolvedValueOnce(denied('answers_required')).mockResolvedValueOnce(ok(registration));
  const registrationHook = await renderHook(useRegisterWithAnswers, { wrapper: Wrapper });
  await act(async () => {
    await expect(registrationHook.result.current.mutateAsync({ eventId })).rejects.toThrow('answers_required');
    expect(client.getQueryState(['tickets', mockUser])?.isInvalidated).toBe(false);
    await registrationHook.result.current.mutateAsync({ eventId, answers });
  });
  expect(mockRpc).toHaveBeenLastCalledWith('register_with_answers', { p_event_id: eventId, p_answers: answers });
  expect(client.getQueryData(['registration', eventId, mockUser])).toEqual(registration);
  expect(client.getQueryState(['tickets', mockUser])?.isInvalidated).toBe(true);

  mockRpc.mockResolvedValueOnce(ok([late])).mockResolvedValueOnce(ok(0)).mockResolvedValueOnce(ok([]));
  const { result } = await renderHook(() => ({
    pending: useMyPendingQuestions(eventId).data, answer: useAnswerEventQuestions(eventId),
  }), { wrapper: Wrapper });
  await waitFor(() => expect(result.current.pending).toEqual([late]));
  await act(async () => {
    await expect(result.current.answer.mutateAsync({ late: 'Yes' })).resolves.toBe(0);
  });
  expect(mockRpc).toHaveBeenCalledWith('answer_event_questions', { p_event_id: eventId, p_answers: { late: 'Yes' } });
  await waitFor(() => expect(result.current.pending).toEqual([]));
});

it('keeps the draft UUID across retries, submits it, and refreshes the approver queue after a decision', async () => {
  const draft = {
    id: eventId, title: 'Workshop', venue: 'Lab', description: 'Robotics', department_id: 4,
    starts_at: '2027-01-11T10:00:00Z', ends_at: '2027-01-11T11:00:00Z',
  };
  const pending = { ...draft, status: 'pending' };
  mockUser = 'host';
  mockRpc.mockRejectedValueOnce(new Error('offline')).mockResolvedValueOnce(ok(draft)).mockResolvedValueOnce(ok(pending));
  const host = await renderHook(() => ({
    create: useCreateEventDraft(), submit: useSubmitEvent(),
  }), { wrapper: Wrapper });
  await act(async () => {
    await expect(host.result.current.create.mutateAsync(draft)).rejects.toThrow('offline');
    const saved = await host.result.current.create.mutateAsync(draft);
    await expect(host.result.current.submit.mutateAsync(saved.id)).resolves.toEqual(pending);
  });
  expect(mockRpc.mock.calls).toEqual([
    ['create_event_draft', { p: draft }], ['create_event_draft', { p: draft }], ['submit_event', { p_event_id: eventId }],
  ]);
  await host.unmount();

  mockUser = 'approver';
  let decided = false;
  mockRpc.mockImplementation(async (name: string) => {
    if (name === 'review_queue') return ok(decided ? [] : [{ id: eventId, kind: 'event' }]);
    if (name === 'review_event') return ok(pending);
    if (name === 'decide_request') { decided = true; return ok(null); }
    throw new Error(name);
  });
  const { result } = await renderHook(() => ({
    queue: useReviewQueue(true).data, detail: useReviewEvent(eventId).data, decide: useDecide(),
  }), { wrapper: Wrapper });
  await waitFor(() => expect(result.current.detail).toEqual(pending));
  await waitFor(() => expect(result.current.queue).toHaveLength(1));
  await act(async () => {
    await result.current.decide.mutateAsync({ kind: 'event', id: eventId, approve: true, remarks: 'Approved' });
  });
  expect(mockRpc).toHaveBeenCalledWith('decide_request', {
    p_kind: 'event', p_id: eventId, p_approve: true, p_remarks: 'Approved',
  });
  await waitFor(() => expect(result.current.queue).toEqual([]));
});

it('clears sensitive rows on denial and never reuses a roster or review queue across accounts', async () => {
  mockUser = 'admin';
  const rows = [{ phone: '9876543210', answers: { text: 'Private' } }];
  mockRpc.mockImplementation(async (name: string) => {
    if (mockUser !== 'admin') return denied('not_your_request');
    return name === 'review_queue' ? ok([{ id: eventId }]) : ok(rows);
  });
  const { result, rerender } = await renderHook(() => ({
    queue: { ...useReviewQueue(true) }, roster: { ...useEventRegistrations(eventId, { search: ' Sam ', offset: 50 }) },
    download: useExportEventRegistrations(eventId),
  }), { wrapper: Wrapper });
  await waitFor(() => expect(result.current.roster.data).toEqual(rows));
  expect(mockRpc).toHaveBeenCalledWith('event_registrations', {
    p_event_id: eventId, p_search: 'Sam', p_limit: 50, p_offset: 50,
  });
  expect(mockRpc).not.toHaveBeenCalledWith('export_event_registrations', expect.anything());
  mockRpc.mockResolvedValueOnce(denied('not_event_organizer'));
  await act(async () => { await result.current.roster.refetch(); });
  await waitFor(() => expect(result.current.roster.isError).toBe(true));
  expect(result.current.roster.data).toBeUndefined();
  mockUser = 'volunteer';
  await rerender(undefined);
  expect(result.current.queue.data).toBeUndefined();
  await waitFor(() => expect(result.current.queue.error?.message).toBe('not_your_request'));
  expect(result.current.roster.data).toBeUndefined();
  mockRpc.mockClear();
  mockUser = null;
  await rerender(undefined);
  expect(mockRpc).not.toHaveBeenCalled();
});

it('shows a successful scan even if the count and roster refreshes stall', async () => {
  const refresh = jest.spyOn(client, 'invalidateQueries').mockReturnValue(new Promise<void>(() => {}));
  const response = { status: 'ok', day_no: 1, days_total: 2 };
  mockRpc.mockResolvedValueOnce(ok(response));
  const { result } = await renderHook(() => useCheckIn(eventId), { wrapper: Wrapper });
  await act(async () => { await expect(result.current.mutateAsync('pass')).resolves.toEqual(response); });
  expect(refresh).toHaveBeenCalledWith({ queryKey: ['day-counts', eventId] });
});

it('sends the same pass each day and preserves server day numbers, duplicate status and volunteer redaction', async () => {
  mockUser = 'scanner';
  const scan = { full_name: 'Sam', student_id: null, verification_status: null, avatar_url: null, days_total: 2 };
  const scans = [
    { ...scan, day_no: 1, status: 'ok' }, { ...scan, day_no: 1, status: 'already' },
    { ...scan, day_no: 2, status: 'ok' },
  ];
  for (const response of scans) mockRpc.mockResolvedValueOnce(ok(response));
  const countsKey = ['day-counts', eventId, mockUser];
  const { result } = await renderHook(() => useCheckIn(eventId), { wrapper: Wrapper });
  for (const expected of scans) {
    client.setQueryData(countsKey, []);
    await act(async () => { await expect(result.current.mutateAsync('same-pass')).resolves.toEqual(expected); });
    expect(mockRpc).toHaveBeenLastCalledWith('check_in_by_ticket', { p_event_id: eventId, p_ticket_code: 'same-pass' });
    expect(client.getQueryState(countsKey)?.isInvalidated).toBe(true);
  }
  mockUser = 'student';
  const self = await renderHook(useSelfCheckIn, { wrapper: Wrapper });
  const duplicate = { status: 'already', event_title: 'Workshop', day_no: 2, days_total: 2 };
  mockRpc.mockResolvedValueOnce(ok(duplicate));
  await act(async () => {
    await expect(self.result.current.mutateAsync({ eventId, code: 'projector' })).resolves.toEqual(duplicate);
  });
  expect(mockRpc).toHaveBeenLastCalledWith('self_check_in', { p_event_id: eventId, p_code: 'projector' });
});

it('supports institutes without departments, signup missing fields, and admin batch correction', async () => {
  const otherSignup: SignupInput = {
    full_name: 'Mira Patel', student_id: '25UG223344', institute_id: 40, institute_other: 'Visiting Campus',
    department_id: null, gender: 'female', programme: 'Design', programme_years: 4,
    semester: 2, phone: '9876543219', residence: 'day_scholar', consent: true,
  };
  mockFrom.mockReturnValue({
    select: () => ({ eq: () => ({ order: () => Promise.resolve(ok([])) }) }),
  });
  mockRpc.mockImplementation(async (name: string) => {
    if (name === 'signup_missing_fields') return ok(['department_id']);
    if (name === 'complete_signup') return ok({ id: mockUser, ...otherSignup, batch: 2025 });
    if (name === 'admin_set_batch') return ok(null);
    throw new Error(name);
  });

  const { result } = await renderHook(() => ({
    departments: useSignupDepartments(40).data,
    missing: useSignupMissingFields().data,
    signup: useCompleteSignup(),
    setBatch: useAdminSetBatch(),
  }), { wrapper: Wrapper });

  await waitFor(() => expect(result.current.departments).toEqual([]));
  await waitFor(() => expect(result.current.missing).toEqual(['department_id']));
  await act(async () => {
    await result.current.signup.mutateAsync(otherSignup);
    await result.current.setBatch.mutateAsync({ userId: 'u2', batch: 2024, reason: 'Lateral entry' });
  });
  expect(mockRpc).toHaveBeenCalledWith('complete_signup', { p: otherSignup });
  expect(mockRpc).toHaveBeenCalledWith('admin_set_batch', {
    p_user_id: 'u2', p_batch: 2024, p_reason: 'Lateral entry',
  });
});

it('lets signed-out visitors read event days and questions and guards empty pending-question IDs', async () => {
  mockUser = null;
  const days = [{ id: 1, event_id: eventId, day_no: 1, label: 'Day 1', starts_at: '2027-01-20T09:00:00Z', ends_at: '2027-01-20T12:00:00Z' }];
  const questions = [{ id: 'q1', event_id: eventId, position: 1, kind: 'short_text', label: 'Team?', help: null, options: null, required: true, archived_at: null, created_at: '2027-01-01T00:00:00Z' }];
  mockFrom.mockImplementation((table: string) => ({
    select: () => ({
      eq: () => ({
        order: () => Promise.resolve(ok(table === 'event_days' ? days : questions)),
      }),
    }),
  }));

  const { result } = await renderHook(() => ({
    days: useEventDays(eventId).data,
    questions: useEventQuestions(eventId).data,
    pendingEmpty: useMyPendingQuestions('').data,
  }), { wrapper: Wrapper });

  await waitFor(() => expect(result.current.days).toEqual(days));
  await waitFor(() => expect(result.current.questions).toEqual(questions));
  expect(result.current.pendingEmpty).toBeUndefined();
  expect(mockRpc).not.toHaveBeenCalled();
});

it('manages scoped roles, event days, questions, options, and certificate decisions', async () => {
  mockUser = 'super-admin';
  mockRpc.mockImplementation(async (name: string) => {
    switch (name) {
      case 'my_roles':
        return ok([{ role: 'super_admin', scope_type: 'university', scope_id: null, scope_name: 'University', is_team_lead: false }]);
      case 'list_admins':
        return ok([{ scope_id: 9, user_id: 'u2', full_name: 'Dr Rao', parul_email: 'rao@paruluniversity.ac.in', institute_id: 1, department_id: null, scope_name: 'PIET', created_at: '2027-01-01T00:00:00Z' }]);
      case 'can_review_event':
      case 'can_see_registrations':
        return ok(true);
      case 'grant_admin':
        return ok(9);
      case 'revoke_admin':
      case 'set_event_helper_limit':
      case 'set_certificate_rule':
      case 'set_certificate_decision':
      case 'set_event_options':
        return ok(null);
      case 'create_club':
        return ok({ id: 'club-1', name: 'Robotics Club' });
      case 'set_event_role':
        return ok({ user_id: 'u3', full_name: 'Asha', id_ending: '0001', role: 'coordinator', is_team_lead: true, already: false });
      case 'set_event_days':
        return ok([{ id: 1, event_id: eventId, day_no: 1, label: 'Day 1', starts_at: '2027-01-20T09:00:00Z', ends_at: '2027-01-20T12:00:00Z' }]);
      case 'event_day_counts':
        return ok([{ day_id: 1, day_no: 1, label: 'Day 1', starts_at: '2027-01-20T09:00:00Z', ends_at: '2027-01-20T12:00:00Z', checked_in: 12 }]);
      case 'certificate_list':
        return ok([{ user_id: 'u4', full_name: 'Ravi', student_id: '25UG010101', days_attended: 1, days_total: 2, qualifies: false, decision: null, reason: null, serial: null }]);
      case 'set_event_questions':
        return ok([{ id: 'q1', event_id: eventId, position: 1, kind: 'checkbox', label: 'Bring laptop?', help: null, options: null, required: true, archived_at: null, created_at: '2027-01-01T00:00:00Z' }]);
      default:
        throw new Error(name);
    }
  });

  const { result } = await renderHook(() => ({
    roles: useMyRoles().data,
    admins: useListAdmins().data,
    canReview: useCanReviewEvent(eventId).data,
    canSeeRegs: useCanSeeRegistrations(eventId).data,
    dayCounts: useEventDayCounts(eventId).data,
    certs: useCertificateList(eventId).data,
    grant: useGrantAdmin(),
    revoke: useRevokeAdmin(),
    createClub: useCreateClub(),
    setRole: useSetEventRole(eventId),
    setLimit: useSetEventHelperLimit(eventId),
    setDays: useSetEventDays(eventId),
    setCertRule: useSetCertificateRule(eventId),
    setCertDecision: useSetCertificateDecision(eventId),
    setQuestions: useSetEventQuestions(eventId),
    setOptions: useSetEventOptions(eventId),
  }), { wrapper: Wrapper });

  await waitFor(() => expect(result.current.roles).toHaveLength(1));
  await waitFor(() => expect(result.current.admins).toHaveLength(1));
  await waitFor(() => expect(result.current.canReview).toBe(true));
  await waitFor(() => expect(result.current.canSeeRegs).toBe(true));
  await waitFor(() => expect(result.current.dayCounts?.[0].checked_in).toBe(12));
  await waitFor(() => expect(result.current.certs?.[0].qualifies).toBe(false));

  await act(async () => {
    await result.current.grant.mutateAsync({ userId: 'u2', instituteId: 1 });
    await result.current.revoke.mutateAsync(9);
    await result.current.createClub.mutateAsync({ name: 'Robotics Club', description: 'Bots', lead: '25UG010101', institute_id: 1 });
    await result.current.setRole.mutateAsync({ person: '25UG010101', role: 'coordinator', isTeamLead: true });
    await result.current.setLimit.mutateAsync(15);
    await result.current.setDays.mutateAsync([{ starts_at: '2027-01-20T09:00:00Z', ends_at: '2027-01-20T12:00:00Z', label: 'Day 1' }]);
    await result.current.setCertRule.mutateAsync(2);
    await result.current.setCertDecision.mutateAsync({ userId: 'u4', decision: 'give', reason: 'Medical exemption' });
    await result.current.setQuestions.mutateAsync([{ id: 'q1', kind: 'checkbox', label: 'Bring laptop?', required: true }]);
    await result.current.setOptions.mutateAsync({ guestsAllowed: true, lateRegistration: false });
  });

  expect(mockRpc).toHaveBeenCalledWith('grant_admin', { p_user_id: 'u2', p_institute_id: 1, p_department_id: undefined });
  expect(mockRpc).toHaveBeenCalledWith('set_certificate_decision', {
    p_event_id: eventId, p_user_id: 'u4', p_decision: 'give', p_reason: 'Medical exemption',
  });
});

it('isolates admin profile search and change log caches across accounts', async () => {
  mockUser = 'super-admin';
  mockRpc.mockImplementation(async (name: string) => {
    if (mockUser !== 'super-admin') return denied('not_admin');
    if (name === 'admin_find_profiles') return ok([{ id: 'u1', full_name: 'Ravi' }]);
    if (name === 'read_change_log') return ok([{ id: 1, action: 'role_changed' }]);
    throw new Error(name);
  });

  const { result, rerender } = await renderHook(() => ({
    profiles: { ...useAdminFindProfiles('Ravi') },
    log: { ...useChangeLog(true) },
  }), { wrapper: Wrapper });

  await waitFor(() => expect(result.current.profiles.data).toHaveLength(1));
  await waitFor(() => expect(result.current.log.data?.pages[0]).toHaveLength(1));

  mockUser = 'student';
  await rerender(undefined);
  expect(result.current.profiles.data).toBeUndefined();
  expect(result.current.log.data).toBeUndefined();
  await waitFor(() => expect(result.current.profiles.error?.message).toBe('not_admin'));
  await waitFor(() => expect(result.current.log.error?.message).toBe('not_admin'));
});

it('keeps the last check-in code and retries on a network error, clearing only on auth/permission errors', async () => {
  mockUser = 'host';
  let calls = 0;
  let resolveRetry!: (value: unknown) => void;
  mockRpc.mockImplementation(async () => {
    calls += 1;
    if (calls === 1) return ok('slot-1');
    if (calls === 2) throw new Error('network down');
    if (calls === 3) return new Promise((resolve) => { resolveRetry = resolve; });
    return { data: null, error: { message: 'not_event_organizer', code: '42501' } };
  });
  const { result } = await renderHook(() => ({ ...useCheckinCode(eventId).query }), { wrapper: Wrapper });
  await waitFor(() => expect(result.current.data).toBe('slot-1'));

  // Transient network error: keep last code visible while retrying and recover on next attempt.
  await act(async () => { void result.current.refetch(); });
  await waitFor(() => expect(resolveRetry).toBeDefined(), { timeout: 5000 });
  expect(result.current.data).toBe('slot-1');
  await act(async () => { resolveRetry(ok('slot-2')); });
  await waitFor(() => expect(result.current.data).toBe('slot-2'));

  // Permission error: do not retry and clear immediately.
  const callsBeforeDenied = calls;
  await act(async () => { await result.current.refetch(); });
  await waitFor(() => expect(result.current.isError).toBe(true));
  expect(result.current.data).toBeUndefined();
  expect(calls - callsBeforeDenied).toBe(1);
});

it('routes useRegister through register_with_answers and exposes all T47-T49 error strings', async () => {
  mockRpc.mockResolvedValue(ok({ event_id: eventId, user_id: mockUser, status: 'registered' }));
  const { result } = await renderHook(useRegister, { wrapper: Wrapper });
  await act(async () => {
    await result.current.mutateAsync(eventId);
    await result.current.mutateAsync({ eventId, answers: { q1: 'yes' } });
  });
  expect(mockRpc).toHaveBeenNthCalledWith(1, 'register_with_answers', { p_event_id: eventId, p_answers: {} });
  expect(mockRpc).toHaveBeenNthCalledWith(2, 'register_with_answers', { p_event_id: eventId, p_answers: { q1: 'yes' } });

  for (const code of [
    'answers_required', 'invalid_answer', 'guests_not_allowed', 'registration_closed',
    'event_started', 'day_has_checkins', 'not_scope_admin', 'scope_required',
    'invalid_batch', 'club_department_required', 'already_staff',
  ]) {
    expect(errorMessage(new Error(code))).not.toBe(strings.errors.generic);
  }

  // Compile-time check for review_event and my_pending_questions shapes.
  type ReviewRes = PlatformFunctions['review_event']['Returns'];
  type PendingRes = PlatformFunctions['my_pending_questions']['Returns'][number];
  const _reviewCheck: Pick<ReviewRes, 'questions' | 'days'> = { questions: [], days: [] };
  expect(_reviewCheck.questions).toEqual([]);
  const _noCheckinCode: 'checkin_code' extends keyof ReviewRes ? never : true = true;
  const _noRemindedAt: 'reminded_at' extends keyof ReviewRes ? never : true = true;
  const _noPendingArchived: 'archived_at' extends keyof PendingRes ? never : true = true;
  const _noPendingCreated: 'created_at' extends keyof PendingRes ? never : true = true;
  expect(_noCheckinCode && _noRemindedAt && _noPendingArchived && _noPendingCreated).toBe(true);
});

it('derives departmentId from departmentIds and surfaces scope RPC failures in usePortalAccess', async () => {
  mockUser = 'ad-user';
  let currentProfile = { id: mockUser, role: 'ad', department_id: 5 as number | null };
  mockFrom.mockImplementation(() => ({
    select: () => ({ eq: () => ({ maybeSingle: () => Promise.resolve(ok(currentProfile)) }) }),
  }));
  mockRpc.mockImplementation(async (name: string) => {
    if (name === 'my_admin_departments') return ok([7, 9]);
    if (name === 'my_admin_institutes') return ok([]);
    throw new Error(name);
  });
  const first = await renderHook(usePortalAccess, { wrapper: Wrapper });
  await waitFor(() => expect(first.result.current.departmentIds).toEqual([7, 9]));
  expect(first.result.current.departmentId).toBe(7);
  expect(first.result.current.scopeError).toBeNull();
  await first.unmount();

  client.clear();
  currentProfile = { id: mockUser, role: 'ad', department_id: null };
  mockRpc.mockImplementation(async (name: string) => {
    if (name === 'my_admin_departments') return denied('not_admin');
    if (name === 'my_admin_institutes') return ok([]);
    throw new Error(name);
  });
  const failed = await renderHook(usePortalAccess, { wrapper: Wrapper });
  await waitFor(() => expect(failed.result.current.scopeError).toBeTruthy());
  expect(failed.result.current.needsDepartment).toBe(false);
});

it('refreshes my activity after register, cancel and both kinds of check-in', async () => {
  mockRpc.mockResolvedValue(ok({ event_id: eventId, user_id: mockUser, status: 'registered' }));
  const { result } = await renderHook(() => ({
    register: useRegister(), cancel: useCancelRegistration(), scan: useCheckIn(eventId), self: useSelfCheckIn(),
  }), { wrapper: Wrapper });
  const steps = [
    () => result.current.register.mutateAsync(eventId),
    () => result.current.cancel.mutateAsync(eventId),
    () => result.current.scan.mutateAsync('ticket'),
    () => result.current.self.mutateAsync({ eventId, code: 'code' }),
  ];
  for (const step of steps) {
    client.setQueryData(['my-activity-events', mockUser], []);
    await act(async () => {
      await step();
    });
    expect(client.getQueryState(['my-activity-events', mockUser])?.isInvalidated).toBe(true);
  }
});
