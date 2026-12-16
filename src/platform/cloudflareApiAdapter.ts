const SESSION_KEY = "mosaic_cloudflare_session_v1";
const API_BASE = String((import.meta as any).env?.VITE_CLOUDFLARE_API_URL || "https://mosaic-api-staging.ecooorg.workers.dev").replace(/\/+$/, "");
type FetchLike = typeof fetch;
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), {status,headers:{"content-type":"application/json","cache-control":"no-store"}});
function readToken(): string { try { return sessionStorage.getItem(SESSION_KEY) || ""; } catch { return ""; } }
function writeToken(value: string) { try { if (value) sessionStorage.setItem(SESSION_KEY,value); else sessionStorage.removeItem(SESSION_KEY); } catch {} }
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
      let body: any = {};
      try { body = JSON.parse(String(init?.body || "{}")); } catch {}
      const response = await fetchImpl(API_BASE + "/api/login",{method:"POST",headers:{"content-type":"application/json","x-request-id":headers.get("x-request-id")||""},body:JSON.stringify({password:String(body.password||"")})});
      const result:any = await response.clone().json().catch(()=>({}));
      if (response.ok && result.success && typeof result.token === "string") writeToken(result.token);
      return json({...result,token:undefined},response.status);
    }
    const token = readToken();
    if (route === "logout") {
      const response = await fetchImpl(API_BASE + "/api/logout",{method:"POST",headers:{Authorization:"Bearer "+token,"content-type":"application/json"},body:"{}"});
      writeToken("");
      return response;
    }
    if (!token) return json({success:false,error:"Sign in with your GitHub token first.",code:"UNAUTHORIZED"},401);
    headers.set("Authorization","Bearer "+token);
    const body = init?.body ?? (input instanceof Request ? await input.clone().arrayBuffer() : undefined);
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
