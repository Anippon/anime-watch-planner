import { createFileRoute } from "@tanstack/react-router";

import { apiError, apiHandlers, apiPost } from "@/lib/api-route";
import { IssueReport, IssueReportResult } from "@/lib/api-schemas/issue-report";

const LABEL = "app-diagnostico";
// Sin saltos de línea, menciones ni formato: el texto llega de un teléfono.
const plain = (s: string) => s.replace(/[\x00-\x1f\x7f`@<>\[\]\\*_|~!]/g, " ").replace(/\s+/g, " ").trim();
const DETAIL_MARK = "<!-- app-diagnostico-v2 -->";
function coverUrl(raw?:string) {
  if (!raw) return "";
  try {
    const u=new URL(raw);
    if(u.protocol!=="https:"||u.username||u.password||!["cdn.myanimelist.net","myanimelist.net","s4.anilist.co","s3.anilist.co","images.anilist.co","media.kitsu.io","media.kitsu.app","cdn.anime-planet.com","static.anime-planet.com"].includes(u.hostname))return "";
    return (u.origin+u.pathname).replace(/[@\[\]`<>]/g,c=>encodeURIComponent(c));
  } catch {return "";}
}

interface GitHubIssue { number: number; title: string; html_url: string; updated_at?: string; body?: string | null; pull_request?: unknown }
const DAY = 86400000;

