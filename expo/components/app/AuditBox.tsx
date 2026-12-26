import { usePathname } from "expo-router";
import { useEffect, useRef, type ComponentRef, type ReactNode } from "react";
import { View, type LayoutChangeEvent, type StyleProp, type ViewStyle } from "react-native";

import { forgetBox, reportBox } from "@/lib/layout-audit";

/** Contenedor instrumentado: informa su tamaño al autodiagnóstico visual sin cambiar el diseño. */
export function AuditBox({ name, group, tappable, className, style, children }: { name: string; group?: string; tappable?: boolean; className?: string; style?: StyleProp<ViewStyle>; children: ReactNode }) {
  const ref = useRef<ComponentRef<typeof View>>(null);
  const route = usePathname();
  const key = route + "|" + name;
  useEffect(() => () => forgetBox(key), [key]);
  const onLayout = (e: LayoutChangeEvent) => {
    const { x, y, width, height } = e.nativeEvent.layout;
    const base = { key, name, route, group, tappable, x, y, width, height, at: Date.now() };
    reportBox(base);
    try { ref.current?.measureInWindow((windowX) => reportBox({ ...base, windowX })); } catch { /* Queda la medida relativa. */ }
  };
  return <View ref={ref} onLayout={onLayout} className={className} style={style}>{children}</View>;
}
