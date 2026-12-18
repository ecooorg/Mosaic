import { lookup } from 'node:dns/promises';
import { isIP } from 'node:net';
import { createHash } from 'node:crypto';

export type RetrievedPage = {
  requestedUrl: string;
  finalUrl: string;
  statusCode: number;
  contentType: string;
  fetchedAt: string;
  html: string;
  bytes: number;
  rawBytes?: Uint8Array;
  contentFingerprint: string;
  redirectCount: number;
  retrievalMethod?: 'direct_http' | 'jina_reader';
};
export type PageFetchResult = { ok: true; page: RetrievedPage } | { ok: false; requestedUrl: string; code: string; statusCode?: number; detail?: string };
type FetcherOptions = {
  fetchImpl?: typeof fetch;
  lookupImpl?: typeof lookup;
  timeoutMs?: number;
  maxBytes?: number;
  maxRedirects?: number;
  userAgent?: string;
  allowedHosts?: string[];
  respectRobots?: boolean;
  signal?: AbortSignal;
  useJinaFallback?: boolean;
};
function isPrivateAddress(value: string): boolean {
  const ip = value.toLowerCase().split('%')[0];
  const family = isIP(ip);
  if (family === 4) {
    const [a,b,c] = ip.split('.').map(Number);
    return a === 0 || a === 10 || a === 127 || a >= 224 ||
      (a === 100 && b >= 64 && b <= 127) || (a === 169 && b === 254) ||
      (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) ||
      (a === 192 && b === 0) || (a === 192 && b === 88 && c === 99) || (a === 198 && (b === 18 || b === 19)) ||
      (a === 198 && b === 51) || (a === 203 && b === 0);
  }
  if (family === 6) {
    if (ip === '::' || ip === '::1') return true;
    if (ip.startsWith('::ffff:')) return isPrivateAddress(ip.slice(7));
    if (ip.startsWith('fc') || ip.startsWith('fd') || ip.startsWith('fe8') || ip.startsWith('fe9') || ip.startsWith('fea') || ip.startsWith('feb')) return true;
    if (!/^[23]/.test(ip)) return true;
    if (/^(2001:0:|2001:db8:|2001:10:|2001:20:|2002:|3fff:)/.test(ip)) return true;
    return false;
  }
  return true;
}
async function assertPublicTarget(url: URL, resolver: typeof lookup): Promise<void> {
  if (!['http:', 'https:'].includes(url.protocol)) throw new Error('unsupported_protocol');
  if (url.username || url.password) throw new Error('url_credentials_forbidden');
  const host = url.hostname.replace(/^\[|\]$/g, '').toLowerCase();
  if (!host || host === 'localhost' || host.endsWith('.localhost') || host.endsWith('.local')) throw new Error('private_host');
  if (isIP(host)) {
    if (isPrivateAddress(host)) throw new Error('private_address');
    return;
  }
  const addresses = await resolver(host, { all: true, verbatim: true } as any) as unknown as Array<{ address: string; family: number }>;
  if (!addresses.length || addresses.some((item) => isPrivateAddress(item.address))) throw new Error('non_public_dns_target');
}
async function readBounded(response: Response, maxBytes: number): Promise<{ text: string; bytes: number; rawBytes: Uint8Array }> {
  const reader = response.body?.getReader();
  if (!reader) return { text: '', bytes: 0, rawBytes: new Uint8Array() };
  const chunks: Uint8Array[] = [];
  let bytes = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    bytes += value.byteLength;
    if (bytes > maxBytes) { await reader.cancel(); throw new Error('response_too_large'); }
    chunks.push(value);
  }
  const merged = new Uint8Array(bytes);
  let offset = 0;
  for (const chunk of chunks) { merged.set(chunk, offset); offset += chunk.byteLength; }
  return { text: new TextDecoder('utf-8', { fatal: false }).decode(merged), bytes, rawBytes: merged };
}

