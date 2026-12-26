// Gravity for the badge pile. Plain numbers in, plain numbers out, so it runs on the
// UI thread of a phone, in a browser and in a test.

export type Body = {
  x: number;
  y: number;
  /** Radius. */
  r: number;
  vx: number;
  vy: number;
  /** Angle and spin, in radians. */
  a: number;
  va: number;
  /** Seconds before it starts to fall. */
  at: number;
};
export type World = { width: number; height: number; clock: number; /** Letters turn themselves upright. */ upright: boolean };
/** The badge under a finger, and where the finger is. `index` -1 means none. */
export type Grab = { index: number; x: number; y: number };

export function drop(index: number, r: number, width: number, upright: boolean): Body {
  'worklet';
  const side = index % 2;
  return {
    r,
    x: upright ? width * (side ? 0.745 : 0.255) : r + ((index * 97 + 31) % Math.max(1, width - 2 * r)),
    y: -r - 6,
    vx: upright ? 0 : ((index * 37) % 7) - 3,
    vy: 0,
    a: upright ? (side ? 1.6 : -1.6) : (index * 0.9) % 6.28,
    va: 0,
    at: index * (upright ? 0.34 : 0.1),
  };
}

const clamp = (v: number, by: number) => {
  'worklet';
  return Math.max(-by, Math.min(by, v));
};

/**
 * A copy that may be changed. It has a name on purpose: React Compiler moves a nameless
 * `(b) => ({ ...b })` out of its worklet, and Android then closes the app.
 */
export function copy(body: Body): Body {
  'worklet';
  return { ...body };
}

/** Moves everything on by 1/60 second. Changes `bodies` and `world` in place; returns the fastest speed. */
export function step(bodies: Body[], world: World, grab: Grab): number {
  'worklet';
  world.clock += 1 / 60;
  const { width, height, clock, upright } = world;
  let fastest = 0;
  const before = bodies.map((b) => ({ x: b.x, y: b.y }));

  for (let i = 0; i < bodies.length; i++) {
    const b = bodies[i];
    if (clock < b.at) {
      fastest = 99;
      continue;
    }
    if (i === grab.index) {
      b.vx = clamp((grab.x - b.x) * 0.3, 26);
      b.vy = clamp((grab.y - b.y) * 0.3, 26);
    } else {
      b.vy += 0.45;
    }
    b.x += b.vx;
    b.y += b.vy;
    b.a += b.va;
    b.vx *= 0.994;
    b.va *= 0.98;
    if (upright) b.va += -Math.sin(b.a) * 0.03 - b.va * 0.08;

    const floor = height - b.r;
    if (b.y > floor) {
      b.y = floor;
      // A tiny bounce is noise: without this the pile never comes to rest.
      if (b.vy > 0) b.vy = b.vy < 1 ? 0 : b.vy * -0.42;
      b.va += (b.vx / b.r - b.va) * 0.3;
      b.vx *= 0.98;
    }
    if (b.x < b.r) {
      b.x = b.r;
      b.vx = Math.abs(b.vx) * 0.6;
    }
    if (b.x > width - b.r) {
      b.x = width - b.r;
      b.vx = -Math.abs(b.vx) * 0.6;
    }
  }

  for (let pass = 0; pass < 4; pass++) {
    for (let i = 0; i < bodies.length; i++) {
      for (let j = i + 1; j < bodies.length; j++) {
        const a = bodies[i];
        const b = bodies[j];
        if (clock < a.at || clock < b.at) continue;
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const reach = a.r + b.r;
        const distance = Math.sqrt(dx * dx + dy * dy) || 1;
        const overlap = reach - distance;
        if (overlap <= 0) continue;
        const nx = dx / distance;
        const ny = dy / distance;
        // Bigger badges are heavier, so they move less.
        const mass = a.r * a.r + b.r * b.r;
        const shareA = (b.r * b.r) / mass;
        const shareB = 1 - shareA;
        a.x -= nx * overlap * shareA;
        a.y -= ny * overlap * shareA;
        b.x += nx * overlap * shareB;
        b.y += ny * overlap * shareB;
        const closing = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny;
        if (closing < 0) {
          // Hard hits bounce, soft ones just touch.
          const push = -closing * (closing < -1.5 ? 1.3 : 1);
          a.vx -= nx * push * shareA;
          a.vy -= ny * push * shareA;
          b.vx += nx * push * shareB;
          b.vy += ny * push * shareB;
          const slide = (b.vx - a.vx) * -ny + (b.vy - a.vy) * nx;
          a.va += slide * 0.0016;
          b.va += slide * 0.0016;
        }
      }
    }
    // The box wins over the crowd: nobody is pushed through a wall or the floor.
    for (const b of bodies) {
      if (clock < b.at) continue;
      b.x = Math.max(b.r, Math.min(width - b.r, b.x));
      b.y = Math.min(height - b.r, b.y);
    }
  }

  for (let i = 0; i < bodies.length; i++) {
    const b = bodies[i];
    if (clock < b.at) continue;
    const moved = Math.abs(b.x - before[i].x) + Math.abs(b.y - before[i].y);
    // Held up by the others: gravity pulls, but it goes nowhere. Let it settle.
    if (moved < 0.7 && Math.abs(b.vx) + Math.abs(b.vy) < 2.5) {
      b.vx *= 0.7;
      b.vy *= 0.7;
      b.va *= 0.8;
    }
    fastest = Math.max(fastest, moved, Math.abs(b.va) * b.r);
  }
  return fastest;
}

/** The badge at a point, topmost first, or -1. */
export function hit(bodies: Body[], x: number, y: number): number {
  'worklet';
  for (let i = bodies.length - 1; i >= 0; i--) {
    const b = bodies[i];
    if ((b.x - x) * (b.x - x) + (b.y - y) * (b.y - y) < (b.r + 5) * (b.r + 5)) return i;
  }
  return -1;
}
