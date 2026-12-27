import { LegalDocument } from '@/components/legal';
import { strings } from '@/lib/strings';

/** Public Privacy Policy (no sign-in required). */
export default function PrivacyScreen() {
  return (
    <LegalDocument
      doc={strings.legal.privacy}
      otherLabel={strings.legal.readTerms}
      otherHref="/terms"
    />
  );
}