export const Route = createFileRoute("/api/public/report-issues")({
  server: {
    handlers: apiHandlers(
      apiPost({
        name: "reportIssues",
        input: IssueReport,
        output: IssueReportResult,
        handler: async ({ input }) => {
          // El token vive solo en el servidor; la app nunca lo recibe.
          const token = process.env["GITHUB_ISSUES_TOKEN"];
          const repo = process.env["GITHUB_ISSUES_REPO"] ?? "Anippon/anime-watch-planner";
          if (!token || !/^[\w.-]+\/[\w.-]+$/.test(repo)) return { configured: false, created: 0, updated: 0, url: null };
          const gh = async (path: string, init?: RequestInit) => {
            const res = await fetch(`https://api.github.com/repos/${repo}${path}`, {
              ...init,
              headers: { Authorization: `Bearer ${token}`, Accept: "application/vnd.github+json", "X-GitHub-Api-Version": "2022-11-28", "User-Agent": "anime-watch-planner", "Content-Type": "application/json" },
            });
            if (!res.ok) {
              console.error("GitHub Issues", res.status, path);
              throw apiError(502, "GitHub no aceptó el reporte");
            }
            return res.json() as Promise<unknown>;
          };
          if (input.feedback) {
            const metadata = await gh("") as { private?: boolean };
            if (repo.toLowerCase() !== "anippon/anime-watch-planner" || metadata.private !== true) {
              throw apiError(403, "Los reportes manuales y sus capturas requieren el repositorio privado autorizado");
            }
            const attachments: string[] = [];
            for (const [index, image] of input.feedback.images.entries()) {
              const extension = image.contentType === "image/png" ? "png" : image.contentType === "image/webp" ? "webp" : "jpg";
              const path = `feedback-attachments/${Date.now()}-${crypto.randomUUID()}-${index + 1}.${extension}`;
              await gh(`/contents/${path}`, { method: "PUT", body: JSON.stringify({ message: "Add private Android feedback screenshot", content: image.base64, branch: "main" }) });
              attachments.push(`![Captura ${index + 1}](https://github.com/${repo}/blob/main/${path}?raw=1)`);
            }
            const cleanDescription = input.feedback.description.replace(/[\\x00-\\x08\\x0B\\x0C\\x0E-\\x1F\\x7F]/g, "").replace(/</g, "&lt;").replace(/>/g, "&gt;").trim();
            const body = [
              "## Reporte enviado desde Anime Watch Planner para Android", "",
              "### Descripción del usuario", cleanDescription, "",
              "### Contexto técnico",
              `- Versión de la app: ${plain(input.appVersion) || "desconocida"}`,
              `- Plataforma: ${plain(input.platform) || "Android"}`,
              `- Pantalla: ${plain(input.feedback.screen ?? "No indicada")}`,
              `- Runtime OTA: ${plain(input.feedback.runtimeVersion ?? "No disponible")}`,
              `- Update ID: ${plain(input.feedback.updateId ?? "No disponible")}`,
              `- Dispositivo: ${plain(input.feedback.device ?? "Android")}`, "",
              "### Capturas", attachments.length ? attachments.join("\\n\\n") : "El usuario no adjuntó capturas.", "",
              "_Informe manual. No incluye correo, credenciales, cookies, tokens ni identificadores de cuenta._",
            ].join("\\n");
            const made = await gh("/issues", { method: "POST", body: JSON.stringify({
              title: `[feedback] ${plain(input.feedback.title).slice(0, 100) || "Reporte Android"}`,
              body, labels: [LABEL],
            }) }) as GitHubIssue;
            return { configured: true, created: 1, updated: 0, url: made.html_url };
          }
          // Los títulos de la biblioteca solo pueden llegar al repositorio privado autorizado.
          const detailed = input.issues.some(i=>i.cases?.length);
          if(detailed){
            if(repo.toLowerCase()!=="anippon/anime-watch-planner")throw apiError(403,"Repositorio de diagnóstico no autorizado");
            const metadata=await gh("") as {private?:boolean};
            if(metadata.private!==true)throw apiError(403,"El repositorio de diagnóstico debe ser privado");
          }
          const listOpen = async () => {
            const all: GitHubIssue[] = [];
            for (let page = 1; page <= 3; page++) {
              const batch = (await gh(`/issues?state=open&sort=created&direction=desc&per_page=100&page=${page}`)) as GitHubIssue[];
              all.push(...batch);
              if (batch.length < 100) break;
            }
            return all.filter((i) => !i.pull_request && i.title.startsWith("[app:"));
          };
          const listed = (await listOpen()).sort((x, y) => x.number - y.number);
          // La lista de GitHub se actualiza con unos segundos de retraso, así que dos envíos muy seguidos pueden crear la misma incidencia.
          // Se repara sola: en cada envío se conserva la más antigua de cada tipo y se cierran las repetidas.
          const open: GitHubIssue[] = [];
          for (const i of listed) {
            const tag = /^\[app:[\w-]+\]/.exec(i.title)?.[0];
            if (tag && open.some((o) => o.title.startsWith(tag))) await gh(`/issues/${i.number}`, { method: "PATCH", body: JSON.stringify({ state: "closed", state_reason: "not_planned" }) });
            else open.push(i);
          }
          const context = `Versión ${plain(input.appVersion) || "?"} · ${plain(input.platform) || "?"}${input.persistent ? " · incidencia persistente (3 o más días)" : ""}`;
          let created = 0, updated = 0, url: string | null = null;
          // Una entrada por tipo: la lista cerrada de tipos limita cuántas incidencias pueden existir.
          const unique = [...new Map(input.issues.map((i) => [i.type, i])).values()];
          for (const issue of unique) {
            const prefix = `[app:${issue.type}]`;
            const cases=issue.cases??[];
            const lines:string[] = [];
            let length=0;
            for(const c of cases){
              const url=coverUrl(c.url);
              const line = `- ${plain(c.title??"Incidencia técnica")}${c.format?" · "+plain(c.format):""}${c.season?" · "+plain(c.season):""}${c.malId?" · MAL "+c.malId:""}${c.anilistId?" · AniList "+c.anilistId:""}: ${plain(c.reason)}${c.screen?" · Pantalla: "+plain(c.screen):""}${c.source?" · Fuente: "+plain(c.source):""}${c.state?" · Estado: "+plain(c.state):""}${c.first?" · Primera detección: "+plain(c.first):""}${c.last?" · Última detección: "+plain(c.last):""}${url?" · Portada: "+url:""}${c.at?" · Fecha: "+plain(c.at):""}${c.attempts?.length?" · Intentos: "+c.attempts.map(plain).join("; "):""}${c.result?" · Resultado: "+plain(c.result):""}`;
              if(length+line.length>55000)break;
              lines.push(line);length+=line.length+1;
            }
            const detail = lines.length ? `\n\n${DETAIL_MARK}\n### Casos individuales (Cuenta → Diagnóstico)\n${lines.join("\n")}${issue.count>lines.length?`\n\n${issue.count-lines.length} casos adicionales no incluidos por límite del informe.`:""}` : "";
            const body = `**${plain(issue.title)}**\n\n- Gravedad: ${issue.severity}\n- Casos detectados: ${issue.count}\n- ${context}${issue.evidence ? `\n- Evidencia técnica: ${plain(issue.evidence)}` : ""}${detail}\n\n_Reporte de diagnóstico. No incluye credenciales, correo, cookies ni datos de sesión._`;
            const existing = open.find((i) => i.title.startsWith(prefix));
            if (existing) {
              url ??= existing.html_url;
              // Upgrade once: old summaries get their individual cases immediately, even on the same day.
              if(lines.length&&!existing.body?.includes(DETAIL_MARK)){
                await gh(`/issues/${existing.number}`,{method:"PATCH",body:JSON.stringify({body})});
                existing.body=body;
                existing.updated_at=new Date().toISOString();
                updated++;
                continue;
              }
              // Como mucho un comentario al día por incidencia, lo pida quien lo pida: el límite se lee de GitHub, no del teléfono.
              if (existing.updated_at && Date.now() - Date.parse(existing.updated_at) < DAY) continue;
              existing.updated_at = new Date().toISOString();
              await gh(`/issues/${existing.number}/comments`, { method: "POST", body: JSON.stringify({ body }) });
              updated++;
              url ??= existing.html_url;
            } else {
              const made = (await gh("/issues", { method: "POST", body: JSON.stringify({ title: `${prefix} ${plain(issue.title)}`, body, labels: [LABEL] }) })) as GitHubIssue;
              open.push({ ...made, title: `${prefix} ${plain(issue.title)}`, updated_at: new Date().toISOString() });
              created++;
              url ??= made.html_url;
            }
          }
          return { configured: true, created, updated, url };
        },
      }),
    ),
  },
});
