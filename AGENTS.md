<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.

## What Lovable manages

Rules outside this block are the project's own. Change the pieces below in
Lovable, not by hand. With the [Lovable MCP](https://mcp.lovable.dev)
connected, `send_message` asks Lovable to do it; otherwise ask the user to
use the editor.

- **Database.** Do not add or edit `supabase/migrations/` or `drizzle/`.
  Ask Lovable to change the schema.
- **Generated files.** Do not edit a file whose header says it is automatically
  generated.
- **AI gateway.** Keep model calls on Lovable's gateway, and keep
  `LOVABLE_API_KEY` out of browser code.
- **Connectors.** Lovable provides native connectors. `list_connectors` shows
  which are enabled; `get_connector_setup_url` only returns the dashboard link. When a
  connector is enabled, calls go through the connector gateway and need
  `LOVABLE_API_KEY`. When Lovable does not provide one, users can bring their
  own key and store it in Secrets.
- **Secrets.** Lovable manages them. Do not put secret values in the repo.
<!-- LOVABLE:END -->

## Project rules
- Calendar rules live in pure modules under `src/lib/` (`schedule`, `season`, `sync`, `anilist`, `sources`, `types`) with tests in `src/test/`; UI never re-implements them. Why: web and phone must agree.
- `expo/lib/{types,schedule,season,sync,anilist,sources,catchup}.ts` are copies of the `src/lib` files: edit `src/lib`, then re-copy. Why: Metro does not resolve files outside `expo/`.
- A user's whole calendar is one JSON document in `user_states.data`; the web reads it with the Cloud client (RLS), the phone only through `/api/public/state`. Why: one shape for both apps and installed builds.
- Live data (AniList, Jikan/MAL, TVmaze, iTunes) is fetched in the browser/phone and cached on the device, never stored as the source of truth. Why: public keyless APIs, no server cost.
- Temporary changes to the plan (catch-up sessions) live in their own field of the state document and never edit `series[].days` or quotas. Why: undo must not overwrite later edits.
- `normalizeState` (server) and `normalize` (phone) must carry every `UserState` field; add new fields to both and to `reconcile`. Why: a dropped field is silently deleted from the account on the next sync.
- Optional native modules on the phone load behind `requireOptionalNativeModule` in a `expo/lib` file; pure logic they need goes in a separate file with no native import so `bun test` can cover it.
- Secrets for third-party calls stay in server routes under `src/routes/api/public/`; the phone only sends the minimal, non-personal payload.
- After each development block, update `ROADMAP.md` (panel, per-phase breakdown, tests, commits, limits, next tasks) and commit it. Why: ChatGPT and Claude continue from it.
- MyAnimeList data comes first from the official API through `/api/public/mal*` (secret `MAL_CLIENT_ID`); phone code reaches it only via `expo/lib/mal-source.ts`, which returns `null` so callers fall back to Jikan. Why: Jikan is unreliable and the credential must not ship in the APK.
- Translations are cached by a hash of the canonical source text (`expo/lib/translate-core.ts`) and never expire; screens translate only through `translateText`, bulk work only through `enqueueTranslation`. Why: no re-translation of unchanged text, one queue.
- Translation providers are an ordered list in `expo/lib/translate.ts` (on-device first, online fallback); selection, durable storage and the queue stay pure in `translate-core.ts`/`translate-queue.ts` with injected storage. Why: bun tests cannot load native modules.
- Phone tests that mock `public-api` use `expo/tests/helpers/public-api-mock.ts`. Why: bun shares module mocks across test files.

## Preservar alcance y comportamiento existente
- Antes de cambiar código, identifica los archivos, componentes, assets y comportamientos que el pedido sí afecta. Mantén intactos los demás, aunque compartan pantalla o módulo.
- Los logos, archivos de marca, orden y reglas de streaming (incluidos Prime Video, HIDIVE, Crunchyroll, Netflix, Disney+ y HBO Max), así como controles manuales que Lorenzo haya pedido conservar, son superficies protegidas. No los redibujes, reemplaces, reordenes ni cambies su lógica si la solicitud no lo pide.
- Antes de editar módulos compartidos, revisa todos sus consumidores y el diff contra el estado actual de `main`. Evita refactors o limpiezas ajenas al objetivo.
- Al terminar, revisa cada archivo y asset modificado contra el alcance pedido. Si una superficie protegida cambió de forma incidental, revierte esa parte antes de publicar. No declares una OTA lista hasta que CI confirme regresión, tipos, firma y manifiesto.
- Si un cambio pedido requiere alterar una superficie protegida, explica el vínculo concreto y pregunta antes de ampliarlo. No sustituyas la intención del usuario por una decisión de diseño propia.
