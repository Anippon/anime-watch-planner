import { Text } from "@/components/ui/Text";
import { workMediaTitle } from "@/lib/work-media";
import { View } from "react-native";

export function WorkTitle({
  romaji, english, fallback, className = "", primaryClassName = "font-bold leading-snug",
  secondaryClassName = "text-[12px] text-muted-foreground",
}: {
  romaji?: string | null | undefined;
  english?: string | null | undefined;
  fallback: string;
  className?: string;
  primaryClassName?: string;
  secondaryClassName?: string;
}) {
  const titles = workMediaTitle(romaji, english, fallback);
  return (
    <View className={`min-w-0 gap-0 ${className}`.trim()}>
      <Text numberOfLines={2} className={primaryClassName}>{titles.primary}</Text>
      {titles.secondary ? <Text numberOfLines={1} className={secondaryClassName}>{titles.secondary}</Text> : null}
    </View>
  );
}
