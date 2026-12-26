import { useStore } from "@/lib/app-store";
import { useAnimeNotifications } from "@/lib/anime-notifications";

export function AnimeNotificationBridge() {
  const { state, today, ctx } = useStore();
  useAnimeNotifications(state, today, ctx);
  return null;
}
