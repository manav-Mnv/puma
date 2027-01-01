import { fireEvent, render, screen } from '@testing-library/react-native';

import OnboardingScreen from '@/app/onboarding';

const mockSignUp = jest.fn();
const mockStaffSignUp = jest.fn();
const mockRefetch = jest.fn();
let mockVerification = 'unverified';
let mockRole = 'student';
let mockError: Error | null = null;
let mockDepartments: { data?: { id: number; name: string }[]; error: Error | null };

jest.mock('@/lib/api/profile', () => ({
  useMyProfile: () => ({
    data: { full_name: 'Ravi Shah', personal_email: 'ravi@gmail.com', verification_status: mockVerification, role: mockRole },
  }),
  useInstitutes: () => ({
    data: [
      { id: 1, name: 'Parul Institute of Technology', is_other: false },
      { id: 2, name: 'Parul Institute of Design', is_other: false },
      { id: 6, name: 'Other', is_other: true },
    ],
  }),
  // Only Design has departments.
  useSignupDepartments: (instituteId?: number) =>
    instituteId === 2 ? { ...mockDepartments, refetch: mockRefetch } : { data: [], error: null },
  useCompleteSignup: () => ({ mutate: mockSignUp, isPending: false, error: mockError }),
  useCompleteOnboarding: () => ({ mutate: mockStaffSignUp, isPending: false, error: null }),
}));

const finish = () => screen.getByRole('button', { name: 'Finish' });
const pick = (name: string) => fireEvent.press(screen.getByRole('radio', { name }));
const type = (label: string, value: string) => fireEvent.changeText(screen.getByLabelText(label), value);

/** Everything but the institute and the consent box. */
async function fillStudent() {
  await type('Enrollment / student ID', ' 25ug030303 ');
  await pick('Female');
  await type('Course / program', ' B.Tech CSE ');
  await pick('4 years');
  await pick('3');
  await type('Mobile number', '98765 43210');
  await pick('Hosteller');
}

