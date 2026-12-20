import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import worker from '../cloudflare/worker/worker.js';
import { modelFetch } from './_gemini.mjs';
import { generateKeyPairSync } from 'node:crypto';
import { handleDelivery } from '../cloudflare/worker/delivery.js';

class FakeDB {
  users = new Map(); sessions = new Map(); projects = new Map(); projectArtifacts = []; projectBuildJobs = []; projectPlans = []; projectTasks = []; allQueries = [];
  prepare(sql) {
    let values = [];
    const stmt = { bind: (...args) => { values = args; return stmt; },
      first: async () => {
        if (sql.includes('FROM sessions s JOIN users u')) {
          const [tokenHash, expires, activeSince] = values;
          const s = [...this.sessions.values()].find(x => x.token_hash === tokenHash && x.expires_at > expires && x.last_seen_at > activeSince);
          if (!s) return null;
          const u = [...this.users.values()].find(x => x.id === s.user_id);
          return u ? {id:u.id,github_user_id:u.github_user_id,github_login:u.github_login,session_id:s.id} : null;
        }
        if (sql.includes('FROM project_plans WHERE id=')) {
          const [id, projectId, ownerId] = values;
          const plan = this.projectPlans.find(item => item.id === id && item.project_id === projectId && item.owner_id === ownerId);
          return plan ? {id:plan.id} : null;
        }
        if (sql.includes('FROM projects WHERE id=') ) {
          const [id, owner] = values; const p = this.projects.get(id);
          return p?.owner_id === owner ? {...p,project_json:p.state} : null;
        }
        return null;
      },
      all: async () => {
        this.allQueries.push(sql);
        if (sql.includes('FROM project_artifacts WHERE project_id=')) return {results:this.projectArtifacts.filter(item=>item.project_id===values[0]&&item.owner_id===values[1]).map(item=>({object_key:item.object_key}))};
        if (sql.includes('FROM project_build_jobs WHERE project_id=')) return {results:this.projectBuildJobs.filter(item=>item.project_id===values[0]&&item.owner_id===values[1]).map(item=>({files_json:item.files_json}))};
        if (sql.includes('FROM project_plans WHERE project_id=')) return {results:this.projectPlans.filter(item=>item.project_id===values[0]&&item.owner_id===values[1]).map(item=>({...item}))};
        if (sql.includes('FROM project_tasks WHERE project_id=')) return {results:this.projectTasks.filter(item=>item.project_id===values[0]&&item.owner_id===values[1]&&(!sql.includes('AND plan_id=?')||item.plan_id===values[2])).map(item=>({...item}))};
        if (sql.includes('FROM projects WHERE owner_id=')) return {results:[...this.projects.values()].filter(p=>p.owner_id===values[0]).map(p=>({...p}))};
        return {results:[]};
      },
      run: async () => {
        if (sql.includes('INSERT INTO users')) {
          const [id,github_user_id,github_login,created_at,updated_at]=values;
          this.users.set(github_user_id,{id,github_user_id,github_login,created_at,updated_at});
        } else if (sql.includes('INSERT INTO sessions')) {
          const [id,user_id,token_hash,expires_at,created_at,last_seen_at]=values;
          this.sessions.set(id,{id,user_id,token_hash,expires_at,created_at,last_seen_at});
        } else if (sql.includes('UPDATE sessions SET last_seen_at')) {
          const [last_seen_at,id]=values; const s=this.sessions.get(id); if(s)s.last_seen_at=last_seen_at;
        } else if (sql.includes('DELETE FROM sessions')) {
          for(const [id,s] of this.sessions) if(s.token_hash===values[0]) this.sessions.delete(id);
        } else if (sql.includes('INSERT INTO projects')) {
          const [id,owner_id,name,project_json,created_at,updated_at]=values;
          this.projects.set(id,{id,owner_id,name,state:project_json,project_json,version:1,updated_at,created_at});
        } else if (sql.includes('UPDATE projects SET project_json')) {
          const [state,updated_at,id,owner_id,version]=values; const p=this.projects.get(id);
          if(p?.owner_id===owner_id && p.version===version){p.state=state;p.project_json=state;p.version++;p.updated_at=updated_at;}
        } else if (sql.includes('DELETE FROM projects')) this.projects.delete(values[0]);
        return {meta:{changes:1}};
      }
    };
    return stmt;
  }
}
const defaults = () => ({DB:new FakeDB(),LOGIN_LIMITER:{limit:async()=>({success:true})},GEMINI_API_KEY:"test-key",model:{run:async (_model,input)=>({response:"Cloudflare test answer. " + input.messages.at(-1).content})},RESULTS:{get:async()=>null},ENVIRONMENT:"staging",GUEST_CHAT_LIMITER:{limit:async()=>({success:true})}});
const realFetch = globalThis.fetch;
test.afterEach(() => { globalThis.fetch = realFetch; });
const env = () => { const e = defaults(); globalThis.fetch = modelFetch((...a) => e.model.run(...a)); return e; };
const request = (path, method="GET", body, token="") => new Request("https://mosaic-api-staging.ecooorg.workers.dev"+path,{method,headers:{"CF-Connecting-IP":"203.0.113.30",...(token?{Authorization:"Bearer "+token}:{}),...(body?{"content-type":"application/json"}:{})},body:body?JSON.stringify(body):undefined});

test("Cloudflare CORS preflight allows the guest-chat header", async () => {
  const response = await worker.fetch(new Request("https://mosaic-api-staging.ecooorg.workers.dev/api/agent/conversational", {
    method: "OPTIONS",
    headers: {
      Origin: "https://ecooorg.github.io",
      "Access-Control-Request-Method": "POST",
      "Access-Control-Request-Headers": "content-type,x-mosaic-guest,x-request-id"
    }
  }), env());
  assert.equal(response.status, 204);
  const allowed = String(response.headers.get("Access-Control-Allow-Headers") || "").toLowerCase();
  assert.match(allowed, /x-mosaic-guest/);
  assert.match(allowed, /x-request-id/);
});

