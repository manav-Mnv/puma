import { fireEvent, render, screen } from '@testing-library/react-native';

import { EventPageEditor } from '@/components/event-page-editor';

const query = (data: unknown, now: unknown = data) => ({
  data,
  isFetchedAfterMount: true,
  isError: false,
  refetch: jest.fn(async () => ({ data: now })),
});

let mockSpeakers = query([]);
let mockContact = query(null);
let mockPhone = query(null);
const mockSaveSpeakers = jest.fn();
const mockSaveContact = jest.fn();
const mockSaveAgenda = jest.fn();
let mockAgenda = query([]);
let mockDays = query([{ id: 10, day_no: 1 }]);
jest.mock('@/lib/api/days', () => ({ useEventDays: () => mockDays }));
jest.mock('@/lib/api/event-page', () => ({
  useAgenda: () => mockAgenda,
  useSetAgenda: () => ({ mutateAsync: mockSaveAgenda }),
  useSpeakers: () => mockSpeakers,
  useFaqs: () => ({
    data: [],
    isFetchedAfterMount: true,
    isError: false,
    refetch: async () => ({ data: [] }),
  }),
  useContact: () => mockContact,
  useContactPhone: () => mockPhone,
  useSetSpeakers: () => ({ mutateAsync: mockSaveSpeakers }),
  useSetFaqs: () => ({ mutateAsync: jest.fn() }),
  useSetContact: () => ({ mutateAsync: mockSaveContact }),
}));

const save = (name: string) => screen.getByRole('button', { name });

beforeEach(() => {
  jest.clearAllMocks();
  mockAgenda = query([]);
  mockDays = query([{ id: 10, day_no: 1 }]);
  mockSpeakers = query([]);
  mockContact = query(null);
  mockPhone = query(null);
});

it('saves the whole list, keeping the ids of the rows already there', async () => {
  mockSpeakers = query([{ id: 's1', position: 1, name: 'Neha', designation: 'Professor', topic: null }]);
  mockSaveSpeakers.mockResolvedValue([
    { id: 's2', position: 2, name: 'Ravi', designation: null, topic: null },
    { id: 's1', position: 1, name: 'Neha', designation: 'Professor', topic: null },
  ]);
  await render(<EventPageEditor eventId="e1" closed={false} />);
  expect(save('Save speakers')).toBeDisabled();

  await fireEvent.press(save('Add a speaker'));
  await fireEvent.changeText(screen.getAllByLabelText('Name')[1], '  Ravi  ');
  await fireEvent.press(save('Save speakers'));

  expect(mockSaveSpeakers).toHaveBeenCalledWith([
    { id: 's1', name: 'Neha', designation: 'Professor', topic: null },
    { id: undefined, name: 'Ravi', designation: null, topic: null },
  ]);
  expect(screen.getByText('Saved.')).toBeTruthy();
});

it('saves a number only after the person is ticked as having agreed', async () => {
  await render(<EventPageEditor eventId="e1" closed={false} />);
  await fireEvent.changeText(screen.getByLabelText('Contact name'), 'Asha');
  await fireEvent.changeText(screen.getByLabelText('Mobile number (optional)'), '+91 98765 43210');
  expect(save('Save contact')).toBeDisabled();

  await fireEvent.press(screen.getByRole('checkbox', { name: 'This person agreed to share this number' }));
  await fireEvent.press(save('Save contact'));
  expect(mockSaveContact).toHaveBeenCalledWith({ name: 'Asha', email: null, phone: '9876543210' });
});

it('on a finished event offers only removing the contact', async () => {
  mockContact = query({ event_id: 'e1', name: 'Asha', email: 'asha@example.com' });
  await render(<EventPageEditor eventId="e1" closed />);
  expect(screen.queryByRole('button', { name: 'Save speakers' })).toBeNull();
  expect(screen.queryByLabelText('Contact name')).toBeNull();

  await fireEvent.press(save('Remove contact'));
  await fireEvent.press(save('Remove'));
  expect(mockSaveContact).toHaveBeenCalledWith(null);
});

const neha = { id: 's1', position: 1, name: 'Neha', designation: null, topic: null };

it('does not open a form on an old copy when reading again failed', async () => {
  mockSpeakers = { ...query([neha]), isError: true };
  await render(<EventPageEditor eventId="e1" closed={false} />);
  expect(screen.queryByRole('button', { name: 'Save speakers' })).toBeNull();
  expect(screen.getByText('This did not load.')).toBeTruthy();
});

it('does not save over what someone else added meanwhile, and can load it', async () => {
  mockSpeakers = query([neha], [neha, { ...neha, id: 's2', position: 2, name: 'Ravi' }]);
  await render(<EventPageEditor eventId="e1" closed={false} />);
  await fireEvent.changeText(screen.getByLabelText('Name'), 'Neha Shah');
  await fireEvent.press(save('Save speakers'));
  expect(mockSaveSpeakers).not.toHaveBeenCalled();

  await fireEvent.press(save('Load the new version'));
  expect(screen.getAllByLabelText('Name')).toHaveLength(2);
});

it('asks for the tick again when the name changes', async () => {
  mockContact = query({ event_id: 'e1', name: 'Asha', email: null });
  mockPhone = query('9876543210');
  await render(<EventPageEditor eventId="e1" closed={false} />);
  expect(save('Save contact')).not.toBeDisabled();
  await fireEvent.changeText(screen.getByLabelText('Contact name'), 'Ravi');
  expect(save('Save contact')).toBeDisabled();
});

const opening = {
  id: 'a1',
  event_day_id: 10,
  position: 1,
  start_time: '10:00:00',
  end_time: '11:00:00',
  title: 'Opening',
  room: null,
};

it('saves the agenda with day numbers, and an end time can be taken away', async () => {
  mockAgenda = query([opening]);
  mockSaveAgenda.mockResolvedValue([{ ...opening, end_time: null }]);
  await render(<EventPageEditor eventId="e1" closed={false} />);
  await fireEvent.press(save('Remove end time'));
  await fireEvent.press(save('Save agenda'));
  expect(mockSaveAgenda).toHaveBeenCalledWith([
    { id: 'a1', day_no: 1, start_time: '10:00', end_time: null, title: 'Opening', room: null },
  ]);
  expect(screen.getByText('Saved.')).toBeTruthy();
});

it('does not save an item that ends before it starts', async () => {
  mockAgenda = query([{ ...opening, end_time: '09:00:00' }]);
  await render(<EventPageEditor eventId="e1" closed={false} />);
  await fireEvent.changeText(screen.getByLabelText('What happens'), 'Welcome');
  expect(screen.getByText('The end must be after the start.')).toBeTruthy();
  expect(save('Save agenda')).toBeDisabled();
});

it('keeps each item on its day when the event has two', async () => {
  const later = { ...opening, id: 'a2', event_day_id: 11 };
  mockDays = query([
    { id: 10, day_no: 1 },
    { id: 11, day_no: 2 },
  ]);
  mockAgenda = query([later]);
  mockSaveAgenda.mockResolvedValue([later]);
  await render(<EventPageEditor eventId="e1" closed={false} />);
  expect(screen.getByRole('radio', { name: 'Day 2' })).toBeTruthy();
  await fireEvent.changeText(screen.getByLabelText('What happens'), 'Workshop');
  await fireEvent.press(save('Save agenda'));
  expect(mockSaveAgenda).toHaveBeenCalledWith([expect.objectContaining({ id: 'a2', day_no: 2, title: 'Workshop' })]);
});
