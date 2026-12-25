import { badgeFor, badgeSvg, GLYPHS, OUTLINES, panelFor, WORDMARK } from '@/lib/design/badge';

describe('badgeFor', () => {
  // Certificates already printed show these. If this test fails, the paper no longer
  // matches the verify page: add a new rule for new events instead of changing old ones.
  it('never changes for a title that is already out there', () => {
    expect(['Swift Workshop', 'Robotics Day', 'Cyber Security Talk', 'Annual Day'].map((t) => badgeFor(t))).toMatchSnapshot();
  });

  it('ignores case and spacing, so a retyped title keeps its badge', () => {
    expect(badgeFor('  swift   WORKSHOP ')).toEqual(badgeFor('Swift Workshop'));
  });

  it('draws what the event is about', () => {
    expect(badgeFor('Robotics Day').glyph).toBe('robot');
    expect(badgeFor('24 hour hackathon').glyph).toBe('code');
    expect(badgeFor('AI for beginners').glyph).toBe('chip');
    expect(badgeFor('Paid internships fair').glyph).not.toBe('chip'); // "ai" inside a word
  });

  it('gives different events different looks', () => {
    const looks = Array.from({ length: 200 }, (_, i) => badgeFor(`Event ${i}`)).map((b) => `${b.shape} ${b.fill}`);
    expect(new Set(looks).size).toBe(36);
  });

  it('never puts a badge on a panel of its own colour', () => {
    for (let i = 0; i < 200; i++) expect(panelFor(`Event ${i}`)).not.toBe(badgeFor(`Event ${i}`).fill);
  });
});

it('writes only numbers into the drawings', () => {
  for (const { line = '', solid = '' } of Object.values(GLYPHS) as { line?: string; solid?: string }[])
    expect(line + solid).toMatch(/^[-MLHVAaz0-9. ]+$/);
  for (const path of Object.values(OUTLINES)) expect(path).not.toMatch(/NaN|undefined/);
  expect(badgeSvg(WORDMARK[1])).toContain('>E</text>');
});
