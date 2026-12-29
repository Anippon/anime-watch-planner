import Svg, { Rect, Text as SvgText } from "react-native-svg";

/** Horizontal HIDIVE wordmark for streaming buttons; avoids the square app-icon treatment. */
export function HidiveMark({ width = 66, height = 26 }: { width?: number; height?: number }) {
  return (
    <Svg width={width} height={height} viewBox="0 0 180 54">
      <Rect x="0" y="0" width="180" height="54" rx="9" fill="#000000" />
      <SvgText x="90" y="39" fill="#FFFFFF" fontSize="35" fontWeight="800" letterSpacing="1" textAnchor="middle">
        HIDIVE
      </SvgText>
    </Svg>
  );
}
