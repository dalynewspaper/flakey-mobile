import Svg, { Circle, Line, Path, Rect } from 'react-native-svg';

/**
 * Flakey's tab icons: 24px line drawings, 1.6px stroke, rounded ends.
 * Drawn here rather than taken from an icon font so they share one hand.
 */

type IconProps = { color: string; size?: number; strokeWidth?: number };

const common = (color: string, strokeWidth: number) => ({
  stroke: color,
  strokeWidth,
  strokeLinecap: 'round' as const,
  strokeLinejoin: 'round' as const,
  fill: 'none',
});

/** Today: a small sun, rays drawn short and even. */
export function TodayIcon({ color, size = 24, strokeWidth = 1.6 }: IconProps) {
  const s = common(color, strokeWidth);
  const rays = [0, 45, 90, 135, 180, 225, 270, 315].map((deg) => {
    const r = (deg * Math.PI) / 180;
    return { x1: 12 + Math.cos(r) * 7.2, y1: 12 + Math.sin(r) * 7.2, x2: 12 + Math.cos(r) * 9.6, y2: 12 + Math.sin(r) * 9.6, key: deg };
  });
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      <Circle cx={12} cy={12} r={4} {...s} />
      {rays.map(({ key, ...l }) => (
        <Line key={key} {...l} {...s} />
      ))}
    </Svg>
  );
}

/** People: two overlapping figures. */
export function PeopleIcon({ color, size = 24, strokeWidth = 1.6 }: IconProps) {
  const s = common(color, strokeWidth);
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      <Circle cx={9} cy={8.5} r={3.2} {...s} />
      <Path d="M3.5 19.5c0-3.3 2.5-5.6 5.5-5.6s5.5 2.3 5.5 5.6" {...s} />
      <Path d="M15.2 5.6a3.2 3.2 0 0 1 0 5.8" {...s} />
      <Path d="M17.4 14.2c1.9.7 3.1 2.6 3.1 5.3" {...s} />
    </Svg>
  );
}

/** Dates: a calendar page with one day marked. */
export function DatesIcon({ color, size = 24, strokeWidth = 1.6 }: IconProps) {
  const s = common(color, strokeWidth);
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      <Rect x={3.5} y={5} width={17} height={15.5} rx={3.5} {...s} />
      <Line x1={3.5} y1={10} x2={20.5} y2={10} {...s} />
      <Line x1={8} y1={3} x2={8} y2={6.5} {...s} />
      <Line x1={16} y1={3} x2={16} y2={6.5} {...s} />
      <Circle cx={15.5} cy={15.2} r={1.4} fill={color} />
    </Svg>
  );
}

/** Settings: two sliders. */
export function SettingsIcon({ color, size = 24, strokeWidth = 1.6 }: IconProps) {
  const s = common(color, strokeWidth);
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      {/* Track lines stop short of each knob so nothing shows through. */}
      <Line x1={4} y1={8} x2={6.4} y2={8} {...s} />
      <Line x1={11.6} y1={8} x2={20} y2={8} {...s} />
      <Circle cx={9} cy={8} r={2.4} {...s} />
      <Line x1={4} y1={16} x2={12.4} y2={16} {...s} />
      <Line x1={17.6} y1={16} x2={20} y2={16} {...s} />
      <Circle cx={15} cy={16} r={2.4} {...s} />
    </Svg>
  );
}

/** Plus, for the add buttons beside titles. */
export function PlusIcon({ color, size = 20, strokeWidth = 1.8 }: IconProps) {
  const s = common(color, strokeWidth);
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      <Line x1={12} y1={5} x2={12} y2={19} {...s} />
      <Line x1={5} y1={12} x2={19} y2={12} {...s} />
    </Svg>
  );
}

/** Check mark, for selection circles. */
export function CheckIcon({ color, size = 14, strokeWidth = 2.4 }: IconProps) {
  const s = common(color, strokeWidth);
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      <Path d="M5 12.5l4.5 4.5L19 7.5" {...s} />
    </Svg>
  );
}

/** Speech bubble, for "Message". */
export function ChatIcon({ color, size = 18, strokeWidth = 1.7 }: IconProps) {
  const s = common(color, strokeWidth);
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      <Path d="M20 11.5c0 4.1-3.6 7.5-8 7.5-1.2 0-2.3-.2-3.3-.6L4 19.5l1.2-3.6C4.4 14.7 4 13.2 4 11.5 4 7.4 7.6 4 12 4s8 3.4 8 7.5Z" {...s} />
    </Svg>
  );
}
