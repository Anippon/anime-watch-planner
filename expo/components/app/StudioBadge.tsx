import { useEffect, useState } from "react";
import { Image, View } from "react-native";
import { Text } from "@/components/ui/Text";
import { studioArtwork } from "@/lib/studio-logo";

export function StudioBadge({ name, malId }: { name?: string | null; malId?: number | null }) {
  const [artwork, setArtwork] = useState<{ name: string; imageUrl: string | null } | null>(null);
  useEffect(() => {
    let active = true;
    setArtwork(null);
    if (!name?.trim() && !malId) return;
    void studioArtwork(malId, name).then(value => { if (active) setArtwork(value); }).catch(() => {
      if (active && name?.trim()) setArtwork({ name: name.trim(), imageUrl: null });
    });
    return () => { active = false; };
  }, [malId, name]);
  const studio = artwork?.name || name?.trim();
  if (!studio) return null;
  const studioColors = ["#C08A55", "#718DC4", "#9A78C7", "#4A9D91", "#B96782"];
  const studioColor = studioColors[Array.from(studio).reduce((sum, letter) => sum + letter.charCodeAt(0), 0) % studioColors.length] ?? "#718DC4";
  return (
    <View className="flex-row items-center gap-1">
      {artwork?.imageUrl ? <View style={{ width: 38, height: 38, borderRadius: 19, backgroundColor: "#252330", borderWidth: 1.5, borderColor: studioColor, alignItems: "center", justifyContent: "center", overflow: "hidden" }}><Image source={{ uri: artwork.imageUrl }} resizeMode="cover" accessibilityLabel={"Logo de " + studio} style={{ width: 35, height: 35, borderRadius: 18 }} /></View> : null}
      <Text className="text-[12px] text-muted-foreground"><Text className="font-semibold text-foreground">Animación:</Text> {studio}</Text>
    </View>
  );
}
