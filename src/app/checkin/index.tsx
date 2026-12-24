import { router, type Href } from 'expo-router';
import { useRef, useState } from 'react';

import { Button } from '@/components/button';
import { QrCamera } from '@/components/qr-camera';
import { Notice, Screen } from '@/components/screen';
import { ThemedText } from '@/components/themed-text';
import { buzz } from '@/lib/haptics';
import { appPathFromQr } from '@/lib/qr-link';
import { strings } from '@/lib/strings';

const t = strings.studentScan;

/** Students scan the projector QR here, so they never leave the app. */
export default function StudentScanScreen() {
  const [wrong, setWrong] = useState(false);
  const done = useRef(false);

  function onCode(text: string) {
    if (done.current) return;
    done.current = true;
    const path = appPathFromQr(text);
    if (path) {
      router.replace(path as Href);
    } else {
      buzz('error');
      setWrong(true);
    }
  }

  return (
    <Screen title={t.title} backTo="/tickets">
      <ThemedText themeColor="textSecondary">{t.hint}</ThemedText>
      {wrong ? (
        <>
          <Notice tone="danger">{t.notEdge}</Notice>
          <Button
            label={t.again}
            onPress={() => {
              done.current = false;
              setWrong(false);
            }}
          />
        </>
      ) : (
        <QrCamera reason={t.permission} onCode={onCode} />
      )}
    </Screen>
  );
}
