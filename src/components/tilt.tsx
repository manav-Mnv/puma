import { createContext, use, useEffect, useState, type PropsWithChildren } from 'react';
import type { LayoutChangeEvent, StyleProp, ViewStyle } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, {
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withSequence,
  withSpring,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated';

type TiltValues = { x: SharedValue<number>; y: SharedValue<number> };
const TiltContext = createContext<TiltValues | null>(null);

const MAX = 22;
const clamp = (v: number) => {
  'worklet';
  return Math.min(MAX, Math.max(-MAX, v));
};

type TiltProps = PropsWithChildren<{ style?: StyleProp<ViewStyle>; /** Sways gently until touched. */ sway?: boolean }>;

/** A real 3D object in perspective: drag it (or move the mouse over it) to turn it. */
export function Tilt({ children, style, sway }: TiltProps) {
  const reduced = useReducedMotion();
  const x = useSharedValue(0);
  const y = useSharedValue(0);
  const [values] = useState<TiltValues>(() => ({ x, y }));
  const width = useSharedValue(1);
  const height = useSharedValue(1);

  useEffect(() => {
    if (!sway || reduced) return;
    const ease = { duration: 2600, easing: Easing.inOut(Easing.sin) };
    y.set(withRepeat(withSequence(withTiming(-16, ease), withTiming(14, ease)), -1, true));
    x.set(withRepeat(withSequence(withTiming(7, { ...ease, duration: 3400 }), withTiming(-5, { ...ease, duration: 3400 })), -1, true));
  }, [sway, reduced, x, y]);

  const settle = () => {
    'worklet';
    x.set(withSpring(0));
    y.set(withSpring(0));
  };
  const pan = Gesture.Pan()
    // Horizontal drags turn the object; vertical ones still scroll the page.
    .activeOffsetX([-8, 8])
    .failOffsetY([-14, 14])
    .onChange((e) => {
      y.set(clamp(e.translationX / 6));
      x.set(clamp(-e.translationY / 8));
    })
    .onFinalize(settle);
  const hover = Gesture.Hover()
    .onChange((e) => {
      y.set(withTiming(clamp((e.x / width.get() - 0.5) * 2 * MAX), { duration: 120 }));
      x.set(withTiming(clamp((0.5 - e.y / height.get()) * 2 * MAX * 0.7), { duration: 120 }));
    })
    .onEnd(settle);

  const turn = useAnimatedStyle(() => ({
    transform: [{ perspective: 900 }, { rotateX: `${x.get()}deg` }, { rotateY: `${y.get()}deg` }],
  }));

  return (
    <TiltContext value={values}>
      <GestureDetector gesture={Gesture.Simultaneous(pan, hover)}>
        <Animated.View
          onLayout={(e: LayoutChangeEvent) => {
            width.set(e.nativeEvent.layout.width);
            height.set(e.nativeEvent.layout.height);
          }}
          style={[style, reduced ? null : turn]}>
          {children}
        </Animated.View>
      </GestureDetector>
    </TiltContext>
  );
}

/** Something floating `depth` points in front of (or, if negative, behind) the tilting surface. */
export function TiltLayer({ depth, style, children }: PropsWithChildren<{ depth: number; style?: StyleProp<ViewStyle> }>) {
  const tilt = use(TiltContext);
  const shift = useAnimatedStyle(() => {
    if (!tilt) return {};
    const rad = Math.PI / 180;
    return {
      transform: [
        { translateX: Math.sin(tilt.y.get() * rad) * depth },
        { translateY: -Math.sin(tilt.x.get() * rad) * depth },
      ],
    };
  });
  return <Animated.View style={[style, shift]}>{children}</Animated.View>;
}
