import { SignInButton, SignUpButton } from "@lovable.dev/lovable-auth-js";
import { createFileRoute, useRouter } from "@tanstack/react-router";
import { CalendarDays, Clock, Film, Library, Play, Plus, SlidersHorizontal } from "lucide-react";
import { useEffect, useState } from "react";

import { AddSheet } from "@/components/app/AddSheet";
import { CalendarView } from "@/components/app/CalendarView";
import { DetailSheet } from "@/components/app/DetailSheet";
import { BancaView, CollectionView, PendingView, SettingsView } from "@/components/app/Lists";
import { Button } from "@/components/ui/button";
import { lovable } from "@/integrations/lovable-client";
import { isValidISO, seasonOf } from "@/lib/schedule";
import { StoreProvider, useStore } from "@/lib/store";
import { cn } from "@/lib/utils";

const TABS = [
  { id: "calendario", label: "Calendario", icon: CalendarDays },
  { id: "banca", label: "Banca", icon: Library },
  { id: "pendientes", label: "Pendientes", icon: Clock },
  { id: "coleccion", label: "Colección", icon: Film },
  { id: "ajustes", label: "Ajustes", icon: SlidersHorizontal },
] as const;
type Tab = (typeof TABS)[number]["id"];

interface Search {
  tab?: Tab;
  d?: string;
  error?: string;
  error_description?: string;
}

export const Route = createFileRoute("/")({
  validateSearch: (search: Record<string, unknown>): Search => {
    const out: Search = {};
    const tab = search["tab"];
    const d = search["d"];
    const error = search["error"];
    const desc = search["error_description"];
    if (typeof tab === "string" && TABS.some((t) => t.id === tab)) out.tab = tab as Tab;
    if (isValidISO(d)) out.d = d;
    if (typeof error === "string") out.error = error;
    if (typeof desc === "string") out.error_description = desc;
    return out;
  },
  head: () => ({
    meta: [
      { title: "Mi anime — calendario de temporada" },
      { name: "description", content: "Tu calendario de anime, live action y películas: qué toca hoy, en qué episodio vas y avisos de retraso." },
      { property: "og:title", content: "Mi anime — calendario de temporada" },
      { property: "og:description", content: "Qué toca ver hoy, en qué episodio vas y avisos de retraso, ordenado por hype." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Index,
});

function Logo() {
  return (
    <span className="flex size-11 items-center justify-center rounded-2xl bg-primary text-primary-foreground">
      <Play className="size-5 fill-current" />
    </span>
  );
}

function SignedOut() {
  const router = useRouter();
  const { error, error_description } = Route.useSearch();
  const [msg, setMsg] = useState<string | null>(null);
  const props = { client: lovable.auth, callbackURL: "/", errorCallbackURL: "/", locale: "es", onSignedIn: () => { void router.invalidate(); }, onError: (e: Error) => setMsg(e.message) };
  return (
    <main className="mx-auto flex min-h-screen max-w-md flex-col justify-center gap-6 px-6">
      <Logo />
      <div>
        <h1 className="text-4xl font-extrabold tracking-tight">Mi anime</h1>
        <p className="mt-2 text-muted-foreground">Tu calendario de temporada: qué toca hoy, en qué episodio vas y avisos de retraso. Tu avance se guarda en tu cuenta.</p>
      </div>
      {(error || msg) && (
        <p role="alert" className="rounded-xl border border-destructive/50 bg-destructive/10 p-3 text-sm">
          No se completó el inicio de sesión. {error_description ?? msg ?? ""}
        </p>
      )}
      <div className="flex flex-wrap gap-2">
        <SignInButton {...props}>
          <Button size="lg">{error ? "Intentar de nuevo" : "Iniciar sesión"}</Button>
        </SignInButton>
        <SignUpButton {...props}>
          <Button size="lg" variant="secondary">Crear cuenta</Button>
        </SignUpButton>
      </div>
    </main>
  );
}

function Shell({ user }: { user: { name?: string | null; email?: string | null; image?: string | null } }) {
  const { today, busy, detailId } = useStore();
  const search = Route.useSearch();
  const navigate = Route.useNavigate();
  const tab = search.tab ?? "calendario";
  const date = search.d ?? today;
  const [adding, setAdding] = useState(false);
  const go = (patch: Search) => void navigate({ to: ".", search: (prev) => ({ ...prev, ...patch }), replace: true });

  return (
    <div className="mx-auto min-h-screen max-w-2xl pb-24">
      <header className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3 border-b px-4 py-3">
        <Logo />
        <div className="min-w-0">
          <p className="text-lg font-extrabold leading-tight">Mi anime</p>
          <p className="truncate text-xs font-semibold uppercase tracking-widest text-muted-foreground">
            {seasonOf(date).label}
            {busy ? " · actualizando…" : ""}
          </p>
        </div>
        <Button onClick={() => setAdding(true)}>
          <Plus /> Agregar
        </Button>
      </header>
      <main className="px-4 py-5">
        {tab === "calendario" && <CalendarView date={date} onDate={(d) => go({ d })} />}
        {tab === "banca" && <BancaView />}
        {tab === "pendientes" && <PendingView />}
        {tab === "coleccion" && <CollectionView onAdd={() => setAdding(true)} />}
        {tab === "ajustes" && <SettingsView user={user} />}
      </main>
      <nav aria-label="Secciones" className="fixed inset-x-0 bottom-0 z-40 border-t bg-background/95 backdrop-blur-sm">
        <div className="mx-auto grid max-w-2xl grid-cols-5">
          {TABS.map((t) => (
            <button
              key={t.id}
              type="button"
              aria-current={tab === t.id ? "page" : undefined}
              onClick={() => go({ tab: t.id })}
              className={cn("flex min-h-16 flex-col items-center justify-center gap-1 text-xs", tab === t.id ? "font-bold text-primary" : "text-muted-foreground")}
            >
              <t.icon className="size-6" />
              {t.label}
            </button>
          ))}
        </div>
      </nav>
      {detailId && <DetailSheet date={date} />}
      <AddSheet open={adding} onClose={() => setAdding(false)} />
    </div>
  );
}

function Index() {
  const { data: session, isPending } = lovable.auth.useSession();
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  if (!mounted || (isPending && !session)) return <div className="p-10 text-center text-sm text-muted-foreground">Cargando…</div>;
  if (!session) return <SignedOut />;
  return (
    <StoreProvider userId={session.user.id}>
      <Shell user={session.user} />
    </StoreProvider>
  );
}
