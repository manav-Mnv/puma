import { fireEvent, render, screen } from '@testing-library/react-native';

import OnboardingScreen from '@/app/onboarding';
import PrivacyScreen from '@/app/privacy';
import SignInScreen from '@/app/sign-in';
import TermsScreen from '@/app/terms';
import { strings } from '@/lib/strings';

const mockPush = jest.fn();

jest.mock('expo-router', () => ({
  router: {
    push: (...args: unknown[]) => mockPush(...args),
    replace: jest.fn(),
    back: jest.fn(),
    canGoBack: () => false,
  },
}));

jest.mock('@/lib/api/auth', () => ({
  useGoogleSignIn: () => ({ mutate: jest.fn(), isPending: false, error: null }),
  useEmailSignIn: () => ({ mutate: jest.fn(), isPending: false, error: null, reset: jest.fn() }),
  useEmailSignUp: () => ({ mutate: jest.fn(), isPending: false, error: null, reset: jest.fn() }),
}));

jest.mock('@/lib/api/profile', () => ({
  useMyProfile: () => ({
    data: { full_name: 'Ravi Shah', personal_email: 'ravi@gmail.com', verification_status: 'unverified' },
  }),
  useInstitutes: () => ({
    data: [{ id: 1, name: 'Parul Institute of Technology', is_other: false }],
  }),
  useCompleteOnboarding: () => ({ mutate: jest.fn(), isPending: false, error: null }),
}));

describe('Privacy and Terms screens and links', () => {
  beforeEach(() => mockPush.mockReset());

  it('renders Privacy Policy without sign-in and links to Terms of Use', async () => {
    await render(<PrivacyScreen />);
    expect(screen.getByRole('header', { name: strings.legal.privacy.title })).toBeTruthy();
    expect(screen.getByText(/What EDGE saves about you/)).toBeTruthy();
    expect(screen.getByText(/deleted automatically after 90 days/)).toBeTruthy();
    expect(screen.getByText(/Gender is not collected/)).toBeTruthy();

    await fireEvent.press(screen.getByRole('button', { name: strings.legal.readTerms }));
    expect(mockPush).toHaveBeenCalledWith('/terms');
  });

  it('renders Terms of Use without sign-in and links to Privacy Policy', async () => {
    await render(<TermsScreen />);
    expect(screen.getByRole('header', { name: strings.legal.terms.title })).toBeTruthy();
    expect(screen.getByText(/Check-in rules and cheating/)).toBeTruthy();

    await fireEvent.press(screen.getByRole('button', { name: strings.legal.readPrivacy }));
    expect(mockPush).toHaveBeenCalledWith('/privacy');
  });

  it('shows working Terms and Privacy links on SignInScreen', async () => {
    await render(<SignInScreen />);
    await fireEvent.press(screen.getByRole('link', { name: strings.legal.termsLabel }));
    await fireEvent.press(screen.getByRole('link', { name: strings.legal.privacyLabel }));
    expect(mockPush).toHaveBeenNthCalledWith(1, '/terms');
    expect(mockPush).toHaveBeenNthCalledWith(2, '/privacy');
  });

  it('shows working Terms and Privacy links next to onboarding consent', async () => {
    await render(<OnboardingScreen />);
    await fireEvent.press(screen.getByRole('link', { name: strings.legal.termsLabel }));
    await fireEvent.press(screen.getByRole('link', { name: strings.legal.privacyLabel }));
    expect(mockPush).toHaveBeenNthCalledWith(1, '/terms');
    expect(mockPush).toHaveBeenNthCalledWith(2, '/privacy');
  });
});
