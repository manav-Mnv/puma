import { useState } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, {
  useAnimatedStyle,
  useFrameCallback,
  useReducedMotion,
  useSharedValue,
  type SharedValue,
} from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

import { Badge } from './badge';

import { WORDMARK, type Badge as BadgeLook } from '@/lib/design/badge';
import { drop, hit, step, type Body, type Grab, type World } from '@/lib/design/pile';

export type PileItem = { badge: BadgeLook; size: number };

type PileProps = {
  items: PileItem[];
  /** Already lying there when the screen opens. Badges added later still fall in. */
  settled?: boolean;
  /** Drop everything again after this many seconds. */
  loop?: number;
  upright?: boolean;
  onPick?: (index: number) => void;
  /** True inside a page that scrolls: a swipe up or down then moves the page, not a badge. */
  inScroll?: boolean;
  style?: StyleProp<ViewStyle>;
};

const NO_GRAB: Grab = { index: -1, x: 0, y: 0 };

function PileBadge({ bodies, index, item }: { bodies: SharedValue<Body[]>; index: number; item: PileItem }) {
  const { badge, size } = item;
  const place = useAnimatedStyle(() => {
    const b = bodies.get()[index];
    // Off screen until the pile knows how big it is.
    if (!b) return { transform: [{ translateX: 0 }, { translateY: -9999 }, { rotate: '0rad' }] };
    return { transform: [{ translateX: b.x - size / 2 }, { translateY: b.y - size / 2 }, { rotate: `${b.a}rad` }] };
  });
  return (
    <Animated.View style={[styles.badge, { width: size, height: size }, place]}>
      <Badge badge={badge} size={size} />
    </Animated.View>
  );
}

/** Badges that fall, stack, and can be thrown. Tap an empty spot and they all jump. */
export function Pile({ items, settled, loop, upright = false, onPick, inScroll, style }: PileProps) {
  const [size, setSize] = useState<{ width: number; height: number } | null>(null);
  return (
    <View
      style={[styles.area, style]}
      aria-hidden
      onLayout={({ nativeEvent: { layout } }) => {
        if (layout.width && layout.height && (layout.width !== size?.width || layout.height !== size?.height))
          setSize({ width: layout.width, height: layout.height });
      }}>
      {size ? (
        // A new size is a new world: start it again.
        <PileWorld
          key={`${size.width}x${size.height}`}
          {...size}
          {...{ items, settled, loop, upright, onPick, inScroll }}
        />
      ) : null}
    </View>
  );
}

function start(items: PileItem[], width: number, height: number, upright: boolean, settle: boolean) {
  const bodies = items.map((item, i) => drop(i, item.size / 2, width, upright));
  const world: World = { width, height, clock: 0, upright };
  if (settle) for (let i = 0; i < 60 * 9 && step(bodies, world, NO_GRAB) > 0.4; i++);
  return { bodies, world };
}

function PileWorld({
  items,
  width,
  height,
  settled,
  loop,
  upright,
  onPick,
  inScroll,
}: Omit<PileProps, 'style'> & { width: number; height: number; upright: boolean }) {
  const reduced = useReducedMotion();
  const [first] = useState(() => start(items, width, height, upright, !!settled || reduced));
  const bodies = useSharedValue<Body[]>(first.bodies);
  const world = useSharedValue<World>(first.world);
  const grab = useSharedValue<Grab>(NO_GRAB);
  const behind = useSharedValue(0);
  /** Frames since anything moved. A pile at rest costs nothing. */
  const calm = useSharedValue(0);
  const sizes = items.map((i) => i.size);

  useFrameCallback(({ timeSincePreviousFrame }) => {
    const w = world.get();
    const restart = !!loop && !reduced && w.clock > loop;
    const late = sizes.length > bodies.get().length;
    if (restart || late) {
      const from = restart ? 0 : bodies.get().length;
      const fresh = sizes.slice(from).map((s, i) => {
        const b = drop(from + i, s / 2, width, upright);
        return restart ? b : { ...b, at: w.clock + 0.4 + i * 0.12 };
      });
      bodies.set(restart ? fresh : [...bodies.get().map((b) => ({ ...b })), ...fresh]);
      if (restart) world.set({ ...w, clock: 0 });
      calm.set(0);
    }
    if (calm.get() > 40 && grab.get().index < 0) {
      if (loop) world.set({ ...w, clock: w.clock + (timeSincePreviousFrame ?? 16) / 1000 });
      return;
    }
    // Same speed on 60 and 120 Hz screens, and no leap after the tab was asleep.
    behind.set(Math.min(behind.get() + (timeSincePreviousFrame ?? 16) / 1000, 0.05));
    if (behind.get() < 1 / 60) return;
    const next = bodies.get().map((b) => ({ ...b }));
    const nextWorld = { ...world.get() };
    let fastest = 0;
    while (behind.get() >= 1 / 60) {
      fastest = step(next, nextWorld, grab.get());
      behind.set(behind.get() - 1 / 60);
    }
    calm.set(fastest < 0.9 ? calm.get() + 1 : 0);
    world.set(nextWorld);
    bodies.set(next);
  });

  const pan = Gesture.Pan()
    .minDistance(4)
    .onTouchesDown((e, manager) => {
      const touch = e.changedTouches[0];
      if (hit(bodies.get(), touch.x, touch.y) < 0) manager.fail();
    })
    .onBegin((e) => {
      grab.set({ index: hit(bodies.get(), e.x, e.y), x: e.x, y: e.y });
      calm.set(0);
    })
    .onUpdate((e) => grab.set({ index: grab.get().index, x: e.x, y: e.y }))
    .onFinalize(() => grab.set(NO_GRAB));
  const tap = Gesture.Tap().onEnd((e) => {
    const index = hit(bodies.get(), e.x, e.y);
    if (index >= 0 && onPick) scheduleOnRN(onPick, index);
    if (reduced) return;
    bodies.set(
      bodies.get().map((b, i) =>
        index < 0 || index === i ? { ...b, vy: b.vy - 7 - Math.random() * 8, vx: b.vx + (Math.random() - 0.5) * 11 } : { ...b }
      )
    );
    calm.set(0);
  });

  return (
    <GestureDetector gesture={Gesture.Simultaneous(pan, tap)} touchAction={inScroll ? 'pan-y' : 'none'}>
      <View style={StyleSheet.absoluteFill} collapsable={false}>
        {items.map((item, i) => (
          <PileBadge key={i} bodies={bodies} index={i} item={item} />
        ))}
      </View>
    </GestureDetector>
  );
}

const WORD_WIDTH = 300;

/** EDGE's loading screen: the four letters of the name fall in and stack, then do it again. */
export function EdgeLoader({ width = WORD_WIDTH }: { width?: number }) {
  const [items] = useState(() => WORDMARK.map((badge) => ({ badge, size: width * 0.485 })));
  return <Pile items={items} upright loop={5.5} style={{ width, height: width * 1.3 }} />;
}

const styles = StyleSheet.create({
  area: { overflow: 'hidden' },
  badge: { position: 'absolute', left: 0, top: 0 },
});
