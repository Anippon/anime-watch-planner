import { useEffect, useMemo, useRef } from "react";
import { AppState, Platform } from "react-native";
import { useStore } from "@/lib/app-store";
import { enrichLibraryDetails, libraryWorks } from "@/lib/local-catalog";

/** Quietly enriches a few saved anime details when the app opens or returns to foreground. */
export function AutomaticLibraryEnrichment() {
  const { state, ctx, status } = useStore();
  const library = useMemo(() => libraryWorks(state, ctx.live), [state, ctx.live]);
  const running = useRef(false);
  const lastStartedAt = useRef(0);

  useEffect(() => {
    if (Platform.OS !== "android" || status !== "ready" || !library.length) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const maybeStart = () => {
      if (running.current || Date.now() - lastStartedAt.current < 30 * 60 * 1000) return;
      timer = setTimeout(() => {
        if (AppState.currentState !== "active") return;
        lastStartedAt.current = Date.now();
        running.current = true;
        void enrichLibraryDetails(library, undefined, 4).catch(() => undefined).finally(() => { running.current = false; });
      }, 3500);
    };
    maybeStart();
    const subscription = AppState.addEventListener("change", next => { if (next === "active") maybeStart(); });
    return () => { if (timer) clearTimeout(timer); subscription.remove(); };
  }, [library, status]);

  return null;
}
