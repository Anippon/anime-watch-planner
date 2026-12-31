import { useLocalSearchParams, useRouter } from "expo-router";
import { useEffect, useMemo, useState } from "react";
import { FlatList, Pressable, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Cover } from "@/components/app/parts";
import { Button } from "@/components/ui/Button";
import { Text } from "@/components/ui/Text";
import { useToast } from "@/components/ui/Toast";
import { useStore } from "@/lib/app-store";
import type { Work } from "@/lib/catalog";
import { linkWork, targetFor } from "@/lib/diagnostic-metadata";
import { linkCandidates } from "@/lib/diagnostic-repair";
import { clearRepairTrace } from "@/lib/diagnostics";
import { storePoster } from "@/lib/disk";

const FORMAT: Record<string, string> = { TV: "Serie", TV_SHORT: "Serie corta", MOVIE: "Película", OVA: "OVA", ONA: "ONA", SPECIAL: "Especial", TV_SPECIAL: "Especial" };

/** Elegir a mano la ficha correcta cuando la coincidencia automática es ambigua. Nunca cambia días, progreso ni valoraciones. */
export default function LinkScreen() {
  const params = useLocalSearchParams<{ id: string; film?: string }>();
  const film = params.film === "1";
  const router = useRouter(), insets = useSafeAreaInsets(), toast = useToast();
  const { state, update } = useStore();
  const work = useMemo(() => (film ? state?.films.find((f) => f.id === params.id) : state?.series.find((s) => s.id === params.id)), [state, params.id, film]);
  const [rows, setRows] = useState<Work[]>();
  const [failed, setFailed] = useState<string[]>([]);
  const [attempt, setAttempt] = useState(0);
  const [picked, setPicked] = useState<Work>();
  const [error, setError] = useState("");
  const title = work?.title;
  useEffect(() => {
    if (!work) return;
    let active = true;
    setRows(undefined); setFailed([]);
    void linkCandidates(targetFor(work)).then((r) => { if (active) { setRows(r.rows); setFailed(r.failed); } });
    return () => { active = false; };
    // Solo se vuelve a buscar al reintentar o al cambiar de obra.
  }, [title, attempt]);

  if (!work) return <View className="flex-1 justify-center bg-background p-margin"><Text>Esta obra ya no está en tu lista.</Text></View>;
  const apply = (w: Work) => {
    if (!state) return;
    const before = { malId: work.malId ?? null, anilistId: work.anilistId ?? null, cover: work.cover };
    const result = linkWork(state, work.id, film, w);
    if (result.error) { setError(result.error); setPicked(undefined); return; }
    update((s) => linkWork(s, work.id, film, w).state);
    void clearRepairTrace([(film ? "film-cover:" : "cover:") + work.id, "id:" + work.id]);
    if (w.cover) void storePoster(w.cover).catch(() => undefined);
    const undo = <T extends { id: string }>(x: T): T => (x.id === work.id ? { ...x, ...before } : x);
    toast.show({ message: "Ficha vinculada", action: { label: "Deshacer", onPress: () => update((s) => (film ? { ...s, films: s.films.map(undo) } : { ...s, series: s.series.map(undo) })) } });
    router.back();
  };
  return (
    <FlatList
      className="flex-1 bg-background"
      data={rows ?? []}
      keyExtractor={(w) => (w.anilistId ? "al" + w.anilistId : "mal" + w.malId)}
      contentContainerStyle={{ padding: 16, paddingBottom: insets.bottom + 96, gap: 12 }}
      ListHeaderComponent={
        <View className="gap-inline">
          <Text className="text-[20px] font-extrabold">{work.title}</Text>
          <Text className="text-muted-foreground">Elige la ficha que corresponde a esta obra y a esta temporada. Tus días, tu progreso y tus valoraciones no cambian.</Text>
          {error ? <Text accessibilityRole="alert" className="text-destructive">{error}</Text> : null}
          {failed.length ? <Text className="text-[13px] text-muted-foreground">No respondió: {failed.join(", ")}. Se muestran las demás fuentes.</Text> : null}
          {!rows ? <View className="gap-stack">{[0, 1, 2].map((i) => <View key={i} className="h-[96px] rounded-card bg-muted" />)}</View> : null}
        </View>
      }
      ListEmptyComponent={rows ? <View className="gap-stack"><Text>No se encontraron fichas con ese título en las fuentes consultadas.</Text><Button variant="tinted" onPress={() => setAttempt((n) => n + 1)}>Buscar de nuevo</Button></View> : undefined}
      renderItem={({ item: w }) => {
        const chosen = picked === w;
        return (
          <View className="gap-stack rounded-card bg-card p-item">
            <Pressable accessibilityRole="button" accessibilityLabel={"Elegir " + (w.romaji ?? w.title)} onPress={() => { setError(""); setPicked(chosen ? undefined : w); }} className="min-h-[96px] flex-row gap-item active:opacity-70">
              <Cover src={w.cover} title={w.title} className="h-[96px] w-[68px]" />
              <View className="flex-1 gap-inline">
                <Text className="font-bold">{w.romaji ?? w.title}</Text>
                {w.romaji && w.romaji !== w.title ? <Text className="text-[13px]">{w.title}</Text> : null}
                <Text className="text-[13px] text-muted-foreground">{[FORMAT[w.format ?? ""] ?? w.format, w.year ?? w.startDate?.slice(0, 4), w.episodes ? w.episodes + " ep." : null].filter(Boolean).join(" · ")}</Text>
                <Text className="text-[12px] text-muted-foreground">{[w.anilistId ? "AniList " + w.anilistId : null, w.malId ? "MAL " + w.malId : null, w.source].filter(Boolean).join(" · ")}</Text>
              </View>
            </Pressable>
            {chosen ? <Button onPress={() => apply(w)}>Vincular esta ficha</Button> : null}
          </View>
        );
      }}
    />
  );
}
