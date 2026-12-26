import Svg, { Circle, Line, Path, Polyline, Rect } from 'react-native-svg';

import { colors } from '@/theme';

/** Line icons drawn on a 24 x 24 grid. */
export type IconName =
  | 'home' | 'card' | 'calendar' | 'trend' | 'plus' | 'back' | 'next' | 'close' | 'pencil' | 'trash'
  | 'check' | 'heart' | 'bus' | 'music' | 'phone' | 'food' | 'cloud' | 'arrowUp' | 'file'
  | 'bag' | 'cart' | 'smile' | 'dots' | 'search';

const shapes: Record<IconName, React.ReactNode> = {
  home: <Path d="M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z" />,
  card: (
    <>
      <Rect x="2" y="5" width="20" height="14" rx="3" />
      <Line x1="2" y1="10" x2="22" y2="10" />
    </>
  ),
  calendar: (
    <>
      <Rect x="3" y="4" width="18" height="17" rx="3" />
      <Line x1="8" y1="2" x2="8" y2="6" />
      <Line x1="16" y1="2" x2="16" y2="6" />
      <Line x1="3" y1="10" x2="21" y2="10" />
    </>
  ),
  trend: (
    <>
      <Polyline points="3 17 9 11 13 15 21 7" />
      <Polyline points="15 7 21 7 21 13" />
    </>
  ),
  plus: (
    <>
      <Line x1="12" y1="5" x2="12" y2="19" />
      <Line x1="5" y1="12" x2="19" y2="12" />
    </>
  ),
  back: <Polyline points="15 18 9 12 15 6" />,
  search: (
    <>
      <Circle cx="11" cy="11" r="6.5" />
      <Line x1="16" y1="16" x2="20.5" y2="20.5" />
    </>
  ),
  next: <Polyline points="9 18 15 12 9 6" />,
  close: (
    <>
      <Line x1="6" y1="6" x2="18" y2="18" />
      <Line x1="18" y1="6" x2="6" y2="18" />
    </>
  ),
  pencil: (
    <>
      <Path d="M12 20h9" />
      <Path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z" />
    </>
  ),
  trash: (
    <>
      <Polyline points="3 6 5 6 21 6" />
      <Path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6" />
      <Path d="M10 11v6" />
      <Path d="M14 11v6" />
      <Path d="M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2" />
    </>
  ),
  check: <Polyline points="20 6 9 17 4 12" />,
  heart: <Path d="M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.7l-1-1.1a5.5 5.5 0 0 0-7.8 7.8L12 21l8.8-8.6a5.5 5.5 0 0 0 0-7.8z" />,
  bus: (
    <>
      <Rect x="4" y="3" width="16" height="15" rx="3" />
      <Line x1="4" y1="11" x2="20" y2="11" />
      <Line x1="7" y1="21" x2="7" y2="18" />
      <Line x1="17" y1="21" x2="17" y2="18" />
    </>
  ),
  music: (
    <>
      <Path d="M9 18V5l12-2v13" />
      <Circle cx="6" cy="18" r="3" />
      <Circle cx="18" cy="16" r="3" />
    </>
  ),
  phone: (
    <>
      <Rect x="6" y="2" width="12" height="20" rx="3" />
      <Line x1="11" y1="18" x2="13" y2="18" />
    </>
  ),
  food: (
    <>
      <Path d="M7 2v20" />
      <Path d="M4 2v6a3 3 0 0 0 6 0V2" />
      <Path d="M17 2c-2 2-3 5-3 8h3v12" />
    </>
  ),
  cloud: <Path d="M18 10a6 6 0 0 0-11.7-1.5A4.5 4.5 0 0 0 6.5 18H18a4 4 0 0 0 0-8z" />,
  arrowUp: (
    <>
      <Line x1="12" y1="19" x2="12" y2="5" />
      <Polyline points="5 12 12 5 19 12" />
    </>
  ),
  file: (
    <>
      <Path d="M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9z" />
      <Polyline points="14 3 14 9 20 9" />
      <Line x1="12" y1="18" x2="12" y2="12" />
      <Polyline points="9 15 12 18 15 15" />
    </>
  ),
  bag: (
    <>
      <Path d="M5 8h14l-1 13H6z" />
      <Path d="M9 8V6a3 3 0 0 1 6 0v2" />
    </>
  ),
  cart: (
    <>
      <Circle cx="9" cy="20" r="1.5" />
      <Circle cx="18" cy="20" r="1.5" />
      <Path d="M2 3h3l2.5 12h11.5l2-8H6.5" />
    </>
  ),
  smile: (
    <>
      <Circle cx="12" cy="12" r="9" />
      <Path d="M8.5 14.5a4.5 4.5 0 0 0 7 0" />
      <Line x1="9" y1="9.5" x2="9" y2="10" />
      <Line x1="15" y1="9.5" x2="15" y2="10" />
    </>
  ),
  dots: (
    <>
      <Circle cx="6" cy="12" r="1.3" />
      <Circle cx="12" cy="12" r="1.3" />
      <Circle cx="18" cy="12" r="1.3" />
    </>
  ),
};

export function Icon({ name, size = 22, color = colors.text, width = 2 }: {
  name: IconName;
  size?: number;
  color?: string;
  width?: number;
}) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={width}
      strokeLinecap="round" strokeLinejoin="round">
      {shapes[name]}
    </Svg>
  );
}

/** The four-pointed star of the palette image. */
export const SPARKLE_PATH = 'M12 1C12.9 8.2 15.8 11.1 23 12C15.8 12.9 12.9 15.8 12 23C11.1 15.8 8.2 12.9 1 12C8.2 11.1 11.1 8.2 12 1Z';

export function Sparkle({ size = 18, color = colors.accent }: { size?: number; color?: string }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      <Path d={SPARKLE_PATH} fill={color} />
    </Svg>
  );
}
