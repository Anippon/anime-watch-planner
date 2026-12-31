// Estado real de la red del teléfono (no se infiere de que falle una API).
import { requireOptionalNativeModule } from "expo";
import { useSyncExternalStore } from "react";
import { Platform } from "react-native";
import type * as NetworkModule from "expo-network";

const Network: typeof NetworkModule | null = Platform.OS !== "web" && requireOptionalNativeModule("ExpoNetwork") ? require("expo-network") : null;

import { connectivityFrom, type Connectivity } from "./connectivity-state";
export type { Connectivity } from "./connectivity-state";
export const connectivityAvailable = !!Network;
let current: Connectivity = { known: false, online: true, wifi: false, changedAt: 0 };
const listeners = new Set<() => void>();
let started = false;

function receive(state: Parameters<typeof connectivityFrom>[0]) {
  const next = connectivityFrom(state, Date.now(), current);
  if (next === current) return;
  current = next;
  listeners.forEach((fn) => fn());
}
export function startConnectivity() {
  if (started || !Network) return;
  started = true;
  void Network.getNetworkStateAsync().then(receive).catch(() => undefined);
  try { Network.addNetworkStateListener(receive); } catch { /* Sin eventos: queda el estado inicial. */ }
}
export const getConnectivity = () => current;
/** true solo cuando el teléfono confirma que no hay red. */
export const deviceOffline = () => current.known && !current.online;
export function subscribeConnectivity(fn: () => void) {
  startConnectivity();
  listeners.add(fn);
  return () => { listeners.delete(fn); };
}
export function useConnectivity(): Connectivity {
  return useSyncExternalStore(subscribeConnectivity, getConnectivity, getConnectivity);
}
