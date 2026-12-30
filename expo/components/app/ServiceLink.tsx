import { Linking, Pressable, Text, Image, View, type ImageSourcePropType } from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import { SymbolView } from "expo-symbols";
import { symbolProps } from "@/lib/symbols";
import { logoAppearance, serviceBrand, serviceGradient, SERVICE_LINK_RADIUS } from "@/lib/service-brand";
import { OnePieceMark } from "@/components/app/OnePieceMark";
import { PrimeVideoMark } from "@/components/app/PrimeVideoMark";

const serviceLogos: Record<string, ImageSourcePropType> = {
  animethemes: require("../../assets/service-logos/animethemes.png"),
  applemusic: require("../../assets/service-logos/applemusic.png"),
  appletv: require("../../assets/service-logos/appletv.png"),
  crunchyroll: require("../../assets/service-logos/crunchyroll.png"),
  disneyplus: require("../../assets/service-logos/disneyplus.png"),
  hbomax: require("../../assets/service-logos/hbomax.png"),
  hidive: require("../../assets/service-logos/hidive.png"),
  instagram: require("../../assets/service-logos/instagram.png"),
  myanimelist: require("../../assets/service-logos/myanimelist.png"),
  netflix: require("../../assets/service-logos/netflix.png"),
  paramountplus: require("../../assets/service-logos/paramountplus.png"),
  primevideo: require("../../assets/service-logos/primevideo.png"),
  spotify: require("../../assets/service-logos/spotify.png"),
  tiktok: require("../../assets/service-logos/tiktok.png"),
  universalplus: require("../../assets/service-logos/universalplus.png"),
  x: require("../../assets/service-logos/x.png"),
  youtube: require("../../assets/service-logos/youtube.png"),
  youtubemusic: require("../../assets/service-logos/youtubemusic.png"),
};
type ServiceLinkProps = {
  url: string;
  label: string;
  service?: string;
  accessibilityLabel?: string;
  stretch?: boolean;
  compact?: boolean;
  pirate?: boolean;
  forceLabel?: boolean;
  disabled?: boolean;
};

export function ServiceLink({
  url,
  label,
  service,
  accessibilityLabel,
  stretch = false,
  compact = false,
  pirate = false,
  forceLabel = false,
  disabled = false,
}: ServiceLinkProps) {
  const brand = serviceBrand(service, url);
  const logo = brand.logo ? serviceLogos[brand.logo] : undefined;
  const appearance = logoAppearance(brand.logo);
  const tileSize = compact ? 26 : 30;
  const glyphSize = appearance?.original || appearance?.wide ? tileSize - 4 : tileSize - 10;
  const logoOnly = ["crunchyroll", "netflix", "primevideo", "disneyplus", "hbomax", "youtube", "appletv", "hidive", "youtubemusic", "spotify", "applemusic"].includes(brand.logo ?? "");
  const showLabel = forceLabel || pirate || !logoOnly;

  return (
    <Pressable
      accessibilityRole="link"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityState={{ disabled }}
      onPress={() => { if (!disabled && url) void Linking.openURL(url); }}
      style={({ pressed }) => ({
        flex: stretch ? 1 : undefined,
        opacity: disabled ? 0.48 : pressed ? 0.78 : 1,
        borderWidth: 1,
        borderColor: pirate ? "#D6AD42" : `${brand.color}33`,
        borderRadius: SERVICE_LINK_RADIUS,
        overflow: "hidden",
        backgroundColor: pirate ? "#211E2B" : "transparent",
      })}
    >
      <LinearGradient
        colors={pirate ? ["#292536", "#191722"] : serviceGradient(brand.bg)}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={{
          // Apply the radius to the native gradient itself as well as its parent.
          borderRadius: SERVICE_LINK_RADIUS,
          overflow: "hidden",
          minHeight: 44,
          paddingHorizontal: compact ? 10 : (logoOnly && !pirate ? 14 : 12),
          paddingVertical: compact ? 4 : 6,
          flexDirection: "row",
          alignItems: "center",
          justifyContent: "center",
          gap: compact ? 6 : 8,
        }}
      >
        {pirate ? (
          <View accessible={false} style={{ width: tileSize + 4, height: tileSize + 4, borderRadius: 8, backgroundColor: "#302B3C", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>
            <OnePieceMark size={tileSize + 2} />
          </View>
        ) : brand.logo === "primevideo" ? (
          <View accessible={false} style={{ width: tileSize + 38, height: tileSize + 2, borderRadius: 8, backgroundColor: "#0F171E", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>
            <PrimeVideoMark width={tileSize + 34} height={tileSize + 1} />
          </View>
        ) : brand.logo === "hidive" && logo ? (
          <View accessible={false} style={{ width: tileSize + 34, height: tileSize - 2, borderRadius: 6, overflow: "hidden", backgroundColor: "#000000", flexShrink: 0 }}>
            <Image source={logo} accessibilityElementsHidden importantForAccessibility="no" resizeMode="cover" style={{ width: "100%", height: "100%" }} />
          </View>
        ) : logo && appearance ? (
          <View
            accessible={false}
            style={{
              width: tileSize,
              height: tileSize,
              borderRadius: 8,
              overflow: "hidden",
              backgroundColor: appearance.tile,
              alignItems: "center",
              justifyContent: "center",
              flexShrink: 0,
            }}
          >
            <Image
              source={logo}
              accessibilityElementsHidden
              importantForAccessibility="no"
              resizeMode="contain"
              style={{
                width: glyphSize,
                height: glyphSize,
                tintColor: appearance.tint,
              }}
            />
          </View>
        ) : brand.name ? (
          <View
            accessible={false}
            style={{
              width: tileSize,
              height: tileSize,
              borderRadius: 8,
              backgroundColor: brand.bg,
              borderWidth: 1,
              borderColor: `${brand.color}66`,
              alignItems: "center",
              justifyContent: "center",
              flexShrink: 0,
            }}
          >
            <SymbolView {...symbolProps("play.rectangle.on.rectangle", { android: "live_tv" })} size={compact ? 15 : 18} tintColor={brand.color} />
          </View>
        ) : null}
        {showLabel ? (
          <Text numberOfLines={1} style={{ color: "#FFFFFF", fontWeight: "700", fontSize: compact ? 11 : 12, flexShrink: 1, letterSpacing: 0.1 }}>
            {label}
          </Text>
        ) : null}
        {!disabled ? <SymbolView {...symbolProps("link", { android: "open_in_new" })} size={compact ? 15 : 17} tintColor="#FFFFFF" /> : null}
      </LinearGradient>
    </Pressable>
  );
}
