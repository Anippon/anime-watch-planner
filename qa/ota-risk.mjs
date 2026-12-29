// Pure risk classification; unknown paths and deletions fail high, never infer from commit messages.
import { execFileSync } from "node:child_process";
import { readFileSync, appendFileSync } from "node:fs";
import { verify, X509Certificate } from "node:crypto";
import { pathToFileURL } from "node:url";

const sha = /^[a-f0-9]{40}$/;
const docs = /^(?:ROADMAP\.md|README\.md|AGENTS\.md|docs\/.*\.md)$/;
const visual = /^(?:expo\/assets\/service-logos\/[a-z0-9-]+\.png|expo\/lib\/(?:theme|radius)\.ts|expo\/components\/ui\/(?:Text|DisplayText|Card|Button)\.tsx)$/;
const functional = /^(?:expo\/app\/(?:index|banca|catalogo|coleccion|mejor|pendientes|ponerse-al-dia|vincular|obra\/\[key\]|serie\/\[id\])\.tsx|expo\/components\/app\/(?:AiringCountdown|ArtworkGallery|ImageViewer|RatingPanel|ServiceLink|SourceReferences|WorkArtworkCover|WorkTitle|parts|useWorkArtwork)\.tsx?|expo\/lib\/(?:next-airing|catalog-query|catalog-genres|ratings|service-brand|names|layout-audit|toast-clearance)\.ts)$/;
export function classify(changes) {
  let level = 0;
  const reasons = [];
  for (const { status, path } of changes) {
    let risk;
    if (docs.test(path)) risk = 0;
    else if (!["A", "M"].includes(status)) risk = 3;
    else if (path === "expo/ota-history.json") risk = 0;
    else if (visual.test(path)) risk = 1;
    else if (functional.test(path)) risk = 2;
    else risk = 3;
    reasons.push({ path, status, risk });
    level = Math.max(level, risk);
  }
  return { level, reasons };
}
const git = (...args) => execFileSync("git", args, { encoding: "utf8", maxBuffer: 16 * 1024 * 1024 }).trimEnd();
export function changesBetween(base, head) {
  if (!sha.test(base) || !sha.test(head)) throw new Error("Invalid comparison SHA");
  const raw = git("diff", "--name-status", "-z", "--no-renames", base, head, "--");
  const fields = raw.split("\0");
  if (fields.pop() !== "" && raw !== "") throw new Error("Invalid git diff output");
  if (fields.length % 2) throw new Error("Incomplete git diff");
  const changes = [];
  for (let i=0; i<fields.length; i+=2) changes.push({ status: fields[i], path: fields[i+1] });
  return changes;
}
function ancestor(base, head) {
  try { execFileSync("git", ["merge-base","--is-ancestor",base,head], {stdio:"ignore"}); return true; }
  catch { return false; }
}
export async function publishedSource(url, runtime, certificate) {
  if (!/^https:\/\/[^\s?#]+$/.test(url ?? "") || !/^[A-Za-z0-9._-]{1,64}$/.test(runtime ?? "")) throw new Error("Missing OTA endpoint/runtime");
  const response = await fetch(url.replace(/\/+$/, "") + "/manifest", {
    headers: {"expo-platform":"android", "expo-runtime-version":runtime, "expo-protocol-version":"1", "expo-sfv-version":"0","Cache-Control":"no-cache"}, signal: AbortSignal.timeout(15000), redirect:"error"
  });
  if (!response.ok || response.status === 204) throw new Error("Published manifest unavailable");
  const body = Buffer.from(await response.arrayBuffer());
  const sig = response.headers.get("expo-signature")?.match(/(?:^|,\s*)sig="([^"]+)"/)?.[1];
  if (!sig || !verify("RSA-SHA256", body, new X509Certificate(certificate).publicKey, Buffer.from(sig,"base64"))) throw new Error("Published manifest signature invalid");
  const manifest = JSON.parse(body);
  if (manifest.runtimeVersion !== runtime || !sha.test(manifest.metadata?.awpSourceCommit ?? "")) throw new Error("No verified source commit in manifest");
  return manifest.metadata.awpSourceCommit;
}
async function main() {
  const head = git("rev-parse","HEAD");
  let result = { level: 3, reasons: [], reason: "Manual/build publication: complete regression" };
  if (process.argv.includes("--guard")) {
    let base;
    try { base = await publishedSource(process.env.AWP_OTA_URL, process.env.AWP_OTA_RUNTIME, readFileSync("expo/ota-codesign-cert.pem")); }
    catch (error) {
      if (process.env.AWP_OTA_EXPECTED_BASE) throw new Error("Previously verified baseline no longer available", {cause:error});
      console.log("No verified live source for rollback check:",error.message); return;
    }
    if (process.env.AWP_OTA_EXPECTED_BASE && base !== process.env.AWP_OTA_EXPECTED_BASE) throw new Error("Live OTA changed since risk classification; rerun validation");
    if (base !== head && !ancestor(base, head)) throw new Error("Refusing stale or divergent OTA publication");
    return;
  }
  if (process.env.GITHUB_EVENT_NAME === "push") {
    let base;
    try { base = await publishedSource(process.env.AWP_OTA_URL, process.env.AWP_OTA_RUNTIME, readFileSync("expo/ota-codesign-cert.pem")); }
    catch (error) { result.reason = "No verified baseline: " + error.message; }
    if (base) {
      if (base !== head && ancestor(head, base)) throw new Error("Refusing to publish an older commit than the live OTA");
      if (ancestor(base, head)) {
        result = {...classify(changesBetween(base,head)), reason:"Diff from last signed published source", base};
      } else result.reason = "Published source is not an ancestor: complete regression";
    }
  }
  appendFileSync(process.env.GITHUB_OUTPUT, `level=${result.level}\nbase=${result.base ?? ""}\n`);
  appendFileSync(process.env.GITHUB_STEP_SUMMARY, `## OTA risk: ${result.level}\n${result.reason}\n\nSource: ${head}\n\n`);
  console.log(JSON.stringify(result,null,2));
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await main();
