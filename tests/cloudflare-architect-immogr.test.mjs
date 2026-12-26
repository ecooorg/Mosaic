import { readFile } from 'node:fs/promises';
import test from 'node:test';
import assert from 'node:assert/strict';
import worker from '../cloudflare/worker/worker.js';
import { readFileSync, readdirSync } from 'node:fs';
import JSZip from 'jszip';

const digest = async value => {
  const bytes = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value));
  return Array.from(new Uint8Array(bytes), b => b.toString(16).padStart(2, '0')).join('');
};

let modelReply='Architect response';
const realFetch=globalThis.fetch;
const geminiReply=text=>new Response(JSON.stringify({candidates:[{content:{parts:[{text}]}}]}),{status:200,headers:{'content-type':'application/json'}});
const stubModel=(reply='Architect response')=>{modelReply=reply;globalThis.fetch=async url=>{if(String(url).includes(':generateContent'))return geminiReply(modelReply);throw new Error('Unexpected fetch '+url);};};
test.afterEach(()=>{globalThis.fetch=realFetch;});

class ProjectDB {
  users = new Map(); sessions = new Map(); projects = new Map();
  plans = new Map(); tasks = new Map(); approvals = new Map(); events = []; buildJobs = new Map(); artifacts = new Map();
  prepare(sql) {
    let v=[];
    const stmt={
      bind:(...args)=>{v=args;return stmt;},
      first:async()=>{
        if(sql.includes('FROM sessions s JOIN users u')){
          const session=[...this.sessions.values()].find(x=>x.token_hash===v[0]&&x.expires_at>v[1]);
          if(!session)return null;
          const user=[...this.users.values()].find(x=>x.id===session.user_id);
          return user?{...user,session_id:session.id}:null;
        }
        if(sql.includes('FROM projects WHERE id=? AND owner_id=?')){
          const p=this.projects.get(v[0]);return p?.owner_id===v[1]?{...p}:null;
        }
        if(sql.includes('FROM project_build_jobs WHERE artifact_id=?')){const j=[...this.buildJobs.values()].find(item=>item.artifact_id===v[0]&&item.project_id===v[1]&&item.owner_id===v[2]&&item.status==='done');return j?{id:j.id}:null;}
        if(sql.includes('FROM project_build_jobs WHERE id=?')){const j=this.buildJobs.get(v[0]);return j?.project_id===v[1]&&j.owner_id===v[2]?{...j}:null;}
        if(sql.includes('FROM project_approvals WHERE id=?')){
          const a=this.approvals.get(v[0]);return a?.project_id===v[1]&&a.owner_id===v[2]?{...a}:null;
        }
        if(sql.includes('FROM project_tasks t JOIN project_plans p')){
          const t=this.tasks.get(v[0]),p=t&&this.plans.get(t.plan_id);
          return t&&t.project_id===v[1]&&t.owner_id===v[2]?{...t,plan_status:p?.status}:null;
        }
        if(sql.includes('FROM project_tasks WHERE id=?')){
          const t=this.tasks.get(v[0]);return t?.project_id===v[1]&&t.owner_id===v[2]?{...t}:null;
        }
        return null;
      },
      all:async()=>{
        if(sql.includes('FROM projects WHERE owner_id='))return{results:[...this.projects.values()].filter(p=>p.owner_id===v[0])};
        if(sql.includes('FROM project_plans WHERE project_id='))return{results:[...this.plans.values()].filter(p=>p.project_id===v[0]&&p.owner_id===v[1])};
        if(sql.includes('FROM project_approvals WHERE project_id='))return{results:[...this.approvals.values()].filter(a=>a.project_id===v[0]&&a.owner_id===v[1])};
        if(sql.includes('FROM project_tasks WHERE project_id='))return{results:[...this.tasks.values()].filter(t=>t.project_id===v[0]&&t.owner_id===v[1])};
        if(sql.includes('FROM project_build_jobs WHERE project_id='))return{results:[...this.buildJobs.values()].filter(j=>j.project_id===v[0]&&j.owner_id===v[1])};
        return{results:[]};
      },
      run:async()=>{
        if(sql.includes('UPDATE sessions SET last_seen_at')){const s=this.sessions.get(v[1]);if(s)s.last_seen_at=v[0];}
        else if(sql.includes('INSERT INTO projects')){const [id,owner_id,name,project_json,created_at,updated_at]=v;this.projects.set(id,{id,owner_id,name,project_json,version:1,updated_at,created_at});}
        else if(sql.includes('INSERT INTO project_settings')){}
        else if(sql.includes('INSERT INTO project_events'))this.events.push(v);
        else if(sql.includes('INSERT INTO project_build_jobs')){const [id,project_id,owner_id,goal,constraints_text,approved_brief,user_notes,base_job_id,created_at,updated_at]=v;this.buildJobs.set(id,{id,project_id,owner_id,goal,constraints_text,approved_brief,user_notes,base_job_id,status:'queued',attempt:0,files_json:'[]',report_json:'{}',created_at,updated_at});}
        else if(sql.includes("UPDATE project_build_jobs SET status='running'")){const [attempt,updated_at,id,owner]=v;const j=this.buildJobs.get(id);if(j?.owner_id===owner&&j.status!=='cancelled')Object.assign(j,{status:'running',attempt,updated_at});}
        else if(sql.includes("UPDATE project_build_jobs SET status='done'")){const [stack,files_json,artifact_id,report_json,result_json,note,updated_at,completed_at,id,owner]=v;const j=this.buildJobs.get(id);if(j?.owner_id===owner&&j.status!=='cancelled')Object.assign(j,{status:'done',outcome:'PARTIAL',goal_implemented:0,stack,files_json,artifact_id,report_json,result_json,note,updated_at,completed_at});}
        else if(sql.includes("UPDATE project_build_jobs SET status='cancelled'")){const [updated_at,completed_at,id,project_id,owner]=v;const j=this.buildJobs.get(id);if(j?.owner_id===owner&&['queued','running'].includes(j.status)){Object.assign(j,{status:'cancelled',updated_at,completed_at});return{meta:{changes:1}};}return{meta:{changes:0}};}
        else if(sql.includes("UPDATE project_build_jobs SET status='queued',attempt=?")){const [attempt,updated_at,id,owner]=v;const j=this.buildJobs.get(id);if(j?.owner_id===owner&&j.status!=='cancelled')Object.assign(j,{status:'queued',attempt,updated_at});}
        else if(sql.includes('UPDATE project_build_jobs SET files_json=?')){const [files_json,report_json,note,updated_at,id,owner]=v;const j=this.buildJobs.get(id);if(j?.owner_id===owner&&j.status==='running')Object.assign(j,{files_json,report_json,note,updated_at});}
        else if(sql.includes("UPDATE project_build_jobs SET status='queued'")){const [error_code,note,updated_at,id,owner]=v;const j=this.buildJobs.get(id);if(j?.owner_id===owner&&j.status!=='cancelled')Object.assign(j,{status:'queued',error_code,note,updated_at});}
        else if(sql.includes("UPDATE project_build_jobs SET status='failed'")){const [error_code,note,updated_at,completed_at,id,owner]=v;const j=this.buildJobs.get(id);if(j?.owner_id===owner&&j.status!=='cancelled')Object.assign(j,{status:'failed',error_code,note,updated_at,completed_at});}
        else if(sql.includes('INSERT INTO project_artifacts')){const [id,project_id,owner_id,artifact_id,filename,mime,size,sha256,object_key,created_at]=v;this.artifacts.set(artifact_id,{id,project_id,owner_id,artifact_id,version:1,filename,mime,size,sha256,object_key,created_at});}
        else if(sql.includes('INSERT INTO project_plans')){const [id,project_id,owner_id,source,template,goal,nodes_json,created_at,updated_at]=v;this.plans.set(id,{id,project_id,owner_id,version:1,status:'PENDING_APPROVAL',source,template,goal,nodes_json,created_at,updated_at});}
        else if(sql.includes('INSERT INTO project_tasks')){const [id,plan_id,project_id,owner_id,title,description,priority,idempotency_key,created_at,updated_at,blocked_reason]=v;this.tasks.set(id,{id,plan_id,project_id,owner_id,title,description,priority,idempotency_key,created_at,updated_at,blocked_reason,state:'BLOCKED',version:1,attempt:0,result_json:'{}'});}
        else if(sql.includes('INSERT INTO project_approvals')){const [id,project_id,owner_id,details_json,created_at]=v;this.approvals.set(id,{id,project_id,owner_id,kind:'plan',status:'PENDING',details_json,decision_json:'{}',created_at,decided_at:null});}
        else if(sql.includes('UPDATE project_approvals SET status=')){const [status,decision_json,decided_at,id,owner]=v;const a=this.approvals.get(id);if(a?.owner_id===owner&&a.status==='PENDING'){Object.assign(a,{status,decision_json,decided_at});}}
        else if(sql.includes('UPDATE project_plans SET status=')){const [status,updated_at,id,project_id,owner]=v;const p=this.plans.get(id);if(p?.project_id===project_id&&p.owner_id===owner)Object.assign(p,{status,updated_at});}
        else if(sql.includes('UPDATE project_tasks SET state=?,blocked_reason=')){const [state,blocked_reason,updated_at,project_id,owner,plan_id]=v;for(const t of this.tasks.values())if(t.project_id===project_id&&t.plan_id===plan_id&&t.owner_id===owner&&t.state==='BLOCKED')Object.assign(t,{state,blocked_reason,updated_at,version:t.version+1});}
        else if(sql.includes("UPDATE project_tasks SET state='QUEUED'")){const [updated_at,id,owner,version]=v;const t=this.tasks.get(id);if(t?.owner_id===owner&&t.version===version&&t.state==='READY')Object.assign(t,{state:'QUEUED',updated_at,version:t.version+1,blocked_reason:null});}
        else if(sql.includes('UPDATE projects SET project_json=')){const [project_json,updated_at,id,owner,version]=v;const p=this.projects.get(id);if(p?.owner_id===owner&&p.version===version)Object.assign(p,{project_json,updated_at,version:p.version+1});}
        return{meta:{changes:1}};
      }
    };
    return stmt;
  }
}