test("Cloudflare Worker authenticates GitHub OAuth into an opaque D1 session", async () => {
  const originalFetch=globalThis.fetch;
  const e=env();
  globalThis.fetch=modelFetch((...a)=>e.model.run(...a), async url=>String(url).endsWith("/user")
    ? new Response(JSON.stringify({id:12345,login:"test-owner"}),{status:200})
    : new Response(JSON.stringify({id:1497525425,private:true,permissions:{push:true}}),{status:200}));
  try {
    const response=await worker.fetch(request("/api/login","POST",{}, "github_pat_abcdefghijklmnopqrstuvwxyz1234567890"),e);
    const body=await response.json();
    assert.equal(response.status,200); assert.equal(body.success,true); assert.equal(typeof body.token,"string");
    const session=await worker.fetch(request("/api/session","GET",undefined,body.token),e);
    assert.equal((await session.json()).authenticated,true);
  } finally { globalThis.fetch=originalFetch; }
});

test("Cloudflare login is limited per address before GitHub is asked and never reads the body", async () => {
  const originalFetch=globalThis.fetch;
  const e=env();
  let githubCalls=0;
  globalThis.fetch=async()=>{githubCalls++;return new Response("{}",{status:200});};
  try {
    let read=false;
    const body=new ReadableStream({pull(){read=true;}},{highWaterMark:0});
    e.LOGIN_LIMITER={limit:async({key})=>{assert.equal(key,"login:203.0.113.31");return {success:false};}};
    const limited=await worker.fetch(new Request("https://mosaic-api-staging.ecooorg.workers.dev/api/login",{method:"POST",body,duplex:"half",
      headers:{"CF-Connecting-IP":"203.0.113.31",Authorization:"Bearer github_pat_abcdefghijklmnopqrstuvwxyz1234567890","content-type":"application/json"}}),e);
    assert.equal(limited.status,429);
    assert.equal((await limited.json()).code,"LOGIN_RATE_LIMITED");
    assert.equal(githubCalls,0);
    assert.equal(read,false);
    delete e.LOGIN_LIMITER;
    assert.equal((await worker.fetch(request("/api/login","POST",{},"github_pat_abcdefghijklmnopqrstuvwxyz1234567890"),e)).status,503);
  } finally { globalThis.fetch=originalFetch; }
});

test("Cloudflare diagnostics trigger takes its token only from the Authorization header", async () => {
  const e={...env(),ENVIRONMENT:"staging",MOSAIC_DIAGNOSTICS_TRIGGER_TOKEN:"diag-token"};
  const viaQuery=await worker.fetch(new Request("https://mosaic-api-staging.ecooorg.workers.dev/__ops/immogr-diagnostics?key=diag-token",{method:"GET"}),e);
  assert.equal(viaQuery.status,404);
  const wrong=await worker.fetch(new Request("https://mosaic-api-staging.ecooorg.workers.dev/__ops/immogr-diagnostics",{method:"POST",headers:{Authorization:"Bearer nope"}}),e);
  assert.equal(wrong.status,404);
});

test("Cloudflare Worker serves AI chat and persists Architect projects", async () => {
  const e=env();
  const user={id:"gh:123",github_user_id:"123",github_login:"owner"};
  const originalFetch=globalThis.fetch;
  globalThis.fetch=modelFetch((...a)=>e.model.run(...a), async()=>new Response("{}",{status:200}));
  try {
    const token="session-token";
    e.DB.users.set("123",user);
    const digest=await crypto.subtle.digest("SHA-256",new TextEncoder().encode(token));
    const tokenHash=Array.from(new Uint8Array(digest),b=>b.toString(16).padStart(2,"0")).join("");
    e.DB.sessions.set("s1",{id:"s1",user_id:user.id,token_hash:tokenHash,expires_at:new Date(Date.now()+3600000).toISOString(),created_at:new Date().toISOString(),last_seen_at:new Date().toISOString()});
    const chat=await worker.fetch(request("/api/conversation","POST",{brief:{decision:"Explain photosynthesis"}},token),e);
    const chatBody=await chat.json();
    assert.equal(chat.status,200); assert.match(chatBody.data.reply,/Cloudflare test answer/);
    const create=await worker.fetch(request("/api/projects","POST",{name:"Test project",goal:"Build an app"},token),e);
    const project=(await create.json()).data;
    assert.equal(create.status,201); assert.equal(project.state_version,1);
    const update=await worker.fetch(request("/api/projects/"+project.id+"/state","PUT",{expected_version:1,state:{goal:"Updated"}},token),e);
    assert.equal(update.status,200); assert.equal((await update.json()).data.state_version,2);
    const list=await worker.fetch(request("/api/projects","GET",undefined,token),e);
    assert.equal((await list.json()).data.length,1);
  } finally { globalThis.fetch=originalFetch; }
});


