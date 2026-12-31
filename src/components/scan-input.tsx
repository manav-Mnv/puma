// The camera and the typed code, for every place that scans passes.
import { Button } from './button';
import { QrCamera } from './qr-camera';
import { TextField } from './text-field';

import type { useScanner } from '@/hooks/use-scanner';
import { strings } from '@/lib/strings';

const t = strings.scan;

export function ScanInput({ scanner, camera = true }: { scanner: ReturnType<typeof useScanner>; camera?: boolean }) {
  const { manualCode, setManualCode, submit, onCode, pending } = scanner;
  return (
    <>
      {camera ? <QrCamera reason={t.permissionNeeded} onCode={onCode} /> : null}
      <TextField
        label={t.manualLabel}
        value={manualCode}
        onChangeText={setManualCode}
        autoCapitalize="none"
        autoCorrect={false}
        onSubmitEditing={() => manualCode.trim() && submit(manualCode.trim())}
      />
      <Button
        label={t.manualSubmit}
        variant="secondary"
        disabled={!manualCode.trim()}
        loading={pending}
        onPress={() => submit(manualCode.trim())}
      />
    </>
  );
}