const auth = async (db, token='architect-session') => {
  const user={id:'gh:123',github_user_id:'123',github_login:'owner'};
  db.users.set('123',user);
  db.sessions.set('session-1',{id:'session-1',user_id:user.id,token_hash:await digest(token),expires_at:new Date(Date.now()+3600000).toISOString(),created_at:new Date().toISOString(),last_seen_at:new Date().toISOString()});
  return token;
};
const request=(path,method='GET',body,token='architect-session')=>new Request('https://mosaic-api-staging.ecooorg.workers.dev'+path,{method,headers:{Authorization:'Bearer '+token,...(body?{'content-type':'application/json'}:{})},body:body?JSON.stringify(body):undefined});

test('Architect persists plans, requires approval, queues tasks and preserves project ownership',async()=>{
  const DB=new ProjectDB(),token=await auth(DB);
  const sent=[];
  const objects=new Map();
  const RESULTS={put:async(key,body,options={})=>objects.set(key,{bytes:new Uint8Array(body),metadata:options.customMetadata||{}}),get:async key=>{const item=objects.get(key);return item?{size:item.bytes.byteLength,customMetadata:item.metadata,text:async()=>new TextDecoder().decode(item.bytes),body:new Blob([item.bytes]).stream()}:null;},delete:async key=>objects.delete(key)};
  stubModel();
  const env={DB,GEMINI_API_KEY:'test-key',RESULTS,TASKS:{send:async message=>sent.push(message)}};
  const created=await worker.fetch(request('/api/projects','POST',{name:'Mosaic launch',goal:'Deliver a stable product'},token),env);
  assert.equal(created.status,201);
  const project=(await created.json()).data;
  const planResponse=await worker.fetch(request('/api/projects/'+project.id+'/plans','POST',{source:'template',template:'spec_arch_review_approval',goal:'Deliver a stable product'},token),env);
  assert.equal(planResponse.status,201);
  const plan=(await planResponse.json()).data;
  assert.equal(plan.nodes.length,5);
  assert.equal(plan.status,'PENDING_APPROVAL');
  const approvals=await worker.fetch(request('/api/projects/'+project.id+'/approvals','GET',undefined,token),env);
  const approval=(await approvals.json()).data[0];
  assert.equal(approval.status,'PENDING');
  const decision=await worker.fetch(request('/api/projects/'+project.id+'/approvals/'+approval.id+'/decision','POST',{decision:'APPROVED'},token),env);
  assert.equal(decision.status,200);
  const tasksResponse=await worker.fetch(request('/api/projects/'+project.id+'/tasks','GET',undefined,token),env);
  const tasks=(await tasksResponse.json()).data;
  assert.equal(tasks.length,5);
  assert.ok(tasks.every(task=>task.state==='READY'));
  const queued=await worker.fetch(request('/api/projects/'+project.id+'/tasks/'+tasks[0].id+'/queue','POST',{expected_version:tasks[0].version,idempotency_key:'test-queue-1'},token),env);
  assert.equal(queued.status,200);
  assert.equal(sent.length,1);
  assert.equal(sent[0].type,'architect_task');
  assert.equal(sent[0].taskId,tasks[0].id);
});

test('Architect drafts a project-specific plan and leaves it pending owner approval',async()=>{
  const DB=new ProjectDB(),token=await auth(DB);
  stubModel(JSON.stringify({tasks:[
    {title:'Map monthly income and expenses',description:'Define transaction fields and monthly totals.',priority:1},
    {title:'Build the budget dashboard',description:'Create a dashboard with category totals and month filters.',priority:2}
  ]}));
  const env={DB,RESULTS:{put:async()=>{}},GEMINI_API_KEY:'test-key',TASKS:{send:async()=>{}}};
  const created=await worker.fetch(request('/api/projects','POST',{name:'Budget tracker',goal:'Create a personal budget tracker'},token),env);
  const project=(await created.json()).data;
  const response=await worker.fetch(request('/api/projects/'+project.id+'/plans','POST',{goal:'Create a personal budget tracker',source:'model'},token),env);
  assert.equal(response.status,201);
  const plan=(await response.json()).data;
  assert.equal(plan.source,'model');
  assert.equal(plan.status,'PENDING_APPROVAL');
  assert.equal(plan.nodes.length,2);
  assert.equal(plan.nodes[0].title,'Map monthly income and expenses');
  assert.equal([...DB.approvals.values()][0].status,'PENDING');
});

test('Architect code build produces a downloadable source ZIP and a truthful partial validation report',async()=>{
  const DB=new ProjectDB(),token=await auth(DB),sent=[],objects=new Map();
  const RESULTS={put:async(key,body,options={})=>objects.set(key,{bytes:new Uint8Array(body),metadata:options.customMetadata||{}}),get:async key=>{const item=objects.get(key);return item?{size:item.bytes.byteLength,customMetadata:item.metadata,text:async()=>new TextDecoder().decode(item.bytes),body:new Blob([item.bytes]).stream()}:null;}};
  stubModel();
  const env={DB,RESULTS,GEMINI_API_KEY:'test-key',TASKS:{send:async message=>sent.push(message)}};
  const created=await worker.fetch(request('/api/projects','POST',{name:'Buildable project',goal:'Create a simple personal budget tracker'},token),env);
  const project=(await created.json()).data;
  assert.equal(project.state.passport.status,'confirmed');
  const started=await worker.fetch(request('/api/projects/'+project.id+'/code/build','POST',{goal:'Create a simple personal budget tracker'},token),env);
  assert.equal(started.status,202);
  const job=(await started.json()).data;
  assert.equal(job.status,'queued');
  assert.equal(sent[0].type,'architect_code_build');
  const message={id:'build-message',body:sent[0],ack(){this.acked=true;},retry(){this.retried=true;}};
  await worker.queue({queue:'mosaic-tasks-staging',messages:[message]},env);
  assert.equal(message.acked,true);
  const status=await worker.fetch(request('/api/projects/'+project.id+'/code/build/'+job.jobId,'GET',undefined,token),env);
  const result=(await status.json()).data;
  assert.equal(result.status,'done');
  assert.equal(result.outcome,'PARTIAL');
  assert.equal(result.goalImplemented,false);
  assert.ok(result.downloadUrl);
  assert.ok(result.files.length>=3);
  const artifact=DB.artifacts.get(DB.buildJobs.get(job.jobId).artifact_id);
  const zip=objects.get(artifact.object_key).bytes;
  assert.deepEqual([...zip.slice(0,4)],[0x50,0x4b,0x03,0x04]);
});

