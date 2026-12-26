import { createFileRoute } from "@tanstack/react-router";

import { apiError, apiHandlers, apiPost } from "@/lib/api-route";
import { IssueReport, IssueReportResult } from "@/lib/api-schemas/issue-report";

const LABEL = "app-diagnostico";
// Sin saltos de línea, menciones ni formato: el texto llega de un teléfono.
const plain = (s: string) => s.replace(/[\r\n`@<>\[\]]/g, " ").replace(/\s+/g, " ").trim();

interface GitHubIssue { number: number; title: string; html_url: string; updated_at?: string; pull_request?: unknown }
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
            const body = `**${plain(issue.title)}**\n\n- Gravedad: ${issue.severity}\n- Casos detectados: ${issue.count}\n- ${context}${issue.evidence ? `\n- Evidencia técnica: ${plain(issue.evidence)}` : ""}\n\n_Reporte automático del diagnóstico de la app. No incluye datos personales, títulos de la biblioteca ni credenciales._`;
            const existing = open.find((i) => i.title.startsWith(prefix));
            if (existing) {
              url ??= existing.html_url;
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