type RobotsRule={allow:boolean;path:string};
const ROBOTS_CACHE_TTL_MS=15*60_000;
const ROBOTS_CACHE_MAX_ENTRIES=128;
const robotsCache=new Map<string,{checkedAt:number;rules:RobotsRule[];blockedCode:string|null}>();
function getRobotsCache(origin:string,now:number){
 const cached=robotsCache.get(origin);
 if(!cached)return undefined;
 if(now-cached.checkedAt>=ROBOTS_CACHE_TTL_MS){robotsCache.delete(origin);return undefined;}
 robotsCache.delete(origin);
 robotsCache.set(origin,cached);
 return cached;
}
function setRobotsCache(origin:string,value:{checkedAt:number;rules:RobotsRule[];blockedCode:string|null}){
 robotsCache.delete(origin);
 robotsCache.set(origin,value);
 while(robotsCache.size>ROBOTS_CACHE_MAX_ENTRIES){
  const oldest=robotsCache.keys().next().value;
  if(oldest===undefined)break;
  robotsCache.delete(oldest);
 }
}
function robotsRulesFor(text:string,userAgent:string):RobotsRule[]{
 const groups:Array<{agents:string[];rules:RobotsRule[]}>=[];let agents:string[]=[],rules:RobotsRule[]=[];
 const flush=()=>{if(agents.length)groups.push({agents,rules});agents=[];rules=[];};
 for(const raw of text.split(/\r?\n/)){
  const line=raw.split('#',1)[0].trim();if(!line)continue;
  const match=line.match(/^([a-z-]+)\s*:\s*(.*)$/i);if(!match)continue;
  const key=match[1].toLowerCase(),value=match[2].trim();
  if(key==='user-agent'){if(agents.length&&rules.length)flush();agents.push(value.toLowerCase());continue;}
  if((key==='allow'||key==='disallow')&&agents.length&&value)rules.push({allow:key==='allow',path:value});
 }
 flush();
 const agent=userAgent.toLowerCase();
 const exact=groups.filter(group=>group.agents.some(name=>name!=='*'&&agent.startsWith(name)));
 const selected=exact.length?exact:groups.filter(group=>group.agents.includes('*'));
 return selected.flatMap(group=>group.rules);
}
function robotsAllows(path:string,rules:RobotsRule[]):boolean{
 const matching=rules.filter(rule=>{
  const anchored=rule.path.endsWith('$'),raw=anchored?rule.path.slice(0,-1):rule.path;
  const escaped=raw.replace(/[.+?^{}()|[\]\\]/g,(char)=>'\\'+char).replace(/\*/g,'.*');
  try{return new RegExp('^'+escaped+(anchored?'$':'')).test(path);}catch{return false;}
 }).sort((a,b)=>b.path.replace(/[*$]/g,'').length-a.path.replace(/[*$]/g,'').length||Number(b.allow)-Number(a.allow));
 return matching.length?matching[0].allow:true;
}
async function checkRobots(url:URL,options:FetcherOptions,fetchImpl:typeof fetch,resolver:typeof lookup,timeoutMs:number):Promise<{allowed:boolean;code:string|null}>{
 const origin=url.origin,now=Date.now(),cached=getRobotsCache(origin,now);
 if(cached)return {allowed:!cached.blockedCode&&robotsAllows(url.pathname+url.search,cached.rules),code:cached.blockedCode||(!robotsAllows(url.pathname+url.search,cached.rules)?'robots_disallowed':null)};
 const robotsUrl=new URL('/robots.txt',origin),controller=new AbortController(),timer=setTimeout(()=>controller.abort(),Math.min(timeoutMs,5000));
 const abortFromParent=()=>controller.abort();
 if(options.signal?.aborted)controller.abort();else options.signal?.addEventListener('abort',abortFromParent,{once:true});
 try{
  await assertPublicTarget(robotsUrl,resolver);
  if(controller.signal.aborted)return {allowed:false,code:'robots_timeout'};
  const response=await fetchImpl(robotsUrl,{method:'GET',redirect:'manual',signal:controller.signal,headers:{'user-agent':options.userAgent||'ImmoGR/1.0 (+personal property research)',accept:'text/plain,*/*;q=0.1'}});
  if(response.status===404){setRobotsCache(origin,{checkedAt:now,rules:[],blockedCode:null});return {allowed:true,code:null};}
  if(response.status>=300&&response.status<400){setRobotsCache(origin,{checkedAt:now,rules:[],blockedCode:'robots_redirect_blocked'});return {allowed:false,code:'robots_redirect_blocked'};}
  if(!response.ok){const code=response.status===401||response.status===403?'robots_access_denied':'robots_unavailable';setRobotsCache(origin,{checkedAt:now,rules:[],blockedCode:code});return {allowed:false,code};}
  const robotsType=response.headers.get('content-type')||'';
  if(robotsType&&!/text[/]plain/i.test(robotsType)){setRobotsCache(origin,{checkedAt:now,rules:[],blockedCode:'robots_unexpected_content_type'});return {allowed:false,code:'robots_unexpected_content_type'};}
  const body=await readBounded(response,128_000);
  const rules=robotsRulesFor(body.text,options.userAgent||'ImmoGR');
  const allowed=robotsAllows(url.pathname+url.search,rules);
  setRobotsCache(origin,{checkedAt:now,rules,blockedCode:null});
  return {allowed,code:allowed?null:'robots_disallowed'};
 }catch(error){
  const code=controller.signal.aborted?'robots_timeout':'robots_unavailable';
  if(!options.signal?.aborted)setRobotsCache(origin,{checkedAt:now,rules:[],blockedCode:code});
  return {allowed:false,code};
 }finally{clearTimeout(timer);options.signal?.removeEventListener('abort',abortFromParent);}
}

