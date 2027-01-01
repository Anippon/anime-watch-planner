import { Linking, Pressable, Text, Image, View, type ImageSourcePropType } from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import { SymbolView } from "expo-symbols";
import { symbolProps } from "@/lib/symbols";
import { logoAppearance, serviceBrand, serviceGradient, SERVICE_LINK_RADIUS } from "@/lib/service-brand";
import { OnePieceMark } from "@/components/app/OnePieceMark";
import { BilibiliMark } from "@/components/app/BilibiliMark";

const serviceLogos: Record<string, ImageSourcePropType> = {
  animethemes: require("../../assets/service-logos/animethemes.png"),
  applemusic: require("../../assets/service-logos/applemusic.png"),
  iqiyi: require("../../assets/service-logos/iqiyi.png"),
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
  iconOnly?: boolean;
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
  iconOnly = false,
}: ServiceLinkProps) {
  const brand = serviceBrand(service, url);
  const logo = brand.logo ? serviceLogos[brand.logo] : undefined;
  const appearance = logoAppearance(brand.logo);
  const tileSize = compact ? 26 : 30;
  const glyphSize = appearance?.original || appearance?.wide ? tileSize - 4 : tileSize - 10;
  const logoOnly = ["crunchyroll", "netflix", "primevideo", "disneyplus", "hbomax", "youtube", "appletv", "hidive", "youtubemusic", "spotify", "applemusic"].includes(brand.logo ?? "");
  const showLabel = !iconOnly && (forceLabel || pirate || !logoOnly);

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
          minHeight: iconOnly ? 32 : 44,
          paddingHorizontal: iconOnly ? 3 : compact ? 10 : (logoOnly && !pirate ? 14 : 12),
          paddingVertical: iconOnly ? 3 : compact ? 4 : 6,
          flexDirection: "row",
          alignItems: "center",
          justifyContent: "center",
          gap: compact ? 6 : 8,
        }}
      >
        {pirate ? (
          <View accessible={false} style={{ width: 44, height: 40, borderRadius: 8, backgroundColor: "#302B3C", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>
            <OnePieceMark size={40} />
          </View>
        ) : brand.logo === "primevideo" ? (
          <View accessible={false} style={{ width: tileSize, height: tileSize, borderRadius: 8, backgroundColor: "#0878F9", alignItems: "center", justifyContent: "center", overflow: "hidden", flexShrink: 0 }}>
            <Image source={serviceLogos.primevideo} accessibilityElementsHidden importantForAccessibility="no" resizeMode="cover" style={{ width: tileSize, height: tileSize }} />
          </View>
        ) : brand.logo === "hbomax" ? (
          <View accessible={false} style={{ width: tileSize, height: tileSize, borderRadius: 8, backgroundColor: "#261B45", borderWidth: 1, borderColor: "#A78BFA66", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>
            <Image source={serviceLogos.hbomax} accessibilityElementsHidden importantForAccessibility="no" resizeMode="contain" style={{ width: tileSize - 3, height: tileSize - 3 }} />
          </View>
        ) : brand.logo === "bilibili" ? (
          <View accessible={false} style={{ width: tileSize, height: tileSize, borderRadius: 8, backgroundColor: "#00A1D6", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>
            <BilibiliMark size={tileSize - 6} />
          </View>
        ) : brand.logo === "hidive" ? (
          <View accessible={false} style={{ width: tileSize + 32, height: tileSize, alignItems: "center", justifyContent: "center", flexShrink: 0 }}>
            <Text style={{ color: "#FFFFFF", fontWeight: "900", fontSize: compact ? 15 : 18, letterSpacing: -0.7 }}>
              HI<Text style={{ color: "#79E5FF" }}>DIVE</Text>
            </Text>
          </View>
        ) : logo && appearance ? (
          <View
            accessible={false}
            style={{
              width: tileSize,
              height: tileSize,
              borderRadius: brand.logo === "disneyplus" ? tileSize / 2 : 8,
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
                width: brand.logo === "disneyplus" ? tileSize : glyphSize,
                height: brand.logo === "disneyplus" ? tileSize : glyphSize,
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
        {!disabled && !iconOnly ? <SymbolView {...symbolProps("link", { android: "open_in_new" })} size={compact ? 15 : 17} tintColor="#FFFFFF" /> : null}
      </LinearGradient>
    </Pressable>
  );
}