test('Architect build without a usable model manifest ships only a labelled scaffold, never a canned app',async()=>{
  const DB=new ProjectDB(),token=await auth(DB),sent=[],objects=new Map();
  const RESULTS={put:async(key,body)=>objects.set(key,new Uint8Array(body))};
  stubModel('not a file manifest');
  const env={DB,RESULTS,GEMINI_API_KEY:'test-key',TASKS:{send:async message=>sent.push(message)}};
  const created=await worker.fetch(request('/api/projects','POST',{name:'Task list',goal:'Build a task manager'},token),env);
  const project=(await created.json()).data;
  const started=await worker.fetch(request('/api/projects/'+project.id+'/code/build','POST',{goal:'Build a task manager'},token),env);
  const job=(await started.json()).data;
  await worker.queue({queue:'mosaic-tasks-staging',messages:[{id:'m',body:sent[0],ack(){},retry(){}}]},env);
  const stored=DB.buildJobs.get(job.jobId);
  assert.equal(JSON.parse(stored.report_json).failureReason,'model_file_manifest_unavailable_fallback_scaffold');
  assert.doesNotMatch(stored.files_json,/mosaic-task-manager|addEventListener/);
});

test('Architect build repairs a syntax error once and reports it honestly when it cannot',async()=>{
  const broken={name:'app',stack:'static',files:[{path:'index.html',content:'<script src="app.js"></script>'},{path:'app.js',content:'const id = Math.random().toString(36.substring(2));'+'\n// filler\n'.repeat(900)}]};
  const fixed={files:[{path:'app.js',content:'const id = Math.random().toString(36).substring(2);'+'\n// filler\n'.repeat(900)}]};
  for(const [second,expected] of [[fixed,'runtime_validation_not_performed'],[broken,'syntax_errors']]){
    const DB=new ProjectDB(),token=await auth(DB),sent=[],objects=new Map();
    const RESULTS={put:async(key,body)=>objects.set(key,new Uint8Array(body))};
    let calls=0;
    globalThis.fetch=async(url,init)=>{const text=String(init?.body||'');if(text.includes('Expand the short project request'))return geminiReply('{}');return geminiReply(JSON.stringify(++calls===1?broken:second));};
    const env={DB,RESULTS,ARCHITECT_STAGED_BUILDER:'off',GEMINI_API_KEY:'test-key',TASKS:{send:async message=>sent.push(message)}};
    const project=(await (await worker.fetch(request('/api/projects','POST',{name:'App',goal:'Build an app'},token),env)).json()).data;
    const job=(await (await worker.fetch(request('/api/projects/'+project.id+'/code/build','POST',{goal:'Build an app'},token),env)).json()).data;
    await worker.queue({queue:'mosaic-tasks-staging',messages:[{id:'m',body:sent[0],ack(){},retry(){}}]},env);
    const report=JSON.parse(DB.buildJobs.get(job.jobId).report_json);
    assert.equal(calls,2);
    assert.equal(report.failureReason,expected);
    assert.equal(report.syntaxErrors.length,expected==='syntax_errors'?1:0);
  }
});

// A model that answers every step of the staged builder for a small three-module counter.
const stagedFiles={
  'store.js':"export const state = { total: 0 };\nexport function add(amount) {\n  state.total += amount;\n  localStorage.setItem('total', String(state.total));\n  return state.total;\n}\n",
  'style.css':'body { font: 16px system-ui; }\n.total { font-weight: 700; }\n',
  'index.html':'<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Counter</title><link rel="stylesheet" href="style.css"></head><body><main><h1>Counter</h1><p id="total" class="total">0</p><button id="add">Add one</button></main><script type="module" src="app.js"></script></body></html>\n',
  'app.js':"import { add, state } from './store.js';\nconst total = document.getElementById('total');\nconst render = () => { total.textContent = String(state.total); };\ndocument.getElementById('add').addEventListener('click', () => { add(1); render(); });\nfunction restore() {\n  const saved = Number(localStorage.getItem('total') || 0);\n  if (Number.isFinite(saved) && saved > 0) add(saved);\n  render();\n}\nfunction onKey(event) {\n  if (event.key === '+') { add(1); render(); }\n  if (event.key === '-') { add(-1); render(); }\n}\ndocument.addEventListener('keydown', onKey);\nrestore();\n"
};
function stagedModel({onCoder}={}){
  const seen={coder:[],prompts:[]};
  globalThis.fetch=async(url,init)=>{
    if(!String(url).includes(':generateContent'))throw new Error('Unexpected fetch '+url);
    const text=JSON.parse(init.body).contents.at(-1).parts[0].text;seen.prompts.push(text);
    if(text.includes('Create a focused but complete project specification'))return geminiReply(JSON.stringify({schemaVersion:1,title:'Counter',goal:'Count things',language:'en',stack:'static_site',features:['add one','keep the total'],nonGoals:[],acceptance:['has_file:index.html']}));
    if(text.includes('Create a Plan JSON'))return geminiReply(JSON.stringify({schemaVersion:1,specHash:'x',order:['store','style','index','app'],units:[['store','store.js',[]],['style','style.css',[]],['index','index.html',['style']],['app','app.js',['store','index']]].map(([id,path,dependsOn])=>({id,kind:'file',path,purpose:id,dependsOn,exports:[],contract:id,maxOutputTokens:4000,status:'pending',attempts:0}))}));
    const unit=/Output exactly one marker block for path ([\w./-]+?)\.(?:\s|$|\n|[A-Z])/.exec(text)?.[1]||/COMPLETE corrected file for path (\S+)/.exec(text)?.[1];
    if(unit&&stagedFiles[unit]){seen.coder.push(unit);const special=await onCoder?.(unit,seen);if(special)return special;return geminiReply('<<<FILE '+unit+'>>>\n'+stagedFiles[unit]+'<<<END>>>');}
    return geminiReply('{}');
  };
  return seen;
}
async function stagedSetup(goal='Count things and keep the total'){
  const DB=new ProjectDB(),token=await auth(DB),sent=[],objects=new Map();
  const RESULTS={put:async(key,body)=>objects.set(key,typeof body==='string'?new TextEncoder().encode(body):new Uint8Array(body)),delete:async key=>objects.delete(key),
    get:async key=>objects.has(key)?{text:async()=>new TextDecoder().decode(objects.get(key)),body:new Blob([objects.get(key)]).stream()}:null};
  const env={DB,RESULTS,GEMINI_API_KEY:'test-key',AI_RETRY_DELAY_MS:0,TASKS:{send:async message=>sent.push(message)}};
  const project=(await (await worker.fetch(request('/api/projects','POST',{name:'Counter',goal},token),env)).json()).data;
  const job=(await (await worker.fetch(request('/api/projects/'+project.id+'/code/build','POST',{goal},token),env)).json()).data;
  const run=async()=>{const seen={ack:0,retry:0};await worker.queue({queue:'mosaic-tasks-staging',messages:[{id:'m',body:sent.at(-1),ack(){seen.ack++;},retry(){seen.retry++;}}]},env);return seen;};
  const status=async()=>(await (await worker.fetch(request('/api/projects/'+project.id+'/code/build/'+job.jobId,'GET',undefined,token),env)).json()).data;
  const archive=async()=>(await JSZip.loadAsync(objects.get(DB.artifacts.get(DB.buildJobs.get(job.jobId).artifact_id).object_key)));
  return {DB,env,token,project,job,sent,objects,run,status,archive};
}

