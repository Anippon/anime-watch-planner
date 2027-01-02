import { useEffect, useMemo, useState } from "react";
import { ActivityIndicator, Pressable, ScrollView, View } from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import * as WebBrowser from "expo-web-browser";
import { Image } from "expo-image";
import { Button } from "@/components/ui/Button";
import { Text } from "@/components/ui/Text";
import { useThemeColors } from "@/lib/theme";
import { readAnimeNewsItem, type LiveChartFeedItem } from "@/lib/livechart-feed";
import { geminiTranslationUsage, savedTranslation, translateText } from "@/lib/translate";
import { requireNetwork } from "@/lib/network-policy";
import { decodeEntities } from "@/lib/translate-core";

const ALLOWED_HOSTS = ["livechart.me", "animenewsnetwork.com", "crunchyroll.com", "crunchyrollsvc.com", "animecorner.me", "animeanime.jp", "mantan-web.jp", "natalie.mu"];
const cleanHtml = (value: string) => decodeEntities(value
  .replace(/<!--[\s\S]*?-->/g, " ")
  .replace(/<(script|style|noscript|svg|header|footer|nav|aside)\b[^>]*>[\s\S]*?<\/\1\s*>/gi, " ")
  .replace(/<br\s*\/?\s*>/gi, "\n")
  .replace(/<\/(p|h[1-6]|li|blockquote)\s*>/gi, "\n\n")
  .replace(/<[^>]+>/g, " ")
  .replace(/&nbsp;/gi, " ")
  .replace(/[ \t]+/g, " ")
  .replace(/\n[ \t]+/g, "\n")
  .replace(/\n{3,}/g, "\n\n")
  .trim());

function extractArticle(html: string, fallback: string) {
  const scoped = /<article\b[^>]*>([\s\S]*?)<\/article\s*>/i.exec(html)?.[1]
    || /<main\b[^>]*>([\s\S]*?)<\/main\s*>/i.exec(html)?.[1]
    || html;
  const paragraphs = [...scoped.matchAll(/<(p|h[2-4])\b[^>]*>([\s\S]*?)<\/\1\s*>/gi)]
    .map(match => cleanHtml(match[2]))
    .filter(text => text.length >= 45);
  const unique = [...new Set(paragraphs)];
  const text = unique.join("\n\n").slice(0, 60000);
  return text.length >= Math.min(180, fallback.trim().length) ? text : fallback.trim();
}

async function fetchArticle(item: LiveChartFeedItem) {
  const url = new URL(item.link);
  const host = url.hostname.toLowerCase();
  if (url.protocol !== "https:" || !ALLOWED_HOSTS.some(domain => host === domain || host.endsWith("." + domain))) {
    throw new Error("Esta fuente no está habilitada para cargar el artículo dentro de la app.");
  }
  await requireNetwork();
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 16000);
  try {
    const response = await fetch(item.link, { headers: { Accept: "text/html,application/xhtml+xml" }, signal: controller.signal });
    if (!response.ok) throw new Error("La fuente no entregó el artículo completo.");
    const html = (await response.text()).slice(0, 1_500_000);
    return extractArticle(html, item.summary || item.title);
  } finally {
    clearTimeout(timer);
  }
}

