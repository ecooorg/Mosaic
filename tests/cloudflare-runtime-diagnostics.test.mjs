import test from 'node:test';
import assert from 'node:assert/strict';
import worker from '../cloudflare/worker/worker.js';

const sessionToken = 'diagnostics-session-token';
function envFor({manifestStatus=200,manifestMessage=''}={}) {
  return {
    ENVIRONMENT: 'staging',
    DB: {
      prepare(sql) {
        const first = async () => sql.includes('SELECT 1 AS ok')
          ? {ok:1}
          : {id:'gh:1',github_user_id:'1',github_login:'tester',session_id:'s1'};
        return {
          first,
          bind() {
            return { first, run: async () => ({success:true}) };
          },
        };
      },
    },
    RESULTS: {get:async()=>null,put:async()=>{}},
    TASKS:{send:async()=>{}},
    TASKS_DLQ:{send:async()=>{}},
    GEMINI_API_KEY:'test-key',
    MOSAIC_DATA_GITHUB_TOKEN:'not-a-real-github-token-diagnostics-fixture-0123456789',
    TAVILY_API_KEY:'configured-test-key',
    __manifestStatus:manifestStatus,
    __manifestMessage:manifestMessage,
  };
}
function manifest() {
  return {
    schemaVersion:1,
    kind:'mosaic.private.public-data-preservation',
    status:'private_runtime_cutover_verified',
    runtime:{status:'private_working_tree_ready',repository:'ecooorg/Mosaic-data',branch:'main',registryPath:'data/immogr/registry/properties.jsonl'},
    registry:{path:'data/immogr/registry/properties.jsonl',sizeBytes:7828729,sha256:'sha256:'+'a'.repeat(64)},
    source:{repository:'ecooorg/Mosaic',commit:'b'.repeat(40)},
  };
}
function request(path='/api/diagnostics') {
  return new Request('https://mosaic-api-staging.ecooorg.workers.dev'+path,{
    method:'GET',
    headers:{Authorization:'Bearer '+sessionToken},
  });
}

test('runtime diagnostics returns live dependency checks without exposing secret values',async()=>{
  const originalFetch=globalThis.fetch;
  const env=envFor();
  globalThis.fetch=async url=>{
    const target=String(url);
    if(target==='https://api.github.com/user')return new Response(JSON.stringify({id:1,login:'tester'}),{status:200});
    if(target.includes('/contents/migration/public-mosaic/latest.json'))return new Response(JSON.stringify({
      type:'file',encoding:'base64',content:Buffer.from(JSON.stringify(manifest())).toString('base64')
    }),{status:200});
    throw new Error('Unexpected external request '+target);
  };
  try{
    const response=await worker.fetch(request(),env);
    assert.equal(response.status,200);
    const body=await response.json();
    assert.equal(body.success,true);
    assert.equal(body.data.overall,'healthy');
    assert.equal(body.data.checks.find(x=>x.name==='github.identity').status,'ok');
    assert.equal(body.data.checks.find(x=>x.name==='github.private_manifest').status,'ok');
    assert.equal(body.data.checks.find(x=>x.name==='d1.query').status,'ok');
    assert.equal(body.data.checks.some(x=>x.name==='secret.BRAVE_SEARCH_API_KEY'),false);
    assert.equal(body.data.checks.find(x=>x.name==='search.provider').selected,'tavily');
    assert.equal(body.data.checks.find(x=>x.name==='search.provider').braveAvailable,undefined);
    const serialized=JSON.stringify(body);
    assert.doesNotMatch(serialized,/BRAVE_SEARCH_API_KEY|braveAvailable/);
    assert.doesNotMatch(serialized,/not-a-real-github-token-diagnostics-fixture|configured-test-key|diagnostics-session-token/);
  }finally{globalThis.fetch=originalFetch;}
});

test('runtime diagnostics exposes sanitized GitHub 403 reason in the report',async()=>{
  const originalFetch=globalThis.fetch;
  const env=envFor();
  globalThis.fetch=async url=>{
    const target=String(url);
    if(target==='https://api.github.com/user')return new Response(JSON.stringify({id:1,login:'tester'}),{status:200});
    if(target.includes('/contents/migration/public-mosaic/latest.json'))return new Response(JSON.stringify({
      message:'Resource not accessible by personal access token',
      documentation_url:'https://docs.github.com/rest',
    }),{status:403,headers:{'x-github-request-id':'REQ-TEST-403','x-ratelimit-remaining':'4999'}});
    throw new Error('Unexpected external request '+target);
  };
  try{
    const response=await worker.fetch(request(),env);
    assert.equal(response.status,200);
    const body=await response.json();
    const check=body.data.checks.find(x=>x.name==='github.private_manifest');
    assert.equal(check.status,'failed');
    assert.equal(check.httpStatus,403);
    assert.equal(check.githubMessage,'Resource not accessible by personal access token');
    assert.equal(check.githubRequestId,'REQ-TEST-403');
    assert.doesNotMatch(JSON.stringify(body),/not-a-real-github-token-diagnostics-fixture|configured-test-key|diagnostics-session-token/);
  }finally{globalThis.fetch=originalFetch;}
});

test('deep ImmoGR refresh sends a User-Agent and surfaces the private-source failure',async()=>{
  const originalFetch=globalThis.fetch;
  const env=envFor();
  const githubCalls=[];
  globalThis.fetch=async (url,options={})=>{
    const target=String(url);
    const headers=options.headers||{};
    githubCalls.push({target,headers});
    if(target==='https://api.github.com/user')return new Response(JSON.stringify({id:1,login:'tester'}),{status:200});
    if(target.includes('/contents/migration/public-mosaic/latest.json'))return new Response(JSON.stringify({
      message:'Request forbidden by administrative rules. Please make sure your request has a User-Agent header.',
      documentation_url:'https://docs.github.com/rest',
    }),{status:403,headers:{'x-github-request-id':'REQ-TEST-UA','x-ratelimit-remaining':'4999'}});
    throw new Error('Unexpected external request '+target);
  };
  try{
    const response=await worker.fetch(request('/api/diagnostics/immogr'),env);
    assert.equal(response.status,200);
    const body=await response.json();
    const manifestCalls=githubCalls.filter(call=>call.target.includes('/contents/migration/public-mosaic/latest.json'));
    assert.equal(manifestCalls.length,2,'diagnostic probe and forced refresh both check the private manifest');
    assert.ok(manifestCalls.every(call=>typeof call.headers['User-Agent']==='string'&&call.headers['User-Agent'].length>0));
    assert.equal(manifestCalls[1].headers['User-Agent'],'Mosaic-Workspace/1.0','the forced refresh path must supply the default User-Agent');
    const refresh=body.data.checks.find(x=>x.name==='immogr.full_refresh');
    assert.equal(refresh.status,'failed');
    assert.match(refresh.githubMessage,/User-Agent header/);
    assert.equal(refresh.githubRequestId,'REQ-TEST-UA');
  }finally{globalThis.fetch=originalFetch;}
});