test('Architect builds a new browser program file by file and shows the progress',async()=>{
  const t=await stagedSetup();let during;
  const model=stagedModel({onCoder:async unit=>{if(unit==='app.js')during=await t.status();}});
  assert.equal((await t.run()).ack,1);
  assert.equal(during.status,'running');assert.equal(during.stage,'code');assert.equal(during.report,null);
  assert.ok(during.callsUsed>=3);
  assert.deepEqual(during.files.filter(file=>file.state==='working').map(file=>file.path),['app.js']);
  assert.equal(during.files.filter(file=>file.downloadUrl).length,2);
  assert.equal(during.files.find(file=>file.path==='app.js').downloadUrl,undefined);
  const done=await t.status();
  assert.equal(done.status,'done');assert.equal(done.outcome,'PARTIAL');assert.equal(done.goalImplemented,false);
  assert.equal(done.report.engine,'staged');assert.equal(done.report.runtimeVerified,false);
  assert.ok(done.report.checksRun.includes('module-contracts'));
  assert.equal(done.report.failureReason,'runtime_validation_not_performed');assert.match(done.note,/static checks passed/);
  assert.deepEqual(done.files.map(file=>file.path).sort(),Object.keys(stagedFiles).sort());
  assert.ok(done.files.every(file=>file.downloadUrl&&!file.objectKey));
  assert.equal(new Set(model.coder).size,4);
  // Exact names and formats live only in the request: the plan and every file must receive it verbatim, not a summary.
  const writing=model.prompts.filter(text=>text.includes('Create a Plan JSON')||text.includes('Output exactly one marker block'));
  assert.equal(writing.length,5);
  for(const text of writing)assert.match(text,/ORIGINAL USER REQUEST[^]*Count things and keep the total/);
  const zip=await t.archive(),page=await zip.file('index.html').async('string');
  assert.match(page,/localStorage\.setItem/);assert.doesNotMatch(page,/src="app\.js"/);
  assert.equal(await zip.file('standalone.html').async('string'),page);
  assert.equal((await zip.file('source/app.js').async('string')).trim(),stagedFiles['app.js'].trim());
  assert.equal(JSON.parse(await zip.file('build-report.json').async('string')).outcome,'PARTIAL');
  assert.ok(![...t.objects.keys()].some(key=>key.endsWith('engine-state.json')));
});

test('A long Architect build gives the queue back and continues without writing a file twice',async()=>{
  const t=await stagedSetup(),realNow=Date.now;let shift=0;
  const model=stagedModel({onCoder:()=>{shift+=6*60*1000;}});
  Date.now=()=>realNow()+shift;
  try{
    let runs=0;
    while(DB_status()!=='done'&&runs<8){runs++;const before=t.sent.length;assert.equal((await t.run()).ack,1);if(DB_status()!=='done'){assert.equal(t.sent.length,before+1);assert.equal(t.sent.at(-1).slice,runs);assert.equal(t.DB.buildJobs.get(t.job.jobId).attempt,0);}}
    assert.ok(runs>=3);
  }finally{Date.now=realNow;}
  function DB_status(){return t.DB.buildJobs.get(t.job.jobId).status;}
  assert.equal((await t.status()).report.engine,'staged');
  assert.deepEqual([...model.coder].sort(),Object.keys(stagedFiles).sort());
});

test('A model outage in the middle of an Architect build is retried and keeps the finished files',async()=>{
  const t=await stagedSetup();let down=true;
  const model=stagedModel({onCoder:unit=>unit==='app.js'&&down?new Response('{}',{status:400}):undefined});
  assert.equal((await t.run()).retry,1);
  assert.equal(t.DB.buildJobs.get(t.job.jobId).status,'queued');
  assert.equal(t.DB.buildJobs.get(t.job.jobId).error_code,'AI_ALL_MODELS_FAILED');
  down=false;
  assert.equal((await t.run()).ack,1);
  assert.equal((await t.status()).report.engine,'staged');
  assert.equal(model.coder.filter(item=>item==='store.js').length,1);
});

test('Cancelling a staged build between two parts removes its working state',async()=>{
  const t=await stagedSetup(),realNow=Date.now;let shift=0;
  stagedModel({onCoder:()=>{shift+=6*60*1000;}});Date.now=()=>realNow()+shift;
  try{await t.run();}finally{Date.now=realNow;}
  const state=()=>[...t.objects.keys()].filter(key=>key.endsWith('engine-state.json')).length;
  assert.equal(state(),1);
  await worker.fetch(request('/api/projects/'+t.project.id+'/code/build/'+t.job.jobId+'/cancel','POST',{},t.token),t.env);
  assert.equal(state(),0);
  await t.run();
  assert.equal(t.DB.buildJobs.get(t.job.jobId).status,'cancelled');
});

test('An interrupted staged build, another stack and the off switch use the single-pass build',async()=>{
  const {needsOtherStack}=await import('../cloudflare/worker/architect-build.js');
  for(const goal of ['A Python script that renames files','REST API with Express','Телеграм-бот для заметок'])assert.equal(needsOtherStack(goal),true,goal);
  for(const goal of ['tetris in JavaScript','Personal budget tracker','Notes app without a backend, no Python','Игра змейка','A page about rust-coloured birds'.replace('rust','red')])assert.equal(needsOtherStack(goal),false,goal);
  const single=JSON.stringify({name:'app',stack:'static',files:[{path:'index.html',content:'<h1>App</h1>'}]});
  const t=await stagedSetup();
  t.objects.set('project-builds/'+t.DB.buildJobs.get(t.job.jobId).owner_id+'/'+t.project.id+'/'+t.job.jobId+'/engine-state.json',new TextEncoder().encode('{"active":true}'));
  stubModel(single);await t.run();
  assert.equal((await t.status()).report.engine,'single_pass');
  assert.equal((await t.status()).report.stagedBuilder,'previous_run_interrupted');
  const off=await stagedSetup();off.env.ARCHITECT_STAGED_BUILDER='off';
  stubModel(single);await off.run();
  assert.equal((await off.status()).report.stagedBuilder,'disabled');
});

test('Continuing a staged program keeps its modules and still ships a page that opens by itself',async()=>{
  const t=await stagedSetup();stagedModel();await t.run();
  const first=await t.status(),artifactId=t.DB.buildJobs.get(t.job.jobId).artifact_id;
  assert.equal(first.status,'done');
  const next=(await (await worker.fetch(request('/api/projects/'+t.project.id+'/code/continue','POST',{goal:'Make the button say Plus',artifact_id:artifactId},t.token),t.env)).json()).data;
  stubModel(JSON.stringify({files:[{path:'index.html',content:stagedFiles['index.html'].replace('Add one','Plus')}]}));
  await t.run();
  const job=t.DB.buildJobs.get(next.jobId);
  assert.equal(job.status,'done');
  assert.equal(JSON.parse(job.report_json).stagedBuilder,'continuation');
  const zip=await JSZip.loadAsync(t.objects.get(t.DB.artifacts.get(job.artifact_id).object_key));
  assert.equal((await zip.file('store.js').async('string')).trim(),stagedFiles['store.js'].trim());
  const page=await zip.file('standalone.html').async('string');
  assert.match(page,/Plus/);assert.match(page,/localStorage\.setItem/);assert.doesNotMatch(page,/^import /m);
});

