import { useCallback, useEffect, useState } from "react";
import { ActivityIndicator, Image, Linking, Pressable, ScrollView, View } from "react-native";
import { useRouter } from "expo-router";
import { useStore } from "@/lib/app-store";
import { Button } from "@/components/ui/Button";
import { Text } from "@/components/ui/Text";
import { cacheAnimeNewsItem, loadAnimeFeed, type LiveChartFeedItem } from "@/lib/livechart-feed";

type SourceFilter = "Todas" | "LiveChart" | "Anime News Network" | "Crunchyroll News" | "Anime Corner";
const dateLabel = (value: string | null) => value ? new Date(value).toLocaleString("es-CL", { dateStyle: "medium", timeStyle: "short" }) : "Fecha no indicada";
const norm = (value: string) => value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLocaleLowerCase().replace(/[^a-z0-9]+/g, " ").trim();

export default function LiveChartScreen() {
  const router = useRouter();
  const { state } = useStore();
  const [sourceFilter, setSourceFilter] = useState<SourceFilter>("Todas");
  const [onlyMine, setOnlyMine] = useState(false);
  const [items, setItems] = useState<LiveChartFeedItem[]>([]);
  const [checkedAt, setCheckedAt] = useState(0);
  const [stale, setStale] = useState(false);
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const refresh = useCallback(async (force = false) => {
    setBusy(true); setError(""); setNotice("");
    try {
      const sources = ["headlines", "ann", "crunchyroll", "animecorner"] as const;
      const settled = await Promise.allSettled(sources.map(source => loadAnimeFeed(source, force)));
      const results = settled.flatMap(result => result.status === "fulfilled" ? [result.value] : []);
      if (!results.length) {
        const rejected = settled.find(result => result.status === "rejected");
        throw rejected?.status === "rejected" ? rejected.reason : new Error("No fue posible cargar las fuentes.");
      }
      const unique = new Map<string, LiveChartFeedItem>();
      results.flatMap(result => result.items).forEach(item => unique.set(`${item.source}:${item.id}`, item));
      setItems([...unique.values()].sort((a, b) => (b.publishedAt ? Date.parse(b.publishedAt) : 0) - (a.publishedAt ? Date.parse(a.publishedAt) : 0)));
      setCheckedAt(Math.max(...results.map(result => result.checkedAt)));
      setStale(results.some(result => result.stale));
      if (settled.some(result => result.status === "rejected")) setNotice("Una fuente no respondió; se muestran las noticias disponibles.");
    } catch (e) {
      setItems([]); setCheckedAt(0); setStale(false);
      setError(e instanceof Error ? e.message : "No se pudo cargar LiveChart.");
    } finally { setBusy(false); }
  }, []);
  useEffect(() => { void refresh(); }, [refresh]);
  const visibleItems = items.filter(item => {
    if (sourceFilter !== "Todas" && item.source !== sourceFilter) return false;
    if (!onlyMine) return true;
    return (state?.series ?? []).some(series => [series.title, ...series.parts.map(part => part.name)]
      .map(norm).filter(name => name.length >= 6).some(name => norm(item.title).includes(name) || name.includes(norm(item.title))));
  });
  const matchingSeries = (item: LiveChartFeedItem) => (state?.series ?? []).find(series =>
    [series.title, ...series.parts.map(part => part.name)].map(norm).filter(name => name.length >= 6)
      .some(name => norm(item.title).includes(name) || name.includes(norm(item.title))));
  const openNews = async (item: LiveChartFeedItem) => {
    try {
      const id = await cacheAnimeNewsItem(item);
      router.push({ pathname: "/noticia/[id]", params: { id } });
    } catch {
      setError("No se pudo abrir esta noticia en la app.");
    }
  };
  return <View className="flex-1 bg-background">
    <ScrollView contentContainerStyle={{ padding: 16, gap: 12 }}>
      <Pressable accessibilityRole="button" onPress={() => router.back()} className="min-h-[48px] flex-row items-center gap-3">
        <Text className="text-[24px]">‹</Text><Text className="font-bold text-[20px]">Noticias de anime</Text>
      </Pressable>
      <Text className="text-muted-foreground">Noticias de LiveChart, Anime News Network, Crunchyroll News y Anime Corner. Se guardan en el teléfono y se actualizan automáticamente al abrir la app.</Text>
      <View className="flex-row flex-wrap gap-2">
        {(["Todas", "LiveChart", "Anime News Network", "Crunchyroll News", "Anime Corner"] as const).map(source => <Button key={source} variant={sourceFilter === source ? "default" : "tinted"} onPress={() => setSourceFilter(source)}>{source}</Button>)}
        <Button variant={onlyMine ? "default" : "tinted"} onPress={() => setOnlyMine(value => !value)}>En mi lista</Button>
      </View>
      <Button variant="tinted" disabled={busy} onPress={() => void refresh(true)}>{busy ? "Actualizando…" : "Actualizar noticias"}</Button>
      {checkedAt > 0 ? <Text className="text-muted-foreground text-xs">{stale ? "Sin conexión · datos guardados" : "Comprobado"} · {new Date(checkedAt).toLocaleString("es-CL")}</Text> : null}
      {busy && !items.length ? <View className="flex-row items-center gap-3 py-4"><ActivityIndicator/><Text>Consultando feed…</Text></View> : null}
      {error ? <Text accessibilityRole="alert" className="text-destructive">{error}</Text> : null}
      {notice ? <Text className="text-muted-foreground">{notice}</Text> : null}
      {!busy && !error && !visibleItems.length ? <Text className="text-muted-foreground">{onlyMine ? "No hay noticias con coincidencia clara en los títulos guardados." : "No hay noticias disponibles."}</Text> : null}
      {visibleItems.map(item => {
        const match = matchingSeries(item);
        const thumbnail = item.image || match?.cover;
        return <View key={`${item.source}:${item.id}`} className="flex-row gap-3 rounded-card bg-card p-3">
          {thumbnail ? <Image source={{ uri: thumbnail }} resizeMode="cover" accessibilityLabel={`Imagen: ${item.title}`} className="h-[96px] w-[76px] rounded-control" /> : <View className="h-[96px] w-[76px] items-center justify-center rounded-control bg-secondary"><Text className="text-muted-foreground">Anime</Text></View>}
          <View className="min-w-0 flex-1 gap-2">
            <Pressable accessibilityRole="link" onPress={() => void openNews(item)}>
              <Text className="font-bold text-[16px]">{item.title} ›</Text>
            </Pressable>
            <Text className="text-muted-foreground text-xs">{item.source} · {dateLabel(item.publishedAt)}</Text>
            {item.summary ? <Text className="text-foreground" numberOfLines={4}>{item.summary}</Text> : null}
            {match ? <Pressable accessibilityRole="link" onPress={() => router.push({ pathname: "/serie/[id]", params: { id: match.id } })}><Text className="text-primary text-xs">Coincide con {match.title} · Abrir mi ficha</Text></Pressable> : null}
            <View className="flex-row flex-wrap gap-4">
              <Pressable accessibilityRole="link" onPress={() => void openNews(item)}><Text className="text-primary text-xs">Leer en la app</Text></Pressable>
              {item.sourceLink ? <Pressable accessibilityRole="link" onPress={() => void Linking.openURL(item.sourceLink!)}><Text className="text-primary text-xs">Anuncio original</Text></Pressable> : null}
            </View>
          </View>
        </View>;
      })}
      <Text className="pt-2 text-muted-foreground text-xs">Las noticias pueden referirse a Japón u otros territorios; no confirman disponibilidad en Chile. Coincidencias con tu lista se marcan solo cuando el título coincide claramente.</Text>
    </ScrollView>
  </View>;
}