async function fetchJinaReadable(target:URL, options:FetcherOptions, fetchImpl:typeof fetch, resolver:typeof lookup, timeoutMs:number, maxBytes:number):Promise<{html:string;bytes:number}|null>{
 let base=String(process.env.JINA_READER_BASE_URL||'https://r.jina.ai').trim();
 while(base.endsWith('/'))base=base.slice(0,-1);
 let reader:URL;try{reader=new URL(base);}catch{return null;}
 if(reader.protocol!=='https:'||reader.username||reader.password||!reader.hostname)return null;
 const readerHost=reader.hostname.toLowerCase();
 if(readerHost==='localhost'||readerHost.endsWith('.local')||(isIP(readerHost)&&isPrivateAddress(readerHost)))return null;
 try{await assertPublicTarget(reader,resolver);}catch{return null;}
 const controller=new AbortController();const abortFromParent=()=>controller.abort();
 if(options.signal?.aborted)controller.abort();else options.signal?.addEventListener('abort',abortFromParent,{once:true});
 const timer=setTimeout(()=>controller.abort(),Math.min(timeoutMs,12000));
 try{
  const readerUrl=new URL(base+'/'+target.toString());
  const response=await fetchImpl(readerUrl,{method:'GET',redirect:'manual',signal:controller.signal,headers:{'user-agent':options.userAgent||'ImmoGR/1.0 (+personal property research)',accept:'text/plain'}});
  if(response.status>=300&&response.status<400)return null;
  if(!response.ok)return null;
  const type=response.headers.get('content-type')||'';
  if(type&&!type.includes('text/plain')&&!type.includes('text/markdown')&&!type.includes('text/html'))return null;
  const body=await readBounded(response,Math.min(maxBytes,1_000_000));
  if(body.text.trim().length<250)return null;
  return {html:body.text,bytes:body.bytes};
 }catch{return null;}finally{clearTimeout(timer);options.signal?.removeEventListener('abort',abortFromParent);}
}
function looksLikeAccessGate(html:string):boolean{
 const visible=html.replace(/<script[^>]*>[\s\S]*?<\/script>/gi,' ').replace(/<style[^>]*>[\s\S]*?<\/style>/gi,' ').replace(/<[^>]+>/g,' ').replace(/\s+/g,' ').trim();
 return /(captcha|recaptcha|hcaptcha|turnstile|verify you are human|robot check|access denied|cloudflare challenge|login required|please log in|sign in|anmelden|einloggen|subscription required|paywall)/i.test(visible);
}
function sparseClientRenderedHtml(html:string):boolean{
 const visible=html.replace(/<script[^>]*>[\s\S]*?<\/script>/gi,' ').replace(/<style[^>]*>[\s\S]*?<\/style>/gi,' ').replace(/<[^>]+>/g,' ').replace(/&nbsp;|&#160;/gi,' ').replace(/&amp;/gi,'&').replace(/\s+/g,' ').trim();
 return visible.length<350&&(/<script[^>]*src=/i.test(html)||/__NEXT_DATA__|__NUXT__|data-reactroot|ng-version/i.test(html));
}
export async function fetchImmoGRPage(value: string, options: FetcherOptions = {}): Promise<PageFetchResult> {
  const fetchImpl = options.fetchImpl || fetch;
  const resolver = options.lookupImpl || lookup;
  const timeoutMs = Math.max(1000, Math.min(options.timeoutMs ?? 12000, 30000));
  const maxBytes = Math.max(16_384, Math.min(options.maxBytes ?? 1_000_000, 2_000_000));
  const maxRedirects = Math.max(0, Math.min(options.maxRedirects ?? 4, 8));
  let current: URL;
  try { current = new URL(value); } catch { return { ok: false, requestedUrl: value, code: 'invalid_url' }; }
  const requestedUrl = current.toString();
  for (let hop = 0; hop <= maxRedirects; hop++) {
    const controller = new AbortController();
    const abortFromParent=()=>controller.abort();
    if(options.signal?.aborted)controller.abort();else options.signal?.addEventListener('abort',abortFromParent,{once:true});
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      if (options.allowedHosts?.length) {
        const host = current.hostname.toLowerCase().replace(/^www\./, '');
        const allowed = options.allowedHosts.some((value) => { const base = value.toLowerCase().replace(/^www\./, ''); return host === base || host.endsWith('.' + base); });
        if (!allowed) return { ok: false, requestedUrl, code: 'redirect_outside_selected_source' };
      }
      if (options.respectRobots !== false) {
        const robots = await checkRobots(current, options, fetchImpl, resolver, timeoutMs);
        if (!robots.allowed) return { ok: false, requestedUrl, code: robots.code || 'robots_disallowed' };
      }
      await assertPublicTarget(current, resolver);
      if(controller.signal.aborted)return {ok:false,requestedUrl,code:'timeout'};
      const response = await fetchImpl(current, {
        method: 'GET', redirect: 'manual', signal: controller.signal,
        headers: { 'user-agent': options.userAgent || 'ImmoGR/1.0 (+personal property research)', accept: 'text/html,application/xhtml+xml,application/xml,text/xml;q=0.9,application/ld+json;q=0.8' },
      });
      if ([301,302,303,307,308].includes(response.status)) {
        const location = response.headers.get('location');
        if (!location) return { ok: false, requestedUrl, code: 'redirect_without_location', statusCode: response.status };
        if (hop >= maxRedirects) return { ok: false, requestedUrl, code: 'too_many_redirects', statusCode: response.status };
        current = new URL(location, current);
        continue;
      }
      const contentType = response.headers.get('content-type') || '';
      if (response.status !== 200) return { ok: false, requestedUrl, code: response.status === 202 ? 'async_or_challenge_response' : 'http_error', statusCode: response.status, detail: contentType.slice(0,120) };
      if (/application\/pdf|\.pdf(?:$|[?#])/i.test(contentType + ' ' + current.pathname)) {
        const pdfBody = await readBounded(response, Math.min(maxBytes, 1_500_000));
        return { ok: true, page: { requestedUrl, finalUrl: current.toString(), statusCode: response.status, contentType: contentType || 'application/pdf', fetchedAt: new Date().toISOString(), html: '', bytes: pdfBody.bytes, rawBytes: pdfBody.rawBytes, contentFingerprint: createHash('sha256').update(pdfBody.rawBytes).digest('hex'), redirectCount: hop, retrievalMethod: 'direct_http' } };
      }
      if (!/text\/html|application\/xhtml\+xml|application\/xml|text\/xml/i.test(contentType)) return { ok: false, requestedUrl, code: 'unsupported_content_type', statusCode: response.status, detail: contentType.slice(0,120) };
      const body = await readBounded(response, maxBytes);
      const html = body.text;
      if (/(captcha|recaptcha|hcaptcha|turnstile|verify you are human|robot check|access denied|cloudflare challenge|unusual traffic|automated queries)/i.test(html.replace(/<script[^>]*>[\s\S]*?<\/script>/gi,' ').replace(/<style[^>]*>[\s\S]*?<\/style>/gi,' ').replace(/<[^>]+>/g,' ').replace(/\s+/g,' ').slice(0,12000))) return { ok: false, requestedUrl, code: 'challenge_or_access_gate', statusCode: response.status };
      let finalHtml=html,finalBytes=body.bytes,retrievalMethod:'direct_http'|'jina_reader'='direct_http';
      if(options.useJinaFallback&&sparseClientRenderedHtml(html)&&!looksLikeAccessGate(html)&&!controller.signal.aborted){
        const readable=await fetchJinaReadable(current,options,fetchImpl,resolver,timeoutMs,maxBytes);
        if(readable){finalHtml=readable.html;finalBytes=readable.bytes;retrievalMethod='jina_reader';}
      }
      return { ok: true, page: {
        requestedUrl, finalUrl: current.toString(), statusCode: response.status, contentType: retrievalMethod==='jina_reader'?'text/plain; charset=utf-8':contentType,
        fetchedAt: new Date().toISOString(), html:finalHtml, bytes:finalBytes,
        contentFingerprint: createHash('sha256').update(finalHtml).digest('hex'), redirectCount: hop,retrievalMethod,
      }};
    } catch (error) {
      const detail = String((error as Error)?.message || error).slice(0,160);
      return { ok: false, requestedUrl, code: controller.signal.aborted ? 'timeout' : detail };
    } finally { clearTimeout(timer); options.signal?.removeEventListener('abort',abortFromParent); }
  }
  return { ok: false, requestedUrl, code: 'redirect_loop' };
}
