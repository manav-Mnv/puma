import { useMutation } from '@tanstack/react-query';
import { useLocalSearchParams } from 'expo-router';

import { Button } from '@/components/button';
import { CertificateView } from '@/components/certificate-view';
import { Notice, Screen } from '@/components/screen';
import { SkeletonList } from '@/components/skeleton';
import { useMyCertificate } from '@/lib/api/certificates';
import { downloadCertificate } from '@/lib/download-certificate';
import { errorMessage, strings } from '@/lib/strings';

const t = strings.certificate;

export default function CertificateScreen() {
  const { serial } = useLocalSearchParams<{ serial: string }>();
  const certificate = useMyCertificate(serial);
  const download = useMutation({ mutationFn: downloadCertificate });

  return (
    <Screen title={t.single} backTo="/certificates" width={640}>
      {certificate.isPending ? <SkeletonList rows={2} /> : null}
      {!certificate.isPending && !certificate.data ? (
        <Notice>{certificate.error ? errorMessage(certificate.error) : t.notFound}</Notice>
      ) : null}
      {certificate.data ? (
        <>
          <CertificateView certificate={certificate.data} />
          <Button
            label={t.download}
            icon="download"
            loading={download.isPending}
            onPress={() => download.mutate(certificate.data!)}
          />
          {download.error ? <Notice tone="danger">{errorMessage(download.error)}</Notice> : null}
        </>
      ) : null}
    </Screen>
  );
}
