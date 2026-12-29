import { useEffect, useState } from "react";
import { Pressable, Text, TextInput, type ColorValue, StyleSheet, View } from "react-native";

import { useThemeColors } from "@/lib/theme";

export type RatingGlyph = { empty: string; full: string; noun: string };
export const ratingGlyphs = {
  star: { empty: "star", full: "star.fill", noun: "stars" },
  glass: { empty: "wineglass", full: "wineglass.fill", noun: "glasses" },
  drop: { empty: "drop", full: "drop.fill", noun: "drops" },
  heart: { empty: "heart", full: "heart.fill", noun: "hearts" },
  circle: { empty: "circle", full: "circle.fill", noun: "circles" },
};

export type RatingInputProps = {
  /** 0 means not rated. Other values are entered with two decimals. */
  value: number;
  onChange: (value: number) => void;
  accessibilityLabel: string;
  max?: number;
  glyph?: RatingGlyph;
  half?: boolean;
  size?: number;
  gap?: number;
  tint?: ColorValue;
  describe?: (value: number) => string;
};

function formatted(value: number) {
  return value <= 0 ? "" : value.toFixed(2).replace(".", ",");
}

export function RatingInput({ value, onChange, accessibilityLabel, max = 10, tint, describe }: RatingInputProps) {
  const colors = useThemeColors();
  const [draft, setDraft] = useState(formatted(value));
  useEffect(() => setDraft(formatted(value)), [value]);

  const commit = (text: string) => {
    const normalized = text.trim().replace(",", ".");
    if (!normalized) {
      setDraft("");
      if (value !== 0) onChange(0);
      return;
    }
    const parsed = Number(normalized);
    if (!Number.isFinite(parsed)) {
      setDraft(formatted(value));
      return;
    }
    const next = Math.round(Math.min(max, Math.max(0, parsed)) * 100) / 100;
    setDraft(formatted(next));
    if (next !== value) onChange(next);
  };

  const spoken = value > 0
    ? (describe ? describe(value) : `${formatted(value)} de ${max}`)
    : "Sin valorar";

  return (
    <View style={styles.row}>
      <TextInput
        accessibilityLabel={accessibilityLabel}
        accessibilityValue={{ text: spoken }}
        accessibilityHint={`Ingresa una nota entre 0 y ${max}, por ejemplo 6,67`}
        keyboardType="decimal-pad"
        inputMode="decimal"
        value={draft}
        onChangeText={(text) => {
          const clean = text.replace(/[^0-9,.]/g, "").replace(/([,.].*)[,.]/g, "$1").replace(/([,.][0-9]{0,2}).*/g, "$1");
          setDraft(clean);
        }}
        onBlur={() => commit(draft)}
        onSubmitEditing={() => commit(draft)}
        placeholder="x,xx"
        placeholderTextColor="#9ca3af"
        style={[styles.input, { color: colors.foreground, borderColor: colors.border, backgroundColor: colors.card, borderLeftColor: tint ?? colors.primary }]}
        returnKeyType="done"
        selectTextOnFocus
      />
      <Text style={[styles.scale, { color: colors.mutedForeground }]}>/ {max}</Text>
      {value > 0 ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Quitar valoración"
          hitSlop={8}
          onPress={() => { setDraft(""); onChange(0); }}
          style={styles.clearButton}
        >
          <Text style={styles.clearText}>Quitar nota</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "center", gap: 8 },
  input: { width: 94, height: 44, borderWidth: 1, borderLeftWidth: 4, borderRadius: 12, paddingHorizontal: 10, fontSize: 18, fontVariant: ["tabular-nums"], textAlign: "center" },
  scale: { fontSize: 14 },
  clearButton: { minHeight: 36, justifyContent: "center", paddingHorizontal: 8, borderRadius: 8, backgroundColor: "rgba(156,163,175,0.12)" },
  clearText: { color: "#9ca3af", fontSize: 11, fontWeight: "600" },
});
