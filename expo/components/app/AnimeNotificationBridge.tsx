import { useStore } from "@/lib/app-store";
import { useAnimeNotifications } from "@/lib/anime-notifications";

export function AnimeNotificationBridge() {
  const { state, today, ctx, toggleWatched } = useStore();
  useAnimeNotifications(state, today, ctx, (seriesId, episode) => toggleWatched(seriesId, episode));
  return null;
}
