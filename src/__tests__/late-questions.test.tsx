import { fireEvent, render, screen } from '@testing-library/react-native';

import { LateQuestions } from '@/components/late-questions';

const mockSend = jest.fn();
const mockRefetch = jest.fn();
let mockPending: Record<string, unknown>[] | undefined = [];
let mockLoadError: Error | null = null;
let mockSent = false;
let mockSendError: Error | null = null;
jest.mock('@/lib/api/questions', () => ({
  useMyPendingQuestions: () => ({ data: mockPending, error: mockLoadError, refetch: mockRefetch }),
  useAnswerEventQuestions: () => ({ mutate: mockSend, isPending: false, isSuccess: mockSent, error: mockSendError }),
}));

const question = (id: string, kind: string, label: string, required: boolean, options: string[] | null = null) => ({
  event_id: 'evt-1',
  event_title: 'Swift Workshop',
  question_id: id,
  position: 1,
  kind,
  label,
  help: null,
  options,
  required,
});

beforeEach(() => {
  mockSend.mockClear();
  mockRefetch.mockClear();
  mockPending = [];
  mockLoadError = null;
  mockSent = false;
  mockSendError = null;
});

it('shows nothing when no question is waiting', async () => {
  await render(<LateQuestions eventId="evt-1" />);
  expect(screen.toJSON()).toBeNull();
});

it('asks a new required question, and sends nothing while it is blank', async () => {
  mockPending = [question('q1', 'short_text', 'Team name', true)];
  await render(<LateQuestions eventId="evt-1" />);
  expect(screen.getByText('The host added a question. Please answer it.')).toBeTruthy();

  await fireEvent.press(screen.getByRole('button', { name: 'Send answers' }));
  expect(mockSend).not.toHaveBeenCalled();
  expect(screen.getByText('Answer this: Team name')).toBeTruthy();

  await fireEvent.changeText(screen.getByLabelText('Team name (required)'), ' Owls ');
  await fireEvent.press(screen.getByRole('button', { name: 'Send answers' }));
  expect(mockSend).toHaveBeenCalledWith({ q1: 'Owls' }, expect.anything());
});

it('keeps optional questions behind a button, and sends nothing when all are blank', async () => {
  mockPending = [question('q2', 'long_text', 'Anything else', false)];
  await render(<LateQuestions eventId="evt-1" />);
  expect(screen.queryByLabelText('Anything else (optional)')).toBeNull();

  await fireEvent.press(screen.getByRole('button', { name: 'Answer an optional question' }));
  await fireEvent.press(screen.getByRole('button', { name: 'Send answers' }));
  expect(mockSend).not.toHaveBeenCalled();
  expect(screen.getByText('Write an answer first.')).toBeTruthy();
});

it('says the answers were saved', async () => {
  mockSent = true;
  await render(<LateQuestions eventId="evt-1" />);
  expect(screen.getByText('Your answers are saved.')).toBeTruthy();
});

it('reloads the questions when the host changed them in the meantime', async () => {
  mockPending = [question('q1', 'checkbox', 'I will bring a laptop', true)];
  mockSend.mockImplementation((_answers, options) => options.onError());
  await render(<LateQuestions eventId="evt-1" />);
  await fireEvent.press(screen.getByRole('checkbox', { name: 'I will bring a laptop (required)' }));
  await fireEvent.press(screen.getByRole('button', { name: 'Send answers' }));
  expect(mockRefetch).toHaveBeenCalled();
});

it('offers to try again when the questions do not load', async () => {
  mockPending = undefined;
  mockLoadError = new Error('offline');
  await render(<LateQuestions eventId="evt-1" />);
  await fireEvent.press(screen.getByRole('button', { name: 'Try again' }));
  expect(mockRefetch).toHaveBeenCalled();
});

it('keeps the reason on screen when the refused question is gone after the reload', async () => {
  mockSendError = new Error('event_ended');
  await render(<LateQuestions eventId="evt-1" />);
  expect(screen.getByRole('alert')).toBeTruthy();
});

it('leaves out a ticked choice the host has since removed', async () => {
  mockPending = [question('q3', 'multiple_choice', 'Days', true, ['Mon', 'Tue'])];
  const view = await render(<LateQuestions eventId="evt-1" />);
  await fireEvent.press(screen.getByRole('checkbox', { name: 'Mon' }));
  await fireEvent.press(screen.getByRole('checkbox', { name: 'Tue' }));

  mockPending = [question('q3', 'multiple_choice', 'Days', true, ['Mon', 'Wed'])];
  await view.rerender(<LateQuestions eventId="evt-1" />);
  await fireEvent.press(screen.getByRole('button', { name: 'Send answers' }));
  expect(mockSend).toHaveBeenCalledWith({ q3: ['Mon'] }, expect.anything());
});
