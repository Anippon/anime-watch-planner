import { useState } from "react";
import { View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Button } from "@/components/ui/Button";
import { Text } from "@/components/ui/Text";
import { useStore } from "@/lib/app-store";
import { LovableAuthError, signIn } from "@/lib/lovable-auth-phone";

export function authMessage(error: unknown): string {
  if (!(error instanceof LovableAuthError)) return "Algo falló. Intenta de nuevo.";
  switch (error.code) {
    case "web_preview":
      return "El navegador bloqueó la ventana para entrar. Permite las ventanas emergentes e intenta de nuevo.";
    case "native_module_missing":
      return "Esta versión de la app es anterior al inicio de sesión. Instala la más reciente e intenta de nuevo.";
    case "not_configured":
      return "El inicio de sesión no está disponible en esta versión de la app.";
    case "network":
      return "No hay conexión con el servicio de cuentas. Revisa tu internet e intenta de nuevo.";
    default:
      return "No se completó el inicio de sesión. Intenta de nuevo.";
  }
}

export function Welcome() {
  const insets = useSafeAreaInsets();
  const { enterGuest } = useStore();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);
  return (
    <View className="flex-1 justify-end gap-item bg-background px-margin" style={{ paddingTop: insets.top + 32, paddingBottom: insets.bottom + 32 }}>
      <View className="flex-1 justify-center">
        <Text className="text-[40px] font-extrabold leading-[48px] text-primary">Mi anime</Text>
        <Text className="mt-stack text-[17px] leading-[24px] text-muted-foreground">Qué toca ver hoy, en qué episodio vas y avisos de retraso. Con tu cuenta, tu avance es el mismo en la web y en el teléfono.</Text>
      </View>
      {error ? <Text accessibilityRole="alert" className="text-[15px] text-destructive">{authMessage(error)}</Text> : null}
      <Button
        disabled={busy}
        onPress={() => {
          setBusy(true);
          setError(null);
          signIn().then(() => setBusy(false), (e: unknown) => {
            setError(e);
            setBusy(false);
          });
        }}
      >
        {busy ? "Abriendo…" : "Iniciar sesión"}
      </Button>
      <Button variant="ghost" disabled={busy} onPress={enterGuest}>
        Seguir sin cuenta
      </Button>
    </View>
  );
}
