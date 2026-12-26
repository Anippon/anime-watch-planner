import { useMemo, useState } from "react";
import { Pressable, ScrollView, View } from "react-native";
import { useRouter } from "expo-router";
import { Button } from "@/components/ui/Button";
import { Text } from "@/components/ui/Text";
import { Cover } from "@/components/app/parts";
import { useStore } from "@/lib/app-store";
import { catchUpItems } from "@/lib/ratings";
import { poster } from "@/lib/artwork";
import { DAY_NAMES } from "@/lib/schedule";

export default function CatchUpScreen() {
  const router = useRouter();
  const { state, ctx, today, update } = useStore();
  const [previous, setPrevious] = useState<typeof state>(null);
  const items = useMemo(() => state ? catchUpItems(state, today, ctx) : [], [state, today, ctx]);

  const apply = () => {
    if (!state) return;
    setPrevious(state);
    const load = new Map<number, number>();
    state.series.filter(s => s.status === "plan").forEach(s => s.days.forEach(d => load.set(d, (load.get(d) ?? 0) + 1)));
    const next = { ...state, series: state.series.map(s => {
      const item = items.find(x => x.series.id === s.id);
      if (!item || s.kind !== "finalizado") return s;
      const day = [0, 1, 2, 3, 4].find(d => !s.days.includes(d) && (load.get(d) ?? 0) < state.settings.weekdayTotal);
      if (day == null) return s;
      load.set(day, (load.get(day) ?? 0) + 1);
      return { ...s, days: [...s.days, day].sort((a, b) => a - b) };
    }) };
    update(() => next);
  };

  return <ScrollView className="flex-1 bg-background" contentContainerStyle={{ padding: 16, gap: 16, paddingBottom: 32 }}>
    <View className="gap-inline">
      <Text className="text-[22px] font-extrabold">Ponerme al día</Text>
      <Text className="text-muted-foreground">Calcula atrasos reales desde tu calendario. Las series en emisión no se mueven de su día; las finalizadas pueden recibir un día adicional si hay cupo.</Text>
    </View>
    <View className="flex-row gap-stack">
      <Button disabled={!items.length} onPress={apply}>Aplicar días extra seguros</Button>
      {previous ? <Button variant="ghost" onPress={() => { update(() => previous); setPrevious(null); }}>Deshacer</Button> : null}
    </View>
    {!items.length ? <Text className="rounded-card bg-card p-inset">No tienes episodios atrasados.</Text> : items.map(item => <Pressable key={item.series.id} className="flex-row gap-item rounded-card bg-card p-item" onPress={() => router.push({ pathname: "/serie/[id]", params: { id: item.series.id } })}>
      <Cover src={poster(item.series, ctx.live, 1)} title={item.series.title} className="h-[88px] w-[60px]" />
      <View className="flex-1 justify-center gap-inline">
        <Text className="font-bold">{item.series.title} ›</Text>
        <Text className="text-primary">{item.overdue} episodio{item.overdue === 1 ? "" : "s"} pendiente{item.overdue === 1 ? "" : "s"}</Text>
        <Text className="text-muted-foreground">{item.series.days.map(d => DAY_NAMES[d]).join(", ") || "Sin días asignados"}</Text>
      </View>
    </Pressable>)}
  </ScrollView>;
}