describe('OnboardingScreen', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockVerification = 'unverified';
    mockRole = 'student';
    mockError = null;
    mockDepartments = { data: [{ id: 21, name: 'Product Design' }], error: null };
  });

  it('keeps Finish disabled until every student detail and consent are there', async () => {
    await render(<OnboardingScreen />);
    await type('Enrollment / student ID', 'UG25');
    expect(screen.getByText(/Enter your enrollment number/)).toBeTruthy();

    await fillStudent();
    await pick('Parul Institute of Technology');
    expect(finish()).toBeDisabled();
    await fireEvent.press(screen.getByRole('checkbox'));
    expect(finish()).toBeEnabled();

    await type('Mobile number', '12345');
    expect(finish()).toBeDisabled();
    expect(screen.getByText('Enter a 10-digit Indian mobile number.')).toBeTruthy();
  });

  it('filters institutes with search and keeps Other visible', async () => {
    await render(<OnboardingScreen />);
    await type('Search institutes', 'Design');
    expect(screen.getByRole('radio', { name: 'Parul Institute of Design' })).toBeTruthy();
    expect(screen.queryByRole('radio', { name: 'Parul Institute of Technology' })).toBeNull();
    expect(screen.getByRole('radio', { name: 'Other' })).toBeTruthy();
  });

  it('sends the full student profile', async () => {
    await render(<OnboardingScreen />);
    await fillStudent();
    await pick('Parul Institute of Technology');
    expect(screen.getByText(/Unverified/)).toBeTruthy();
    expect(screen.getByText(/Double-check your student ID: 25UG030303/)).toBeTruthy();
    expect(screen.getByText('Batch 2025')).toBeTruthy();

    await fireEvent.press(screen.getByRole('checkbox'));
    await fireEvent.press(finish());

    expect(mockSignUp).toHaveBeenCalledWith({
      full_name: 'Ravi Shah',
      student_id: '25UG030303',
      institute_id: 1,
      institute_other: undefined,
      department_id: null,
      gender: 'female',
      programme: 'B.Tech CSE',
      programme_years: 4,
      semester: 3,
      phone: '98765 43210',
      residence: 'hosteller',
      consent: true,
    }, expect.anything());
    expect(mockStaffSignUp).not.toHaveBeenCalled();
  });

  it('asks for a department where the institute has them, and forgets it on a change', async () => {
    await render(<OnboardingScreen />);
    await fillStudent();
    await fireEvent.press(screen.getByRole('checkbox'));
    await pick('Parul Institute of Design');
    expect(finish()).toBeDisabled();
    await pick('Product Design');
    expect(finish()).toBeEnabled();

    await pick('Parul Institute of Technology');
    expect(screen.queryByRole('radio', { name: 'Product Design' })).toBeNull();
    await pick('Parul Institute of Design');
    expect(finish()).toBeDisabled();

    await pick('Product Design');
    await fireEvent.press(finish());
    expect(mockSignUp).toHaveBeenCalledWith(expect.objectContaining({ institute_id: 2, department_id: 21 }), expect.anything());
  });

  it('does not allow Finish while departments are unknown, and offers a retry', async () => {
    mockDepartments = { data: undefined, error: new Error('network') };
    await render(<OnboardingScreen />);
    await fillStudent();
    await fireEvent.press(screen.getByRole('checkbox'));
    await pick('Parul Institute of Design');
    expect(finish()).toBeDisabled();
    await fireEvent.press(screen.getByRole('button', { name: 'Try again' }));
    expect(mockRefetch).toHaveBeenCalled();
  });

  it('says the departments are loading, and reloads them after a refused send', async () => {
    mockDepartments = { data: undefined, error: null };
    const view = await render(<OnboardingScreen />);
    await pick('Parul Institute of Design');
    expect(screen.getByText('Loading departments…')).toBeTruthy();

    mockDepartments = { data: [], error: null };
    await view.rerender(<OnboardingScreen />);
    expect(screen.queryByText('Loading departments…')).toBeNull();
    await fillStudent();
    await fireEvent.press(screen.getByRole('checkbox'));
    await fireEvent.press(finish());
    // A department was added while the form was open: the database refuses.
    mockSignUp.mock.calls[0][1].onError();
    expect(mockRefetch).toHaveBeenCalled();
    mockError = new Error('invalid_department');
    await view.rerender(<OnboardingScreen />);
    expect(screen.getByText('Choose your department.')).toBeTruthy();
  });

  it('starts a faculty account on the staff form', async () => {
    mockVerification = 'verified';
    mockRole = 'faculty';
    await render(<OnboardingScreen />);
    expect(screen.getByLabelText('MIS / Employee ID')).toBeTruthy();
    await pick('Student');
    expect(screen.getByLabelText('Enrollment / student ID')).toBeTruthy();
  });

  it('offers only the semesters of the programme length', async () => {
    await render(<OnboardingScreen />);
    await fillStudent();
    await pick('Parul Institute of Technology');
    await fireEvent.press(screen.getByRole('checkbox'));
    await pick('1 year');
    expect(screen.queryByRole('radio', { name: '3' })).toBeNull();
    expect(finish()).toBeDisabled();
    await pick('2');
    expect(finish()).toBeEnabled();
  });

  it('keeps the staff form and its database call as they were', async () => {
    mockVerification = 'verified';
    await render(<OnboardingScreen />);
    await pick('Faculty / Staff');
    expect(screen.queryByRole('radio', { name: 'Female' })).toBeNull();
    await type('MIS / Employee ID', 'EMP12');
    await type('Designation', 'Professor');
    await type('Mobile number', '9876543210');
    await pick('Parul Institute of Design');
    await fireEvent.press(screen.getByRole('checkbox'));
    await fireEvent.press(finish());
    expect(mockStaffSignUp).toHaveBeenCalledWith(expect.objectContaining({ kind: 'staff', staff_mis_id: 'EMP12', institute_id: 2 }));
    expect(mockSignUp).not.toHaveBeenCalled();
  });
});
