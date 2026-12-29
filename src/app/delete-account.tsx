import { LegalDocument } from '@/components/legal';
import { strings } from '@/lib/strings';

/** Public Google Play account deletion explanation page (no sign-in required). */
export default function DeleteAccountScreen() {
  return (
    <LegalDocument
      doc={strings.legal.deleteAccount}
      otherLabel={strings.legal.readPrivacy}
      otherHref="/privacy"
    />
  );
}
