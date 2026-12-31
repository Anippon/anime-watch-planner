import Svg, { Path, Text as SvgText } from "react-native-svg";

/** Square, compact Prime Video mark for the same tile size as other services. */
export function PrimeVideoMark({ width = 28, height = 28 }: { width?: number; height?: number }) {
  return (
    <Svg width={width} height={height} viewBox="0 0 100 100">
      <SvgText x="50" y="40" textAnchor="middle" fill="#FFFFFF" fontSize="25" fontWeight="700" letterSpacing="-1.4">prime</SvgText>
      <SvgText x="50" y="60" textAnchor="middle" fill="#BFEAFF" fontSize="16" fontWeight="700" letterSpacing="0.2">video</SvgText>
      <Path d="M25 70 C44 83 70 82 84 68" fill="none" stroke="#00A8E1" strokeWidth="5" strokeLinecap="round" />
      <Path d="M75 67 L86 67 L82 77" fill="none" stroke="#00A8E1" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round" />
    </Svg>
  );
}