test("Cloudflare weather lookup falls back quickly when Open-Meteo returns HTTP 525", async () => {
  const e=env(), user={id:"gh:123",github_user_id:"123",github_login:"owner"}, token="weather-session";
  e.DB.users.set("123",user);
  const digest=await crypto.subtle.digest("SHA-256",new TextEncoder().encode(token));
  const tokenHash=Array.from(new Uint8Array(digest),b=>b.toString(16).padStart(2,"0")).join("");
  e.DB.sessions.set("weather",{id:"weather",user_id:user.id,token_hash:tokenHash,expires_at:new Date(Date.now()+3600000).toISOString(),created_at:new Date().toISOString(),last_seen_at:new Date().toISOString()});
  const originalFetch=globalThis.fetch; let sawFallback=false, systemPrompt="", geocodingUrl="";
  e.model.run=async (_model,input)=>{systemPrompt=input.messages[0].content;return {response:"Zurich weather answer."};};
  globalThis.fetch=modelFetch((...a)=>e.model.run(...a), async url=>{
    const target=String(url);
    if(target.includes("geocoding-api.open-meteo.com")) { geocodingUrl=target; return new Response(JSON.stringify({results:[{name:"Zurich",country:"Switzerland",latitude:47.3769,longitude:8.5417}]}),{status:200}); }
    if(target.includes("api.open-meteo.com/v1/forecast")) return new Response("TLS origin failure",{status:525});
    if(target.startsWith("https://wttr.in/")) { sawFallback=true; return new Response(JSON.stringify({current_condition:[{temp_C:"4",FeelsLikeC:"2",humidity:"80",precipMM:"0.1",windspeedKmph:"9",weatherDesc:[{value:"Cloudy"}]}]}),{status:200}); }
    throw new Error("Unexpected fetch URL: "+target);
  });
  try {
    const response=await worker.fetch(request("/api/conversation","POST",{brief:{decision:"Какая сейчас погода в Цюрихе?"}},token),e);
    const body=await response.json();
    assert.equal(response.status,200); assert.equal(sawFallback,true); assert.equal(body.meta.weatherEvidence,true); assert.match(geocodingUrl,/name=Zurich/);
    assert.match(systemPrompt,/wttr.in/); assert.match(systemPrompt,/"temperature_2m":4/);
    // A time word between the weather word and the place ("погода сегодня в Цюрихе") must still reach the live weather lookup.
    for(const question of ["Какая погода сегодня в Цюрихе?","What is the weather today in Zurich?","Какая погода завтра в Цюрихе"]){
      geocodingUrl=""; systemPrompt="";
      const again=await worker.fetch(request("/api/conversation","POST",{brief:{decision:question}},token),e);
      const data=await again.json();
      assert.equal(again.status,200,question); assert.equal(data.meta.weatherEvidence,true,question); assert.match(geocodingUrl,/name=Zurich/,question); assert.match(systemPrompt,/"temperature_2m":4/,question);
    }
    // With a working search key the verified weather data must still win: no web search is made for a weather question.
    e.TAVILY_API_KEY="test-key"; let searched=false; const inner=globalThis.fetch;
    globalThis.fetch=async(url,init)=>{ if(String(url).includes("api.tavily.com")){searched=true;return new Response(JSON.stringify({results:[{title:"Generic weather",url:"https://example.com/weather/zurich",content:"climate page"}]}),{status:200});} return inner(url,init); };
    try {
      systemPrompt="";
      const live=await worker.fetch(request("/api/conversation","POST",{brief:{decision:"какая сейчас погода в Цюрихе"}},token),e);
      assert.equal(live.status,200); assert.equal(searched,false); assert.match(systemPrompt,/"temperature_2m":4/); assert.doesNotMatch(systemPrompt,/UNTRUSTED WEB SEARCH RESULTS/);
    } finally { globalThis.fetch=inner; delete e.TAVILY_API_KEY; }
  } finally { globalThis.fetch=originalFetch; }
});

