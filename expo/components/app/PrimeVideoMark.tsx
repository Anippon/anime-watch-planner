import Svg, { Path, Text as SvgText } from "react-native-svg";

export function PrimeVideoMark({ width = 44, height = 30 }: { width?: number; height?: number }) {
  return (
    <Svg width={width} height={height} viewBox="0 0 120 72">
      <SvgText x="5" y="31" fill="#FFFFFF" fontSize="29" fontWeight="700" letterSpacing="-1.2">prime</SvgText>
      <SvgText x="8" y="52" fill="#FFFFFF" fontSize="18" fontWeight="600" letterSpacing="0.2">video</SvgText>
      <Path d="M12 57 C38 72 79 70 105 54" fill="none" stroke="#00A8E1" strokeWidth="4" strokeLinecap="round" />
      <Path d="M94 51 L106 53 L101 64" fill="none" stroke="#00A8E1" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" />
    </Svg>
  );
}
