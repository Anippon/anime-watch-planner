import { useState } from "react";
import { Image } from "expo-image";
import { Pressable, ScrollView, View } from "react-native";
import { ImageViewer } from "./ImageViewer";
import { persistLoadedImage, savedPoster } from "@/lib/disk";
import { Text } from "@/components/ui/Text";

export function ArtworkGallery({ uris, title }: { uris: string[]; title: string }) {
  const [open, setOpen] = useState<string | null>(null);
  const unique = [...new Set(uris.filter(Boolean))];
  if (!unique.length) return null;
  return <View className="gap-inline">
    <Text className="font-bold">Imágenes oficiales disponibles</Text>
    <Text className="text-[13px] text-muted-foreground">Portadas y artes alternativos recuperados de las fuentes enlazadas. Toca una imagen para ampliarla.</Text>
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
      {unique.map(uri => <Pressable key={uri} accessibilityRole="button" accessibilityLabel={"Ampliar imagen de " + title} onPress={() => setOpen(uri)} className="overflow-hidden rounded-control bg-secondary">
        <Image source={{ uri: savedPoster(uri) }} cachePolicy="memory-disk" contentFit="cover" style={{ width: 112, height: 160 }} onLoad={() => void persistLoadedImage(uri)} />
      </Pressable>)}
    </ScrollView>
    {open ? <ImageViewer uri={savedPoster(open)} label={title} open onClose={() => setOpen(null)} /> : null}
  </View>;
}
