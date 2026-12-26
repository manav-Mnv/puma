import { transformSync } from '@babel/core';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const SRC = join(process.cwd(), 'src');
const files = (readdirSync(SRC, { recursive: true }) as string[]).filter(
  (f) =>
    /\.tsx?$/.test(f) &&
    !/__tests__|\.web\./.test(f) &&
    /useFrameCallback|useAnimatedStyle|Gesture\./.test(readFileSync(join(SRC, f), 'utf8'))
);

/** Built the way the Android app is, React Compiler included. */
function build(code: string, filename: string) {
  return transformSync(code, {
    filename,
    babelrc: false,
    configFile: false,
    presets: ['babel-preset-expo'],
    caller: {
      name: 'metro',
      bundler: 'metro',
      platform: 'android',
      isDev: false,
      supportsReactCompiler: true,
      projectRoot: process.cwd(),
    } as never,
  })!.code!;
}

/** Functions React Compiler moved to the top of the file, that a worklet still calls. */
function lostInWorklets(built: string) {
  const moved = [...built.matchAll(/function (_temp\d*)\(/g)].map((m) => m[1]);
  // What a worklet uses from outside is listed in its __closure.
  const closures = [...built.matchAll(/__closure\s*=\s*\{([^}]*)\}/g)].map((m) => m[1]).join(',');
  return moved.filter((name) => new RegExp(`\\b${name}\\b`).test(closures));
}

// A phone closes the app when a worklet calls a function that is not one. The website does not.
test('finds the mistake that closed the Android app', () => {
  const bad = `
    import { useFrameCallback, useSharedValue } from 'react-native-reanimated';
    export function Bad() {
      const list = useSharedValue([{ x: 1 }]);
      useFrameCallback(() => { list.set(list.get().map((b) => ({ ...b }))); });
      return null;
    }`;
  expect(lostInWorklets(build(bad, join(SRC, 'components/pile.tsx')))).not.toEqual([]);
});

test('covers the files that move things', () => {
  expect(files.length).toBeGreaterThan(1);
});

test.each(files)('%s calls only worklets on the UI thread', (file) => {
  expect(lostInWorklets(build(readFileSync(join(SRC, file), 'utf8'), join(SRC, file)))).toEqual([]);
});
