const SESSION_KEY = "mosaic_cloudflare_session_v1";
const API_BASE = String((import.meta as any).env?.VITE_CLOUDFLARE_API_URL || "https://mosaic-api-staging.ecooorg.workers.dev").replace(/\/+$/, "");
type FetchLike = typeof fetch;
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), {status,headers:{"content-type":"application/json","cache-control":"no-store"}});
const VAULT_KEY = "mosaic_token_vault_v1";
const VAULT_ITERATIONS = 310_000;
const b64 = (bytes: Uint8Array) => btoa(String.fromCharCode(...bytes));
const unb64 = (value: string) => Uint8Array.from(atob(value), c => c.charCodeAt(0));
async function deriveVaultKey(password: string, salt: Uint8Array): Promise<CryptoKey> {
 const material=await crypto.subtle.importKey("raw",new TextEncoder().encode(password),"PBKDF2",false,["deriveKey"]);
 return crypto.subtle.deriveKey({name:"PBKDF2",salt:Uint8Array.from(salt),iterations:VAULT_ITERATIONS,hash:"SHA-256"},material,{name:"AES-GCM",length:256},false,["encrypt","decrypt"]);
}
async function sealToken(token: string,password: string): Promise<string> {
 const salt=crypto.getRandomValues(new Uint8Array(16)),iv=crypto.getRandomValues(new Uint8Array(12));
 const key=await deriveVaultKey(password,salt);
 const ciphertext=new Uint8Array(await crypto.subtle.encrypt({name:"AES-GCM",iv},key,new TextEncoder().encode(token)));
 return JSON.stringify({v:1,i:VAULT_ITERATIONS,s:b64(salt),n:b64(iv),c:b64(ciphertext)});
}
async function openToken(value: string,password: string): Promise<string|null> {
 try {const v=JSON.parse(value);const key=await deriveVaultKey(password,unb64(v.s));const plain=await crypto.subtle.decrypt({name:"AES-GCM",iv:Uint8Array.from(unb64(v.n))},key,Uint8Array.from(unb64(v.c)));return new TextDecoder().decode(plain);} catch{return null;}
}
function readVault(): string {try{return localStorage.getItem(VAULT_KEY)||"";}catch{return "";}}
function writeVault(value: string) {try{if(value)localStorage.setItem(VAULT_KEY,value);else localStorage.removeItem(VAULT_KEY);}catch{}}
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
      const entered=String(body.password||"").trim();
      const isPastedGitHubPat=/^(?:github_pat_[A-Za-z0-9_]{20,250}|ghp_[A-Za-z0-9]{20,250})$/.test(entered);
      const saved=isPastedGitHubPat?"":readVault();
      const token=saved?await openToken(saved,entered):entered;
      if(!token)return json({success:false,error:"Saved token password is incorrect.",code:"VAULT_PASSWORD"},401);
      const remember=String(body.remember||"");
      if(remember&&remember.length<10)return json({success:false,error:"Use at least 10 characters for the token password.",code:"VAULT_PASSWORD_SHORT"},400);
      const response = await fetchImpl(API_BASE + "/api/login",{method:"POST",headers:{"content-type":"application/json","x-request-id":headers.get("x-request-id")||""},body:JSON.stringify({password:token})});
      const result:any = await response.clone().json().catch(()=>({}));
      if (response.ok && result.success && typeof result.token === "string") {
        writeToken(result.token);
        if(remember)writeVault(await sealToken(token,remember));
      } else if(saved&&response.status===401) writeVault("");
      return json({...result,token:undefined,requestId:result.requestId||response.headers.get("x-request-id")||undefined},response.status);
    }
    const token = readToken();
    if (route === "logout") {
      const response = await fetchImpl(API_BASE + "/api/logout",{method:"POST",headers:{Authorization:"Bearer "+token,"content-type":"application/json"},body:"{}"});
      writeToken("");
      return response;
    }
    if (!token) return json({success:false,error:"Sign in with your GitHub token first.",code:"UNAUTHORIZED"},401);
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
