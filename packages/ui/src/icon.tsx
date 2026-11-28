import Ionicons from '@expo/vector-icons/Ionicons';
import type { ComponentProps } from 'react';

import { color as palette } from './tokens';

/** One icon set (Ionicons) everywhere, so icons look the same on web, Android and iOS. */
export type IconName = ComponentProps<typeof Ionicons>['name'];

export function Icon({
  name,
  size = 20,
  color = palette.text,
  label,
}: {
  name: IconName;
  size?: number;
  color?: string;
  /** Give a label only when the icon carries meaning on its own; otherwise it is decorative. */
  label?: string;
}) {
  return (
    <Ionicons
      name={name}
      size={size}
      color={color}
      accessibilityLabel={label}
      accessibilityElementsHidden={!label}
      importantForAccessibility={label ? 'yes' : 'no-hide-descendants'}
    />
  );
}
