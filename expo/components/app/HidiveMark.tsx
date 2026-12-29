import Svg, { Text as SvgText } from "react-native-svg";

/** Horizontal HIDIVE wordmark treatment using the brand's black/cyan identity. */
export function HidiveMark({ width = 66, height = 26 }: { width?: number; height?: number }) {
  return (
    <Svg width={width} height={height} viewBox="0 0 180 54">
      <SvgText x="8" y="40" fill="#FFFFFF" fontSize="35" fontWeight="900" letterSpacing="-1.5">HI</SvgText>
      <SvgText x="54" y="40" fill="#61E5FC" fontSize="35" fontWeight="900" letterSpacing="-1.5">DIVE</SvgText>
    </Svg>
  );
}
