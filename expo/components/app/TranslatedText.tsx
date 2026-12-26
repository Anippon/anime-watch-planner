import { useEffect, useState } from "react";
import { View } from "react-native";

import { Button } from "@/components/ui/Button";
import { Text } from "@/components/ui/Text";
import { useToast } from "@/components/ui/Toast";
import { copyText } from "@/lib/clipboard";
import { savedTranslation, translateText, translationSettings, type TranslationEntry } from "@/lib/translate";
import { canonicalText, detectLang } from "@/lib/translate-core";

/**
 * Texto informativo en español: primero el resumen oficial o propio en español si existe, luego la traducción guardada,
 * y solo si falta se pide una traducción automática (una vez por versión del texto original).
 */
export function TranslatedText({ text, spanish, spanishLabel = "Resumen en español", source, names = [] }: { text?: string | null; spanish?: string | null; spanishLabel?: string; source?: string; names?: string[] }) {
  const toast = useToast();
  const original = text ? canonicalText(text) : "";
  const alreadySpanish = !!original && detectLang(original) === "es";
  const [entry, setEntry] = useState<TranslationEntry>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [showOriginal, setShowOriginal] = useState(false);
  const run = async () => {
    if (!original || busy) return;
    setBusy(true); setError("");
    try { const r = await translateText(original, names); if (r) setEntry(r); }
    catch (e) { setError(/Límite diario/.test(String(e)) ? "Se alcanzó el límite diario del traductor gratuito. Mañana continúa solo." : "No se pudo traducir ahora. El texto original sigue disponible."); }
    finally { setBusy(false); }
  };
  useEffect(() => {
    let on = true;
    setEntry(undefined); setError(""); setShowOriginal(false);
    if (!original || spanish || alreadySpanish) return;
    void (async () => {
      const saved = await savedTranslation(original);
      if (!on) return;
      if (saved) { setEntry(saved); return; }
      // Traducción automática solo si el usuario la tiene activada; la precarga suele haberla dejado lista.
      if ((await translationSettings()).auto && on) void run();
    })();
    return () => { on = false; };
    // Solo depende del texto: `run` usa el mismo texto.
  }, [original, spanish, alreadySpanish]);

  if (!original && !spanish) return null;
  const translated = spanish ?? entry?.text;
  const showing = translated && !showOriginal ? translated : original || translated || "";
  const label = translated && !showOriginal
    ? spanish ? spanishLabel : `Traducción automática (${entry!.provider}) · puede contener errores`
    : alreadySpanish ? "Texto en español de la fuente" : `Texto original${source ? " de " + source : ""}`;
  const copy = (value: string, what: string) => void copyText(value).then((ok) => { if (ok) toast.show({ message: what + " copiado" }); });
  return (
    <View className="gap-inline">
      <Text className="text-[12px] text-muted-foreground">{label}</Text>
      <Text selectable className="text-[15px] leading-6">{showing}</Text>
      {busy ? <Text className="text-[13px] text-muted-foreground">Traduciendo al español…</Text> : null}
      {error ? <Text accessibilityRole="alert" className="text-[13px] text-muted-foreground">{error}</Text> : null}
      <View className="flex-row flex-wrap gap-inline">
        {!translated && original && !alreadySpanish && !busy ? <Button variant="tinted" onPress={() => void run()}>{error ? "Reintentar traducción" : "Traducir al español"}</Button> : null}
        {translated && original ? <Button variant="tinted" onPress={() => setShowOriginal((v) => !v)}>{showOriginal ? "Ver en español" : "Ver original"}</Button> : null}
        {original ? <Button variant="ghost" onPress={() => copy(original, "Texto original")}>Copiar original</Button> : null}
        {translated ? <Button variant="ghost" onPress={() => copy(translated, "Texto en español")}>Copiar español</Button> : null}
      </View>
    </View>
  );
}
