import { RatingInput } from "@/components/ui/RatingInput";
import { Text } from "@/components/ui/Text";
import { RATING_CATEGORIES, readRating, scoreColor, type RatingCategory, type RatingTarget } from "@/lib/ratings";
import type { UserState } from "@/lib/types";
import { View } from "react-native";

export function RatingPanel({ state, target, id, onRate, compact = false }: {
  state: UserState | null;
  target: RatingTarget;
  id: string;
  onRate: (category: RatingCategory, score: number) => void;
  compact?: boolean;
}) {
  return <View className="gap-item rounded-card bg-card p-inset">
    <Text className="text-[17px] font-bold">Mi valoración</Text>
    <View className="flex-row items-center justify-between">
      <Text className="text-[15px]">General</Text>
      <Text className="font-bold" style={{ color: scoreColor(readRating(state, target, id)) }}>{readRating(state, target, id) ?? "—"}/10</Text>
    </View>
    <RatingInput value={readRating(state, target, id) ?? 0} max={10} half accessibilityLabel="Valoración general" onChange={(value) => onRate("general", value)} size={26} />
    {!compact ? <View className="gap-inline">
      {RATING_CATEGORIES.filter(([key]) => key !== "general").map(([key, label]) => {
        const category = key as RatingCategory;
        const value = readRating(state, target, id, category);
        return <View key={key} className="flex-row items-center gap-stack">
          <Text className="flex-1 text-[14px]">{label}</Text>
          <Text className="w-[40px] text-right font-semibold" style={{ color: scoreColor(value) }}>{value ?? "—"}</Text>
          <RatingInput value={value ?? 0} max={10} half accessibilityLabel={"Valoración de " + label} onChange={(score) => onRate(category, score)} size={20} gap={3} />
        </View>;
      })}
    </View> : null}
  </View>;
}