export default function NewsArticleScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ id?: string | string[] }>();
  const colors = useThemeColors();
  const id = Array.isArray(params.id) ? params.id[0] : params.id;
  const [item, setItem] = useState<LiveChartFeedItem>();
  const [article, setArticle] = useState("");
  const [translated, setTranslated] = useState("");
  const [loading, setLoading] = useState(true);
  const [translationBusy, setTranslationBusy] = useState(false);
  const [error, setError] = useState("");
  const [translationError, setTranslationError] = useState("");
  const [translationNotice, setTranslationNotice] = useState("");
  const [translationProvider, setTranslationProvider] = useState("");
  const [usage, setUsage] = useState<{ calls: number; remaining?: number }>();

  useEffect(() => {
    let active = true;
    async function load() {
      if (!id) { setError("No se encontró esta noticia."); setLoading(false); return; }
      const saved = await readAnimeNewsItem(id);
      if (!active) return;
      if (!saved) { setError("La noticia guardada ya no está disponible. Vuelve a abrirla desde Noticias."); setLoading(false); return; }
      setItem(saved);
      setArticle(saved.summary || saved.title);
      try {
        const body = await fetchArticle(saved);
        if (active && body.trim()) setArticle(body);
      } catch {
        // El resumen RSS permanece disponible y también se puede traducir si el sitio no permite lectura embebida.
      } finally {
        if (active) setLoading(false);
      }
    }
    void load();
    return () => { active = false; };
  }, [id]);

  const words = useMemo(() => article.trim().split(/\s+/).filter(Boolean).length, [article]);
  async function translateArticle() {
    if (!item || !article.trim()) return;
    setTranslationBusy(true); setTranslationError(""); setTranslationNotice("");
    try {
      const cached = await savedTranslation(article);
      let result = cached && !translated ? cached : null;
      if (!result) {
        try {
          result = await translateText(article, [item.title], { provider: "gemini", force: !!translated });
        } catch (geminiError) {
          setTranslationNotice("Gemini no está disponible o alcanzó su cuota. Probando el traductor del teléfono y su respaldo en línea…");
          result = await translateText(article, [item.title], { force: !!translated });
          if (result && !("original" in result)) setTranslationNotice("La traducción se hizo con " + result.provider + " porque Gemini no pudo completar el artículo.");
          else if (geminiError instanceof Error) throw new Error(geminiError.message);
        }
      }
      if (!result || "original" in result) throw new Error("El texto ya está en español o no se pudo traducir.");
      setTranslated(result.text);
      setTranslationProvider(result.provider);
    } catch (e) {
      setTranslationError(e instanceof Error ? e.message : "No se pudo traducir la noticia.");
    } finally {
      const meter = await geminiTranslationUsage().catch(() => undefined);
      if (meter) setUsage({ calls: meter.confirmedCalls, remaining: meter.lastRemaining });
      setTranslationBusy(false);
    }
  }

  if (!item) return <View className="flex-1 items-center justify-center bg-background p-6"><ActivityIndicator/><Text className="mt-3 text-muted-foreground">{error || "Abriendo noticia…"}</Text><Button variant="ghost" onPress={() => router.back()}>Volver</Button></View>;

  return <View className="flex-1 bg-background">
    <ScrollView contentContainerStyle={{ padding: 16, gap: 14 }}>
      <Pressable accessibilityRole="button" onPress={() => router.back()} className="min-h-[44px] flex-row items-center gap-3">
        <Text className="text-[24px]">‹</Text><Text className="font-bold text-[20px]">Noticia</Text>
      </Pressable>
      {item.image ? <Image source={{ uri: item.image }} contentFit="cover" accessibilityLabel={`Imagen: ${item.title}`} style={{ width: 112, height: 112, borderRadius: 16, alignSelf: "flex-start" }} /> : null}
      <Text variant="subtitle">{item.title}</Text>
      <Text className="text-muted-foreground text-xs">{item.source} · {item.publishedAt ? new Date(item.publishedAt).toLocaleString("es-CL", { dateStyle: "medium", timeStyle: "short" }) : "Fecha no indicada"}</Text>
      <View className="flex-row flex-wrap gap-2">
        <Button disabled={translationBusy || loading} onPress={() => void translateArticle()}>{translationBusy ? "Traduciendo noticia…" : translated ? "Rehacer traducción" : "Traducir al español"}</Button>
        <Button variant="tinted" onPress={() => void WebBrowser.openBrowserAsync(item.link)}>Abrir artículo original</Button>
      </View>
      {loading ? <View className="flex-row items-center gap-2"><ActivityIndicator color={colors.primary}/><Text className="text-muted-foreground">Cargando el texto desde la fuente…</Text></View> : null}
      <Text className="text-muted-foreground text-xs">{words} palabras disponibles para lectura y traducción{article === (item.summary || item.title) ? " · se está usando el resumen del feed" : ""}</Text>
      {translationNotice ? <Text className="text-muted-foreground">{translationNotice}</Text> : null}
      {translationError ? <Text accessibilityRole="alert" className="text-destructive">{translationError}</Text> : null}
      {translated ? <View className="gap-2 rounded-card bg-card p-4"><Text variant="subtitle">Traducción al español</Text><Text>{translated}</Text>{translationProvider ? <Text className="text-muted-foreground text-xs">Proveedor: {translationProvider}</Text> : null}{usage ? <Text className="text-muted-foreground text-xs">Gemini · {usage.calls} solicitudes de traducción confirmadas hoy{usage.remaining !== undefined ? ` · ${usage.remaining} restantes según el servidor` : ""}</Text> : null}</View> : null}
      <View className="gap-2 rounded-card bg-card p-4"><Text variant="subtitle">Texto original</Text><Text>{article}</Text></View>
      <Text className="text-muted-foreground text-xs">La noticia se lee dentro de la app. El artículo original se conserva y la traducción queda guardada en el teléfono para este texto.</Text>
    </ScrollView>
  </View>;
}
