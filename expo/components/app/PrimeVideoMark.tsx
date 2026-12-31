import Svg, { Path, Text as SvgText } from "react-native-svg";

/** Compact Prime Video wordmark for the dark brand tile. */
export function PrimeVideoMark({ width = 54, height = 30 }: { width?: number; height?: number }) {
  return (
    <Svg width={width} height={height} viewBox="0 0 150 72">
      <SvgText x="8" y="31" fill="#FFFFFF" fontSize="30" fontWeight="700" letterSpacing="-1.1">prime</SvgText>
      <SvgText x="10" y="53" fill="#FFFFFF" fontSize="19" fontWeight="600">video</SvgText>
      <Path d="M12 57 C43 73 101 71 137 51" fill="none" stroke="#00A8E1" strokeWidth="4.5" strokeLinecap="round" />
      <Path d="M125 49 L139 50 L132 63" fill="none" stroke="#00A8E1" strokeWidth="4.5" strokeLinecap="round" strokeLinejoin="round" />
    </Svg>
  );
}
