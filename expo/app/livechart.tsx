import { useCallback, useEffect, useState } from "react";
import { ActivityIndicator, Linking, Pressable, ScrollView, View } from "react-native";
import { useRouter } from "expo-router";
import { Button } from "@/components/ui/Button";
import { Text } from "@/components/ui/Text";
import { loadLiveChartFeed, type LiveChartFeedItem, type LiveChartFeedKind } from "@/lib/livechart-feed";

const tabs: { key: LiveChartFeedKind; label: string }[] = [{ key: "episodes", label: "Episodios recientes" }, { key: "headlines", label: "Noticias" }];
const dateLabel = (value: string | null) => value ? new Date(value).toLocaleString("es-CL", { dateStyle: "medium", timeStyle: "short" }) : "Fecha no indicada";

export default function LiveChartScreen() {
  const router = useRouter();
  const [kind, setKind] = useState<LiveChartFeedKind>("episodes");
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
        <Text className="text-[24px]">‹</Text><Text className="font-bold text-[20px]">LiveChart</Text>
      </Pressable>
      <Text className="text-muted-foreground">Episodios recientes y noticias de anime. El feed se guarda en el teléfono y se vuelve a consultar como máximo cada 4 horas al abrir esta pantalla.</Text>
      <View className="flex-row gap-2">
        {tabs.map(tab => <Button key={tab.key} variant={kind === tab.key ? "default" : "tinted"} onPress={() => setKind(tab.key)}>{tab.label}</Button>)}
      </View>
      <Button variant="tinted" disabled={busy} onPress={() => void refresh(true)}>{busy ? "Actualizando…" : "Actualizar LiveChart"}</Button>
      {checkedAt > 0 ? <Text className="text-muted-foreground text-xs">{stale ? "Sin conexión · datos guardados" : "Comprobado"} · {new Date(checkedAt).toLocaleString("es-CL")}</Text> : null}
      {busy && !items.length ? <View className="flex-row items-center gap-3 py-4"><ActivityIndicator/><Text>Consultando feed…</Text></View> : null}
      {error ? <Text accessibilityRole="alert" className="text-destructive">{error}</Text> : null}
      {!busy && !error && !items.length ? <Text className="text-muted-foreground">No hay elementos disponibles en este feed.</Text> : null}
      {items.map(item => <Pressable key={item.id} accessibilityRole="link" onPress={() => void Linking.openURL(item.link)} className="gap-2 rounded-card bg-card p-4">
        <Text className="font-bold text-[16px]">{item.title} ›</Text>
        <Text className="text-muted-foreground text-xs">{dateLabel(item.publishedAt)}</Text>
        {item.summary ? <Text className="text-foreground">{item.summary}</Text> : null}
        <Text className="text-primary text-xs">Abrir ficha en LiveChart</Text>
      </Pressable>)}
      <Text className="pt-2 text-muted-foreground text-xs">Fuente: feeds públicos de LiveChart.me. Los anuncios y fechas son complementarios y no confirman disponibilidad en Chile.</Text>
    </ScrollView>
  </View>;
}