test('ImmoGR scheduled discovery rotates localities, stores deduplicated leads and reports unverified provenance',async()=>{
  const state={id:1,cursor:0,lease_until:null,last_status:'never_run',total_leads:0};
  const leads=new Map(),runs=new Map();
  const DB={prepare(sql){
    let v=[];
    const stmt={bind:(...args)=>{v=args;return stmt;},
      first:async()=>{
        if(sql.includes('SELECT cursor FROM immogr_discovery_state'))return{cursor:state.cursor};
        if(sql.includes('SELECT id FROM immogr_discovery_leads WHERE canonical_url='))return leads.has(v[0])?{id:leads.get(v[0]).id}:null;
        if(sql.includes('SELECT COUNT(*) AS n FROM immogr_discovery_leads'))return{n:leads.size};
        if(sql.includes('SELECT * FROM immogr_discovery_state'))return{...state,last_localities_json:JSON.stringify(state.lastLocalities||[])};
        return null;
      },
      all:async()=>({results:[...runs.values()].sort((a,b)=>b.started_at.localeCompare(a.started_at)).slice(0,5)}),
      run:async()=>{
        if(sql.includes('INSERT OR IGNORE INTO immogr_discovery_state')){}
        else if(sql.includes('UPDATE immogr_discovery_state SET lease_until=')){if(state.lease_until&&state.lease_until>v[3])return{meta:{changes:0}};state.lease_until=v[0];state.last_started_at=v[1];state.last_status='running';}
        else if(sql.includes('INSERT INTO immogr_discovery_runs')){runs.set(v[0],{id:v[0],started_at:v[1],status:'running',localities_json:v[2],queries_count:0,results_count:0,new_leads_count:0,updated_leads_count:0});}
        else if(sql.includes('INSERT INTO immogr_discovery_leads')){const [id,url,title,description,locality,host,provider,published,discovered,lastSeen,sourceStatus,extracted,evidence]=v;leads.set(url,{id,canonical_url:url,title,description,locality_id:locality,source_host:host,source_provider:provider,published_at:published,discovered_at:discovered,last_seen_at:lastSeen,source_status:sourceStatus,verification_status:'unverified',extracted_json:extracted,evidence_json:evidence});}
        else if(sql.includes('UPDATE immogr_discovery_runs SET completed_at=')){const [completed,status,queries,results,newCount,updated,error,id]=v;Object.assign(runs.get(id),{completed_at:completed,status,queries_count:queries,results_count:results,new_leads_count:newCount,updated_leads_count:updated,error_code:error});}
        else if(sql.includes('UPDATE immogr_discovery_state SET cursor=')){const [cursor,completed,status,error,localities,found,total,updated]=v;Object.assign(state,{cursor,lease_until:null,last_completed_at:completed,last_status:status,last_error:error,lastLocalities:JSON.parse(localities),last_found_count:found,total_leads:total,updated_at:updated});}
        return{meta:{changes:1}};
      }
    };return stmt;
  }};
  const objects=new Map();
  const RESULTS={
    get:async key=>{const item=objects.get(key);if(!item)return null;return{size:item.bytes.byteLength,customMetadata:item.metadata,text:async()=>new TextDecoder().decode(item.bytes),body:new Blob([item.bytes]).stream()};},
    put:async(key,bytes,options={})=>objects.set(key,{bytes:bytes instanceof ArrayBuffer?new Uint8Array(bytes):new Uint8Array(bytes),metadata:options.customMetadata||{}})
  };
  const env={DB,RESULTS,TAVILY_API_KEY:'test-key'};
  const originalFetch=globalThis.fetch;
  globalThis.fetch=async(url,init={})=>{
    const target=String(url);
    if(target.includes('raw.githubusercontent.com/ecooorg/Mosaic/')){
      const record={propertyId:'seed-1',localityId:'chur',displayName:'Seed property',description:'seed registry'};
      const line=JSON.stringify({...record,padding:'x'.repeat(1100)})+'\n';
      return new Response(line,{status:200,headers:{etag:'"registry-v1"'}});
    }
    if(target==='https://api.tavily.com/search'){
      return new Response(JSON.stringify({results:[
        {title:'2.5 Zimmer Wohnung in Chur',url:'https://www.homegate.ch/mieten/wohnung/ort-chur/123456',content:'2.5 Zimmer Wohnung in Chur, CHF 1,400 per month',published_date:'2026-12-15'},
        {title:'Immobilien mieten und kaufen | newhome.ch',url:'https://www.newhome.ch/de/mieten/suchen/wohnung/wohnung/ort-churwalden/liste?skipCount=0&rowCount=20&immocode=6115916',content:'Wohnung in Churwalden'},
        {title:'Exposé PDF',url:'https://www.homegate.ch/docs/4001234567.pdf',content:'Wohnung in Chur'},
        {title:'Immobilienpreise Chur',url:'https://www.homegate.ch/de/immobilienpreise/chur/1234567',content:'Wohnung in Chur'},
        {title:'DEFLORIN AG',url:'https://www.homegate.ch/agency/h413/deflorin-ag',content:'Immobilien in Cazis'},
        {title:'Property for rent in Flims GR',url:'https://www.homegate.ch/rent/real-estate/city-flims/matching-list',content:'Property for rent in Flims'},
        {title:'Flats for rent: Flims',url:'https://www.immoscout24.ch/en/flat/rent/city-flims',content:'Apartment in Flims'}
      ]}),{status:200,headers:{'content-type':'application/json'}});
    }
    if(target.includes('homegate.ch')){
      const data={"@type":"Apartment",name:"2.5 Zimmer Wohnung",numberOfRooms:2.5,floorSize:{value:65,unitCode:"MTK"},address:{streetAddress:"Bahnhofstrasse 1",postalCode:"7000",addressLocality:"Chur"},offers:{price:1450,priceCurrency:"CHF"}};
      const html='<html><head><meta property="og:title" content="2.5 Zimmer Wohnung in Chur"><script type="application/ld+json">'+JSON.stringify(data)+'</script></head></html>';
      return new Response(html,{status:200,headers:{"content-type":"text/html"}});
    }
    throw new Error('Unexpected fetch '+target);
  };
  try{
    const pending=[];
    await worker.scheduled({cron:'0 */3 * * *',scheduledTime:Date.now()},env,{waitUntil:p=>pending.push(p)});
    await Promise.all(pending);
    assert.equal(leads.size,1);
    const lead=[...leads.values()][0];
    assert.equal(lead.locality_id,'chur');
    assert.equal(lead.verification_status,'unverified');
    assert.equal(lead.source_status,'page_accessible');
    assert.equal(JSON.parse(lead.extracted_json).rooms,2.5);
    assert.equal(state.last_status,'completed');
    assert.equal(state.total_leads,1);
  }finally{globalThis.fetch=originalFetch;}
});

test('ImmoGR discovery lists only listings the portal still reports as online',async()=>{
  const inserted=[],retired=[];
  const DB={prepare(sql){let v=[];const stmt={bind:(...a)=>{v=a;return stmt;},first:async()=>sql.includes('COUNT(*)')?{n:inserted.length}:sql.includes('cursor FROM')?{cursor:0}:null,all:async()=>({results:[]}),run:async()=>{
    if(sql.startsWith('INSERT INTO immogr_discovery_leads'))inserted.push({url:v[1],provider:v[6],status:v[10],extracted:JSON.parse(v[11])});
    if(sql.includes("SET source_status='listing_inactive'"))retired.push(v[0]);
    return{meta:{changes:1}};}};return stmt;}};
  const listing=(status,city,category='APARTMENT')=>({status,city,zipcode:7000,object_category:category,offer_type:'RENT',price_display:1050,number_of_rooms:'2.5',url:'/en/flat/7000-chur/100/'});
  const details={'200001':listing('act','Chur'),'200002':listing('act','Chur','PARK'),'200003':listing('act','Felsberg'),'300001':listing('arc','Chur')};
  globalThis.fetch=async url=>{
    const target=String(url),json=body=>new Response(JSON.stringify(body),{status:200,headers:{'content-type':'application/json'}});
    if(target.includes('geocoding-api'))return json({results:[{admin1:'Grisons',latitude:46.85,longitude:9.53}]});
    if(target.includes('/api/v1/pin/'))return json([{pk:200001},{pk:200002},{pk:200003}]);
    const id=/public-listing\/(\d+)\//.exec(target)?.[1];
    if(id){const row=details[id];return json({...row,url:'/en/flat/7000-chur/'+id+'/'});}
    if(target==='https://api.tavily.com/search')return json({results:[{title:'1 room flat in Chur',url:'https://flatfox.ch/en/flat/7000-chur/300001/',content:'Apartment in Chur'}]});
    throw new Error('Unexpected fetch '+target);
  };
  const pending=[];
  await worker.scheduled({cron:'0 */3 * * *'},{DB,TAVILY_API_KEY:'k'},{waitUntil:p=>pending.push(p)});
  await Promise.all(pending);
  const urls=[...new Set(inserted.map(x=>x.url))];
  assert.deepEqual(urls,['https://flatfox.ch/en/flat/7000-chur/200001/']);
  assert.equal(inserted[0].status,'page_accessible');
  assert.equal(inserted[0].extracted.priceAmount,1050);
  assert.ok(retired.some(url=>url.includes('300001')));
});

