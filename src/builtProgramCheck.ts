/**
 * Browser smoke check for a program Mosaic built. It runs in the person's own browser inside a sandboxed iframe
 * (scripts only, no same-origin access, no network of ours): the page is loaded, a start control is pressed, keys are sent,
 * and the check reports script errors and whether the screen changed. Nothing runs on the Mosaic server.
 */
export type ProgramProbeResult = {
  errors: string[];
  clickedControl: string | null;
  canvasCount: number;
  visibleControls: number;
  screenChanged: boolean;
};
export type ProgramCheckVerdict = { status: 'PASS' | 'WARN' | 'FAIL' | 'NOT_RUN'; summary: string };

export function probeScript(nonce: string): string {
  return `<script>(function(){var N=${JSON.stringify(nonce)},errs=[];
['localStorage','sessionStorage'].forEach(function(n){try{void window[n]}catch(x){var m={};Object.defineProperty(window,n,{value:{getItem:function(k){return k in m?m[k]:null},setItem:function(k,v){m[k]=String(v)},removeItem:function(k){delete m[k]},clear:function(){m={}},key:function(i){return Object.keys(m)[i]||null},get length(){return Object.keys(m).length}}})}});
window.addEventListener('error',function(e){errs.push(String(e.message||e.error))});
window.addEventListener('unhandledrejection',function(e){errs.push('promise: '+String(e.reason))});
var oe=console.error;console.error=function(){try{errs.push([].slice.call(arguments).join(' '))}catch(x){}oe.apply(console,arguments)};
function snap(){var s='';try{var c=document.querySelectorAll('canvas');for(var i=0;i<c.length;i++){var g=c[i].getContext('2d');if(g&&c[i].width&&c[i].height){var d=g.getImageData(0,0,c[i].width,c[i].height).data,h=0;for(var k=0;k<d.length;k+=97)h=(h*31+d[k])|0;s+=h+'|'}}}catch(x){}return s+document.body.innerText.length+'|'+document.body.innerHTML.length}
function visible(el){var r=el.getBoundingClientRect();return r.width>0&&r.height>0}
function key(code,k){['keydown','keyup'].forEach(function(t){var e=new KeyboardEvent(t,{code:code,key:k,bubbles:true});document.dispatchEvent(e);window.dispatchEvent(e)})}
window.addEventListener('load',function(){setTimeout(function(){
var before=snap(),btns=[].slice.call(document.querySelectorAll('button,[role=button],a.button')).filter(visible),clicked=null;
var start=btns.filter(function(b){return /start|play|begin|go|new game|\\u0441\\u0442\\u0430\\u0440\\u0442|\\u0438\\u0433\\u0440\\u0430|\\u043d\\u0430\\u0447\\u0430\\u0442\\u044c|\\u0438\\u0433\\u0440\\u0430\\u0442\\u044c/i.test(b.textContent||'')})[0];
if(start){clicked=(start.textContent||'').trim().slice(0,30);try{start.click()}catch(x){errs.push('click: '+x)}}
setTimeout(function(){['ArrowLeft','ArrowRight','ArrowDown','ArrowUp','Space','Enter'].forEach(function(c){key(c,c==='Space'?' ':c)});
setTimeout(function(){parent.postMessage({probe:N,errors:errs.slice(0,5),clickedControl:clicked,canvasCount:document.querySelectorAll('canvas').length,visibleControls:btns.length,screenChanged:snap()!==before},'*')},1500)},600)},400)});
})();</script>`;
}

export function injectProbe(html: string, nonce: string): string {
  const probe = probeScript(nonce);
  return /<head[^>]*>/i.test(html) ? html.replace(/<head[^>]*>/i, (m) => m + probe) : probe + html;
}

export function judgeProbe(result: ProgramProbeResult | null): ProgramCheckVerdict {
  if (!result) return { status: 'NOT_RUN', summary: 'The test run did not finish in time. Open the page yourself to check it.' };
  if (result.errors.length) return { status: 'FAIL', summary: `The page reported an error: ${result.errors[0].slice(0, 160)}` };
  if (!result.screenChanged && (result.canvasCount > 0 || result.visibleControls > 0)) {
    return { status: 'WARN', summary: 'The page loaded without errors, but nothing changed after pressing start and keys. It may be incomplete.' };
  }
  const how = result.clickedControl ? `pressed "${result.clickedControl}" and sent keys` : 'sent keys';
  return { status: 'PASS', summary: `The page loaded without errors and the screen changed after the test run ${how}.` };
}

/** Runs the check on a single-file page. Resolves with the probe result, or null on timeout. */
export function runProgramProbe(html: string, timeoutMs = 8000): Promise<ProgramProbeResult | null> {
  return new Promise((resolve) => {
    const nonce = Math.random().toString(36).slice(2) + Date.now().toString(36);
    const frame = document.createElement('iframe');
    frame.setAttribute('sandbox', 'allow-scripts');
    frame.setAttribute('aria-hidden', 'true');
    frame.style.cssText = 'position:fixed;left:-9999px;top:0;width:480px;height:800px;border:0;opacity:0;pointer-events:none';
    const done = (value: ProgramProbeResult | null) => {
      window.removeEventListener('message', onMessage);
      clearTimeout(timer);
      frame.remove();
      resolve(value);
    };
    const onMessage = (event: MessageEvent) => {
      if (event.source !== frame.contentWindow || event.data?.probe !== nonce) return;
      const { errors, clickedControl, canvasCount, visibleControls, screenChanged } = event.data;
      done({ errors: Array.isArray(errors) ? errors.map(String) : [], clickedControl: clickedControl ?? null,
        canvasCount: Number(canvasCount) || 0, visibleControls: Number(visibleControls) || 0, screenChanged: Boolean(screenChanged) });
    };
    const timer = setTimeout(() => done(null), timeoutMs);
    window.addEventListener('message', onMessage);
    frame.srcdoc = injectProbe(html, nonce);
    document.body.appendChild(frame);
  });
}

/** Fetches the build ZIP, takes the single-file page out of it and runs the check. */
export async function checkBuiltProgram(zipUrl: string): Promise<ProgramCheckVerdict> {
  const response = await fetch(zipUrl, { credentials: 'same-origin' });
  if (!response.ok) return { status: 'NOT_RUN', summary: `The ZIP could not be loaded (HTTP ${response.status}).` };
  const { default: JSZip } = await import('jszip');
  const zip = await JSZip.loadAsync(await response.arrayBuffer());
  const page = zip.file('standalone.html');
  if (!page) return { status: 'NOT_RUN', summary: 'This ZIP has no single-file page (standalone.html), so it cannot be test-run here.' };
  const html = await page.async('string');
  if (html.length > 2_000_000) return { status: 'NOT_RUN', summary: 'The page is too large for the in-browser test run.' };
  return judgeProbe(await runProgramProbe(html));
}
