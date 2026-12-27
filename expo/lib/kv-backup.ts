// Segundo almacenamiento del teléfono (AsyncStorage) para lo que no debe perderse si SQLite falla o no está disponible.
import AsyncStorage from "@react-native-async-storage/async-storage";
import type { Kv } from "./translate-core";

export const backupKv: Kv & { remove: (key: string) => Promise<void>; count: (prefix: string) => Promise<number> } = {
  async get(key) { try { const v = await AsyncStorage.getItem(key); return v == null ? undefined : JSON.parse(v); } catch { return undefined; } },
  async put(key, value) {
    try {
      const json = JSON.stringify(value);
      await AsyncStorage.setItem(key, json);
      return (await AsyncStorage.getItem(key)) === json;
    } catch { return false; }
  },
  async remove(key) { await AsyncStorage.removeItem(key).catch(() => undefined); },
  async count(prefix) { try { return (await AsyncStorage.getAllKeys()).filter((k) => k.startsWith(prefix)).length; } catch { return 0; } },
};
