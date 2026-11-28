import { View } from 'react-native';
import Svg, { Circle, Path, Rect } from 'react-native-svg';

import { color } from './tokens';

const CREAM = '#FFF8EC';

/**
 * Sannidhi's mark: a speech bubble with a smile. Someone kind who talks with you.
 * Decorative: the brand name next to it carries the meaning.
 */
export function Logo({ size = 40, onPrimary }: { size?: number; onPrimary?: boolean }) {
  return (
    <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <Svg width={size} height={size} viewBox="0 0 64 64">
        <Rect width={64} height={64} rx={18} fill={onPrimary ? '#3D7262' : color.primary} />
        <Path d="M19 43 L15 52 L27 46.5 Z" fill={CREAM} />
        <Circle cx={32} cy={31} r={18} fill={CREAM} />
        <Path
          d="M24 31 q8 9 16 0"
          stroke={color.primary}
          strokeWidth={4}
          strokeLinecap="round"
          fill="none"
        />
      </Svg>
    </View>
  );
}
