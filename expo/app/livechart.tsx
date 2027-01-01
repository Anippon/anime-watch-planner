import { useCallback, useEffect, useState } from "react";
import { ActivityIndicator, Image, Linking, Pressable, ScrollView, View } from "react-native";
import { useRouter } from "expo-router";
import { Button } from "@/components/ui/Button";
import { Text } from "@/components/ui/Text";
import { loadLiveChartFeed, type LiveChartFeedItem, type LiveChartFeedKind } from "@/lib/livechart-feed";

const tabs: { key: LiveChartFeedKind; label: string }[] = [{ key: "headlines", label: "Noticias" }, { key: "episodes", label: "Episodios recientes" }];
const dateLabel = (value: string | null) => value ? new Date(value).toLocaleString("es-CL", { dateStyle: "medium", timeStyle: "short" }) : "Fecha no indicada";

export default function LiveChartScreen() {
  const router = useRouter();
  const [kind, setKind] = useState<LiveChartFeedKind>("headlines");
  const [items, setItems] = useState<LiveChartFeedItem[]>([]);
  const [checkedAt, setCheckedAt] = useState(0);
  const [stale, setStale] = useState(false);
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState("");
  const refresh = useCallback(async (force = false) => {
    setBusy(true); setError("");
    try {
      const result = await loadLiveChartFeed(kind, force);
      setItems(result.items); setCheckedAt(result.checkedAt); setStale(result.stale);
    } catch (e) {
      setItems([]); setCheckedAt(0); setStale(false);
      setError(e instanceof Error ? e.message : "No se pudo cargar LiveChart.");
    } finally { setBusy(false); }
  }, [kind]);
  useEffect(() => { void refresh(); }, [refresh]);
  return <View className="flex-1 bg-background">
    <ScrollView contentContainerStyle={{ padding: 16, gap: 12 }}>
      <Pressable accessibilityRole="button" onPress={() => router.back()} className="min-h-[48px] flex-row items-center gap-3">
        <Text className="text-[24px]">‹</Text><Text className="font-bold text-[20px]">Noticias y episodios</Text>
      </Pressable>
      <Text className="text-muted-foreground">Noticias de anime y episodios recientes. La copia se guarda en el teléfono; cada feed se revisa como máximo cada 4 horas al abrir esta pantalla.</Text>
      <View className="flex-row gap-2">
        {tabs.map(tab => <Button key={tab.key} variant={kind === tab.key ? "default" : "tinted"} onPress={() => setKind(tab.key)}>{tab.label}</Button>)}
      </View>
      <Button variant="tinted" disabled={busy} onPress={() => void refresh(true)}>{busy ? "Actualizando…" : "Actualizar LiveChart"}</Button>
      {checkedAt > 0 ? <Text className="text-muted-foreground text-xs">{stale ? "Sin conexión · datos guardados" : "Comprobado"} · {new Date(checkedAt).toLocaleString("es-CL")}</Text> : null}
      {busy && !items.length ? <View className="flex-row items-center gap-3 py-4"><ActivityIndicator/><Text>Consultando feed…</Text></View> : null}
      {error ? <Text accessibilityRole="alert" className="text-destructive">{error}</Text> : null}
      {!busy && !error && !items.length ? <Text className="text-muted-foreground">No hay elementos disponibles en este feed.</Text> : null}
      {items.map(item => <View key={item.id} className="overflow-hidden rounded-card bg-card">
        {item.image ? <Image source={{ uri: item.image }} resizeMode="cover" accessibilityLabel={`Imagen: ${item.title}`} className="h-[180px] w-full" /> : null}
        <View className="gap-2 p-4">
          <Pressable accessibilityRole="link" onPress={() => void Linking.openURL(item.link)}>
            <Text className="font-bold text-[16px]">{item.title} ›</Text>
          </Pressable>
          <Text className="text-muted-foreground text-xs">LiveChart · {dateLabel(item.publishedAt)}</Text>
          {item.summary ? <Text className="text-foreground">{item.summary}</Text> : null}
          <View className="flex-row gap-4">
            <Pressable accessibilityRole="link" onPress={() => void Linking.openURL(item.link)}><Text className="text-primary text-xs">Leer en LiveChart</Text></Pressable>
            {item.sourceLink ? <Pressable accessibilityRole="link" onPress={() => void Linking.openURL(item.sourceLink!)}><Text className="text-primary text-xs">Anuncio original</Text></Pressable> : null}
          </View>
        </View>
      </View>)}
      <Text className="pt-2 text-muted-foreground text-xs">Fuente complementaria: LiveChart.me. Las noticias pueden referirse a Japón u otros territorios; no confirman disponibilidad en Chile.</Text>
    </ScrollView>
  </View>;
}
