import { useEffect, type PropsWithChildren } from 'react';
import type { StyleProp, ViewStyle } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withSpring,
  withTiming,
} from 'react-native-reanimated';

type MotionProps = PropsWithChildren<{
  /** spin: slow, forever. rock: side to side, forever. roll: rolls in from the right, once. pop: springs in, once. */
  kind: 'spin' | 'rock' | 'roll' | 'pop';
  style?: StyleProp<ViewStyle>;
}>;

/** The four ways a badge moves on its own. Still when the phone asks for less motion. */
export function Motion({ kind, style, children }: MotionProps) {
  const reduced = useReducedMotion();
  const t = useSharedValue(0);

  useEffect(() => {
    if (reduced) return;
    if (kind === 'spin') t.set(withRepeat(withTiming(1, { duration: 26_000, easing: Easing.linear }), -1));
    else if (kind === 'rock') t.set(withRepeat(withTiming(1, { duration: 1700, easing: Easing.inOut(Easing.sin) }), -1, true));
    else if (kind === 'roll') t.set(withTiming(1, { duration: 800, easing: Easing.bezier(0.2, 0.9, 0.25, 1) }));
    else t.set(withSpring(1, { damping: 11, stiffness: 170 }));
  }, [kind, reduced, t]);

  const moving = useAnimatedStyle(() => {
    const p = t.get();
    if (kind === 'spin') return { transform: [{ rotate: `${p * 360}deg` }] };
    if (kind === 'rock') return { transform: [{ translateX: p * 16 - 8 }, { rotate: `${p * 18 - 9}deg` }] };
    if (kind === 'roll') return { transform: [{ translateX: (1 - p) * 330 }, { rotate: `${(1 - p) * 300}deg` }] };
    return { transform: [{ scale: 0.3 + p * 0.7 }, { rotate: `${(1 - p) * -50}deg` }] };
  });
  return <Animated.View style={[style, reduced ? null : moving]}>{children}</Animated.View>;
}
