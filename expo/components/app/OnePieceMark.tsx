import Svg, { Circle, Path, Rect } from "react-native-svg";

/** Jolly Roger: skull with Luffy's straw hat and visible crossed bones. */
export function OnePieceMark({ size = 40 }: { size?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 64 64">
      <Path d="M8 53 56 17M8 17 56 53" fill="none" stroke="#F4E8C8" strokeWidth="4.5" strokeLinecap="round" />
      <Circle cx="8" cy="53" r="3.5" fill="#F4E8C8" />
      <Circle cx="56" cy="17" r="3.5" fill="#F4E8C8" />
      <Circle cx="8" cy="17" r="3.5" fill="#F4E8C8" />
      <Circle cx="56" cy="53" r="3.5" fill="#F4E8C8" />
      <Circle cx="32" cy="39" r="15" fill="#F4E8C8" stroke="#171522" strokeWidth="2.5" />
      <Circle cx="26.5" cy="39" r="3" fill="#171522" />
      <Circle cx="37.5" cy="39" r="3" fill="#171522" />
      <Path d="M31 45 33 45 32 48Z" fill="#171522" />
      <Path d="M26 52 Q32 48 38 52" fill="none" stroke="#171522" strokeWidth="2.5" strokeLinecap="round" />
      <Path d="M9 23 Q32 3 55 23 L52 30 Q32 20 12 30Z" fill="#F5C542" stroke="#171522" strokeWidth="2.5" strokeLinejoin="round" />
      <Path d="M12 25 Q32 18 52 25" fill="none" stroke="#8E5D16" strokeWidth="3" />
      <Rect x="25" y="24" width="14" height="4" rx="1.5" fill="#D84B3F" />
    </Svg>
  );
}
