import { Image } from "react-native";

/** Jolly Roger original de los Sombrero de Paja, con fondo transparente. */
export function OnePieceMark({ size = 40 }: { size?: number }) {
  return <Image
    source={require("../../assets/service-logos/one-piece-jolly-roger.png")}
    accessibilityLabel="Jolly Roger de los Sombrero de Paja"
    resizeMode="contain"
    style={{ width: size, height: size }}
  />;
}
