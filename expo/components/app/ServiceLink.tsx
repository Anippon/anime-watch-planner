import { Linking, Pressable, Text, Image, View, type ImageSourcePropType } from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import { SymbolView } from "expo-symbols";
import { symbolProps } from "@/lib/symbols";
import { serviceBrand } from "@/lib/service-brand";

const serviceLogos: Record<string, ImageSourcePropType> = {
  applemusic: require("../../assets/service-logos/applemusic.png"),
  appletv: require("../../assets/service-logos/appletv.png"),
  crunchyroll: require("../../assets/service-logos/crunchyroll.png"),
  hbomax: require("../../assets/service-logos/hbomax.png"),
  instagram: require("../../assets/service-logos/instagram.png"),
  myanimelist: require("../../assets/service-logos/myanimelist.png"),
  netflix: require("../../assets/service-logos/netflix.png"),
  paramountplus: require("../../assets/service-logos/paramountplus.png"),
  spotify: require("../../assets/service-logos/spotify.png"),
  tiktok: require("../../assets/service-logos/tiktok.png"),
  x: require("../../assets/service-logos/x.png"),
  youtube: require("../../assets/service-logos/youtube.png"),
  youtubemusic: require("../../assets/service-logos/youtubemusic.png"),
};
const monochrome = new Set([
  "applemusic", "appletv", "crunchyroll", "hbomax", "instagram", "myanimelist",
  "netflix", "paramountplus", "spotify", "tiktok", "x", "youtube", "youtubemusic",
]);

type ServiceLinkProps = {
  url: string;
  label: string;
  service?: string;
  accessibilityLabel?: string;
  stretch?: boolean;
  compact?: boolean;
};

export function ServiceLink({
  url,
  label,
  service,
  accessibilityLabel,
  stretch = false,
  compact = false,
}: ServiceLinkProps) {
  const brand = serviceBrand(service, url);
  const logo = brand.logo ? serviceLogos[brand.logo] : undefined;

  return (
    <Pressable
      accessibilityRole="link"
      accessibilityLabel={accessibilityLabel ?? label}
      onPress={() => void Linking.openURL(url)}
      style={({ pressed }) => ({
        flex: stretch ? 1 : undefined,
        opacity: pressed ? 0.78 : 1,
        borderWidth: 1,
        borderColor: `${brand.color}88`,
        borderRadius: 12,
        overflow: "hidden",
      })}
    >
      <LinearGradient
        colors={[brand.color, brand.bg]}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={{
          minHeight: 44,
          paddingHorizontal: compact ? 10 : 12,
          paddingVertical: compact ? 4 : 6,
          flexDirection: "row",
          alignItems: "center",
          justifyContent: "center",
          gap: compact ? 6 : 8,
        }}
      >
        {logo ? (
          <View
            accessible={false}
            style={{
              width: compact ? 30 : 34,
              height: compact ? 30 : 34,
              borderRadius: 9,
              backgroundColor: brand.color,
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
                width: compact ? 18 : 20,
                height: compact ? 18 : 20,
                tintColor: monochrome.has(brand.logo ?? "") ? "#FFFFFF" : undefined,
              }}
            />
          </View>
        ) : null}
        <Text
          numberOfLines={1}
          style={{
            color: "#FFFFFF",
            fontWeight: "700",
            fontSize: compact ? 11 : 12,
            flexShrink: 1,
            letterSpacing: 0.1,
          }}
        >
          {label}
        </Text>
        <SymbolView {...symbolProps("link", { android: "open_in_new" })} size={compact ? 15 : 17} tintColor="#FFFFFF" />
      </LinearGradient>
    </Pressable>
  );
}
