import { useEffect, useMemo, useState } from "react";
import { ActivityIndicator, FlatList, Pressable, TextInput, View } from "react-native";
import { useRouter } from "expo-router";
import { Cover } from "@/components/app/parts";
import { Button } from "@/components/ui/Button";
import { Text } from "@/components/ui/Text";
import { useStore } from "@/lib/app-store";
import { findCatalogWork, workKey, type Work } from "@/lib/catalog";
import { storedPage, onlinePage, freshPage, type Query } from "@/lib/local-catalog";
import { personalRank, readRating } from "@/lib/ratings";

type Mode = "personal" | "mal" | "discover";

function seasonOf(w: Work) {
  if (w.season) return w.season.toUpperCase();
  const month = w.startDate ? Number(w.startDate.slice(5, 7)) : 0;
  if(!month)return "";
  return month <= 3 ? "WINTER" : month <= 6 ? "SPRING" : month <= 9 ? "SUMMER" : month ? "FALL" : "";
}

export default function BestScreen() {
  const router = useRouter();
  const { state, ctx } = useStore();
  const [mode, setMode] = useState<Mode>("mal");
  const [year, setYear] = useState("");
  const [season, setSeason] = useState("all");
  const [rows, setRows] = useState<Work[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [retry,setRetry]=useState(0);

  useEffect(() => {
    let active = true;
    if (mode === "personal") {
      setRows([]);setBusy(false);setError("");
      return;
    }
    if(year && !/^\d{4}$/.test(year)){setBusy(false);return;}
    setBusy(true);
    setError("");
    (async () => {
      try {
        const q:Query={q:"",page:1,format:"ALL",status:"all",year,season,order:"score",online:true};
        const saved=await storedPage(q);
        if(!active)return;
        if(saved?.provider&&saved.rows.length){setRows(saved.rows);if(!retry&&freshPage(saved,q))return;}
        const pages=[await onlinePage(q)];
        if (!active) return;
        const all = pages.flatMap(p => p.rows);
        setRows([...new Map(all.map(w => [workKey(w), w])).values()]);
      } catch (e) {
        if (active) setError(e instanceof Error ? e.message : "No se pudo cargar el ranking.");
      } finally {
        if (active) setBusy(false);
      }
    })();
    return () => { active = false; };
  }, [mode, year, season, retry]);

  const personal = useMemo(() => state ? personalRank(state, ctx).map(s => ({ series: s, score: readRating(state, "series", s.id) })) : [], [state, ctx]);
  const filtered = useMemo(() => rows
    .filter(w => !year || String(w.year ?? w.startDate?.slice(0, 4) ?? "") === year)
    .filter(w => season === "all" || seasonOf(w) === season)
    .sort((a, b) => (b.score ?? 0) - (a.score ?? 0) || (b.votes ?? 0) - (a.votes ?? 0)), [rows, year, season]);
  const discovered = filtered.filter(w => !state || !findCatalogWork(state, w));
  const list = mode === "personal" ? personal : (mode === "discover" ? discovered : filtered);

  return <View className="flex-1 bg-background">
    <FlatList
      data={list}
      keyExtractor={(item: any) => mode === "personal" ? item.series.id : workKey(item)}
      contentContainerStyle={{ padding: 16, gap: 10, paddingBottom: 24 }}
      ListHeaderComponent={<View className="gap-stack pb-item">
        <Text className="text-[22px] font-extrabold">Lo mejor</Text>
        <Text className="text-muted-foreground">Explora rankings sin añadir nada automáticamente. Abre una ficha y decide si va a pendientes, banca o calendario.</Text>
        <View className="flex-row flex-wrap gap-stack">
          {([["mal", "Comunidad"], ["personal", "Mi registro"], ["discover", "Por descubrir"]] as const).map(([value, label]) =>
            <Pressable key={value} accessibilityRole="button" accessibilityState={{ selected: mode === value }} onPress={() => setMode(value)} className={mode === value ? "rounded-control bg-primary px-3 py-2" : "rounded-control bg-secondary px-3 py-2"}><Text className={mode === value ? "text-primary-foreground font-bold" : "font-semibold"}>{label}</Text></Pressable>)}
        </View>
        {mode !== "personal" ? <View className="flex-row gap-stack">
          <TextInput value={year} onChangeText={setYear} placeholder="Año (ej. 2017)" keyboardType="number-pad" maxLength={4} className="flex-1 rounded-control bg-card p-item text-foreground" />
          <View className="flex-row flex-wrap gap-inline">
            {[["all", "Todas"], ["WINTER", "Inv"], ["SPRING", "Prim"], ["SUMMER", "Ver"], ["FALL", "Oto"]].map(([value, label]) => <Pressable key={value} onPress={() => setSeason(value)} className={season === value ? "rounded-control bg-primary px-3 py-2" : "rounded-control bg-secondary px-3 py-2"}><Text className={season === value ? "text-primary-foreground" : ""}>{label}</Text></Pressable>)}
          </View>
        </View> : null}
        {busy ? <View className="flex-row gap-stack"><ActivityIndicator /><Text>Cargando ranking…</Text></View> : null}
        {error ? <View className="gap-stack"><Text className="text-destructive">{error}</Text><Button variant="tinted" onPress={() => setRetry(n=>n+1)}>Reintentar</Button></View> : null}
        {!busy && mode === "personal" && !list.length ? <Text className="text-muted-foreground">Aún no has valorado series.</Text> : null}
        {!busy && mode === "discover" && !list.length ? <Text className="text-muted-foreground">No hay coincidencias sin agregar en este filtro.</Text> : null}
      </View>}
      renderItem={({ item }: { item: any }) => {
        if (mode === "personal") {
          const s = item.series;
          return <Pressable className="flex-row gap-item rounded-card bg-card p-item" onPress={() => router.push({ pathname: "/serie/[id]", params: { id: s.id } })}>
            <Cover src={s.cover} title={s.title} className="h-[92px] w-[62px]" />
            <View className="flex-1 justify-center gap-inline"><Text className="font-bold">{s.title} ›</Text><Text className="text-primary font-bold">Mi nota: {item.score}/10</Text><Text className="text-muted-foreground">{s.kind}</Text></View>
          </Pressable>;
        }
        const w = item as Work;
        return <Pressable className="flex-row gap-item rounded-card bg-card p-item" onPress={() => router.push({ pathname: "/obra/[key]", params: { key: workKey(w), title: w.title } })}>
          <Cover src={w.cover} title={w.title} className="h-[92px] w-[62px]" />
          <View className="flex-1 justify-center gap-inline"><Text className="font-bold">{w.romaji ?? w.title} ›</Text><Text className="text-primary font-bold">{w.score != null ? "★ " + w.score + "/10 · " + w.source : "Sin nota"}{w.votes ? " · " + w.votes.toLocaleString("es-CL") + " votos" : ""}</Text><Text className="text-muted-foreground">{[w.format, w.startDate?.slice(0, 4), seasonOf(w)].filter(Boolean).join(" · ")}</Text></View>
        </Pressable>;
      }}
    />
  </View>;
}
