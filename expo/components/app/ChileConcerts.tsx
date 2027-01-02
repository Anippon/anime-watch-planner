import { useMemo, useState } from "react";
import { Linking, Pressable, View } from "react-native";
import { Button } from "@/components/ui/Button";
import { Text } from "@/components/ui/Text";
import {
  CONCERTS, CONCERTS_REVIEWED_ON, CONCERT_FILTERS, CONCERT_SOURCES, ORIGIN_LABEL, SOURCE_KIND_LABEL, STATUS_LABEL,
  chileToday, concertDateLabel, filterConcerts, verifiedConcerts, type Concert, type ConcertFilter, type ConcertStatus,
} from "@/lib/concerts";

const STATUS_TEXT: Record<ConcertStatus, string> = {
  confirmado: "text-primary",
  anunciado: "text-foreground",
  cambio: "text-foreground",
  cancelado: "text-destructive",
};

function OutLink({ label, url }: { label: string; url: string }) {
  return <Pressable accessibilityRole="link" accessibilityLabel={label} onPress={() => void Linking.openURL(url)} className="min-h-[44px] justify-center">
    <Text className="text-primary text-xs">{label} ›</Text>
  </Pressable>;
}

function ConcertCard({ concert, today }: { concert: Concert; today: string }) {
  const past = concert.date < today;
  return <View testID={`concierto-${concert.id}`} className="gap-2 rounded-card bg-card p-3">
    <View className="flex-row items-start gap-2">
      <Text className="min-w-0 flex-1 font-bold text-[16px]">{concert.artist}</Text>
      <View className="rounded-control bg-secondary px-2 py-1"><Text className="text-xs">{ORIGIN_LABEL[concert.origin]}</Text></View>
    </View>
    {concert.tour ? <Text className="text-muted-foreground text-xs">{concert.tour}</Text> : null}
    <Text className="text-foreground">{concertDateLabel(concert.date, concert.time)}</Text>
    <Text className="text-foreground">{concert.city} · {concert.venue}</Text>
    <Text className={`font-semibold ${STATUS_TEXT[concert.status]}`}>{STATUS_LABEL[concert.status]}{past && concert.status !== "cancelado" ? " · fecha ya pasada" : ""}</Text>
    {concert.statusNote ? <Text className="text-muted-foreground text-xs">{concert.statusNote}</Text> : null}
    <View className="flex-row flex-wrap gap-x-4">
      <OutLink label={`Fuente: ${concert.primary.label}`} url={concert.primary.url} />
      {(concert.moreSources ?? []).map(source => <OutLink key={source.url} label={`${SOURCE_KIND_LABEL[source.kind]}: ${source.label}`} url={source.url} />)}
      {concert.tickets && concert.status !== "cancelado" ? <OutLink label={`Entradas: ${concert.tickets.label}`} url={concert.tickets.url} /> : null}
      {concert.social ? <OutLink label={`Respaldo: ${concert.social.label}`} url={concert.social.url} /> : null}
    </View>
    <Text className="text-muted-foreground text-xs">Verificado el {concertDateLabel(concert.verifiedOn, undefined).split(" · ")[0]}</Text>
  </View>;
}

export function ChileConcerts() {
  const [filter, setFilter] = useState<ConcertFilter>("todos");
  const today = useMemo(() => chileToday(), []);
  const all = useMemo(() => verifiedConcerts(CONCERTS), []);
  const visible = useMemo(() => filterConcerts(CONCERTS, filter, today), [filter, today]);
  return <View className="gap-3">
    <Text className="text-muted-foreground">Presentaciones oficiales en Chile de artistas japoneses y de K-pop. Solo se listan eventos respaldados por la productora, el recinto, el artista o la ticketera; no se incluyen tributos, covers ni rumores.</Text>
    <View className="flex-row flex-wrap gap-2">
      {CONCERT_FILTERS.map(option => <Button key={option.id} variant={filter === option.id ? "default" : "tinted"} accessibilityState={{ selected: filter === option.id }} onPress={() => setFilter(option.id)}>{option.label}</Button>)}
    </View>
    {visible.map(concert => <ConcertCard key={concert.id} concert={concert} today={today} />)}
    {!visible.length ? <View className="gap-2 rounded-card bg-card p-3">
      <Text className="font-semibold">{all.length ? "No hay conciertos verificados con este filtro." : "Todavía no hay conciertos verificados."}</Text>
      <Text className="text-muted-foreground text-xs">La lista se actualiza cuando una fuente oficial publica fecha y recinto. Mientras tanto puedes revisar directamente las fuentes de abajo.</Text>
    </View> : null}
    <View className="gap-1 rounded-card bg-card p-3">
      <Text className="font-semibold">Fuentes oficiales revisadas</Text>
      <Text className="text-muted-foreground text-xs">Última revisión: {concertDateLabel(CONCERTS_REVIEWED_ON, undefined).split(" · ")[0]}. La lista se revisa a mano y llega con las actualizaciones de la app; un cambio de fecha o una cancelación reciente puede tardar en aparecer. Confirma siempre en la fuente antes de comprar.</Text>
      <View className="flex-row flex-wrap gap-x-4">
        {CONCERT_SOURCES.map(source => <OutLink key={source.url} label={`${SOURCE_KIND_LABEL[source.kind]}: ${source.label}`} url={source.url} />)}
      </View>
    </View>
  </View>;
}
