import { FirstSignupForm } from '@/components/first-signup-form';
import { Screen } from '@/components/screen';
import { MaxContentWidth } from '@/constants/theme';
import { signupStrings } from '@/lib/strings/signup';

/** Public preview route for the redesigned ADR-018 / ADR-019 First Sign-up screen. */
export default function FirstSignupScreen() {
  return (
    <Screen title={signupStrings.screenTitle} backTo="/" width={Math.round(MaxContentWidth / 1.5)}>
      <FirstSignupForm />
    </Screen>
  );
}
