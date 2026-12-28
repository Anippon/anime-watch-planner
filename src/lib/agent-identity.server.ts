// Minimal native-account identity endpoint for the owner-operated agent.
// It does not return calendar data, an email address, or access tokens.
type Auth = (request: Request) => Promise<{ userId: string | null }>;
export async function agentIdentityResponse(request: Request, authenticate: Auth): Promise<Response> {
  const headers = { "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" };
  const json = (body: unknown, status = 200) => Response.json(body, { status, headers });
  if (request.method !== "GET") return json({ error: "METHOD" }, 405);
  if (!/^Bearer \S{1,8192}$/.test(request.headers.get("Authorization") ?? "")) return json({ error: "UNAUTHORIZED" }, 401);
  try {
    const { userId } = await authenticate(request);
    if (!userId || !/^[A-Za-z0-9_-]{1,128}$/.test(userId)) return json({ error: "UNAUTHORIZED" }, 401);
    return json({ userId });
  } catch (error) {
    // Do not expose credentials or SDK/provider responses.
    return json({ error: "UNAUTHORIZED" }, error instanceof Error && error.name === "ApiAuthError" ? 401 : 503);
  }
}
