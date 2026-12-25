import { CameraView, useCameraPermissions } from 'expo-camera';
import { StyleSheet, View } from 'react-native';

import { Button } from './button';
import { Notice } from './screen';

import { Paint, Radius, Spacing } from '@/constants/theme';
import { strings } from '@/lib/strings';

/** Square camera view that reports QR text, or asks for the camera first. */
export function QrCamera({ reason, onCode }: { reason: string; onCode: (text: string) => void }) {
  const [permission, requestPermission] = useCameraPermissions();

  if (!permission?.granted) {
    const blocked = permission?.canAskAgain === false;
    return (
      <View style={styles.permission}>
        <Notice>{blocked ? strings.scan.cameraBlocked : reason}</Notice>
        {blocked ? null : <Button label={strings.scan.grantPermission} icon="scan" onPress={requestPermission} />}
      </View>
    );
  }
  return (
    <View style={styles.frame}>
      <CameraView
        style={StyleSheet.absoluteFill}
        facing="back"
        barcodeScannerSettings={{ barcodeTypes: ['qr'] }}
        onBarcodeScanned={({ data }) => onCode(data)}
      />
      {(['tl', 'tr', 'bl', 'br'] as const).map((corner) => (
        <View key={corner} style={[styles.corner, styles[corner]]} />
      ))}
    </View>
  );
}

const INSET = 28;
const styles = StyleSheet.create({
  permission: { gap: Spacing.two },
  frame: { width: '100%', aspectRatio: 1, borderRadius: Radius.surface, overflow: 'hidden', backgroundColor: '#2C2C2C' },
  corner: { position: 'absolute', width: 44, height: 44, borderColor: Paint.yellow },
  tl: { top: INSET, left: INSET, borderTopWidth: 7, borderLeftWidth: 7, borderTopLeftRadius: 16 },
  tr: { top: INSET, right: INSET, borderTopWidth: 7, borderRightWidth: 7, borderTopRightRadius: 16 },
  bl: { bottom: INSET, left: INSET, borderBottomWidth: 7, borderLeftWidth: 7, borderBottomLeftRadius: 16 },
  br: { bottom: INSET, right: INSET, borderBottomWidth: 7, borderRightWidth: 7, borderBottomRightRadius: 16 },
});