test('ImmoGR local and external search actions remain isolated', () => {
  const workerSource = readFileSync(new URL('../cloudflare/worker/worker.js', import.meta.url), 'utf8');
  const uiSource = readFileSync(new URL('../src/ImmoGR.tsx', import.meta.url), 'utf8');
  assert.match(uiSource, /data-testid="immogr-source-first-search"[^]*?runLocalSearch/);
  assert.match(uiSource, /data-testid="immogr-external-search"[^]*?runExternalSearch/);
  const localHandler = uiSource.slice(uiSource.indexOf('async function runLocalSearch'), uiSource.indexOf('async function runExternalSearch'));
  assert.match(localHandler, /loadCanonicalArchive\(registryDays\)/);
  assert.doesNotMatch(localHandler, /external-search|webSearch|immogr\/process/);
  const externalHandler = uiSource.slice(uiSource.indexOf('async function runExternalSearch'), uiSource.indexOf('const allCards='));
  assert.match(externalHandler, /\/api\/immogr\/external-search/);
  const legacyRoute = workerSource.slice(workerSource.indexOf('path === "immogr/process"'), workerSource.indexOf('path === "immogr/external-search"'));
  assert.match(legacyRoute, /LEGACY_IMMOGR_ROUTE_DISABLED/);
  assert.doesNotMatch(legacyRoute, /runImmoGRDiscoveryCycle/);
  const externalRoute = workerSource.slice(workerSource.indexOf('path === "immogr/external-search"'), workerSource.indexOf('path === "immogr/search-all"'));
  assert.match(externalRoute, /runImmoGRDiscoveryCycle/);
  assert.match(externalRoute, /candidates=env\.DB\?\.prepare\?await listImmoGRLeadCards\(env,100,localityId\)/);
  const localRegistryRoute = workerSource.slice(workerSource.indexOf('path === "immogr/search-all"'), workerSource.indexOf('path === "diagnostics"'));
  assert.doesNotMatch(localRegistryRoute, /listImmoGRLeadCards|cards\.push\(\.\.\.leads\)/);
});

test('ImmoGR external discovery queries providers in productivity order until enough listing URLs are found (P133.141)', () => {
  const workerSource = readFileSync(new URL('../cloudflare/worker/worker.js', import.meta.url), 'utf8');
  const helper = workerSource.slice(workerSource.indexOf('async function immoGRExternalSearchEvidence'), workerSource.indexOf('async function runImmoGRDiscoveryCycle'));
  const providerMap = workerSource.slice(workerSource.indexOf('const IMMOGR_PROVIDER_KEYS'), workerSource.indexOf('let providerHealthEvents'));
  assert.doesNotMatch(providerMap, /brave/i);
  for (const name of ['exa', 'keenable', 'tinysearch', 'langsearch', 'linkup', 'parallel', 'youcom', 'firecrawl', 'brightdata']) assert.match(providerMap, new RegExp(name + ':'));
  assert.match(helper, /IMMOGR_PROVIDER_PRIORITY/);
  assert.match(workerSource, /IMMOGR_PROVIDER_PRIORITY = \["keenable", "exa", "tinysearch", "parallel", "langsearch"/);
  assert.match(helper, /isImmoListingUrl\(source\.url\)\)\.length >= target/);
  assert.match(helper, /IMMOGR_BRIGHTDATA_ENABLED/);
  assert.match(helper, /fallbackUsed/);
  assert.match(workerSource, /SEARCH_EMPTY_BODY/);
  // P133.144 spending rules: weak providers only as fallback, rested a day after a fault, covered localities skipped, benchmark gone.
  assert.match(workerSource, /IMMOGR_CORE_PROVIDERS = \["keenable", "exa", "tinysearch", "parallel"\]/);
  assert.match(helper, /fallbackOnly && coreAnswered\(\)/);
  assert.match(workerSource, /weak \? 1440/);
  assert.match(workerSource, /covered_24h/);
  assert.doesNotMatch(workerSource, /runProviderBenchmark/);
  assert.match(readFileSync(new URL('../cloudflare/worker/wrangler.jsonc', import.meta.url), 'utf8'), /"crons": \["0 \* \* \* \*", "10 \*\/3 \* \* \*", "30 \*\/3 \* \* \*", "\*\/10 \* \* \* \*"\]/); // the last one: D-IMMOGR-075
  assert.match(workerSource, /google\\\.\[a-z\.\]\+\$/);
  assert.match(workerSource, /immoGRExternalSearchEvidence\(env,query/);
  assert.match(helper, /includeDomains: IMMOGR_DISCOVERY_DOMAINS/);
});

test('A cancelled Architect build stays cancelled, and a failing one retries and then stops',async()=>{
  const DB=new ProjectDB(),token=await auth(DB),sent=[],dead=[],objects=new Map();
  const RESULTS={put:async(key,body)=>objects.set(key,new Uint8Array(body))};
  const env={DB,RESULTS,GEMINI_API_KEY:'test-key',AI_RETRY_DELAY_MS:0,TASKS:{send:async message=>sent.push(message)},TASKS_DLQ:{send:async message=>dead.push(message)}};
  stubModel();
  const project=(await (await worker.fetch(request('/api/projects','POST',{name:'App',goal:'Build an app'},token),env)).json()).data;
  const start=async()=>(await (await worker.fetch(request('/api/projects/'+project.id+'/code/build','POST',{goal:'Build an app'},token),env)).json()).data;
  const run=async message=>{const seen={ack:0,retry:0};await worker.queue({queue:'mosaic-tasks-staging',messages:[{id:'m',body:message,ack(){seen.ack++;},retry(){seen.retry++;}}]},env);return seen;};

  // The person cancels while the model is still writing.
  const first=await start();
  globalThis.fetch=async()=>{
    await worker.fetch(request('/api/projects/'+project.id+'/code/build/'+first.jobId+'/cancel','POST',{},token),env);
    return geminiReply(JSON.stringify({name:'app',stack:'static',files:[{path:'index.html',content:'<h1>App</h1>'}]}));
  };
  await run(sent.at(-1));
  assert.equal(DB.buildJobs.get(first.jobId).status,'cancelled');

  const second=await start();
  globalThis.fetch=async()=>new Response('{}',{status:400});
  assert.equal((await run(sent.at(-1))).retry,1);
  assert.equal(DB.buildJobs.get(second.jobId).status,'queued');
  await run(sent.at(-1));
  assert.equal((await run(sent.at(-1))).ack,1);
  assert.equal(DB.buildJobs.get(second.jobId).status,'failed');
  assert.equal(dead.length,1);
});

test('A message the platform gave up on marks the job as failed instead of leaving it busy', async () => {
  const writes = [];
  const env = { DB: { prepare: (sql) => ({ bind: (...values) => ({ run: async () => { writes.push({ sql, values }); return { meta: { changes: 1 } }; } }) }) } };
  let acked = 0;
  const messages = [{ type: 'architect_task', taskId: 't1', ownerId: 'o' }, { type: 'architect_code_build', jobId: 'b1', ownerId: 'o' }, { type: 'architect_task_failed', taskId: 't2' }]
    .map((body) => ({ body, ack() { acked += 1; }, retry() { throw new Error('unexpected retry'); } }));
  await worker.queue({ queue: 'mosaic-dlq-staging', messages }, env);
  assert.equal(acked, 3);
  assert.equal(writes.length, 2, 'a job already recorded as failed is only logged');
  assert.match(writes[0].sql, /project_tasks SET state='FAILED'/);
  assert.match(writes[1].sql, /project_build_jobs SET status='failed'/);
});

test('Every setting the Worker reads is listed in its README', () => {
  const readme = readFileSync(new URL('../cloudflare/worker/README.md', import.meta.url), 'utf8');
  const folder = new URL('../cloudflare/worker/', import.meta.url);
  const names = ['worker.js', 'delivery.js', 'expert-files.js', 'diagnostics-api.js']
    .flatMap((file) => [...readFileSync(new URL(file, folder), 'utf8').matchAll(/\benv\??\.([A-Z][A-Z0-9_]+)/g)].map((match) => match[1]));
  assert.deepEqual([...new Set(names)].filter((name) => !readme.includes(name)), []);
});

test('The build confirmation text uses real line breaks', () => {
  const source = readFileSync(new URL('../cloudflare/worker/worker.js', import.meta.url), 'utf8');
  const line = source.split('\n').find((text) => text.includes('humanBrief:"Project: "'));
  assert.ok(line && !line.includes('\\\\n'));
});

test('The build archive gets a single-file page with styles and script inside', () => {
  const source = readFileSync(new URL('../cloudflare/worker/worker.js', import.meta.url), 'utf8');
  const body = /function standalonePage[\s\S]*?\n}\n/.exec(source)[0];
  const standalonePage = new Function(`${body}; return standalonePage;`)();
  const html = standalonePage({
    'index.html': '<html><head><link rel="stylesheet" href="styles.css"></head><body><script src="app.js"></script></body></html>',
    'styles.css': 'body{color:red}',
    'app.js': 'window.ok=1;',
  });
  assert.ok(html.includes('body{color:red}') && html.includes('window.ok=1;'));
  assert.ok(!html.includes('href="styles.css"') && !html.includes('src="app.js"'));
  assert.equal(standalonePage({ 'index.html': '<p>x</p>' }), '');
});


