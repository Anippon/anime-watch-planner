import { useEffect, useRef } from "react";
import { useWindowDimensions } from "react-native";

import { useStore } from "@/lib/app-store";
import { autoDiagnose } from "@/lib/diagnostics";

/** Diagnóstico automático: se ejecuta solo, una vez al día, cuando la app ya cargó. */
export function DiagnosticsBridge() {
  const store = useStore();
  const win = useWindowDimensions();
  const latest = useRef({ store, win });
  latest.current = { store, win };
  const ready = store.status === "ready" && !!store.state;
  useEffect(() => {
    if (!ready) return;
    const timer = setTimeout(() => {
      const { store: s, win: w } = latest.current;
      if (!s.state) return;
      void autoDiagnose(s.state, s.ctx, { today: s.today, pending: s.pending, syncError: s.syncError, diskError: s.diskError, offline: s.offline, window: { width: w.width, height: w.height, fontScale: w.fontScale }, canReport: s.mode === "account" && !s.offline }).catch(() => undefined);
    }, 20000);
    return () => clearTimeout(timer);
  }, [ready, store.today]);
  return null;
}
