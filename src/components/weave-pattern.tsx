import { useMemo } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { weave } from '@/lib/design/weave';

type WeavePatternProps = { seed: string; cols?: number; rows?: number; style?: StyleProp<ViewStyle> };

/** An event's cloth. Decorative, so hidden from screen readers. */
export function WeavePattern({ seed, cols = 32, rows = 16, style }: WeavePatternProps) {
  const cloth = useMemo(() => weave(seed, cols, rows), [seed, cols, rows]);
  return (
    <View
      style={[styles.clip, { backgroundColor: cloth.ground }, style]}
      aria-hidden
      importantForAccessibility="no-hide-descendants">
      <Svg width="100%" height="100%" viewBox={`0 0 ${cols} ${rows}`} preserveAspectRatio="xMidYMid slice">
        {cloth.threads.map((t) => (
          <Path key={t.color} d={t.d} fill={t.color} />
        ))}
      </Svg>
    </View>
  );
}

const styles = StyleSheet.create({ clip: { overflow: 'hidden' } });
