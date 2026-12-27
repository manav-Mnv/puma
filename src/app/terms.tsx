import { LegalDocument } from '@/components/legal';
import { strings } from '@/lib/strings';

/** Public Terms of Use (no sign-in required). */
export default function TermsScreen() {
  return (
    <LegalDocument
      doc={strings.legal.terms}
      otherLabel={strings.legal.readPrivacy}
      otherHref="/privacy"
    />
  );
}
