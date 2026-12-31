import { useState } from "react";
import { Image } from "expo-image";
import { Pressable, ScrollView, View } from "react-native";
import { ImageViewer } from "./ImageViewer";
import { persistLoadedImage, savedPoster } from "@/lib/disk";
import { Text } from "@/components/ui/Text";
import type { ArtworkCandidate } from "@/lib/work-media";

export function ArtworkGallery({
  images, title, selectedUrl, favoriteUrl, rotateDaily, onSelect, onToggleFavorite, onToggleRotation,
}: {
  images: readonly ArtworkCandidate[];
  title: string;
  selectedUrl?: string | null;
  favoriteUrl?: string | null;
  rotateDaily?: boolean;
  onSelect?: (url: string) => void;
  onToggleFavorite?: () => void;
  onToggleRotation?: () => void;
}) {
  const [open, setOpen] = useState<string | null>(null);
  const unique = [...new Map(images.map((image) => [image.url, image])).values()].slice(0, 10);
  if (!unique.length) return null;
  return <View className="gap-inline">
    <Text className="font-bold">Imágenes de la ficha{unique.length>1?` · ${unique.length}`:""}</Text>
    <Text className="text-[13px] text-muted-foreground">Imágenes verificadas de esta misma obra en AniList o MyAnimeList; no se mezclan temporadas. Toca una imagen para verla y fijar tu favorita.</Text>
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
      {unique.map(image => <Pressable key={image.url} accessibilityRole="button" accessibilityLabel={`${title}, imagen ${image.source}${image.url===favoriteUrl?", favorita":""}`} accessibilityState={{ selected: image.url===selectedUrl }} onPress={() => { onSelect?.(image.url); setOpen(image.url); }} className={`overflow-hidden rounded-control bg-secondary ${image.url===selectedUrl?"border-2 border-primary":"border border-transparent"}`}>
        <Image source={{ uri: savedPoster(image.url) }} cachePolicy="memory-disk" contentFit="cover" style={{ width: 112, height: 160 }} onLoad={() => void persistLoadedImage(image.url)} />
        <Text numberOfLines={1} className="bg-black/70 px-1 text-center text-[10px] text-white">{image.source}</Text>
      </Pressable>)}
    </ScrollView>
    {onToggleFavorite || onToggleRotation ? <View className="flex-row flex-wrap gap-inline">
      {onToggleFavorite ? <Pressable accessibilityRole="button" accessibilityLabel={favoriteUrl===selectedUrl?"Quitar portada favorita":"Fijar portada como favorita"} accessibilityState={{ selected: favoriteUrl===selectedUrl }} onPress={onToggleFavorite} className="min-h-[44px] justify-center rounded-control bg-secondary px-item">
        <Text className="text-[13px] font-semibold">{favoriteUrl===selectedUrl?"Quitar favorita":"Fijar favorita"}</Text>
      </Pressable>:null}
      {onToggleRotation ? <Pressable accessibilityRole="button" accessibilityLabel={rotateDaily?"Desactivar rotación diaria de portada":"Activar rotación diaria de portada"} accessibilityState={{ selected: !!rotateDaily }} onPress={onToggleRotation} className="min-h-[44px] justify-center rounded-control bg-secondary px-item">
        <Text className="text-[13px] font-semibold">{rotateDaily?"Rotación diaria activada":"Activar rotación diaria"}</Text>
      </Pressable>:null}
    </View>:null}
    {open && unique.some(image=>image.url===open) ? <ImageViewer uri={savedPoster(open)} label={title} open onClose={() => setOpen(null)} /> : null}
  </View>;
}
