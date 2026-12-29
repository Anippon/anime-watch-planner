import Svg, { Circle, Ellipse, Path, Rect } from "react-native-svg";

/** Compact Straw Hat Jolly Roger mark, drawn as transparent vector artwork. */
export function OnePieceMark({ size = 34 }: { size?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 64 64">
      <Path d="M8 48 L27 35 M37 35 L56 48 M8 48 L18 50 L27 35 M56 48 L46 50 L37 35" fill="none" stroke="#F4E8C8" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" />
      <Circle cx="32" cy="38" r="17" fill="#F4E8C8" stroke="#171522" strokeWidth="2.5" />
      <Circle cx="25" cy="38" r="3.2" fill="#171522" />
      <Circle cx="39" cy="38" r="3.2" fill="#171522" />
      <Path d="M27 47 Q32 42 37 47" fill="none" stroke="#171522" strokeWidth="2.5" strokeLinecap="round" />
      <Path d="M9 22 Q32 4 55 22 L52 29 Q32 19 12 29 Z" fill="#F5C542" stroke="#171522" strokeWidth="2.5" strokeLinejoin="round" />
      <Path d="M11 25 Q32 18 53 25" fill="none" stroke="#8E5D16" strokeWidth="3" />
      <Rect x="25" y="25" width="14" height="4" rx="1.5" fill="#D84B3F" />
    </Svg>
  );
}
