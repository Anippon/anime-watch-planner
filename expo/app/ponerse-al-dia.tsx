import { useMemo, useState } from "react";
import { FlatList, Pressable, View } from "react-native";
import { useRouter } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Cover } from "@/components/app/parts";
import { Stepper } from "@/components/native";
import { Button } from "@/components/ui/Button";
import { Text } from "@/components/ui/Text";
import { useToast } from "@/components/ui/Toast";
import { useStore } from "@/lib/app-store";
import { poster } from "@/lib/artwork";
import { activeExtras, applyCatchUp, catchUpProgress, proposeCatchUp, SLOT_LABEL, undoCatchUp } from "@/lib/catchup";
import { catchUpItems, type CatchUpItem } from "@/lib/ratings";
import { DAY_NAMES, DAY_SHORT, shortDate, weekday } from "@/lib/schedule";
import type { CatchUpExtra } from "@/lib/types";

type Row =
  | { k: "title"; id: string; text: string; detail?: string }
  | { k: "extra"; id: string; extra: CatchUpExtra; title: string; active: boolean }
  | { k: "overdue"; id: string; item: CatchUpItem };

const day = (iso: string) => `${DAY_SHORT[weekday(iso)]} ${shortDate(iso)}`;

export default function CatchUpScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const toast = useToast();
  const { state, ctx, today, update } = useStore();
  const [maxPerDay, setMaxPerDay] = useState(2);
  const [confirming, setConfirming] = useState(false);
  const items = useMemo(() => (state ? catchUpItems(state, today, ctx) : []), [state, today, ctx]);
  const proposal = useMemo(() => (state ? proposeCatchUp(state, today, ctx, { maxPerDay }) : null), [state, today, ctx, maxPerDay]);
  const active = useMemo(() => (state ? activeExtras(state, today) : []), [state, today]);
  const progress = state ? catchUpProgress(state, today) : null;
  const titleOf = (id: string) => state?.series.find((s) => s.id === id)?.title ?? "Serie";
  const hasPlan = active.length > 0;
  const preview = proposal?.plan.extras ?? [];

  const apply = () => {
    if (!proposal || !preview.length) return;
    update((s) => applyCatchUp(s, proposal.plan));
    setConfirming(false);
    toast.show({ message: `Plan temporal aplicado: ${preview.length} episodio${preview.length === 1 ? "" : "s"}`, action: { label: "Deshacer", onPress: () => update(undoCatchUp) } });
  };
  const undo = () => {
    update(undoCatchUp);
    toast.show({ message: "Plan temporal retirado. Tu calendario habitual no cambió." });
  };

  const rows: Row[] = [];
  if (hasPlan) {
    rows.push({ k: "title", id: "t-active", text: "Plan temporal activo", detail: `${progress?.done ?? 0} de ${progress?.total ?? active.length} recuperados` });
    for (const e of active) rows.push({ k: "extra", id: `a-${e.seriesId}-${e.episode}`, extra: e, title: titleOf(e.seriesId), active: true });
  } else if (preview.length) {
    rows.push({ k: "title", id: "t-preview", text: "Vista previa", detail: `${preview.length} de ${proposal?.total ?? 0} con cupo` });
    for (const e of preview) rows.push({ k: "extra", id: `p-${e.seriesId}-${e.episode}`, extra: e, title: titleOf(e.seriesId), active: false });
  }
  if (items.length) {
    rows.push({ k: "title", id: "t-overdue", text: "Series con atraso", detail: `${items.reduce((n, i) => n + i.overdue, 0)} episodios` });
    for (const item of items) rows.push({ k: "overdue", id: `o-${item.series.id}`, item });
  }

  const header = (
    <View className="gap-item pb-stack">
      <Text className="text-[22px] font-extrabold">Ponerme al día</Text>
      <Text className="text-muted-foreground">
        Reparte los episodios atrasados en cupos libres de días concretos. Es un plan temporal: tus días habituales no cambian y las sesiones extra desaparecen al ver cada episodio.
      </Text>
      <Text className="text-[13px] text-muted-foreground">
        Lunes a viernes: cupos 1–3 solo simulcast y cupo 4 solo no simulcast. Sábado y domingo: hasta {(state?.settings.weekendPerBlock ?? 4) * 3} espacios por día.
      </Text>
      {hasPlan ? (
        <View className="gap-item rounded-card bg-card p-inset">
          <Text className="text-[17px] font-bold">Tienes un plan temporal en curso</Text>
          <Text className="text-muted-foreground">
            Quedan {active.length} episodio{active.length === 1 ? "" : "s"} por recuperar. Puedes deshacerlo cuando quieras, también después de cerrar la app.
          </Text>
          <Button variant="tinted" onPress={undo}>Deshacer plan temporal</Button>
        </View>
      ) : !items.length ? (
        <Text className="rounded-card bg-card p-inset">No tienes episodios atrasados.</Text>
      ) : (
        <View className="gap-item rounded-card bg-card p-inset">
          <Stepper label="Máximo de episodios extra por día" value={maxPerDay} min={1} max={12} onChange={(n) => { setMaxPerDay(n); setConfirming(false); }} />
          {!preview.length ? (
            <Text className="text-muted-foreground">No hay cupos libres en las próximas 4 semanas para estos atrasos. Puedes verlos desde Pendientes o liberar un cupo.</Text>
          ) : confirming ? (
            <View className="gap-item">
              <Text className="font-bold">
                ¿Aplicar {preview.length} sesión{preview.length === 1 ? "" : "es"} extra entre el {day(preview[0]!.date)} y el {day(preview[preview.length - 1]!.date)}?
              </Text>
              <Text className="text-[13px] text-muted-foreground">No se modifican los días ni los cupos de ninguna serie.</Text>
              <View className="flex-row gap-stack">
                <View className="flex-1"><Button onPress={apply}>Confirmar</Button></View>
                <View className="flex-1"><Button variant="ghost" onPress={() => setConfirming(false)}>Cancelar</Button></View>
              </View>
            </View>
          ) : (
            <Button onPress={() => setConfirming(true)}>Revisar y aplicar plan temporal</Button>
          )}
          {proposal?.unplaced.length ? (
            <Text className="text-[13px] text-muted-foreground">
              {proposal.unplaced.length} episodio{proposal.unplaced.length === 1 ? "" : "s"} no encuentran cupo libre en 4 semanas y siguen en Pendientes.
            </Text>
          ) : null}
        </View>
      )}
    </View>
  );

  return (
    <FlatList
      className="flex-1 bg-background"
      data={rows}
      keyExtractor={(r) => r.id}
      ListHeaderComponent={header}
      contentContainerStyle={{ padding: 16, gap: 10, paddingBottom: insets.bottom + 32 }}
      renderItem={({ item: row }) => {
        if (row.k === "title")
          return (
            <View className="mt-stack flex-row items-end justify-between">
              <Text className="text-[17px] font-bold">{row.text}</Text>
              {row.detail ? <Text className="text-[13px] text-muted-foreground">{row.detail}</Text> : null}
            </View>
          );
        if (row.k === "extra")
          return (
            <Pressable accessibilityRole="button" onPress={() => router.push({ pathname: "/serie/[id]", params: { id: row.extra.seriesId, ep: String(row.extra.episode) } })} className="min-h-[56px] flex-row items-center gap-item rounded-card bg-card p-item active:opacity-70">
              <View className="w-[76px]">
                <Text className="font-bold text-primary">{DAY_NAMES[weekday(row.extra.date)]}</Text>
                <Text className="text-[13px] text-muted-foreground">{shortDate(row.extra.date)}</Text>
              </View>
              <View className="flex-1">
                <Text className="font-bold">{row.title}</Text>
                <Text className="text-[13px] text-muted-foreground">Episodio {row.extra.episode} · {SLOT_LABEL[row.extra.slot]}</Text>
              </View>
            </Pressable>
          );
        const { item } = row;
        return (
          <Pressable accessibilityRole="button" className="flex-row gap-item rounded-card bg-card p-item active:opacity-70" onPress={() => router.push({ pathname: "/serie/[id]", params: { id: item.series.id } })}>
            <Cover src={poster(item.series, ctx.live, 1)} title={item.series.title} className="h-[88px] w-[60px]" />
            <View className="flex-1 justify-center gap-inline">
              <Text className="font-bold">{item.series.title} ›</Text>
              <Text className="text-primary">{item.overdue} episodio{item.overdue === 1 ? "" : "s"} pendiente{item.overdue === 1 ? "" : "s"}</Text>
              <Text className="text-muted-foreground">Días habituales: {item.series.days.map((d) => DAY_NAMES[d]).join(", ") || "sin asignar"}</Text>
            </View>
          </Pressable>
        );
      }}
    />
  );
}
