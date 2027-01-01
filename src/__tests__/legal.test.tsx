import { fireEvent, render, screen } from '@testing-library/react-native';

import ProfileScreen from '@/app/(tabs)/profile';
import DeleteAccountScreen from '@/app/delete-account';
import OnboardingScreen from '@/app/onboarding';
import PrivacyScreen from '@/app/privacy';
import SignInScreen from '@/app/sign-in';
import TermsScreen from '@/app/terms';
import { strings } from '@/lib/strings';

const mockPush = jest.fn();
const mockDeleteAccount = jest.fn();
const mockResetDelete = jest.fn();

jest.mock('expo-router', () => ({
  router: {
    push: (...args: unknown[]) => mockPush(...args),
    replace: jest.fn(),
    back: jest.fn(),
    canGoBack: () => false,
  },
}));

// The staff website's own page is tested in office-profile.test.
jest.mock('@/components/office/profile', () => ({ OfficeProfile: () => null }));
jest.mock('@/lib/api/auth', () => ({
  useGoogleSignIn: () => ({ mutate: jest.fn(), isPending: false, error: null }),
  useEmailSignIn: () => ({ mutate: jest.fn(), isPending: false, error: null, reset: jest.fn() }),
  useEmailSignUp: () => ({ mutate: jest.fn(), isPending: false, error: null, reset: jest.fn() }),
  useSignOut: () => ({ mutate: jest.fn(), isPending: false }),
  useDeleteMyAccount: () => ({
    mutate: mockDeleteAccount,
    reset: mockResetDelete,
    isPending: false,
    error: null,
  }),
}));

jest.mock('@/lib/api/badges', () => ({
  useMyBadges: () => ({ isPending: false, titles: [], months: [] }),
  useMyPoints: () => ({}),
}));

jest.mock('@/lib/api/inbox', () => ({
  useUnreadCount: () => 0,
}));

jest.mock('@/lib/api/portal', () => ({
  useLinkParulEmail: () => ({ mutate: jest.fn(), isPending: false, error: null, isSuccess: false }),
  usePortalAccess: () => ({ isAD: false, isStaff: false }),
}));

jest.mock('@/lib/api/profile', () => ({
  useMyProfile: () => ({
    data: { full_name: 'Ravi Shah', personal_email: 'ravi@gmail.com', verification_status: 'unverified' },
  }),
  useInstitutes: () => ({
    data: [{ id: 1, name: 'Parul Institute of Technology', is_other: false }],
  }),
  useCompleteOnboarding: () => ({ mutate: jest.fn(), isPending: false, error: null }),
  useCompleteSignup: () => ({ mutate: jest.fn(), isPending: false, error: null }),
  useSignupDepartments: () => ({ data: [], error: null }),
}));

describe('Privacy and Terms screens and links', () => {
  beforeEach(() => {
    mockPush.mockReset();
    mockDeleteAccount.mockReset();
    mockResetDelete.mockReset();
  });

  it('renders Privacy Policy without sign-in and links to Terms of Use', async () => {
    await render(<PrivacyScreen />);
    expect(screen.getByRole('header', { name: strings.legal.privacy.title })).toBeTruthy();
    expect(screen.getByText(/What EDGE saves about you/)).toBeTruthy();
    expect(screen.getByText(/deleted automatically after 90 days/)).toBeTruthy();
    expect(screen.getByText(/saves your gender/)).toBeTruthy();
    expect(screen.getByText(/organisers and the administrators over it see .*mobile number/)).toBeTruthy();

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

  it('renders public Delete Account guide page without sign-in', async () => {
    await render(<DeleteAccountScreen />);
    expect(screen.getByRole('header', { name: strings.legal.deleteAccount.title })).toBeTruthy();
    expect(screen.getByText(/How to delete in EDGE/)).toBeTruthy();
    expect(screen.getByText(/What is deleted right away/)).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: strings.legal.readPrivacy }));
    expect(mockPush).toHaveBeenCalledWith('/privacy');
  });

  it('asks for a second confirmation before deleting an account on ProfileScreen', async () => {
    await render(<ProfileScreen />);
    await fireEvent.press(screen.getByRole('button', { name: strings.profile.deleteAccount }));
    expect(mockDeleteAccount).not.toHaveBeenCalled();
    expect(screen.getByText(strings.profile.deleteWarning)).toBeTruthy();

    await fireEvent.press(screen.getByRole('button', { name: strings.profile.deleteGuide }));
    expect(mockPush).toHaveBeenCalledWith('/delete-account');

    await fireEvent.press(screen.getByRole('button', { name: strings.profile.deleteConfirm }));
    expect(mockDeleteAccount).toHaveBeenCalledTimes(1);
  });
});
