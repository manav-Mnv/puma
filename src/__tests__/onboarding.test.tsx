import { fireEvent, render, screen } from '@testing-library/react-native';

import OnboardingScreen from '@/app/onboarding';

const mockMutate = jest.fn();

jest.mock('@/lib/api/profile', () => ({
  useMyProfile: () => ({
    data: { full_name: 'Ravi Shah', personal_email: 'ravi@gmail.com', verification_status: 'unverified' },
  }),
  useInstitutes: () => ({
    data: [
      { id: 1, name: 'Parul Institute of Technology', is_other: false },
      { id: 2, name: 'Parul Institute of Design', is_other: false },
      { id: 6, name: 'Other', is_other: true },
    ],
  }),
  useCompleteOnboarding: () => ({ mutate: mockMutate, isPending: false, error: null }),
}));

describe('OnboardingScreen', () => {
  beforeEach(() => mockMutate.mockClear());

  it('keeps Finish disabled until student ID, institute, and consent are valid', async () => {
    await render(<OnboardingScreen />);
    await fireEvent.changeText(screen.getByLabelText('Enrollment / student ID'), 'UG25');
    expect(screen.getByText(/Enter your enrollment number/)).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Finish' })).toBeDisabled();

    await fireEvent.changeText(screen.getByLabelText('Enrollment / student ID'), '25ug030303');
    await fireEvent.press(screen.getByRole('radio', { name: 'Parul Institute of Technology' }));
    expect(screen.getByRole('button', { name: 'Finish' })).toBeDisabled();
    await fireEvent.press(screen.getByRole('checkbox'));
    expect(screen.getByRole('button', { name: 'Finish' })).toBeEnabled();
  });

  it('filters institutes with search and keeps Other visible', async () => {
    await render(<OnboardingScreen />);
    await fireEvent.changeText(screen.getByLabelText('Search institutes'), 'Design');
    expect(screen.getByRole('radio', { name: 'Parul Institute of Design' })).toBeTruthy();
    expect(screen.queryByRole('radio', { name: 'Parul Institute of Technology' })).toBeNull();
    expect(screen.getByRole('radio', { name: 'Other' })).toBeTruthy();
  });

  it('submits the short student profile without gender or academic fields', async () => {
    await render(<OnboardingScreen />);
    await fireEvent.changeText(screen.getByLabelText('Enrollment / student ID'), ' 25ug030303 ');
    await fireEvent.press(screen.getByRole('radio', { name: 'Parul Institute of Technology' }));
    expect(screen.getByText(/Unverified/)).toBeTruthy();
    expect(screen.getByText(/Double-check your student ID: 25UG030303/)).toBeTruthy();
    expect(screen.queryByText('Gender')).toBeNull();

    await fireEvent.press(screen.getByRole('checkbox'));
    await fireEvent.press(screen.getByRole('button', { name: 'Finish' }));

    expect(mockMutate).toHaveBeenCalledWith({
      full_name: 'Ravi Shah',
      student_id: '25UG030303',
      institute_id: 1,
      institute_other: undefined,
      consent: true,
    });
  });
});