test('A short build request is expanded into a detailed specification and a stub answer gets one completion pass',async()=>{
  const spec={summary:'Falling block game',features:['pieces fall','rotate','collision','clear lines','score','pause','restart','next piece'],screens:['board'],rules:['10x20 board'],keywords:['rotate','collision','clearlines','score']};
  const stub={name:'game',stack:'static',files:[{path:'index.html',content:'<canvas></canvas>'},{path:'app.js',content:'const x = 1;'}]};
  const full={files:[{path:'app.js',content:'function rotate(){return 1;} function collision(){return 0;} function clearLines(){return 2;} let score = 0;\n'+'// body\n'.repeat(1200)}]};
  const prompts=[];
  const DB=new ProjectDB(),token=await auth(DB),sent=[],objects=new Map();
  const RESULTS={put:async(key,body)=>objects.set(key,new Uint8Array(body))};
  globalThis.fetch=async(url,init)=>{const text=String(init?.body||'');prompts.push(text);
    if(text.includes('Expand the short project request'))return geminiReply(JSON.stringify(spec));
    if(text.includes('The project below is incomplete'))return geminiReply(JSON.stringify(full));
    return geminiReply(JSON.stringify(stub));};
  const env={DB,RESULTS,GEMINI_API_KEY:'test-key',TASKS:{send:async message=>sent.push(message)}};
  const project=(await (await worker.fetch(request('/api/projects','POST',{name:'Game',goal:'tetris'},token),env)).json()).data;
  const job=(await (await worker.fetch(request('/api/projects/'+project.id+'/code/build','POST',{goal:'tetris'},token),env)).json()).data;
  await worker.queue({queue:'mosaic-tasks-staging',messages:[{id:'m',body:sent[0],ack(){},retry(){}}]},env);
  const report=JSON.parse(DB.buildJobs.get(job.jobId).report_json);
  assert.ok(prompts.some(text=>text.includes('Detailed specification')&&text.includes('clear lines')));
  assert.equal(report.completeness.specExpanded,true);
  assert.equal(report.completeness.retried,true);
  assert.equal(report.completeness.looksIncomplete,false);
  assert.equal(report.failureReason,'runtime_validation_not_performed');
});

function scriptedDB(handlers) {
  const calls = [];
  return { calls, prepare(sql) {
    const make = (args) => {
      const run = (kind) => { calls.push({ sql, args }); const handler = handlers.find((item) => sql.includes(item.match)); return handler ? handler[kind]?.(args) : undefined; };
      return { run: async () => run('run') ?? { meta: { changes: 0 } }, all: async () => run('all') ?? { results: [] }, first: async () => run('first') ?? null };
    };
    return { bind: (...args) => make(args), ...make([]) };
  } };
}

test('Scheduled maintenance removes expired sessions, recovers stalled work and sweeps only old unreferenced files', async () => {
  const { purgeExpiredSessions, recoverStuckWork, sweepOrphanObjects, replayFailed } = await import('../cloudflare/worker/maintenance.js');
  const nowMs = Date.parse('2026-12-18T12:00:00Z');
  const sent = [];
  const DB = scriptedDB([
    { match: 'DELETE FROM sessions', run: () => ({ meta: { changes: 4 } }) },
    { match: 'FROM project_tasks WHERE (state', all: () => ({ results: [
      { id: 't1', project_id: 'p', owner_id: 'o', state: 'RUNNING', attempt: 1 },
      { id: 't2', project_id: 'p', owner_id: 'o', state: 'RUNNING', attempt: 3 },
      { id: 't3', project_id: 'p', owner_id: 'o', state: 'QUEUED', attempt: 0 } ] }) },
  ]);
  const env = { DB, TASKS: { send: async (message) => sent.push(message) } };
  assert.equal(await purgeExpiredSessions(env, nowMs), 4);
  const outcome = await recoverStuckWork(env, nowMs);
  assert.deepEqual(outcome, { requeued: 1, failed: 1, resent: 1 });
  assert.deepEqual(sent.map((message) => message.taskId), ['t1', 't3']);
  assert.ok(DB.calls.some((call) => call.sql.includes("blocked_reason='STUCK_TIMEOUT'") && call.args[2] === 't2'));

  const deleted = [];
  const old = new Date(nowMs - 3 * 24 * 3600 * 1000), young = new Date(nowMs - 3600 * 1000);
  const sweepEnv = { DB: scriptedDB([{ match: 'FROM project_artifacts', all: (keys) => ({ results: keys.filter((key) => key === 'known').map((object_key) => ({ object_key })) }) }]),
    RESULTS: { list: async () => ({ objects: [{ key: 'orphan', uploaded: old }, { key: 'known', uploaded: old }, { key: 'fresh', uploaded: young }] }), delete: async (key) => deleted.push(key) } };
  assert.deepEqual(await sweepOrphanObjects(sweepEnv, nowMs), { scanned: 3, deleted: 1 });
  assert.deepEqual(deleted, ['orphan']);

  assert.deepEqual(await replayFailed({ DB: scriptedDB([]), TASKS: { send: async () => {} } }, 'task', 'x'), { ok: false, code: 'NOT_REPLAYABLE' });
  const replayed = [];
  const replayEnv = { DB: scriptedDB([{ match: "FROM project_build_jobs WHERE id=?", first: () => ({ id: 'j1', project_id: 'p', owner_id: 'o' }) }]), TASKS: { send: async (message) => replayed.push(message) } };
  assert.deepEqual(await replayFailed(replayEnv, 'build', 'j1'), { ok: true });
  assert.equal(replayed[0].type, 'architect_code_build');
});

test('Queue health and replay routes are hidden without the operator token', async () => {
  const env = { DB: scriptedDB([]), ENVIRONMENT: 'staging', MOSAIC_DIAGNOSTICS_TRIGGER_TOKEN: 'op-secret' };
  const denied = await worker.fetch(new Request('https://example.test/__ops/queue-health'), env);
  assert.equal(denied.status, 404);
  const allowed = await worker.fetch(new Request('https://example.test/__ops/queue-health', { headers: { authorization: 'Bearer op-secret' } }), env);
  assert.equal(allowed.status, 200);
  assert.deepEqual((await allowed.json()).data.deadLetteredLast24h, 0);
});

