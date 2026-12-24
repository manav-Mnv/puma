import { createHash } from 'node:crypto';

import { MARK, paletteFor, weave, weaveSvg } from '@/lib/design/weave';

describe('weave', () => {
  it('gives the same event the same cloth every time', () => {
    expect(weave('event-1', 32, 16)).toEqual(weave('event-1', 32, 16));
  });

  // Printed certificates carry this pattern. If this fails, old certificates stop matching.
  it('never changes the cloth of an existing ID', () => {
    const hash = createHash('sha256').update(weaveSvg('EDGE-907A4653A0', 64, 8)).digest('hex').slice(0, 16);
    expect(hash).toMatchInlineSnapshot(`"c1a662f269eb7e42"`);
  });

  it('gives different events different cloths', () => {
    const cloths = Array.from({ length: 200 }, (_, i) => JSON.stringify(weave(`event-${i}`, 16, 16)));
    expect(new Set(cloths).size).toBe(200);
  });

  it('never weaves a blank cover and only uses its palette', () => {
    for (let i = 0; i < 200; i++) {
      const cloth = weave(`event-${i}`, 16, 16);
      expect(cloth.threads.length).toBeGreaterThan(0);
      for (const t of cloth.threads) expect(paletteFor(`event-${i}`)).toContain(t.color);
    }
  });

  it('stays small enough to draw a full feed quickly', () => {
    expect(weaveSvg('event-1', 48, 16).length).toBeLessThan(30_000);
  });
});

it('the EDGE mark is a 9 by 9 grid', () => {
  expect(MARK).toHaveLength(9);
  expect(MARK.every((row) => /^[012]{9}$/.test(row))).toBe(true);
});
