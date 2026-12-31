export interface Connectivity {
  /** false mientras el teléfono no informa su estado (o la compilación no trae el módulo). */
  known: boolean;
  online: boolean;
  wifi: boolean;
  changedAt: number;
}
export function connectivityFrom(state: { isConnected?: boolean; isInternetReachable?: boolean; type?: unknown }, now: number, previous: Connectivity): Connectivity {
  const online = state.isConnected !== false && state.isInternetReachable !== false;
  const type = String(state.type ?? "");
  const wifi = type === "WIFI" || type === "ETHERNET";
  if (previous.known && previous.online === online && previous.wifi === wifi) return previous;
  return { known: true, online, wifi, changedAt: now };
}
