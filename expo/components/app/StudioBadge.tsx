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
  return (
    <View className="flex-row items-center gap-1">
      {artwork?.imageUrl ? <Image source={{ uri: artwork.imageUrl }} resizeMode="contain" accessibilityLabel={"Logo de " + studio} style={{ width: 24, height: 24 }} /> : null}
      <Text className="text-[12px] text-muted-foreground"><Text className="font-semibold text-foreground">Animación:</Text> {studio}</Text>
    </View>
  );
}
