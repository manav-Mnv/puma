import { drop, hit, step, type Body, type Grab, type World } from '@/lib/design/pile';

const NONE: Grab = { index: -1, x: 0, y: 0 };
const make = (count: number, width: number, r = 40) => Array.from({ length: count }, (_, i) => drop(i, r, width, false));
const run = (bodies: Body[], world: World, seconds: number, grab = NONE) => {
  let speed = 0;
  for (let i = 0; i < seconds * 60; i++) speed = step(bodies, world, grab);
  return speed;
};

it('lands inside the box, stacks without sinking, and comes to rest', () => {
  const world = { width: 360, height: 460, clock: 0, upright: false };
  const bodies = make(14, world.width);
  expect(run(bodies, world, 12)).toBeLessThan(0.9);
  for (const b of bodies) {
    expect(b.x).toBeGreaterThan(b.r - 6);
    expect(b.x).toBeLessThan(world.width - b.r + 6);
    expect(b.y).toBeLessThan(world.height - b.r + 6);
  }
  for (let i = 0; i < bodies.length; i++)
    for (let j = i + 1; j < bodies.length; j++)
      expect(Math.hypot(bodies[i].x - bodies[j].x, bodies[i].y - bodies[j].y)).toBeGreaterThan(80 * 0.88);
});

it('waits its turn, then falls', () => {
  const world = { width: 300, height: 400, clock: 0, upright: false };
  const [, late] = [drop(0, 30, 300, false), { ...drop(1, 30, 300, false), at: 1 }];
  const start = late.y;
  run([late], world, 0.9);
  expect(late.y).toBe(start);
  run([late], world, 0.5);
  expect(late.y).toBeGreaterThan(start);
});

it('follows a finger, and finds the badge under it', () => {
  const world = { width: 300, height: 400, clock: 0, upright: false };
  const bodies = make(1, 300);
  run(bodies, world, 4);
  expect(hit(bodies, bodies[0].x + 10, bodies[0].y)).toBe(0);
  expect(hit(bodies, bodies[0].x, 20)).toBe(-1);
  run(bodies, world, 2, { index: 0, x: 150, y: 100 });
  expect(bodies[0].x).toBeCloseTo(150, 0);
  expect(bodies[0].y).toBeCloseTo(100, 0);
});

it('stands the letters of the name upright', () => {
  const world = { width: 300, height: 390, clock: 0, upright: true };
  const bodies = [0, 1, 2, 3].map((i) => drop(i, 73, 300, true));
  run(bodies, world, 5);
  for (const b of bodies) expect(Math.abs(b.a)).toBeLessThan(0.25);
  // G and E below, E and D above: it reads "ED" over "GE".
  expect(bodies[2].y).toBeLessThan(bodies[0].y - 60);
  expect(bodies[3].y).toBeLessThan(bodies[1].y - 60);
});
