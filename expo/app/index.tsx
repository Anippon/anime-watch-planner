import { exactArtworkIds, exactSeasonArtwork, hasExactRootArtwork, seasonFor, seasonMedia, seasons } from "@/lib/artwork";
import { useRouter } from "expo-router";
import { SymbolView } from "expo-symbols";
import { useMemo, useState } from "react";
import { FlatList, Pressable, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Check, Chip, Cover, fmt } from "@/components/app/parts";
import { ServiceLink } from "@/components/app/ServiceLink";
import { AiringCountdown } from "@/components/app/AiringCountdown";
import { WorkArtworkCover } from "@/components/app/WorkArtworkCover";
import { WorkTitle } from "@/components/app/WorkTitle";
import { StudioBadge } from "@/components/app/StudioBadge";
import { CinemarkMark } from "@/components/app/CinemarkMark";
import { Welcome } from "@/components/app/Welcome";
import { Button } from "@/components/ui/Button";
import { DateField } from "@/components/native";
import { Text } from "@/components/ui/Text";
import { useStore } from "@/lib/app-store";
import { extraItems } from "@/lib/catchup";
import {
  addDays, dayPlan, manualPremiereWaitItems, DAY_NAMES, DAY_SHORT, EP_MINUTES, FILM_LABEL, fridaySlot, hypeOf, liveOf, longDate, openUrl, parseISO, pendingItems, shortDate, streamLinkAccessibilityLabel, streamLinkLabel, streamLinks, toISO, weekday, weekStart,
  type PendingItem, type PlanItem,
} from "@/lib/schedule";
import type { Film, FilmType, Series } from "@/lib/types";
import { symbolProps } from "@/lib/symbols";
import { useThemeColors } from "@/lib/theme";
import { nextConfirmedAiring, artworkCandidate, type ArtworkCandidate } from "@/lib/work-media";
import { cn } from "@/lib/utils";

type Row =
  | { k: "group"; id: string; label: string; right: string }
  | { k: "item"; id: string; item: PlanItem }
  | { k: "film"; id: string; type: FilmType; film: Film | null }
  | { k: "note"; id: string; text: string }
  | { k: "wait"; id: string; series: Series; premiere: string }
  | { k: "pending"; id: string; it: PendingItem }
  | { k: "action"; id: string; label: string };

