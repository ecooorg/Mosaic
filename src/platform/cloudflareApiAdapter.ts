const SESSION_KEY = "mosaic_cloudflare_session_v1";
const API_BASE = String((import.meta as any).env?.VITE_CLOUDFLARE_API_URL || "https://mosaic-api-staging.ecooorg.workers.dev").replace(/\/+$/, "");
type FetchLike = typeof fetch;
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), {status,headers:{"content-type":"application/json","cache-control":"no-store"}});
function readToken(): string { try { return sessionStorage.getItem(SESSION_KEY) || ""; } catch { return ""; } }
function writeToken(value: string) { try { if (value) sessionStorage.setItem(SESSION_KEY,value); else sessionStorage.removeItem(SESSION_KEY); } catch {} }
// A note, not a credential: the Owner has signed in on this device (D-IMMOGR-082). An expired session keeps it.
const OWNER_DEVICE = "mosaic-owner-device";
function markOwnerDevice(value: boolean) { try { if (value) localStorage.setItem(OWNER_DEVICE,"1"); else localStorage.removeItem(OWNER_DEVICE); } catch {} }
export function createCloudflareApiAdapter(fetchImpl: FetchLike = globalThis.fetch.bind(globalThis)) {
  async function fetchApi(url: URL, init: RequestInit | undefined, input?: RequestInfo | URL): Promise<Response> {
    const route = url.pathname.replace(/^\/api\//,"");
    const method = String(init?.method || (input instanceof Request ? input.method : "GET")).toUpperCase();
    const headers = new Headers(init?.headers || (input instanceof Request ? input.headers : undefined));
    headers.set("x-request-id", crypto.randomUUID());
    if (route === "session") {
      const token = readToken();
      if (!token) return json({success:true,authenticated:false,required:true,projectModeEnabled:false});
      const response = await fetchImpl(API_BASE + "/api/session",{method:"GET",headers:{Authorization:"Bearer "+token}});
      if (response.status === 401) writeToken("");
      return response;
    }
    if (route === "login" && method === "POST") {
      const githubToken = String(headers.get("Authorization") || "").replace(/^Bearer\s+/i, "").trim();
      if (!githubToken) return json({success:false,error:"Continue with GitHub to create a Mosaic session.",code:"GITHUB_OAUTH_REQUIRED"},401);
      const response = await fetchImpl(API_BASE + "/api/login",{method:"POST",headers:{"content-type":"application/json","authorization":"Bearer "+githubToken,"x-request-id":headers.get("x-request-id")||""},body:"{}"});
      const result:any = await response.clone().json().catch(()=>({}));
      if (response.ok && result.success && typeof result.token === "string") { writeToken(result.token); markOwnerDevice(true); }
      return json({...result,token:undefined,requestId:result.requestId||response.headers.get("x-request-id")||undefined},response.status);
    }
    const token = readToken();
    // ImmoGR is the same for everyone (Owner decision 2026-12-25): reading it and saving a listing page need no
    // sign-in and no guest choice, and an expired session falls back to the same public view.
    const openImmoGR = (route === "immogr/search-all" && method === "POST") || (route === "immogr/capture" && (method === "POST" || method === "GET"))
      || (route === "immogr/external-search" && method === "POST") || (route === "immogr/status" && method === "GET") || (route === "immogr/candidates" && method === "GET");
    if (openImmoGR) {
      const body = method === "GET" ? undefined : (init?.body ?? (input instanceof Request ? await input.clone().arrayBuffer() : undefined));
      // set, not append: a screen in guest mode already sends the marker, and "1, 1" is refused.
      const withHeaders = (extra: Record<string,string>) => { const all = new Headers(headers); for (const [name,value] of Object.entries(extra)) all.set(name,value); return all; };
      const send = (extra: Record<string,string>) => fetchImpl(API_BASE + url.pathname + url.search,{method,headers:withHeaders(extra),body,signal:init?.signal,redirect:init?.redirect,cache:"no-store"});
      if (token) {
        const response = await send({Authorization:"Bearer "+token});
        if (response.status !== 401) return response;
        writeToken("");
      }
      headers.delete("Authorization");
      return send(method === "GET" && route !== "immogr/status" ? {} : {"X-Mosaic-Guest":"1"});
    }
    let guestMode = false;
    try { guestMode = sessionStorage.getItem("mosaic-guest-mode") === "1"; } catch {}
    const guestRoutes = new Set(["agent/conversational","agent/expert","agent/architect","immogr/external-search","immogr/search-all","immogr/process","immogr/status","understand","neutralize","radar","knowledge-map","expand","redteam-pair","redteam","premortem","experiment-draft","forecast-wording","synthesis","review","revise-document","export-document"]);
    if (!token && guestMode && guestRoutes.has(route) && (method === "POST" || (route === "immogr/status" && method === "GET"))) {
      headers.set("X-Mosaic-Guest", "1");
      const body = init?.body ?? (input instanceof Request ? await input.clone().arrayBuffer() : undefined);
      return fetchImpl(API_BASE + url.pathname + url.search,{method,headers,body,signal:init?.signal,redirect:init?.redirect,cache:"no-store"});
    }
    if (route === "logout") {
      const response = await fetchImpl(API_BASE + "/api/logout",{method:"POST",headers:{Authorization:"Bearer "+token,"content-type":"application/json"},body:"{}"});
      writeToken("");
      markOwnerDevice(false);
      return response;
    }
    if (!token) return json({success:false,error:"Sign in with GitHub to continue.",code:"UNAUTHORIZED"},401);
    headers.set("Authorization","Bearer "+token);
    const body = method === "GET" || method === "HEAD" ? undefined : (init?.body ?? (input instanceof Request ? await input.clone().arrayBuffer() : undefined));
    return fetchImpl(API_BASE + url.pathname + url.search,{method,headers,body,signal:init?.signal,redirect:init?.redirect,cache:"no-store"});
  }
  return {
    fetch: async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
      const raw = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
      const url = new URL(raw,globalThis.location?.origin || "https://ecooorg.github.io");
      if (url.origin === (globalThis.location?.origin || url.origin) && url.pathname.startsWith("/api/")) return fetchApi(url,init,input);
      return fetchImpl(input as any,init);
    }
  };
}
export function installCloudflareApiAdapter(): void {
  const adapter = createCloudflareApiAdapter();
  globalThis.fetch = adapter.fetch as typeof fetch;
}
