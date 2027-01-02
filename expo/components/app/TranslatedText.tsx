import { useEffect, useState } from "react";
import { View } from "react-native";

import { Button } from "@/components/ui/Button";
import { Text } from "@/components/ui/Text";
import { useToast } from "@/components/ui/Toast";
import { copyText } from "@/lib/clipboard";
import { AI_TRANSLATION_PROVIDER, savedTranslation, translateText, translationSettings, type TranslationResult } from "@/lib/translate";
import { canonicalText, detectLang, NoProviderError } from "@/lib/translate-core";

/**
 * Texto informativo en español: primero el resumen oficial o propio en español si existe, luego la traducción guardada,
 * y solo si falta se pide una traducción automática (una vez por versión del texto original).
 */
export function TranslatedText({ text, spanish, spanishLabel = "Resumen en español", source, names = [] }: { text?: string | null; spanish?: string | null; spanishLabel?: string; source?: string; names?: string[] }) {
  const toast = useToast();
  const original = text ? canonicalText(text) : "";
  const alreadySpanish = !!original && detectLang(original) === "es";
  const [entry, setEntry] = useState<TranslationResult>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [showOriginal, setShowOriginal] = useState(false);
  const run = async (force = false) => {
    if (!original || busy) return;
    setBusy(true); setError("");
    try { const r = await translateText(original, names, { force }); if (r) { setEntry(r); setShowOriginal(false); } }
    // Si rehacer falla, la traducción anterior sigue guardada y a la vista.
    catch (e) { setError(e instanceof NoProviderError ? e.message : "No se pudo traducir ahora. El texto original sigue disponible."); }
    finally { setBusy(false); }
  };
  useEffect(() => {
    let on = true;
    setEntry(undefined); setError(""); setShowOriginal(false);
    if (!original || spanish || alreadySpanish) return;
    void (async () => {
      const saved = await savedTranslation(original);
      if (!on) return;
      if (saved?.provider === AI_TRANSLATION_PROVIDER) { setEntry(saved); return; }
      // Una traducción antigua de Google/MyMemory no se muestra. Se reemplaza por IA y, si no está disponible,
      // permanece visible el texto original hasta que se pueda volver a intentar.
      if ((await translationSettings()).auto && on) void run(!!saved);
    })();
    return () => { on = false; };
    // Solo depende del texto: `run` usa el mismo texto.
  }, [original, spanish, alreadySpanish]);

  if (!original && !spanish) return null;
  const translated = spanish ?? entry?.text;
  const showing = translated && !showOriginal ? translated : original || translated || "";
  const label = translated && !showOriginal
    ? spanish ? spanishLabel : `Traducción con IA integrada (${entry!.provider}) · puede contener errores`
    : alreadySpanish ? "Texto en español de la fuente" : `Texto original${source ? " de " + source : ""}`;
  const copy = (value: string, what: string) => void copyText(value).then((ok) => { if (ok) toast.show({ message: what + " copiado" }); });
  return (
    <View className="gap-inline">
      <Text className="text-[12px] text-muted-foreground">{label}</Text>
      <Text selectable className="text-[15px] leading-6">{showing}</Text>
      {busy ? <Text className="text-[13px] text-muted-foreground">Traduciendo al español…</Text> : null}
      {entry?.unsaved && !showOriginal ? <Text accessibilityRole="alert" className="text-[13px] text-muted-foreground">No se pudo guardar esta traducción en el teléfono; se volverá a traducir la próxima vez. Revisa Ajustes → Idioma → Comprobar almacenamiento.</Text> : null}
      {error ? <Text accessibilityRole="alert" className="text-[13px] text-muted-foreground">{error}</Text> : null}
      <View className="flex-row flex-wrap gap-inline">
        {!translated && original && !alreadySpanish && !busy ? <Button variant="tinted" onPress={() => void run()}>{error ? "Reintentar traducción" : "Traducir al español"}</Button> : null}
        {translated && original ? <Button variant="tinted" onPress={() => setShowOriginal((v) => !v)}>{showOriginal ? "Ver en español" : "Ver original"}</Button> : null}
        {entry && !spanish && !busy ? <Button variant="ghost" onPress={() => void run(true)}>Volver a traducir</Button> : null}
        {original ? <Button variant="ghost" onPress={() => copy(original, "Texto original")}>Copiar original</Button> : null}
        {translated ? <Button variant="ghost" onPress={() => copy(translated, "Texto en español")}>Copiar español</Button> : null}
      </View>
    </View>
  );
}