export default function HomeScreen() {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const colors = useThemeColors();
  const store = useStore();
  const { state, ctx, today, status } = store;
  const [date, setDate] = useState(today);
  const ws = weekStart(date);
  const plans = useMemo(() => (state ? Array.from({ length: 7 }, (_, i) => dayPlan(state, addDays(ws, i), ctx)) : []), [state, ctx, ws]);
  const pending = useMemo(() => (state ? pendingItems(state, today, ctx).reverse() : []), [state, today, ctx]);

  if (status === "welcome") return <Welcome />;
  if (status === "error")
    return (
      <View className="flex-1 items-center justify-center gap-item bg-background px-margin">
        <Text className="text-center text-[17px] font-semibold">No se pudo cargar tu calendario.</Text>
        <Text className="text-center text-muted-foreground">Revisa tu conexión e intenta de nuevo.</Text>
        <Button onPress={store.retry}>Reintentar</Button>
      </View>
    );
  if (!state || status === "loading")
    return (
      <View className="flex-1 gap-item bg-background px-margin" style={{ paddingTop: insets.top + 20 }} accessibilityLabel="Cargando tu calendario">
        <View className="h-[180px] rounded-hero bg-muted" />
        <View className="h-[72px] rounded-card bg-muted" />
        <View className="h-[130px] rounded-card bg-muted" />
        <View className="h-[130px] rounded-card bg-muted" />
      </View>
    );

  const plan = plans[weekday(date)] ?? dayPlan(state, date, ctx);
  const weekTotal = plans.reduce((n, p) => n + p.total, 0);
  const weekSeen = plans.reduce((n, p) => n + p.watched, 0);
  const pct = plan.total ? Math.round((plan.watched / plan.total) * 100) : 0;
  const future = date > today;
  const slot = fridaySlot(state, date,ctx,today);

  const rows: Row[] = [];
  for (const g of plan.groups) {
    rows.push({ k: "group", id: `g-${g.key}`, label: g.label, right: `${g.items.length} ${g.items.length === 1 ? "episodio" : "episodios"}` });
    for (const item of g.items) rows.push({ k: "item", id: item.series.id, item });
  }
  const waiting = manualPremiereWaitItems(state.series, date, ctx);
  for (const item of waiting) rows.push({ k: "wait", id: "wait-" + item.series.id, series: item.series, premiere: item.premiere });
  const extras = extraItems(state, date, today);
  if (extras.length) {
    rows.push({ k: "group", id: "g-catchup", label: "Ponerme al día · temporal", right: `${extras.length} extra` });
    for (const item of extras) rows.push({ k: "item", id: `cu-${item.series.id}-${item.info.ep}`, item });
  }
  if (slot) {
    rows.push({ k: "group", id: "g-film", label: "Viernes de película", right: `Toca: ${FILM_LABEL[slot.type]}` });
    rows.push({ k: "film", id: "film", type: slot.type, film: slot.film });
  }
  if (!plan.groups.length && !slot && !extras.length && !waiting.length) rows.push({ k: "note", id: "empty", text: "Nada programado para este día." });
  if (plan.overflow.length) rows.push({ k: "note", id: "overflow", text: `Fuera por cupo (menos hype): ${plan.overflow.map((s) => s.title).join(", ")}.` });
  if (pending.length) {
    rows.push({ k: "group", id: "g-pend", label: "Pendientes", right: `${pending.length} sin ver` });
    for (const it of pending.slice(0, 30)) rows.push({ k: "pending", id: `p-${it.series.id}-${it.info.ep}`, it });
    rows.push({ k: "action", id: "all-pending", label: `Ver lista completa · ${pending.length}` });
  }

  const header = (
    <View className="gap-inset pb-stack">
      <View className="flex-row items-center justify-between">
        <View>
          <Text className="text-[22px] font-extrabold">Mi anime</Text>
          <Text className="text-[13px] font-semibold uppercase tracking-widest text-muted-foreground">
            {store.diskError ? "No se pudo guardar en el teléfono" : store.offline ? "Sin conexión · usando datos guardados" : store.mode === "local" ? "Solo en este teléfono" : store.pending ? "Guardado en el teléfono · pendiente de sincronizar" : store.syncError ? "Actualización parcial · datos guardados" : store.busy ? "Actualizando…" : "Guardado en tu cuenta"}
          </Text>
        </View>
        <Pressable accessibilityRole="button" accessibilityLabel="Cuenta y ajustes" onPress={() => router.push("/cuenta")} className="min-h-[44px] justify-center rounded-control bg-secondary px-4 active:opacity-70">
          <Text className="text-[15px] font-semibold">Cuenta</Text>
        </Pressable>
      </View>

      <Button variant="tinted" onPress={()=>router.push("/catalogo")}>Explorar catálogo de anime</Button>
      <Button variant="ghost" onPress={()=>router.push("/mejor")}>Lo mejor de anime</Button>

      <View className="rounded-hero bg-card p-margin">
        <Text className="text-[13px] font-bold uppercase tracking-widest text-primary">Tu semana de anime</Text>
        <View className="mt-stack flex-row items-end justify-between">
          <View className="flex-1">
            <Text className="text-[34px] font-extrabold leading-[40px]">{DAY_NAMES[weekday(date)]}</Text>
            <Text className="text-[15px] text-muted-foreground">{longDate(date)}</Text>
          </View>
          <View className="items-end">
            <Text className="text-[28px] font-extrabold leading-[34px] text-primary">
              {weekSeen}
              <Text className="text-[15px] font-semibold text-muted-foreground"> / {weekTotal}</Text>
            </Text>
            <Text className="text-[13px] text-muted-foreground">en la semana</Text>
          </View>
        </View>
        <View className="mt-inset flex-row justify-between">
          <Text className="text-[15px] text-muted-foreground">
            {plan.watched} / {plan.total} vistos hoy · {plan.total * EP_MINUTES} min
          </Text>
          <Text className="text-[15px] text-muted-foreground">{pct}%</Text>
        </View>
        <View className="mt-stack h-[8px] overflow-hidden rounded-full bg-secondary" accessibilityRole="progressbar" accessibilityLabel="Avance del día" accessibilityValue={{ min: 0, max: 100, now: pct }}>
          <View className="h-full rounded-full bg-primary" style={{ width: `${pct}%` }} />
        </View>
      </View>

      <View className="flex-row items-center gap-stack">
        <Pressable accessibilityRole="button" accessibilityLabel="Semana anterior" onPress={() => setDate(addDays(date, -7))} className="h-[44px] w-[44px] items-center justify-center rounded-control bg-card active:opacity-70">
          <SymbolView {...symbolProps("chevron.left")} size={22} tintColor={colors.foreground} />
        </Pressable>
        <Text className="flex-1 text-center text-[17px] font-bold">
          {shortDate(ws)} – {shortDate(addDays(ws, 6))}
        </Text>
        <Pressable accessibilityRole="button" accessibilityLabel="Semana siguiente" onPress={() => setDate(addDays(date, 7))} className="h-[44px] w-[44px] items-center justify-center rounded-control bg-card active:opacity-70">
          <SymbolView {...symbolProps("chevron.right")} size={22} tintColor={colors.foreground} />
        </Pressable>
        <Pressable accessibilityRole="button" onPress={() => setDate(today)} className="h-[44px] items-center justify-center rounded-control bg-card px-4 active:opacity-70">
          <Text className="text-[15px] font-bold">Hoy</Text>
        </Pressable>
      </View>

      <View className="items-end">
        <DateField label="Ir a una fecha" value={parseISO(date)} onChange={(next) => setDate(toISO(next))} />
      </View>

      <View className="flex-row gap-inline">
        {plans.map((p, i) => {
          const d = addDays(ws, i);
          const on = d === date;
          return (
            <Pressable
              key={d}
              accessibilityRole="button"
              accessibilityState={{ selected: on }}
              accessibilityLabel={`${DAY_NAMES[i]} ${parseISO(d).getDate()}, ${p.total} episodios`}
              onPress={() => setDate(d)}
              className={cn("min-h-[72px] flex-1 items-center justify-center rounded-card active:opacity-70", on ? "bg-primary" : "bg-card")}
            >
              <Text className={cn("text-[13px]", on ? "text-primary-foreground" : d === today ? "text-primary" : "text-muted-foreground")}>{DAY_SHORT[i]}</Text>
              <Text className={cn("text-[22px] font-extrabold", on && "text-primary-foreground")}>{parseISO(d).getDate()}</Text>
              <Text className={cn("text-[13px]", on ? "text-primary-foreground" : "text-muted-foreground")}>{p.total}</Text>
            </Pressable>
          );
        })}
      </View>
      {future ? <Text className="text-[15px] text-muted-foreground">Fecha futura: aún no puedes marcar episodios.</Text> : null}
    </View>
  );

  const renderRow = ({ item: row }: { item: Row }) => {
    if (row.k === "group") {
      const isPending = row.id === "g-pend";
      return (
        <View className={cn("mt-inset flex-row items-center justify-between px-inline", isPending && "rounded-control bg-primary/10 py-2")}>
          <View className="flex-row items-center gap-inline">
            {isPending ? <View className="size-[9px] rounded-full bg-primary" /> : null}
            <Text className={cn("text-[15px] font-bold", isPending && "text-[17px] font-extrabold text-primary")}>{row.label}</Text>
          </View>
          <Text className={cn("text-[15px] text-muted-foreground", isPending && "rounded-full bg-primary px-3 py-1 text-[13px] font-bold text-primary-foreground")}>{row.right}</Text>
        </View>
      );
    }
    if (row.k === "action") return <Button variant="tinted" onPress={() => router.push("/pendientes")}>{row.label}</Button>;
    if (row.k === "note") return <Text className="rounded-card bg-card p-inset text-[15px] text-muted-foreground">{row.text}</Text>;
    if (row.k === "wait") return <Pressable accessibilityRole="button" accessibilityLabel={"Cupo en espera para " + row.series.title + "; estrena el " + shortDate(row.premiere)} onPress={() => router.push("/serie/" + row.series.id)} className="gap-inline rounded-card bg-card p-inset"><Text className="font-bold">{row.series.title}</Text><Text className="text-[13px] text-muted-foreground">Cupo en espera · estrena el {shortDate(row.premiere)}</Text></Pressable>;
    if (row.k === "pending") {
      const { it } = row;
      const index = seasonFor(it.series,it.info.ep ?? 1);
      const media=exactSeasonArtwork(it.series,ctx.live,index);
      const ids=exactArtworkIds(it.series,ctx.live,index);
      const images=[media?.cover,...(media?.previousCovers??[])].map(url=>artworkCandidate(url,ids)).filter((image):image is ArtworkCandidate=>!!image);
      return (
        <View className="flex-row items-center gap-item rounded-card bg-card p-item">
          <Pressable accessibilityRole="button" accessibilityLabel={`Abrir ficha de ${it.series.title}`} onPress={() => router.push(`/serie/${it.series.id}?ep=${it.info.ep ?? 1}`)} className="min-h-[44px] flex-1 flex-row items-center gap-item active:opacity-70">
            <WorkArtworkCover ids={ids} candidates={images} fallbackUrl={hasExactRootArtwork(it.series,index)?it.series.cover:null} title={it.series.title} className="h-[68px] w-[48px] shrink-0" />
            <View className="min-w-0 flex-1 justify-center">
              <WorkTitle romaji={media?.titleRomaji} english={media?.titleEnglish} fallback={it.series.title} primaryClassName="text-[15px] font-bold" secondaryClassName="text-[12px] text-muted-foreground" />
            <StudioBadge malId={ids.malId??media?.malId??it.series.malId} name={media?.studio??it.series.studio}/>
            <Text className="text-[13px] text-muted-foreground">
              Episodio {it.info.ep} · tocaba el {DAY_SHORT[weekday(it.date)]} {shortDate(it.date)}
            </Text>
            </View>
          </Pressable>
          <Check checked={false} label={`Visto: ${it.series.title} episodio ${it.info.ep}`} onToggle={() => it.info.ep != null && store.toggleWatched(it.series.id, it.info.ep)} />
        </View>
      );
    }
    if (row.k === "film") {
      const f = row.film;
      if (!f) return (
        <View className="gap-stack rounded-card bg-card p-inset">
          <Text className="text-[15px] text-muted-foreground">No hay nada en la cola de {FILM_LABEL[row.type].toLowerCase()}.</Text>
          <Button variant="tinted" onPress={()=>router.push({pathname:"/coleccion",params:{addManual:"1",filmType:row.type}})}>Agregar película u OVA</Button>
        </View>
      );
      const live = f.anilistId ? ctx.live[f.anilistId] : undefined;
      const ids = { anilistId:f.anilistId ?? null, malId:f.malId ?? live?.malId ?? null };
      const images = [live?.cover,...(live?.previousCovers ?? [])].map((url) => artworkCandidate(url,ids)).filter((image): image is ArtworkCandidate => !!image);
      return (
        <View className="flex-row items-center gap-item rounded-card bg-card p-item">
          <WorkArtworkCover ids={ids} candidates={images} fallbackUrl={f.cover} title={f.title} className="h-[96px] w-[64px]" />
          <View className="flex-1 gap-inline">
            <Chip tone="warn">{f.platform}</Chip>
            <Pressable accessibilityRole="button" onPress={()=>router.push(`/serie/${f.id}`)}><WorkTitle romaji={live?.titleRomaji} english={live?.titleEnglish} fallback={`${f.title} ›`} primaryClassName="text-[17px] font-bold leading-[22px] underline" secondaryClassName="text-[12px] text-muted-foreground" /></Pressable>
            {f.cinemarkIquique?<CinemarkMark compact/>:null}
            <StudioBadge malId={ids.malId} name={live?.studio??f.studio}/>
            <Text className="text-[13px] text-muted-foreground">{f.director}</Text>
            <View className="self-start"><ServiceLink service={f.platform} url={f.url ?? openUrl(f.platform, f.title)}
              label={`${f.url ? "Abrir en" : "Buscar en"} ${f.platform}`} accessibilityLabel={`${f.url ? "Abrir" : "Buscar"} ${f.title} en ${f.platform}`} /></View>
          </View>
          <Check checked={f.watched} disabled={future} label={`Visto: ${f.title}`} onToggle={() => store.patchFilm(f.id, f.watched ? { watched: false, date: null } : { watched: true, date })} />
        </View>
      );
    }
    const { series: s, info } = row.item;
    const rootLive = liveOf(s, ctx);
    const partIndex = seasonFor(s,info.ep ?? 1);
    const part = seasons(s)[partIndex];
    const live = partIndex===0
      ? seasonMedia(s,ctx.live,partIndex) ?? rootLive
      : part?.anilistId ? ctx.live[part.anilistId] : undefined;
    const ids=exactArtworkIds(s,ctx.live,partIndex);
    const artLive=exactSeasonArtwork(s,ctx.live,partIndex);
    const images = [artLive?.cover,...(artLive?.previousCovers ?? [])].map((url) => artworkCandidate(url,ids)).filter((image): image is ArtworkCandidate => !!image);
    const hype = hypeOf(s, ctx);
    const links = streamLinks(s, live);
    const airing = nextConfirmedAiring(live?.schedule);
    return (
      <View className="gap-inline rounded-card bg-card p-item">
        <View className="flex-row gap-item">
          <Pressable accessibilityRole="button" accessibilityLabel={`Abrir ficha de ${s.title}`} onPress={() => router.push(`/serie/${s.id}?ep=${info.ep ?? 1}`)} className="flex-1 flex-row gap-item active:opacity-70">
            <WorkArtworkCover ids={ids} candidates={images} fallbackUrl={hasExactRootArtwork(s,partIndex)?s.cover:null} title={s.title} className="h-[112px] w-[76px]" />
            <View className="flex-1 gap-inline">
              <View className="flex-row flex-wrap gap-inline">
                <Chip tone="warn">{s.platform}</Chip>
                {row.item.star ? <Chip tone="lime">Estelar</Chip> : null}
                {row.item.fromBank ? <Chip tone="warn">Banca</Chip> : null}
              </View>
              <WorkTitle romaji={artLive?.titleRomaji} english={artLive?.titleEnglish} fallback={s.title} primaryClassName="text-[17px] font-bold leading-[22px]" secondaryClassName="text-[12px] text-muted-foreground" />
              <StudioBadge malId={ids.malId??live?.malId??s.malId} name={artLive?.studio??live?.studio??s.studio}/>
              {info.delayed ? (
                <Text className="text-[15px] font-semibold text-amber-300 dark:text-amber-300">Retrasado{info.nextAir ? ` · vuelve el ${shortDate(info.nextAir)}` : " esta semana"}</Text>
              ) : (
                <Text className="text-[15px] font-semibold text-primary">
                  Episodio {info.ep}
                  {info.partName ? ` · ${info.partName} ${info.partEp}/${info.partTotal}` : ""} · {info.estimated ? "previsto" : "confirmado"}
                </Text>
              )}
              {s.kind === "simulcast" ? (airing ? <AiringCountdown at={airing.at} episode={airing.episode} compact /> : <Text className="text-[12px] text-muted-foreground">Próxima emisión: horario por confirmar</Text>) : null}
              <Text className="text-[13px] text-muted-foreground">
                {fmt(hype.value)} seguidores {hype.source}
              </Text>
            </View>
          </Pressable>
          <View className="justify-center">
            <Check checked={row.item.watched} disabled={info.ep == null || future} label={`Visto: ${s.title}`} onToggle={() => info.ep != null && store.toggleWatched(s.id, info.ep)} />
          </View>
        </View>
        {links.length?<View className="flex-row flex-wrap items-center gap-1">{links.map(link=>
          <ServiceLink key={link.site} service={link.manual?"Manual":link.site} url={link.url}
            label={streamLinkLabel(link)} accessibilityLabel={streamLinkAccessibilityLabel(link,s.title)} compact={!link.manual} iconOnly={!link.manual} />)}</View>:null}
      </View>
    );
  };

  return (
    <FlatList
      className="flex-1 bg-background"
      data={rows}
      keyExtractor={(r) => r.id}
      renderItem={renderRow}
      ListHeaderComponent={header}
      ItemSeparatorComponent={() => <View className="h-[8px]" />}
      contentContainerStyle={{ paddingTop: insets.top + 12, paddingBottom: 24, paddingHorizontal: 16 }}
    />
  );
}


