import { ImageViewer } from "./ImageViewer";
import { useEffect, useMemo, useState } from "react";
import { getNetworkMode, networkReady, subscribeNetworkMode } from "@/lib/network-policy";
import { persistLoadedImage, savedPoster } from "@/lib/disk";
import { Image } from "expo-image";
import { SymbolView } from "expo-symbols";
import { Pressable, View } from "react-native";

import { Text } from "@/components/ui/Text";
import { symbolProps } from "@/lib/symbols";
import { useThemeColors } from "@/lib/theme";
import { cn } from "@/lib/utils";

export const fmt = (n: number) => n.toLocaleString("es-CL");

export function Cover({ src, title, className, expandable = false }: { src: string | null; title: string; className?: string; expandable?: boolean }) {
  const [networkMode,setNetworkMode]=useState(getNetworkMode);
  useEffect(()=>{void networkReady().then(()=>setNetworkMode(getNetworkMode()));return subscribeNetworkMode(()=>setNetworkMode(getNetworkMode()));},[]);
  const uri = useMemo(()=>src ? savedPoster(src) : null,[src,networkMode]);
  const [open,setOpen]=useState(false);
  const [failed,setFailed]=useState(false);
  useEffect(()=>setFailed(false),[src]);
  const candidate=failed ? src : uri;
  const displayUri=networkMode==="offline"&&candidate&&/^https?:\/\//i.test(candidate)?null:candidate;
  if(displayUri && expandable)return <>
    <Pressable accessibilityRole="button" accessibilityLabel={"Ampliar portada de "+title} onPress={()=>setOpen(true)} className={cn("overflow-hidden rounded-control bg-secondary",className)}>
      <Image cachePolicy="memory-disk" source={{uri:displayUri}} contentFit="cover" onError={()=>setFailed(true)} onLoad={()=>{if(src && uri===src)void persistLoadedImage(src);}} style={{width:"100%",height:"100%"}}/>
    </Pressable>
    <ImageViewer uri={displayUri ?? ""} label={title} open={open} onClose={()=>setOpen(false)}/>
  </>;
  return displayUri ? (
    <View className={cn("overflow-hidden rounded-control bg-secondary", className)}>
      <Image cachePolicy="memory-disk" source={{ uri: displayUri }} onError={()=>setFailed(true)} onLoad={()=>{if(src && uri===src)void persistLoadedImage(src);}} contentFit="cover" transition={200} accessible={false} style={{ width: "100%", height: "100%" }} />
    </View>
  ) : (
    <View className={cn("items-center justify-center rounded-control bg-secondary", className)}>
      <Text className="text-2xl font-bold text-muted-foreground">{title.slice(0, 1)}</Text>
    </View>
  );
}

export function Chip({ children, tone = "muted" }: { children: string; tone?: "muted" | "warn" | "lime" }) {
  return (
    <View className={cn("self-start rounded-md px-2 py-0.5", tone === "warn" ? "bg-amber-300/15 dark:bg-amber-300/15" : tone === "lime" ? "bg-primary/15" : "bg-secondary")}>
      <Text className={cn("text-xs font-semibold", tone === "warn" ? "text-amber-300 dark:text-amber-300" : tone === "lime" ? "text-primary" : "text-muted-foreground")}>{children}</Text>
    </View>
  );
}

export function Check({ checked, disabled, label, onToggle }: { checked: boolean; disabled?: boolean; label: string; onToggle: () => void }) {
  const colors = useThemeColors();
  return (
    <Pressable
      accessibilityRole="checkbox"
      accessibilityState={{ checked, disabled: !!disabled }}
      accessibilityLabel={label}
      disabled={disabled}
      onPress={onToggle}
      className={cn("min-h-[56px] min-w-[48px] items-center justify-center gap-1 active:opacity-70", disabled && "opacity-40")}
    >
      <View className={cn("h-[36px] w-[36px] items-center justify-center rounded-control border-2", checked ? "border-primary bg-primary" : "border-border")}>
        {checked ? <SymbolView {...symbolProps("checkmark", { android: "check" })} size={20} tintColor={colors.primaryForeground} /> : null}
      </View>
      <Text className="text-xs text-muted-foreground">Visto</Text>
    </Pressable>
  );
}


