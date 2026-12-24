import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withRepeat,
  withSequence,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated';
import Svg, { Path, Rect } from 'react-native-svg';

import { MARK, MARK_COLORS } from '@/lib/design/weave';

const N = MARK.length;
const CELL_COLOR: Record<string, string> = { '1': MARK_COLORS.border, '2': MARK_COLORS.letter };
const CELL_COLORS = Object.entries(CELL_COLOR);
/** All cells of one colour as a single shape, so no seams show when the mark is tilted. */
const cellsPath = (cell: string) =>
  MARK.flatMap((row, y) => [...row].map((c, x) => (c === cell ? `M${x} ${y}h1v1h-1z` : ''))).join('');

function RowCells({ row }: { row: string }) {
  return (
    <Svg width="100%" height="100%" viewBox={`0 0 ${N} 1`} preserveAspectRatio="none">
      <Rect width={N} height={1} fill={MARK_COLORS.ground} />
      {[...row].map((c, x) =>
        c === '0' ? null : <Rect key={x} x={x} width={1.02} height={1} fill={CELL_COLOR[c]} />
      )}
    </Svg>
  );
}

/** The EDGE mark, still. */
export function EdgeMark({ size = 40 }: { size?: number }) {
  return (
    <View style={[styles.mark, { width: size, height: size, borderRadius: size * 0.18 }]} aria-hidden>
      <Svg width="100%" height="100%" viewBox={`0 0 ${N} ${N}`}>
        {CELL_COLORS.map(([cell, color]) => (
          <Path key={cell} d={cellsPath(cell)} fill={color} stroke={color} strokeWidth={0.03} />
        ))}
      </Svg>
    </View>
  );
}

/** One weft thread: the shuttle carries it across, alternate rows from alternate sides. */
function WeftRow({ row, index, size, progress }: { row: string; index: number; size: number; progress: SharedValue<number> }) {
  const side = index % 2 ? 1 : -1;
  const shown = (p: number) => {
    'worklet';
    return Math.min(1, Math.max(0, p * (N + 1) - index));
  };
  // Two opposite slides make a wipe out of transforms only, so it stays smooth.
  const outer = useAnimatedStyle(() => ({ transform: [{ translateX: side * size * (1 - shown(progress.get())) }] }));
  const inner = useAnimatedStyle(() => ({ transform: [{ translateX: -side * size * (1 - shown(progress.get())) }] }));
  return (
    <View style={styles.row}>
      <Animated.View style={[styles.fill, styles.clip, outer]}>
        <Animated.View style={[styles.fill, inner]}>
          <RowCells row={row} />
        </Animated.View>
      </Animated.View>
    </View>
  );
}

/**
 * EDGE's loading screen: a loom weaves the E, row by row, then starts again.
 * The first frame (bare warp threads) is in the static HTML, so it shows before
 * any JavaScript has loaded. With reduced motion it is simply the finished mark.
 */
export function LoomLoader({ size = 144 }: { size?: number }) {
  const reduced = useReducedMotion();
  const progress = useSharedValue(0);

  useEffect(() => {
    if (reduced) return;
    progress.set(
      withRepeat(
        withSequence(
          withTiming(1, { duration: 1500, easing: Easing.inOut(Easing.quad) }),
          withDelay(500, withTiming(0, { duration: 700, easing: Easing.in(Easing.quad) }))
        ),
        -1
      )
    );
  }, [progress, reduced]);

  if (reduced) return <EdgeMark size={size} />;
  return (
    <View style={[styles.mark, { width: size, height: size, borderRadius: size * 0.18 }]} aria-hidden>
      <View style={[StyleSheet.absoluteFill, styles.warp]}>
        {MARK.map((_, x) => (
          <View key={x} style={styles.thread} />
        ))}
      </View>
      {MARK.map((row, y) => (
        <WeftRow key={y} row={row} index={y} size={size} progress={progress} />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  mark: { overflow: 'hidden', backgroundColor: MARK_COLORS.ground },
  row: { flex: 1, overflow: 'hidden' },
  fill: { flex: 1, width: '100%' },
  clip: { overflow: 'hidden' },
  warp: { flexDirection: 'row', justifyContent: 'space-around' },
  thread: { width: 2, height: '100%', backgroundColor: '#6A5FB0' },
});