test('Completeness check flags placeholder logic and missing identifiers like the real stub build', async () => {
  const source = readFileSync(new URL('../cloudflare/worker/worker.js', import.meta.url), 'utf8');
  const body = /const SOURCE_EXT[\s\S]*?function completenessGaps[\s\S]*?\n}\n/.exec(source)[0];
  const { completenessGaps } = new Function(`${body}; return { completenessGaps };`)();
  const stub = { 'app.js': 'function checkVictory() {\n  if (state.energy >= 0 && false) { /* Logic for target matching */ }\n}\n' + 'x();\n'.repeat(900) };
  const flagged = completenessGaps(stub, ['tracelight', 'updateenergy', 'saveprogress', 'resetlevel', 'gridstate', 'blendcolors', 'rendergrid', 'handleinput', 'endgame', 'initgame']);
  assert.equal(flagged.thin, true);
  assert.ok(flagged.stubMarkers >= 1);
  const complete = { 'app.js': 'function rotate(){}\n'.replace('{}', '{ return 1; }') + 'let score = 0;\n'.repeat(700) };
  assert.equal(completenessGaps(complete, ['rotate', 'score']).thin, false);
});

test('Discovery separates single rental listings from sale offers and portal catalogue pages', async () => {
  const { nonRentalReason } = await import('../cloudflare/worker/immogr-leads.js');
  const rentals = ['Untere Gasse 18, 7000 Chur - CHF 1\u2019630 incl. utilities per month', '7203 Trimmis - CHF 1\u2019700', 'Rent a 3 \u00bd rooms apartment in Chur - Flatfox'];
  for (const title of rentals) assert.equal(nonRentalReason(title), '', title);
  assert.equal(nonRentalReason('Alte Strasse 2, 7430 Thusis - CHF 3\u2019190\u2019000'), 'sale_offer');
  assert.equal(nonRentalReason('Via Nova 61, 7017 Flims Dorf - CHF 1\u2019380\u2019000'), 'sale_offer');
  for (const title of ['29 Apartment for sale in Laax', '11 Property for rent in Laax', 'Immobilien kaufen Gr\u00fcsch: 14 Immobilien', 'Haus Maladers kaufen - 3 Inserate',
    'Apartment to rent Canton Of Graub\u00fcnden - Compare 371 listings with comparis.ch', 'Prix immobiliers et prix au m\u00e8tre carr\u00e9 2026 dans le 7206 Igis | Comparis', 'Wohnungen zum Mieten: 7050 (Arosa)']) {
    assert.equal(nonRentalReason(title), 'catalogue_page', title);
  }
});

test('Time-sensitive questions trigger web search without the word search', async () => {
  const src = (await import('node:fs')).readFileSync(new URL('../cloudflare/worker/worker.js', import.meta.url), 'utf8');
  const match = /const TIME_SENSITIVE_PROMPT=(.*);\n/.exec(src);
  assert.ok(match);
  const re = eval(match[1]);
  assert.equal(re.test('\u043a\u0430\u043a\u0430\u044f \u043e\u0436\u0438\u0434\u0430\u0435\u0442\u0441\u044f \u043f\u043e\u0433\u043e\u0434\u0430 \u044d\u0442\u043e\u0439 \u0437\u0438\u043c\u043e\u0439'), true);
  assert.equal(re.test('what is a monad'), false);
  // Found by the chat regression probe: these were answered from memory, one with an invented rate and version.
  for (const q of ['What is the latest LTS version of Node.js?', 'What is the current Swiss National Bank policy interest rate?', 'What are the main news in Switzerland today?',
    '\u041a\u0430\u043a\u0438\u0435 \u0433\u043b\u0430\u0432\u043d\u044b\u0435 \u043d\u043e\u0432\u043e\u0441\u0442\u0438 \u0432 \u0428\u0432\u0435\u0439\u0446\u0430\u0440\u0438\u0438 \u0441\u0435\u0433\u043e\u0434\u043d\u044f?']) assert.equal(re.test(q), true, q);
  for (const q of ['What is the capital of Switzerland?', 'What is 17 times 23?', 'In what year did the Berlin Wall fall?', 'Write a one-line Python expression that reverses a string s.']) assert.equal(re.test(q), false, q);
  assert.ok(src.includes('Today is " + now().slice(0, 10)'));
});

test('Candidate export keeps rental listings only and escapes text', async () => {
  const { renderCandidatesHtml, selectRentalCandidates } = await import('../scripts/immogr-candidates-export.mjs');
  const row = (title, status = 'page_accessible') => ({ title, description: 'd <b>', canonical_url: 'https://flatfox.ch/x', source_host: 'flatfox.ch', source_status: status, verification_status: 'unverified', locality_id: 'chur', discovered_at: '2026-12-18T10:00:00Z', last_seen_at: '2026-12-19T10:00:00Z', extracted_json: '{}' });
  const rows = [row('Untere Gasse 18 - CHF 1\u2019630 per month'), row('Alte Strasse 2 - CHF 3\u2019190\u2019000'), row('29 Apartment for sale in Laax'), row('Gone - CHF 900 per month', 'listing_inactive')];
  assert.equal(selectRentalCandidates(rows).length, 1);
  const html = renderCandidatesHtml(rows, '2026-12-19T00:00:00Z');
  assert.equal((html.match(/<article class="card"/g) || []).length, 1);
  for (const label of ['Address:', 'Type and characteristics:', 'Property page:', 'Number of rooms:', 'Price:', 'Google Maps:', 'Contact information:', 'Description:']) assert.ok(html.includes('<strong>' + label + '</strong>'), label);
  assert.ok(!html.includes('<b>'));
});

test('Every shared folder the Worker imports starts its deployment', () => {
  const paths = readFileSync(new URL('../.github/workflows/deploy-worker-staging.yml', import.meta.url), 'utf8');
  const files = readdirSync(new URL('../cloudflare/worker/', import.meta.url)).filter((name) => name.endsWith('.js'));
  const folders = new Set(files.flatMap((name) => [...readFileSync(new URL('../cloudflare/worker/' + name, import.meta.url), 'utf8').matchAll(/from "\.\.\/\.\.\/([^/"]+)\//g)].map((match) => match[1])));
  assert.ok(folders.has('appBuilder') && folders.has('server'));
  for (const folder of folders) assert.ok(paths.includes(`'${folder}/**'`), folder);
});

test('Only the Product Lab account can pick the build way',async()=>{
  const DB=new ProjectDB(),token=await auth(DB),sent=[];
  const env={DB,RESULTS:{put:async()=>{}},GEMINI_API_KEY:'test-key',TASKS:{send:async message=>sent.push(message)}};
  const created=await worker.fetch(request('/api/projects','POST',{name:'Switch',state:{passport:{status:'confirmed',goal:'A counter'}}},token),env);
  const project=(await created.json()).data;
  for(const way of ['single_pass','staged']){
    const build=await worker.fetch(request('/api/projects/'+project.id+'/code/build','POST',{goal:'A counter',builder:way},token),env);
    assert.equal(build.status,202);
    assert.equal(sent.at(-1).type,'architect_code_build');
    assert.equal('builder' in sent.at(-1),false);
  }
});

test('The deployed Worker builds with one model answer by default, and the comparison can still run the staged builder',async()=>{
  assert.match(await readFile(new URL('../cloudflare/worker/wrangler.jsonc',import.meta.url),'utf8'),/"ARCHITECT_STAGED_BUILDER": "off"/);
  const t=await stagedSetup();t.env.ARCHITECT_STAGED_BUILDER='off';
  t.sent[t.sent.length-1]={...t.sent.at(-1),builder:'staged'};
  stagedModel();await t.run();
  assert.equal((await t.status()).report.engine,'staged');
});