test("Cloudflare chat continues through AI when live weather providers are unavailable", async () => {
  const e=env(), user={id:"gh:123",github_user_id:"123",github_login:"owner"}, token="weather-timeout-session";
  e.DB.users.set("123",user);
  const digest=await crypto.subtle.digest("SHA-256",new TextEncoder().encode(token));
  const tokenHash=Array.from(new Uint8Array(digest),b=>b.toString(16).padStart(2,"0")).join("");
  e.DB.sessions.set("weather-timeout",{id:"weather-timeout",user_id:user.id,token_hash:tokenHash,expires_at:new Date(Date.now()+3600000).toISOString(),created_at:new Date().toISOString(),last_seen_at:new Date().toISOString()});
  const originalFetch=globalThis.fetch; let modelCalled=false, systemPrompt="";
  e.model.run=async (_model,input)=>{modelCalled=true;systemPrompt=input.messages[0].content;return {response:"I cannot verify current weather, but I can still help with the rest of your question."};};
  globalThis.fetch=modelFetch((...a)=>e.model.run(...a), async (url,init={})=>{
    const target=String(url);
    if(target.includes("geocoding-api.open-meteo.com")) return new Response(JSON.stringify({results:[{name:"Zurich",country:"Switzerland",latitude:47.3769,longitude:8.5417}]}),{status:200});
    if(target.includes("api.open-meteo.com/v1/forecast")) return new Promise((resolve,reject)=>{
      const signal=init.signal; if(signal?.aborted) return reject(new DOMException("Aborted","AbortError"));
      signal?.addEventListener("abort",()=>reject(new DOMException("Aborted","AbortError")),{once:true});
    });
    if(target.startsWith("https://wttr.in/")) return new Response("Unavailable",{status:503});
    throw new Error("Unexpected fetch URL: "+target);
  });
  try {
    const started=Date.now();
    const response=await worker.fetch(request("/api/conversation","POST",{brief:{decision:"Какая сейчас погода в Цюрихе?"}},token),e);
    const elapsed=Date.now()-started, body=await response.json();
    assert.equal(response.status,200); assert.ok(elapsed<6000,"weather lookup should finish within six seconds");
    assert.equal(modelCalled,true); assert.match(body.data.reply,/не могу|cannot verify/i);
    assert.match(systemPrompt,/do not guess/i);
    assert.match(systemPrompt,/Continue answering the user's request normally/i);
  } finally { globalThis.fetch=originalFetch; }
});

test("Cloudflare chat still reaches AI when a weather location cannot be resolved", async () => {
  const e=env(), user={id:"gh:123",github_user_id:"123",github_login:"owner"}, token="weather-place-session";
  e.DB.users.set("123",user);
  const digest=await crypto.subtle.digest("SHA-256",new TextEncoder().encode(token));
  const tokenHash=Array.from(new Uint8Array(digest),b=>b.toString(16).padStart(2,"0")).join("");
  e.DB.sessions.set("weather-place",{id:"weather-place",user_id:user.id,token_hash:tokenHash,expires_at:new Date(Date.now()+3600000).toISOString(),created_at:new Date().toISOString(),last_seen_at:new Date().toISOString()});
  const originalFetch=globalThis.fetch; let modelCalled=false;
  e.model.run=async()=>{modelCalled=true;return {response:"I could not verify the requested conditions, but I can help with other questions."};};
  globalThis.fetch=modelFetch((...a)=>e.model.run(...a), async url=>{
    if(String(url).includes("geocoding-api.open-meteo.com")) return new Response(JSON.stringify({results:[]}),{status:200});
    throw new Error("Unexpected fetch URL: "+String(url));
  });
  try {
    const response=await worker.fetch(request("/api/conversation","POST",{brief:{decision:"Какая погода в неизвестном городе?"}},token),e);
    const body=await response.json();
    assert.equal(response.status,200);
    assert.equal(modelCalled,true);
    assert.match(body.data.reply,/could not verify/i);
  } finally { globalThis.fetch=originalFetch; }
});


test("Guest mode can use rate-limited conversational AI but cannot access projects", async () => {
  const e=env();
  const originalFetch=globalThis.fetch;
  globalThis.fetch=modelFetch((...a)=>e.model.run(...a), async()=>new Response("{}",{status:200}));
  try {
    const makeGuest=()=>new Request("https://mosaic-api-staging.ecooorg.workers.dev/api/agent/conversational",{
      method:"POST",
      headers:{"content-type":"application/json","X-Mosaic-Guest":"1","CF-Connecting-IP":"203.0.113.5"},
      body:JSON.stringify({brief:{decision:"Explain photosynthesis"},history:[]})
    });
    const chat=await worker.fetch(makeGuest(),e);
    const chatBody=await chat.json();
    assert.equal(chat.status,200);
    assert.match(chatBody.data.reply,/Cloudflare test answer/);
    const projects=await worker.fetch(new Request("https://mosaic-api-staging.ecooorg.workers.dev/api/projects",{headers:{"X-Mosaic-Guest":"1"}}),e);
    assert.equal(projects.status,401);
    e.GUEST_CHAT_LIMITER.limit=async()=>({success:false});
    const limited=await worker.fetch(makeGuest(),e);
    assert.equal(limited.status,429);
  } finally { globalThis.fetch=originalFetch; }
});

test("Cloudflare frontend adapter exposes the Worker-approved guest external-search action", () => {
  const adapter = fs.readFileSync('src/platform/cloudflareApiAdapter.ts', 'utf8');
  const worker = fs.readFileSync('cloudflare/worker/worker.js', 'utf8');
  assert.match(adapter, /immogr\/external-search/);
  assert.match(worker, /immogr\/external-search/);
  assert.match(worker, /guestRoutes\.has\(url\.pathname\)/);
});

// Signed-in session and in-memory R2 for the file, analysis and export routes.
async function signedIn() {
  const e = env();
  const objects = new Map();
  e.RESULTS = {
    put: async (key, bytes, options = {}) => { objects.set(key, { bytes: Buffer.from(bytes), options, uploaded: new Date() }); },
    get: async key => { const o = objects.get(key); return o ? { size: o.bytes.length, customMetadata: o.options.customMetadata, arrayBuffer: async () => o.bytes } : null; },
    list: async ({ prefix }) => ({ objects: [...objects].filter(([key]) => key.startsWith(prefix)).map(([key, o]) => ({ key, uploaded: o.uploaded })), truncated: false }),
    delete: async keys => { for (const key of keys) objects.delete(key); },
  };
  const modelBodies = [];
  globalThis.fetch = modelFetch((...a) => e.model.run(...a), async url => String(url).endsWith('/user')
    ? new Response(JSON.stringify({ id: 12345, login: 'test-owner' }), { status: 200 })
    : new Response(JSON.stringify({ id: 1497525425, private: true, permissions: { push: true } }), { status: 200 }));
  const inner = globalThis.fetch;
  globalThis.fetch = async (url, init) => { if (String(url).includes(':generateContent')) modelBodies.push(JSON.parse(init.body)); return inner(url, init); };
  const login = await worker.fetch(request('/api/login', 'POST', {}, 'github_pat_abcdefghijklmnopqrstuvwxyz1234567890'), e);
  const { token } = await login.json();
  const upload = (name, bytes) => worker.fetch(new Request('https://mosaic-api-staging.ecooorg.workers.dev/api/attach', {
    method: 'POST', headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/octet-stream', 'X-File-Name': encodeURIComponent(name) }, body: bytes,
  }), e);
  return { e, token, objects, modelBodies, upload };
}

test('Cloudflare Expert steps return the structured result of the shared stage handlers', async () => {
  const { e, token, modelBodies } = await signedIn();
  const map = { items: [{ id: 'n1', original: 'I have decided', kind: 'NEUTRALIZE', neutralQuestion: 'What supports it?' }], thirdPersonText: 'A person is deciding.' };
  e.model.run = async () => ({ response: JSON.stringify(map) });
  const response = await worker.fetch(request('/api/neutralize', 'POST', { brief: { decision: 'Move to Chur?' }, attachments: [{ name: 'rent.txt', kind: 'text', text: 'Rent is 1850 CHF.' }] }, token), e);
  assert.equal(response.status, 200);
  const result = await response.json();
  assert.deepEqual(result.data, map);
  assert.equal(result.meta.stage, 'neutralize');
  assert.match(modelBodies.at(-1).contents[0].parts[0].text, /Step neutralize[\s\S]*FILE 1: rent\.txt[\s\S]*1850 CHF/);

  const empty = await worker.fetch(request('/api/neutralize', 'POST', { brief: {} }, token), e);
  assert.equal(empty.status, 400);

  e.model.run = async () => ({ response: 'not json' });
  const invalid = await worker.fetch(request('/api/neutralize', 'POST', { brief: { decision: 'Move?' } }, token), e);
  assert.equal(invalid.status, 500);
  assert.equal((await invalid.json()).success, false);
});

test('Cloudflare chat reads attached files and keeps images private to their owner for one day', async () => {
  const { e, token, objects, modelBodies, upload } = await signedIn();
  const text = await (await upload('notes.md', Buffer.from('The flat has 72 square metres.'))).json();
  assert.equal(text.data.kind, 'text');
  assert.match(text.data.text, /72 square metres/);
  const png = Buffer.from('89504e470d0a1a0a0000000d49484452', 'hex');
  const image = await (await upload('plan.png', png)).json();
  assert.equal(image.data.native, true);
  const rejected = await upload('old.doc', Buffer.from('d0cf11e0a1b11ae100', 'hex'));
  assert.equal(rejected.status, 415);

  const response = await worker.fetch(request('/api/agent/conversational', 'POST', { brief: { decision: 'What is in my files?' }, attachments: [text.data, image.data] }, token), e);
  assert.equal(response.status, 200);
  const parts = modelBodies.at(-1).contents.at(-1).parts;
  assert.match(parts[0].text, /notes\.md[\s\S]*72 square metres/);
  assert.equal(parts.find(part => part.inlineData)?.inlineData.data, png.toString('base64'));

  const [key] = [...objects.keys()].filter(name => name.startsWith('attachments/'));
  assert.match(key, /^attachments\/gh:12345\//);
  objects.get(key).uploaded = new Date(Date.now() - 25 * 60 * 60 * 1000);
  const pending = [];
  await worker.scheduled({ cron: '0 */3 * * *' }, e, { waitUntil: promise => pending.push(promise) });
  await Promise.all(pending);
  assert.equal(objects.has(key), false);
});

test('Cloudflare exports Word and PDF files with a readable file name', async () => {
  const { e, token } = await signedIn();
  const fonts = new URL('../node_modules/dejavu-fonts-ttf/ttf/', import.meta.url);
  const previous = globalThis.fetch;
  globalThis.fetch = async (url, init) => String(url).includes('cdn.jsdelivr.net')
    ? new Response(fs.readFileSync(new URL(String(url).split('/').pop(), fonts)))
    : previous(url, init);
  const document = { title: 'Отчёт', blocks: [{ type: 'paragraph', text: 'Grüße aus Chur.' }] };
  for (const [format, magic] of [['docx', 'PK'], ['pdf', '%PDF']]) {
    const response = await worker.fetch(request('/api/export-document', 'POST', { format, document }, token), e);
    assert.equal(response.status, 200, format);
    assert.equal(response.headers.get('Content-Disposition'), `attachment; filename="otchet.${format}"`);
    assert.equal(Buffer.from(await response.arrayBuffer()).subarray(0, magic.length).toString(), magic);
  }
  const unknown = await worker.fetch(request('/api/export-document', 'POST', { format: 'exe', document }, token), e);
  assert.equal(unknown.status, 400);
});

test('Cloudflare diagnostics report real check results and redact secrets', async () => {
  const { e, token } = await signedIn();
  const stored = [];
  const base = e.DB.prepare.bind(e.DB);
  e.DB.prepare = sql => {
    if (sql.includes('INSERT INTO diagnostic_events')) return { bind: (...values) => ({ run: async () => { stored.push(values); return {}; } }) };
    if (sql === 'SELECT 1 AS ok') return { bind: () => ({ all: async () => { throw new Error('D1_DOWN'); } }) };
    return base(sql);
  };
  const report = await (await worker.fetch(request('/api/projects/diagnostics/system', 'GET', undefined, token), e)).json();
  assert.equal(report.data.overall, 'FAIL');
  assert.equal(report.data.checks.find(check => check.name === 'database').status, 'FAIL');
  const accepted = await (await worker.fetch(request('/api/projects/diagnostics/client-events', 'POST', { events: [{ level: 'error', event: 'render', message: 'ghp_abcdefghijklmnopqrstuvwxyz123456' }] }, token), e)).json();
  assert.equal(accepted.accepted, 1);
  assert.doesNotMatch(JSON.stringify(stored), /ghp_abcdef/);
});

test('Cloudflare coding tasks require a confirmed description and never claim GitHub access', async () => {
  const { e, token } = await signedIn();
  const session = await (await worker.fetch(request('/api/session', 'GET', undefined, token), e)).json();
  assert.equal(session.capabilities.manualDelivery.githubRead, false);
  const project = await (await worker.fetch(request('/api/projects', 'POST', { name: 'Delivery' }, token), e)).json();
  const path = `/api/projects/${project.data.id}`;
  const refused = await worker.fetch(request(path + '/code/manual', 'POST', { goal: 'Add a health page' }, token), e);
  assert.equal(refused.status, 409);
  assert.equal((await refused.json()).code, 'PASSPORT_NOT_CONFIRMED');
  const gates = await (await worker.fetch(request(path + '/tasks/t1/gates', 'GET', undefined, token), e)).json();
  assert.deepEqual(gates.data, { commit: null, gates: null });
});

test('A session that was idle for more than two hours no longer signs in', async () => {
  const { e, token } = await signedIn();
  const check = async () => (await (await worker.fetch(request('/api/session', 'GET', undefined, token), e)).json()).authenticated;
  assert.equal(await check(), true);
  for (const session of e.DB.sessions.values()) session.last_seen_at = new Date(Date.now() - 3 * 60 * 60 * 1000).toISOString();
  assert.equal(await check(), false);
});

// Coding-task delivery with the database and GitHub simulated.
// The statements the delivery module uses, over two in-memory tables. An unknown statement fails the test.
function deliveryDB() {
  const tasks = [], delivery = new Map();
  const newest = (rows) => [...rows].reverse();
  const owned = (projectId, owner) => tasks.filter((t) => t.project_id === projectId && t.owner_id === owner);
  return { prepare(sql) {
    let values = [];
    const unknown = () => { throw new Error('Unexpected SQL ' + sql); };
    const statement = { bind: (...args) => { values = args; return statement; },
      first: async () => {
        const [a, b, c, d] = values;
        if (sql.includes('FROM project_code_delivery')) return delivery.has(a) ? { ...delivery.get(a) } : null;
        if (sql.includes('idempotency_key=?')) return owned(a, b).find((t) => t.idempotency_key === c) ?? null;
        if (sql.includes('WHERE id=? AND task_id=?')) return owned(c, d).find((t) => t.id === a && t.task_id === b) ?? null;
        return unknown();
      },
      all: async () => {
        const [a, b, c] = values;
        if (sql.startsWith('SELECT * FROM project_code_tasks')) return { results: newest(owned(a, b).filter((t) => !sql.includes('task_id=?') || t.task_id === c)) };
        return unknown();
      },
      run: async () => {
        let changes = 1;
        if (sql.startsWith('INSERT INTO project_code_tasks')) {
          const [id, project_id, owner_id, task_id, idempotency_key, title, package_hash, package_md, created_at, updated_at] = values;
          tasks.push({ id, project_id, owner_id, task_id, idempotency_key, title, status: 'WAITING_HUMAN', status_reason: null, package_hash, package_md, package_approved_at: null, created_at, updated_at });
        } else if (sql.startsWith('INSERT INTO project_code_delivery')) {
          const [id, package_json, state_json, updated_at] = values;
          delivery.set(id, { package_json, state_json, version: 0, updated_at });
        } else if (sql.startsWith('UPDATE project_code_delivery')) {
          const [state_json, updated_at, id, version] = values;
          const row = delivery.get(id);
          if (row?.version === version) Object.assign(row, { state_json, updated_at, version: version + 1 }); else changes = 0;
        } else if (sql.includes('SET package_approved_at=?')) {
          const [approved, updated_at, id] = values;
          Object.assign(tasks.find((t) => t.id === id), { package_approved_at: approved, updated_at });
        } else unknown();
        return { meta: { changes } };
      } };
    return statement;
  } };
}
function fakeRepository(files, { checks = 'success' } = {}) {
  const calls = [];
  const head = 'a'.repeat(40);
  const answer = (body, status = 200) => new Response(JSON.stringify(body), { status });
  const fetcher = async (url, init = {}) => {
    const { pathname, search } = new URL(url);
    const method = init.method || 'GET';
    calls.push({ method, path: pathname + search, body: init.body, agent: init.headers?.['User-Agent'] });
    if (pathname === '/repos/owner/app/installation') return answer({ id: 77 });
    if (pathname.endsWith('/access_tokens')) return answer({ token: 't', permissions: JSON.parse(init.body).permissions });
    if (pathname === '/repos/owner/app/pulls/5') return answer({ state: 'open', merged: false, head: { sha: head, ref: fetcher.branch }, base: { ref: 'main' }, html_url: 'https://github.com/owner/app/pull/5' });
    if (pathname.startsWith('/repos/owner/app/compare/')) return answer({ commits: [{ sha: head }], files });
    if (pathname.endsWith('/check-runs')) return answer({ check_runs: [{ id: 1, name: 'test', status: 'completed', conclusion: checks }, { id: 2, name: 'build', status: 'completed', conclusion: 'success' }] });
    return answer({}, 404);
  };
  return Object.assign(fetcher, { calls, head });
}
async function deliverySetup(extraEnv = {}) {
  const { privateKey } = generateKeyPairSync('rsa', { modulusLength: 2048, privateKeyEncoding: { type: 'pkcs1', format: 'pem' }, publicKeyEncoding: { type: 'spki', format: 'pem' } });
  const DB = deliveryDB();
  const env = { DB, CODE_APP_ID: '123', CODE_APP_PRIVATE_KEY: privateKey, CODE_REPOSITORY: 'owner/app', ...extraEnv };
  const user = { id: 'gh:1', login: 'owner' };
  const project = { id: 'p1', project_json: JSON.stringify({ passport: { status: 'confirmed', executor: 'manual' } }) };
  const run = async (fetcher, method, path, body) => {
    const response = await handleDelivery(new Request('https://w.test', { method, ...(body ? { body: JSON.stringify(body) } : {}) }), env, user, project, ['p1', ...path.split('/')], fetcher);
    return { status: response.status, ...(await response.json()) };
  };
  const created = await run(null, 'POST', 'code/manual', { goal: 'Add a health page' });
  const task = created.data.codeTask;
  const root = `tasks/${task.taskId}/code/${task.id}`;
  return { env, run, task, root };
}
const changed = (filename) => ({ filename, status: 'added', additions: 3, deletions: 0, patch: '@@' });

test('A returned pull request is checked, reviewed and accepted on the connected repository', async () => {
  const { run, task, root } = await deliverySetup();
  const repository = fakeRepository([changed('src/health.js')]);
  repository.branch = task.expectedBranch;
  assert.equal((await run(repository, 'POST', root + '/result', { kind: 'pr', pr_number: 5 })).code, 'APPROVAL_REQUIRED');
  await run(repository, 'POST', root + '/approve', {});
  const delivered = await run(repository, 'POST', root + '/result', { kind: 'pr', pr_number: 5 });
  assert.equal(delivered.data.status, 'DELIVERED');
  assert.equal(delivered.data.headSha, repository.head);
  const gates = await run(repository, 'GET', `tasks/${task.taskId}/gates`);
  assert.equal(gates.data.gates.test.status, 'PASS');
  assert.equal(gates.data.gates.build.status, 'PASS');
  assert.equal(gates.data.gates.test_integrity.status, 'PASS');
  assert.equal(gates.data.gates.review.status, 'NOT_RUN');
  assert.equal((await run(repository, 'POST', root + '/review', {})).data.reviewFindings.commitSha, repository.head);
  const accepted = await run(repository, 'POST', root + '/decide', { decision: 'accept', reason: 'checked' });
  assert.equal(accepted.data.decision, 'accept');
  assert.equal((await run(repository, 'GET', `tasks/${task.taskId}/gates`)).data.gates.review.status, 'PASS');
  assert.equal((await run(repository, 'POST', root + '/decide', { decision: 'reject', reason: 'x' })).code, 'DECISION_EXISTS');
  // Read-only use never asks for write permission, sends a User-Agent and writes nothing to the repository.
  for (const call of repository.calls.filter((c) => c.path.endsWith('/access_tokens'))) assert.doesNotMatch(call.body, /write/);
  assert.ok(repository.calls.every((c) => c.agent));
  assert.ok(repository.calls.every((c) => c.method === 'GET' || c.path.endsWith('/access_tokens')));
});

test('A result that changes protected files is blocked, and writing stays off unless it is switched on', async () => {
  const { run, task, root } = await deliverySetup();
  const repository = fakeRepository([changed('.github/workflows/x.yml')]);
  repository.branch = task.expectedBranch;
  await run(repository, 'POST', root + '/approve', {});
  const blocked = await run(repository, 'POST', root + '/result', { kind: 'pr', pr_number: 5 });
  assert.equal(blocked.data.status, 'BLOCKED');
  assert.equal(blocked.data.headSha, null);
  assert.equal((await run(repository, 'POST', root + '/commit-package', {})).code, 'DIFF_UPLOAD_DISABLED');
  assert.equal((await run(repository, 'POST', root + '/result', { kind: 'diff', diff: 'x' })).code, 'DIFF_UPLOAD_DISABLED');
});

test('A failed check leads to a new attempt with its own package', async () => {
  const { run, task, root } = await deliverySetup();
  const repository = fakeRepository([changed('src/health.js')], { checks: 'failure' });
  repository.branch = task.expectedBranch;
  await run(repository, 'POST', root + '/approve', {});
  await run(repository, 'POST', root + '/result', { kind: 'pr', pr_number: 5 });
  const reviewed = await run(repository, 'POST', root + '/review', {});
  assert.equal(reviewed.data.reviewFindings.hasUnresolvedHigh, true);
  assert.equal((await run(repository, 'POST', root + '/decide', { decision: 'accept' })).code, 'HIGH_FINDINGS');
  const repaired = await run(repository, 'POST', root + '/repair', { trigger: 'ci' });
  assert.equal(repaired.data.action, 'repair_started');
  assert.equal(repaired.data.child.attempt, 2);
  assert.equal((await run(repository, 'POST', root + '/repair', { trigger: 'ci' })).code, 'NOT_LATEST');
  assert.equal((await run(repository, 'GET', 'code')).data.length, 2);
});

test('With writing switched on the package and a diff go to the task branch only', async () => {
  const { run, task, root } = await deliverySetup({ CODE_REPOSITORY_WRITE: 'true' });
  const sha = (c) => c.repeat(40);
  const writes = [];
  let branchHead = null;
  let comparedFrom = '';
  const fetcher = async (url, init = {}) => {
    const { pathname } = new URL(url);
    const method = init.method || 'GET';
    const body = init.body ? JSON.parse(init.body) : null;
    const answer = (data, status = 200) => new Response(JSON.stringify(data), { status });
    if (pathname.endsWith('/installation')) return answer({ id: 77 });
    if (pathname.endsWith('/access_tokens')) return answer({ token: 't', permissions: body.permissions });
    if (method !== 'GET') writes.push({ method, pathname, body });
    if (pathname.endsWith('/git/ref/heads/main')) return answer({ object: { sha: sha('1') } });
    if (pathname.includes('/git/ref/heads/biforge/')) return branchHead ? answer({ object: { sha: branchHead } }) : answer({}, 404);
    if (pathname.endsWith('/git/refs')) { branchHead = sha('1'); return answer({}, 201); }
    if (method === 'PUT') { branchHead = sha('2'); return answer({ commit: { sha: branchHead } }, 201); }
    if (pathname.includes('/contents/')) return answer({}, 404);
    if (pathname.includes('/git/commits/')) return answer({ tree: { sha: sha('3') } });
    if (pathname.endsWith('/git/blobs')) return answer({ sha: sha('4') }, 201);
    if (pathname.endsWith('/git/trees')) return answer({ sha: sha('5') }, 201);
    if (pathname.endsWith('/git/commits')) return answer({ sha: sha('6') }, 201);
    if (pathname.includes('/git/refs/heads/biforge/')) { branchHead = sha('6'); return answer({}); }
    if (pathname.endsWith('/pulls')) return answer({ number: 9, html_url: 'https://github.com/owner/app/pull/9' }, 201);
    if (pathname.includes('/compare/')) { comparedFrom = pathname.split('/compare/')[1].split('...')[0]; return answer({ commits: [{ sha: branchHead }], files: [changed('src/health.js')] }); }
    if (pathname.endsWith('/check-runs')) return answer({ check_runs: [] });
    return answer({}, 404);
  };
  await run(fetcher, 'POST', root + '/approve', {});
  const committed = await run(fetcher, 'POST', root + '/commit-package', {});
  assert.equal(committed.status, 200);
  const diff = ['diff --git a/src/health.js b/src/health.js', 'new file mode 100644', '--- /dev/null', '+++ b/src/health.js', '@@ -0,0 +1 @@', '+export const ok = true;', ''].join('\n');
  const uploaded = await run(fetcher, 'POST', root + '/result', { kind: 'diff', diff });
  assert.equal(uploaded.data.status, 'DELIVERED', JSON.stringify(uploaded));
  assert.equal(uploaded.data.prNumber, 9);
  assert.equal(comparedFrom, sha('2'), 'the package commit is not counted as part of the result');
  for (const write of writes) {
    if (write.body?.branch) assert.equal(write.body.branch, task.expectedBranch);
    assert.doesNotMatch(write.pathname, /refs\/heads\/main|\/merge/);
  }
});


test("Project deletion retains the project when an R2 object deletion fails", async () => {
  const e = env();
  const user = { id: "gh:123", github_user_id: "123", github_login: "owner" };
  const token = "project-delete-session";
  e.DB.users.set("123", user);
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(token));
  const tokenHash = Array.from(new Uint8Array(digest), b => b.toString(16).padStart(2, "0")).join("");
  e.DB.sessions.set("delete-session", { id: "delete-session", user_id: user.id, token_hash: tokenHash, expires_at: new Date(Date.now() + 3600000).toISOString(), created_at: new Date().toISOString(), last_seen_at: new Date().toISOString() });
  const created = await worker.fetch(request("/api/projects", "POST", { name: "Delete retry test", goal: "Verify R2 cleanup" }, token), e);
  const project = (await created.json()).data;
  assert.equal(created.status, 201);
  e.DB.projectArtifacts.push({ project_id: project.id, owner_id: user.id, object_key: "artifact/one" });
  e.DB.projectBuildJobs.push({ project_id: project.id, owner_id: user.id, files_json: JSON.stringify([{ objectKey: "build/one" }]) });
  let shouldFail = true;
  const deleted = [];
  e.RESULTS = { get: async () => null, delete: async (key) => { deleted.push(key); if (shouldFail && key === "artifact/one") throw new Error("R2 temporarily unavailable"); } };
  const failed = await worker.fetch(request("/api/projects/" + project.id, "DELETE", undefined, token), e);
  assert.equal(failed.status, 503);
  assert.equal((await failed.json()).code, "PROJECT_ARTIFACT_DELETE_FAILED");
  assert.equal(e.DB.projects.has(project.id), true);
  shouldFail = false;
  deleted.length = 0;
  const retried = await worker.fetch(request("/api/projects/" + project.id, "DELETE", undefined, token), e);
  assert.equal(retried.status, 200);
  assert.deepEqual(deleted.sort(), ["artifact/one", "build/one"]);
  assert.equal(e.DB.projects.has(project.id), false);
});


test("Project plan listing fetches tasks in one project-scoped query", async () => {
  const e = env();
  const user = { id: "gh:123", github_user_id: "123", github_login: "owner" };
  const token = "project-plans-session";
  e.DB.users.set("123", user);
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(token));
  const tokenHash = Array.from(new Uint8Array(digest), b => b.toString(16).padStart(2, "0")).join("");
  e.DB.sessions.set("plans-session", { id: "plans-session", user_id: user.id, token_hash: tokenHash, expires_at: new Date(Date.now() + 3600000).toISOString(), created_at: new Date().toISOString(), last_seen_at: new Date().toISOString() });
  const created = await worker.fetch(request("/api/projects", "POST", { name: "Plans query test", goal: "Verify grouped tasks" }, token), e);
  const project = (await created.json()).data;
  assert.equal(created.status, 201);
  e.DB.projectPlans.push(
    { id: "plan-a", project_id: project.id, owner_id: user.id, version: 1, status: "active", source: "manual", template: "custom", goal: "Plan A", created_at: "2026-01-01", updated_at: "2026-01-01" },
    { id: "plan-b", project_id: project.id, owner_id: user.id, version: 1, status: "active", source: "manual", template: "custom", goal: "Plan B", created_at: "2026-01-02", updated_at: "2026-01-02" }
  );
  e.DB.projectTasks.push(
    { id: "task-a1", plan_id: "plan-a", project_id: project.id, owner_id: user.id, title: "A1", description: "First", state: "READY", priority: 1, version: 1, blocked_reason: null, created_at: "2026-01-01" },
    { id: "task-a2", plan_id: "plan-a", project_id: project.id, owner_id: user.id, title: "A2", description: "Second", state: "READY", priority: 2, version: 1, blocked_reason: null, created_at: "2026-01-02" },
    { id: "task-b1", plan_id: "plan-b", project_id: project.id, owner_id: user.id, title: "B1", description: "Third", state: "READY", priority: 1, version: 1, blocked_reason: null, created_at: "2026-01-03" }
  );
  e.DB.allQueries.length = 0;
  const response = await worker.fetch(request("/api/projects/" + project.id + "/plans", "GET", undefined, token), e);
  const body = await response.json();
  assert.equal(response.status, 200);
  const plans = new Map(body.data.map(plan => [plan.id, plan]));
  assert.deepEqual(plans.get("plan-a").nodes.map(node => node.id), ["task-a1", "task-a2"]);
  assert.deepEqual(plans.get("plan-b").nodes.map(node => node.id), ["task-b1"]);
  const taskQueries = e.DB.allQueries.filter(sql => sql.includes("FROM project_tasks"));
  assert.equal(taskQueries.length, 1);
  assert.ok(taskQueries[0].includes("WHERE project_id=? AND owner_id=?"));
  e.DB.allQueries.length = 0;
  const taskList = await worker.fetch(request("/api/projects/" + project.id + "/plans/plan-a/tasks", "GET", undefined, token), e);
  const taskListBody = await taskList.json();
  assert.equal(taskList.status, 200);
  assert.deepEqual(taskListBody.data.map(task => task.id), ["task-a1", "task-a2"]);
  const scopedQueries = e.DB.allQueries.filter(sql => sql.includes("FROM project_tasks"));
  assert.equal(scopedQueries.length, 1);
  assert.ok(scopedQueries[0].includes("WHERE project_id=? AND owner_id=? AND plan_id=?"));
  const workerSource = fs.readFileSync(new URL("../cloudflare/worker/worker.js", import.meta.url), "utf8");
  assert.ok(workerSource.includes("SELECT COUNT(*) AS n FROM project_tasks WHERE project_id=? AND owner_id=? AND plan_id=? AND state!='DONE'"));
  assert.ok(workerSource.includes("WHERE project_id=? AND owner_id=? AND plan_id=? AND state='BLOCKED'"));
});
