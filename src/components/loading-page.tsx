import { useEffect, useState } from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withRepeat,
  withSequence,
  withTiming,
} from 'react-native-reanimated';

import { Badge } from './badge';
import { ThemedText } from './themed-text';
import { ThemedView } from './themed-view';

import { WORDMARK, type Badge as BadgeLook } from '@/lib/design/badge';
import { strings } from '@/lib/strings';

const t = strings.common;
const [g, e1, e2, d] = WORDMARK;
const NAME: BadgeLook[] = [e1, d, g, e2];
const TILT = [-8, 7, -6, 5];
/** After this long, say that it is the internet and not the app. */
const LONG_MS = 6000;

/** How long the letters take to fall and stack before leaving. */
export const INTRO_MS = 1400;

/** How long the letters take to fall away once the page is ready. */
export const LEAVING_MS = 420;

/** Where each letter lands, and the order they fall in. The website does the same in global.css. */
export function layoutFor(width: number, height: number) {
  const floor = height * 0.97;
  if (width >= height) {
    // One line, standing on the bottom.
    const size = Math.min(width * 0.19, height * 0.6);
    const left = (width - size * 4) / 2;
    return { size, hop: -0.24, spots: NAME.map((_, i) => ({ x: left + i * size, y: floor - size, order: i })) };
  }
  if (width / height >= 0.6) {
    // Tablets: two rows.
    const size = Math.min(width * 0.46, height * 0.42);
    const left = width / 2 - size;
    return {
      size,
      hop: -0.09,
      spots: NAME.map((_, i) => ({ x: left + (i % 2) * size, y: floor - (i < 2 ? 2 : 1) * size, order: [2, 3, 0, 1][i] })),
    };
  }
  // Phones: a zigzag, each letter resting on the one below.
  const size = Math.min(width * 0.56, height * 0.27);
  const left = (width - size * 1.64) / 2;
  return {
    size,
    hop: -0.09,
    spots: NAME.map((_, i) => ({ x: left + (i % 2) * size * 0.64, y: floor - size - (3 - i) * size * 0.77, order: 3 - i })),
  };
}

type LetterProps = { badge: BadgeLook; size: number; x: number; y: number; order: number; hop: number; tilt: number; leaving: boolean };

function Letter({ badge, size, x, y, order, hop, tilt, leaving }: LetterProps) {
  const reduced = useReducedMotion();
  const { height } = useWindowDimensions();
  const fall = useSharedValue(reduced ? 0 : -(y + size * 1.2));
  const jump = useSharedValue(0);
  const leave = useSharedValue(0);

  useEffect(() => {
    if (reduced) return;
    const down = Easing.in(Easing.quad);
    const up = Easing.out(Easing.quad);
    fall.set(
      withDelay(
        order * 170,
        withSequence(
          withTiming(0, { duration: 460, easing: down }),
          withTiming(-size * 0.13, { duration: 170, easing: up }),
          withTiming(0, { duration: 150, easing: down })
        )
      )
    );
    jump.set(
      withDelay(
        1750 + order * 130,
        withRepeat(
          withSequence(
            withTiming(1, { duration: 330, easing: up }),
            withTiming(0, { duration: 250, easing: down }),
            withTiming(0, { duration: 1120 })
          ),
          -1
        )
      )
    );
  }, [fall, jump, order, reduced, size]);
  useEffect(() => {
    if (leaving) leave.set(withTiming(1, { duration: reduced ? 0 : LEAVING_MS, easing: Easing.in(Easing.quad) }));
  }, [leave, leaving, reduced]);

  const moving = useAnimatedStyle(() => ({
    transform: [
      { translateY: fall.get() + jump.get() * hop * size + leave.get() * height * 1.15 },
      { rotate: `${tilt + jump.get() * 8 + fall.get() * 0.08}deg` },
    ],
  }));
  return (
    <Animated.View style={[styles.letter, { left: x, top: y }, moving]}>
      <Badge badge={badge} size={size} />
    </Animated.View>
  );
}

/** The first thing the app shows: the letters of EDGE drop, stack and hop until the page is ready. */
export function LoadingPage({ leaving = false }: { leaving?: boolean }) {
  const { width, height } = useWindowDimensions();
  const { size, hop, spots } = layoutFor(width, height);
  const [line] = useState(() => t.waiting[Math.floor(Math.random() * t.waiting.length)]);
  const [long, setLong] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => setLong(true), LONG_MS);
    return () => clearTimeout(timer);
  }, []);
  const fontSize = Math.min(width * 0.076, height * 0.135);

  return (
    <View
      style={[StyleSheet.absoluteFill, styles.overlay]}
      pointerEvents={leaving ? 'none' : 'auto'}
      accessible={!leaving}
      accessibilityLabel={t.loading}
      aria-hidden={leaving}>
      {leaving ? null : <ThemedView style={StyleSheet.absoluteFill} />}
      {width >= height && !leaving ? (
        <ThemedText style={[styles.line, { fontSize, lineHeight: fontSize, left: width * 0.04, right: width * 0.04 }]}>
          {long ? t.waitingLong : line}
        </ThemedText>
      ) : null}
      {spots.map((spot, i) => (
        <Letter key={`${i} ${size}`} badge={NAME[i]} size={size} hop={hop} tilt={TILT[i]} leaving={leaving} {...spot} />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  overlay: { zIndex: 100, elevation: 100 },
  letter: { position: 'absolute' },
  line: { position: 'absolute', top: '6%', fontWeight: 900, letterSpacing: -1.5 },
});
