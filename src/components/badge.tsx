import { memo } from 'react';
import type { StyleProp, ViewStyle } from 'react-native';
import Svg, { Path, Text } from 'react-native-svg';

import { FontFamily, Paint } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { GLYPHS, OUTLINES, type Badge as BadgeLook } from '@/lib/design/badge';

type BadgeProps = {
  badge: BadgeLook;
  size: number;
  /** Not won yet: an outline waiting to be filled. */
  ghost?: boolean;
  /** Set on white surfaces, where a white badge would disappear. */
  onWhite?: boolean;
  style?: StyleProp<ViewStyle>;
};

/** Always next to the text it stands for, so screen readers skip it. */
export const Badge = memo(function Badge({ badge, size, ghost, onWhite, style }: BadgeProps) {
  const { text } = useTheme();
  const outline = ghost && !onWhite ? text : Paint.ink;
  const ink = ghost ? outline : badge.ink;
  const glyph: { line?: string; solid?: string; width?: number } = badge.glyph ? GLYPHS[badge.glyph] : {};
  const rim = ghost ? 6 : onWhite && badge.fill === Paint.white ? 4 : 0;
  const faded = ghost ? 0.35 : 1;
  return (
    <Svg width={size} height={size} viewBox="-104 -104 208 208" fill="none" style={[{ flexShrink: 0 }, style]} aria-hidden>
      <Path
        d={OUTLINES[badge.shape]}
        fill={ghost ? 'none' : badge.fill}
        stroke={rim ? outline : undefined}
        strokeWidth={rim}
      />
      {glyph.line ? (
        <Path
          d={glyph.line}
          stroke={ink}
          strokeWidth={glyph.width ?? 17}
          strokeLinecap="round"
          strokeLinejoin="round"
          opacity={faded}
        />
      ) : null}
      {glyph.solid ? <Path d={glyph.solid} fill={ink} opacity={faded} /> : null}
      {badge.letter ? (
        <Text y={45} fill={ink} fontSize={125} fontFamily={FontFamily[900]} fontWeight="900" textAnchor="middle">
          {badge.letter}
        </Text>
      ) : null}
    </Svg>
  );
});
