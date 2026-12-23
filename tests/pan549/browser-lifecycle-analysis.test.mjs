import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {join} from 'node:path';
import {browserFixture549,launch549,start549,enter549,forward549,responsive549,screenshot549} from './browser-fixture.mjs';
import {request527} from '../pan527/helpers.mjs';
// Observe rejection immediately without replacing the promise awaited by the case.
function deferred(timeout=0){let resolve,reject;const promise=new Promise((yes,no)=>{resolve=yes;reject=no;});const clock=timeout?setTimeout(()=>reject(new Error('PAN549_HELD_NATIVE_READ_OBSERVER_DEADLINE')),timeout):null;void promise.then(()=>{if(clock)clearTimeout(clock);},()=>{if(clock)clearTimeout(clock);});return {promise,resolve,reject};}
// Only the compiled-in composition is extended for this browser case. The real shell source,
// protected document, session and data endpoints are unchanged. No new native context grant.
async function inspectionAsset(available=true){
 const {build}=await import('esbuild');const {dirname}=await import('node:path');
 const source=`if(analysisEnabled){
  const id='pan.inspection',route=id+'.route',path='/workspace/inspection',objectId='AP-PAN516-MATCHED-01';let verified=null;
  const c=(kind,slot,key)=>({id:id+'.'+key,kind,slot,factoryId:id+'.'+key,routeId:route,path:null,label:'Gebundene Prüfstrecke'});
  admitted.push({schemaVersion:'pansphaira.browser-plugin/v1',id,version:'1.0.0',shellVersion:'1.0.0',enabled:true,trustBoundary:'TRUSTED_IN_PROCESS_CODE_OWNED_FACTORIES',needs:{data:[],rights:[],context:['tenantId','sessionId'],dependencies:[]},contributions:[
   {id:route,kind:'ROUTE',slot:'shell.routes',factoryId:null,routeId:route,path,label:'Gebundene Prüfstrecke'},c('VIEW','shell.main','view'),c('NAVIGATION','shell.navigation','navigation'),c('ACTION','shell.actions','action'),c('PANEL','shell.panels','panel')]});
  factories.set(id+'.view',{kind:'VIEW',available:()=>${available},objectRoute:{defaultObject:objectId},currentObject:()=>verified,async render({target,signal}){
   verified=null;const ctx=api.context();target.textContent='Prüfobjekt: '+String(ctx.objectId);if(ctx.objectId!==objectId)return;
   const r=await fetch(api.base+'/workspace/erv?objectId='+encodeURIComponent(objectId),{signal});if(!r.ok||signal.aborted)return;
   const v=await r.json();if(signal.aborted||api.context()!==ctx||v.invoiceId!==objectId||v.tenantId!==ctx.tenantId)return;
   verified={objectId:v.invoiceId,revision:v.revision};signal.addEventListener('abort',()=>{verified=null},{once:true});target.textContent='Prüfobjekt: '+verified.objectId+' r'+verified.revision;}});
  factories.set(id+'.action',{kind:'ACTION',available:()=>!!verified,render({target}){const a=document.createElement('a');a.textContent='Prüfbeleg öffnen';a.href='#'+path+'?'+new URLSearchParams({tenantId:api.context().tenantId,sessionId:api.context().sessionId,objectId:verified.objectId,revision:String(verified.revision)});target.append(a);}});
  factories.set(id+'.panel',{kind:'PANEL',available:()=>!!verified,render({target}){target.textContent='Prüfkontext '+verified.objectId;}});
 }`;
 const built=await build({entryPoints:['packages/browser-workspace/src/app.ts'],write:false,bundle:true,format:'esm',target:'es2022',plugins:[{name:'inspection-composition',setup(b){b.onLoad({filter:/plugin-diagnostics-v1\.ts$/},a=>{const original=readFileSync(a.path,'utf8');assert.equal(original.split('return admitted;').length,2);return {contents:original.replace('return admitted;',source+'\nreturn admitted;'),loader:'ts',resolveDir:dirname(a.path)};});}}]});return built.outputFiles[0].text;
}
for(const [enabled,available] of [[true,true],[false,true],[true,false]])test('AC02 additional compiled route: object, action, deep link and panel via registered slots; admitted='+enabled+' available='+available,async()=>{
 const f=await browserFixture549({analysis:enabled,surfaces:true});let live;
 try{live=await launch549(f);const page=await live.context.newPage();const asset=await inspectionAsset(available);
  await page.route('**/workspace/app.js',async route=>{const original=await request527(f.tls,new URL(route.request().url()).pathname,await route.request().allHeaders());assert.ok(original.tlsAuthorized);assert.equal(original.status,200);assert.equal(original.body,readFileSync('dist/browser-workspace/app.js','utf8'));await route.fulfill({status:200,contentType:'text/javascript',body:asset});});
  await start549(page,f);const nav=page.locator('button[data-workspace-module="/workspace/inspection"]');
  if(!enabled){assert.equal(await nav.count(),0);await page.evaluate(()=>location.hash='#/workspace/inspection');await page.getByRole('heading',{name:'Deep Link verweigert'}).waitFor();return;}
  await page.getByRole('button',{name:'Eingangsrechnungsprüfung — nur lesen',exact:true}).click();await page.getByRole('button',{name:'Informationspanel zum aktuellen Vorgang öffnen',exact:true}).click();await page.locator('[id="shell.panels"] h2').waitFor();
  if(!available){
   const errors=[];page.on('pageerror',e=>errors.push(e.message));const erv=page.locator('button[data-workspace-module="/workspace/erv"]'),action=page.getByRole('link',{name:'Deep Link zum aktuellen Rechnungsvorgang'}),panel=page.locator('[id="shell.panels"]');await action.waitFor();assert.equal(await erv.getAttribute('aria-current'),'page');
   await nav.press('Enter');await page.waitForFunction(()=>location.hash==='#/workspace/inspection');
   const stale=()=>page.evaluate(()=>({invoice:!!document.querySelector('main [data-invoice-reference]'),action:!!document.querySelector('[id="shell.actions"] a'),panel:!!document.querySelector('[id="shell.panels"] h2'),ervActive:document.querySelector('button[data-workspace-module="/workspace/erv"]')?.getAttribute('aria-current')==='page'}));
   await page.getByRole('heading',{name:'Ansicht nicht verfügbar',exact:true}).waitFor();assert.deepEqual(await stale(),{invoice:false,action:false,panel:false,ervActive:false},'unavailable view retained the previous invoice');await page.locator('[id="shell.context-selection"][data-state="CONTEXT_UNAVAILABLE"]').waitFor({state:'attached'});assert.equal(await page.locator('body').getAttribute('data-native-revision'),null);assert.equal(await panel.isVisible(),false);assert.equal(await page.locator('[id="workspace.section-name"]').innerText(),'Ansicht nicht verfügbar');
   const fresh=page.waitForResponse(r=>new URL(r.url()).pathname.endsWith('/workspace/erv')&&r.request().method()==='GET');await page.goBack();assert.equal((await fresh).status(),200);await action.waitFor();assert.equal(await erv.getAttribute('aria-current'),'page');await page.getByRole('button',{name:'Einrichtung und Betriebszustand',exact:true}).click();await page.locator('[data-backend="setup"][data-outcome="READBACK_RECEIVED"]').waitFor();assert.deepEqual(errors,[]);f.unchanged();return;
  }
  const response=page.waitForResponse(r=>new URL(r.url()).pathname.endsWith('/workspace/erv')&&r.request().method()==='GET');await nav.press('Enter');const native=await response;assert.equal(native.status(),200);const row=await native.json();
  await page.getByText('Prüfobjekt: '+row.invoiceId+' r'+row.revision,{exact:true}).waitFor();await page.locator('[id="shell.panels"]').getByText('Prüfkontext '+row.invoiceId,{exact:true}).waitFor();
  await page.locator('[id="shell.context-selection"][data-state="CONTEXT_UNAVAILABLE"]').waitFor({state:'attached'});
  const link=page.getByRole('link',{name:'Prüfbeleg öffnen'}),href=await link.getAttribute('href'),q=new URLSearchParams(href.split('?')[1]);assert.equal(q.get('objectId'),row.invoiceId);assert.equal(q.get('revision'),String(row.revision));
  await link.click();await link.waitFor();assert.equal(await link.getAttribute('href'),href);await page.getByRole('button',{name:'Einrichtung und Betriebszustand',exact:true}).click();await page.locator('[data-backend="setup"][data-outcome="READBACK_RECEIVED"]').waitFor();assert.equal(await link.count(),0);assert.equal(await page.getByText('Prüfkontext '+row.invoiceId,{exact:true}).count(),0);f.unchanged();
 }finally{await live?.context.close();await f.close();}
});
async function noFacts(page){assert.equal(await page.locator('[data-analysis-key]').count(),0);assert.equal(await page.locator('[data-analysis-cohort]').count(),0);assert.equal(await page.locator('body').getAttribute('data-analysis-result-revision'),null);assert.doesNotMatch(await page.locator('main').innerText(),/READBACK_RECEIVED|Adoption:\s*0|Bestand:\s*0/);}
const cases=[
 {name:'stale-source',expected:'STALE',status:409,change:s=>{s.expectedNativeRevision=999;}},
 {name:'stale-result',expected:'STALE',status:409,change:s=>{s.expectedResultRevision='0'.repeat(64);}},
 {name:'denied-context',expected:'DENIED',status:401,change:(_s,h)=>{delete h['x-pan549-context'];}},
 {name:'unavailable-closed-selector',expected:'UNAVAILABLE',status:400,change:s=>{s.sql='SELECT * FROM objects';}},
 {name:'unknown-delivery-loss',expected:'UNKNOWN',status:200,drop:true},
 {name:'unknown-tampered-result',expected:'UNKNOWN',status:200,tamper:true},
];
for(const c of cases)test('PUI-08/UIDOD real protected browser '+c.name+' displays no facts or false success and leaves independent setup usable',async()=>{
 const f=await browserFixture549();let live;
 try{
  live=await launch549(f);const page=await live.context.newPage(),errors=[],observed=[];let nativeStatus;
  page.on('pageerror',e=>errors.push(e.message));page.on('request',r=>observed.push({method:r.method(),path:new URL(r.url()).pathname}));
  await start549(page,f);
  await page.route('**/workspace/analysis',async route=>{const actual=await forward549(f,route,c.change);nativeStatus=actual.status;assert.equal(actual.status,c.status);assert.equal(actual.tlsAuthorized,true);if(c.drop){await route.abort('failed');return;}let body=actual.body;if(c.tamper){const result=JSON.parse(body);result.rows[0].value++;body=JSON.stringify(result);}await route.fulfill({status:actual.status,contentType:'application/json',body});});
  await enter549(page);await page.locator('[data-backend="analysis"][data-outcome="'+c.expected+'"]').waitFor();await noFacts(page);assert.match(await page.locator('[data-backend="analysis"] [role="status"]').innerText(),new RegExp('\\b'+c.expected+'\\b'),'PAN549_KNOWN_TERMINAL_STATE_MUST_BE_VISIBLY_DISTINCT_NOT_ONLY_A_DATASET');
  assert.equal(nativeStatus,c.status);assert.equal(observed.filter(r=>r.path.endsWith('/workspace/analysis')).length,1);
  await responsive549(page,c.name,f,live.browser,{actualNativeStatus:nativeStatus,observerFault:c.tamper?'Tampered only delivered actual native result bytes, not a source/vendor failure':c.drop?'Interrupted only delivery after actual native read, not a source/vendor failure':'Changed only observed selector/context proof before forwarding to the unchanged actual protected gateway'});
  await page.getByRole('button',{name:'Einrichtung und Betriebszustand',exact:true}).click();await page.locator('[data-backend="setup"][data-outcome="READBACK_RECEIVED"]').waitFor();assert.equal(await page.locator('[data-analysis-key]').count(),0);f.unchanged();assert.deepEqual(errors,[]);
 }finally{await live?.context.close();await f.close();}
});

test('UIDOD actual loading response becomes retired on module context switch and late native bytes never repopulate old facts',async()=>{
 const f=await browserFixture549();let live;const read=deferred(),release=deferred(),done=deferred();
 try{
  live=await launch549(f);const page=await live.context.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));
  await start549(page,f);
  await page.route('**/workspace/analysis',async route=>{try{const actual=await forward549(f,route);assert.equal(actual.status,200);read.resolve();await release.promise;await route.fulfill({status:actual.status,contentType:'application/json',body:actual.body});}catch(error){read.reject(error);throw error;}finally{done.resolve();}});
  await enter549(page);await read.promise;await page.locator('[data-backend="analysis"][data-outcome="LOADING"]').waitFor();await noFacts(page);await responsive549(page,'actual-native-read-held-loading',f,live.browser,{actualNativeStatus:200,observerFault:'Actual source read already returned; only browser delivery held by owned observer'});
  await page.getByRole('button',{name:'Einrichtung und Betriebszustand',exact:true}).click();await page.locator('[data-backend="setup"][data-outcome="READBACK_RECEIVED"]').waitFor();release.resolve();await done.promise;await noFacts(page);assert.match(await page.locator('main').innerText(),/Einrichtung und Betriebszustand/);await responsive549(page,'late-read-retired-context',f,live.browser);f.unchanged();assert.deepEqual(errors,[]);
 }finally{release.resolve();await live?.context.close();await f.close();}
});

for(const transition of ['native-logout','fresh-session','foreign-tenant-session'])test('UIDOD actual read held while '+transition+' becomes DENIED before renderer; no old facts or restored cookie',async()=>{
 const f=await browserFixture549();let live;const read=deferred(),release=deferred(),done=deferred();
 try{
  live=await launch549(f);const page=await live.context.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));await start549(page,f);
  await page.route('**/workspace/analysis',async route=>{try{const actual=await forward549(f,route);assert.equal(actual.status,200);assert.equal(actual.headers['set-cookie'],undefined);read.resolve();await release.promise;await route.fulfill({status:actual.status,contentType:'application/json',body:actual.body});}catch(error){read.reject(error);throw error;}finally{done.resolve();}});
  await enter549(page);await read.promise;
  if(transition==='native-logout')assert.equal((await request527(f.tls,'/t/tenant-a/workspace/logout',{cookie:live.who.cookieHeader,origin:f.tls.origin},'POST')).status,200);
  else if(transition==='fresh-session')await live.login(f.issue('reviewer'));
  else await live.login(f.tls.gateway.sessionAdapter('tenant-b').issueOwnerSession({subjectId:'synthetic:foreign-analysis-session',role:'reader',expiresAtMs:Date.now()+60000}));
  release.resolve();await done.promise;await page.locator('[data-backend="analysis"][data-outcome="DENIED"]').waitFor();await noFacts(page);await responsive549(page,'held-read-'+transition+'-denied',f,live.browser);f.unchanged();assert.deepEqual(errors,[]);
 }finally{release.resolve();await live?.context.close();await f.close();}
});

test('UIDOD held-read observer can reject an actually expired native request instead of leaving an unresolved read promise', {timeout:15000}, async()=>{
 const f=await browserFixture549();
 try{
  const expiresAtMs=Date.now()+1000,short=f.sessions.issueOwnerSession({subjectId:'synthetic:analysis-observer-expiry',role:'reader',expiresAtMs});
  await new Promise(resolve=>setTimeout(resolve,expiresAtMs-Date.now()+10));assert.ok(Date.now()>=expiresAtMs);assert.throws(()=>f.sessions.authenticate({cookie:short.cookieHeader}),/HOSTED_SESSION_DENIED/);
  const actual=await request527(f.tls,'/t/tenant-a/workspace/analysis',{cookie:short.cookieHeader,origin:f.tls.origin},'POST',{schemaVersion:'pansphaira.workspace-analysis/read/v1',objectId:'analysis:common-trade-01:stock',expectedNativeRevision:null,expectedResultRevision:null,asOf:'2026-06-30T23:59:59+02:00'});assert.equal(actual.status,401);
  const read=deferred();assert.equal(typeof read.reject,'function','PAN549_HELD_READ_OBSERVER_MUST_PROPAGATE_NATIVE_FAILURE');
  const rejected=assert.rejects(read.promise,{code:'ERR_ASSERTION'});try{assert.equal(actual.status,200);}catch(error){read.reject(error);}await rejected;f.unchanged();
 }finally{await f.close();}
});

test('UIDOD actual native-session expiry after a held successful source read denies late rendering without renewal or facts',{timeout:30000},async()=>{
 const f=await browserFixture549();let live;const read=deferred(10000),release=deferred(),done=deferred();
 try{
  live=await launch549(f);const expiresAtMs=Date.now()+5000,short=f.sessions.issueOwnerSession({subjectId:'synthetic:analysis-short-expiry',role:'reader',expiresAtMs});await live.login(short);const page=await live.context.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));await start549(page,f);
  await page.route('**/workspace/analysis',async route=>{try{const actual=await forward549(f,route);assert.equal(actual.status,200);assert.equal(actual.headers['set-cookie'],undefined);read.resolve();await release.promise;await route.fulfill({status:actual.status,contentType:'application/json',body:actual.body});}catch(error){read.reject(error);throw error;}finally{done.resolve();}});
  await enter549(page);await read.promise;assert.equal(f.sessions.authenticate({cookie:short.cookieHeader}).role,'reader');assert.ok(Date.now()<expiresAtMs,'PAN549_EXPIRY_PROBE_MUST_FIRST_OBSERVE_ACTUALLY_LIVE_NATIVE_SESSION');
  // Cookie-renewal401 in the final subsecond is not native expiry. Await the actual issued binding expiry, without changing the clock or backend.
  const remaining=expiresAtMs-Date.now()+10;assert.ok(remaining>0&&remaining<=5010);await new Promise(resolve=>setTimeout(resolve,remaining));assert.ok(Date.now()>=expiresAtMs);assert.throws(()=>f.sessions.authenticate({cookie:short.cookieHeader}),/HOSTED_SESSION_DENIED/);
  const expiredContext=await request527(f.tls,'/t/tenant-a/workspace/context',{cookie:short.cookieHeader});assert.equal(expiredContext.status,401);release.resolve();await done.promise;await page.locator('[data-backend="analysis"][data-outcome="DENIED"]').waitFor();await noFacts(page);await responsive549(page,'held-read-actual-native-expired-denied',f,live.browser,{actualNativeReadStatusBeforeExpiry:200,actualAfterExpiryContextStatus:401,nativeAuthenticationAfterActualExpiryDenied:true,observerFault:'Actual source read completed before actual native expiry; only delivery held, no clock/session/backend alteration'});f.unchanged();assert.deepEqual(errors,[]);
 }finally{release.resolve();await live?.context.close();await f.close();}
});

test('PUI-08 actual default-off EMPTY cohort, positive stock, keyboard focus and local table scroll stay distinct at desktop390 CSS zoom and wider font metrics',async()=>{
 const f=await browserFixture549({cohort:'EMPTY'});let live;
 try{
  live=await launch549(f);const page=await live.context.newPage();await start549(page,f);await enter549(page);await page.locator('[data-backend="analysis"][data-outcome="READBACK_RECEIVED"]').waitFor();
  assert.equal(await page.locator('[data-analysis-cohort="EMPTY"]').count(),1);assert.equal(await page.locator('tr[data-analysis-key="physical"] td[data-analysis-value]').innerText(),'2');assert.match(await page.locator('[data-analysis-cohort]').innerText(),/UNKNOWN/);assert.equal(f.usage.consentStatus().state,'DISABLED');
  await screenshot549(page,'desktop-unit-and-header-readability',f,live.browser);const wrapping=await page.evaluate(()=>[...document.querySelectorAll('.analysis-table-scroll tbody td:nth-child(4),.analysis-table-scroll thead th:nth-child(2)')].map(e=>{const r=document.createRange();r.selectNodeContents(e);return {text:e.textContent,lines:r.getClientRects().length};}));assert.ok(wrapping.length===7&&wrapping.every(x=>x.lines===1),'PAN549_DESKTOP_UNIT_AND_STATE_IDENTIFIERS_MUST_NOT_FRAGMENT_MID_TOKEN');
  await page.waitForFunction(()=>document.activeElement?.id==='shell.main');const observations=await responsive549(page,'actual-default-off-empty-cohort-positive',f,live.browser);
  const table=page.getByRole('region',{name:'Bestandswerte — Tabelle lokal horizontal scrollbar',exact:true});await table.focus();assert.equal(await table.evaluate(e=>e===document.activeElement),true);assert.equal(observations[1].table[0].overflow,'auto');assert.ok(observations[1].table[0].scrollWidth>observations[1].table[0].clientWidth);await table.press('ArrowRight');await page.waitForFunction(()=>document.querySelector('.analysis-table-scroll').scrollLeft>0);assert.ok(await table.evaluate(e=>e.scrollLeft>0));
  await page.locator('.skip-link').focus();await page.locator('.skip-link').press('Enter');await page.waitForFunction(()=>document.activeElement?.id==='shell.main');assert.match(await page.locator('main').innerText(),/Gebundene Bestandsanalyse/);assert.match(await page.evaluate(()=>location.hash),/^#\/workspace\/analysis/);
  await page.evaluate(()=>{document.documentElement.style.zoom='2';});let d=await screenshot549(page,'390-empty-css-layout-zoom-2',f,live.browser,{stressNotBrowserChromePhysicalDeviceOrLocalizationAcceptance:true});assert.ok(d.document.width<=d.viewport.width);assert.ok(d.controls.every(c=>c.width>0&&c.height>0&&c.x>=0&&c.right<=d.viewport.width));
  await page.evaluate(()=>{document.documentElement.style.zoom='1';document.querySelector('main').style.fontFamily='monospace';document.querySelector('main').style.fontSize='22px';});d=await screenshot549(page,'390-empty-wide-font-content-stress',f,live.browser,{stressNotHostedFontReplayOrLocalizationAcceptance:true});assert.ok(d.document.width<=d.viewport.width);assert.ok(d.controls.every(c=>c.width>0&&c.height>0&&c.x>=0&&c.right<=d.viewport.width));f.unchanged();
 }finally{await live?.context.close();await f.close();}
});

test('PUI-08 browser refuses correctly hashed genuine native bytes for a different requested cutoff',async()=>{
 const f=await browserFixture549();let live;
 try{
  live=await launch549(f);const page=await live.context.newPage();await start549(page,f);
  await page.route('**/workspace/analysis',async route=>{const actual=await forward549(f,route,selector=>{selector.asOf='2026-07-01T00:00:00Z';});assert.equal(actual.status,200);await route.fulfill({status:200,contentType:'application/json',body:actual.body});});
  await enter549(page);await page.waitForFunction(()=>{const state=document.querySelector('[data-backend="analysis"]')?.getAttribute('data-outcome');return state&&state!=='LOADING';});
  assert.equal(await page.locator('[data-backend="analysis"]').getAttribute('data-outcome'),'UNKNOWN');await noFacts(page);
  await responsive549(page,'genuine-native-wrong-cutoff-denied',f,live.browser,{observerFault:'Changed only forwarded read cutoff; delivered unchanged correctly hashed genuine native result bytes to the original requesting renderer'});f.unchanged();
 }finally{await live?.context.close();await f.close();}
});

test('PUI-08 exported direct renderer clears prior facts on bad integrity and an older rejection cannot erase a newer valid render',async()=>{
 const f=await browserFixture549();let live;
 try{
  live=await launch549(f);const page=await live.context.newPage();await start549(page,f);
  const bundle=join(f.tls.root,'owned-direct-analysis.mjs');
  execFileSync(process.execPath,['--input-type=module','-e','import{buildSync}from "esbuild";buildSync({entryPoints:["packages/browser-workspace/src/plugin-analysis-v1.ts"],bundle:true,format:"esm",platform:"browser",outfile:process.argv[1]});',bundle],{stdio:'pipe'});
  const source=readFileSync(bundle,'utf8');await page.route('**/owned-direct-analysis.js',route=>route.fulfill({contentType:'application/javascript',body:source}));
  const selector={schemaVersion:'pansphaira.workspace-analysis/read/v1',objectId:'analysis:common-trade-01:stock',expectedNativeRevision:null,expectedResultRevision:null,asOf:'2026-06-30T23:59:59+02:00'};
  const actual=f.reader.read({cookie:live.who.cookieHeader,origin:f.tls.origin},selector);
  const observed=await page.evaluate(async ({value,selector})=>{
   const {renderWorkspaceAnalysisResultV1:render}=await import('/owned-direct-analysis.js');
   const target=document.createElement('section');target.id='owned-direct-renderer';document.querySelector('main').append(target);
   await render(target,value,value.binding,()=>target.isConnected,selector);const first=target.querySelectorAll('[data-analysis-value]').length;
   const bad=structuredClone(value);bad.rows[0].value++;let rejected=false;
   try{await render(target,bad,value.binding,()=>target.isConnected,selector);}catch{rejected=true;}
   const afterBad={cells:target.querySelectorAll('[data-analysis-value]').length,state:target.getAttribute('data-outcome')};
   const digest=crypto.subtle.digest.bind(crypto.subtle);let entered,release,firstDigest=true;
   const began=new Promise(resolve=>{entered=resolve;}),held=new Promise(resolve=>{release=resolve;});
   crypto.subtle.digest=async(...args)=>{const bytes=await digest(...args);if(firstDigest){firstDigest=false;entered();await held;}return bytes;};
   try{
    const older=render(target,bad,value.binding,()=>target.isConnected,selector).then(()=>false,()=>true);await began;
    await render(target,value,value.binding,()=>target.isConnected,selector);release();const oldRejected=await older;
    return {first,rejected,afterBad,oldRejected,finalCells:target.querySelectorAll('[data-analysis-value]').length,finalState:target.getAttribute('data-outcome')};
   }finally{release();crypto.subtle.digest=digest;}
  },{value:actual,selector});
  assert.equal(observed.first,6);assert.equal(observed.rejected,true);assert.equal(observed.afterBad.cells,0);assert.equal(observed.afterBad.state,'UNKNOWN');assert.equal(observed.oldRejected,true);assert.equal(observed.finalCells,6);assert.equal(observed.finalState,'READBACK_RECEIVED');
  await screenshot549(page,'direct-renderer-newer-success-survives-older-rejection',f,live.browser,{observerFault:'Real exported production renderer compiled in an owned test bundle; only delivery of the actual browser cryptographic digest was held, no fabricated native values or digest bytes'});f.unchanged();
 }finally{await live?.context.close();await f.close();}
});

test('UIDOD analysis source attachment withdrawn denies its real route and other protected modules remain readable',async()=>{
 const f=await browserFixture549({analysis:false});let live;
 try{
  live=await launch549(f);const page=await live.context.newPage(),errors=[],responses=[];page.on('pageerror',e=>errors.push(e.message));page.on('response',r=>responses.push({path:new URL(r.url()).pathname,status:r.status()}));await start549(page,f);assert.equal(await page.getByRole('button',{name:'Gebundene Bestandsanalyse — nur lesen',exact:true}).count(),0);
  await page.evaluate(()=>{location.hash='#/workspace/analysis';});await page.getByRole('heading',{name:'Deep Link verweigert',exact:true}).waitFor();await noFacts(page);
  await page.getByRole('button',{name:'Einrichtung und Betriebszustand',exact:true}).click();try{await page.locator('[data-backend="setup"][data-outcome="READBACK_RECEIVED"]').waitFor();}catch(error){console.log('PAN549_ACTUAL_ABSENT_OWNER_SETUP_FAILURE='+JSON.stringify({hash:await page.evaluate(()=>location.hash),body:await page.locator('body').innerText(),errors,responses}));await screenshot549(page,'actual-source-absent-setup-failure',f,live.browser);throw error;}await responsive549(page,'analysis-owner-absent-safe-setup',f,live.browser);f.unchanged();
 }finally{await live?.context.close();await f.close();}
});

const directSelector549={schemaVersion:'pansphaira.workspace-analysis/read/v1',objectId:'analysis:common-trade-01:stock',expectedNativeRevision:null,expectedResultRevision:null,asOf:'2026-06-30T23:59:59+02:00'};
async function directModule549(f,page){
 const bundle=join(f.tls.root,'owned-reviewed-direct-analysis.mjs');
 execFileSync(process.execPath,['--input-type=module','-e','import{buildSync}from "esbuild";buildSync({entryPoints:["packages/browser-workspace/src/plugin-analysis-v1.ts"],bundle:true,format:"esm",platform:"browser",outfile:process.argv[1]});',bundle],{stdio:'pipe'});
 const source=readFileSync(bundle,'utf8');await page.route('**/owned-reviewed-direct-analysis.js',route=>route.fulfill({contentType:'application/javascript',body:source}));
}

test('PUI-08 exported read-backed renderer requires a complete matching selector including explicit null cutoff',async()=>{
 const f=await browserFixture549();let live;
 try{
  live=await launch549(f);const page=await live.context.newPage();await start549(page,f);await directModule549(f,page);
  const value=f.reader.read({cookie:live.who.cookieHeader,origin:f.tls.origin},directSelector549),current=f.reader.read({cookie:live.who.cookieHeader,origin:f.tls.origin},{...directSelector549,asOf:null});
  const observed=await page.evaluate(async ({value,current,selector})=>{
   const {renderWorkspaceAnalysisResultV1:render}=await import('/owned-reviewed-direct-analysis.js');const target=document.createElement('section');document.querySelector('main').append(target);const negatives=[];
   for(const admitted of [undefined,{}, {...selector,asOf:null},{...selector,asOf:'2026-07-01T00:00:00Z'},{...selector,expectedNativeRevision:999},{...selector,expectedResultRevision:'0'.repeat(64)}]){
    await render(target,value,value.binding,()=>target.isConnected,selector);let denied=false;try{await render(target,value,value.binding,()=>target.isConnected,admitted);}catch{denied=true;}
    negatives.push({denied,cells:target.querySelectorAll('[data-analysis-value]').length,state:target.getAttribute('data-outcome')});
   }
   await render(target,current,current.binding,()=>target.isConnected,{...selector,asOf:null});return {negatives,positive:target.getAttribute('data-outcome'),cells:target.querySelectorAll('[data-analysis-value]').length};
  },{value,current,selector:directSelector549});
  assert.equal(observed.negatives.length,6);assert.ok(observed.negatives.every(x=>x.denied&&x.cells===0&&x.state==='UNKNOWN'));assert.equal(observed.positive,'READBACK_RECEIVED');assert.equal(observed.cells,6);f.unchanged();
 }finally{await live?.context.close();await f.close();}
});

test('PUI-08 direct and view entry points share one owner across older success and older terminal failure',async()=>{
 const f=await browserFixture549();let live;const read=deferred(10000),release=deferred(),done=deferred();
 try{
  live=await launch549(f);const page=await live.context.newPage();await start549(page,f);await directModule549(f,page);
  const value=f.reader.read({cookie:live.who.cookieHeader,origin:f.tls.origin},directSelector549);
  const denied=await page.evaluate(async ({value,selector})=>{
   const {renderWorkspaceAnalysisResultV1:render,createAnalysisViewV1:create}=await import('/owned-reviewed-direct-analysis.js');const c=await (await fetch('/t/tenant-a/workspace/context')).json(),captured={...c,objectId:selector.objectId};const target=document.createElement('section');document.querySelector('main').append(target);
   const digest=crypto.subtle.digest.bind(crypto.subtle);let entered,release,first=true;const began=new Promise(r=>{entered=r;}),held=new Promise(r=>{release=r;});crypto.subtle.digest=async(...args)=>{const bytes=await digest(...args);if(first){first=false;entered();await held;}return bytes;};
   try{
    const old=render(target,value,value.binding,()=>target.isConnected,selector).then(()=>false,()=>true);await began;const logout=await fetch('/t/tenant-a/workspace/logout',{method:'POST'});if(logout.status!==200)throw new Error('ACTUAL_NATIVE_LOGOUT_NOT_CONFIRMED');
    await create({base:'/t/tenant-a',context:()=>captured,selected:()=>null}).render({target,signal:new AbortController().signal});release();const rejected=await old;
    return {rejected,state:target.getAttribute('data-outcome'),cells:target.querySelectorAll('[data-analysis-value]').length};
   }finally{release();crypto.subtle.digest=digest;}
  },{value,selector:directSelector549});assert.deepEqual(denied,{rejected:true,state:'DENIED',cells:0});
  const who=await live.login(f.issue());const fresh=f.reader.read({cookie:who.cookieHeader,origin:f.tls.origin},directSelector549);
  await page.route('**/workspace/analysis',async route=>{try{const actual=await forward549(f,route,s=>{s.sql='SELECT * FROM objects';});assert.equal(actual.status,400);read.resolve();await release.promise;await route.fulfill({status:actual.status,contentType:'application/json',body:actual.body});}catch(e){read.reject(e);throw e;}finally{done.resolve();}});
  await page.evaluate(async selector=>{const {createAnalysisViewV1:create}=await import('/owned-reviewed-direct-analysis.js');const c=await (await fetch('/t/tenant-a/workspace/context')).json();window.reviewedTarget=document.createElement('section');document.querySelector('main').append(window.reviewedTarget);window.reviewedView=create({base:'/t/tenant-a',context:()=>({...c,objectId:selector.objectId}),selected:()=>null}).render({target:window.reviewedTarget,signal:new AbortController().signal});},directSelector549);
  await read.promise;await page.evaluate(async ({value,selector})=>{const {renderWorkspaceAnalysisResultV1:render}=await import('/owned-reviewed-direct-analysis.js');await render(window.reviewedTarget,value,value.binding,()=>window.reviewedTarget.isConnected,selector);},{value:fresh,selector:directSelector549});release.resolve();await done.promise;
  const final=await page.evaluate(async()=>{await window.reviewedView;return {state:window.reviewedTarget.getAttribute('data-outcome'),cells:window.reviewedTarget.querySelectorAll('[data-analysis-value]').length};});assert.deepEqual(final,{state:'READBACK_RECEIVED',cells:6});f.unchanged();
 }finally{release.resolve();await live?.context.close();await f.close();}
});

test('UIDOD direct hash admission cannot revive a detached and reattached target or ancestor',async()=>{
 const f=await browserFixture549();let live;
 try{
  live=await launch549(f);const page=await live.context.newPage();await start549(page,f);await directModule549(f,page);const value=f.reader.read({cookie:live.who.cookieHeader,origin:f.tls.origin},directSelector549);
  const observed=await page.evaluate(async ({value,selector})=>{
   const {renderWorkspaceAnalysisResultV1:render}=await import('/owned-reviewed-direct-analysis.js');const results=[];
   for(const ancestor of [false,true]){
    const parent=document.createElement('div'),target=document.createElement('section');parent.append(target);document.querySelector('main').append(parent);
    const digest=crypto.subtle.digest.bind(crypto.subtle);let entered,release,first=true;const began=new Promise(r=>{entered=r;}),held=new Promise(r=>{release=r;});crypto.subtle.digest=async(...args)=>{const bytes=await digest(...args);if(first){first=false;entered();await held;}return bytes;};
    try{const old=render(target,value,value.binding,()=>target.isConnected,selector).then(()=>false,()=>true);await began;const removed=ancestor?parent:target;removed.remove();document.querySelector('main').append(removed);release();const rejected=await old;results.push({rejected,cells:target.querySelectorAll('[data-analysis-value]').length});await render(target,value,value.binding,()=>target.isConnected,selector);results.at(-1).newCells=target.querySelectorAll('[data-analysis-value]').length;}finally{release();crypto.subtle.digest=digest;parent.remove();target.remove();}
   }return results;
  },{value,selector:directSelector549});assert.deepEqual(observed,[{rejected:true,cells:0,newCells:6},{rejected:true,cells:0,newCells:6}]);f.unchanged();
 }finally{await live?.context.close();await f.close();}
});

test('UIDOD detached view target receives no late facts or revision marker from actual protected result bytes',async()=>{
 const f=await browserFixture549();let live;const read=deferred(10000),release=deferred(),done=deferred();
 try{
  live=await launch549(f);const page=await live.context.newPage();await start549(page,f);await directModule549(f,page);
  await page.route('**/workspace/analysis',async route=>{try{const actual=await forward549(f,route);assert.equal(actual.status,200);read.resolve();await release.promise;await route.fulfill({status:200,contentType:'application/json',body:actual.body});}catch(e){read.reject(e);throw e;}finally{done.resolve();}});
  await page.evaluate(async selector=>{const {createAnalysisViewV1:create}=await import('/owned-reviewed-direct-analysis.js');const c=await (await fetch('/t/tenant-a/workspace/context')).json();window.reviewedTarget=document.createElement('section');document.querySelector('main').append(window.reviewedTarget);window.reviewedView=create({base:'/t/tenant-a',context:()=>({...c,objectId:selector.objectId}),selected:()=>null}).render({target:window.reviewedTarget,signal:new AbortController().signal});},directSelector549);
  await read.promise;await page.evaluate(()=>window.reviewedTarget.remove());release.resolve();await done.promise;const final=await page.evaluate(async()=>{await window.reviewedView;return {cells:window.reviewedTarget.querySelectorAll('[data-analysis-value]').length,cohorts:window.reviewedTarget.querySelectorAll('[data-analysis-cohort]').length,revision:document.body.dataset.analysisResultRevision??null};});assert.deepEqual(final,{cells:0,cohorts:0,revision:null});f.unchanged();
 }finally{release.resolve();await live?.context.close();await f.close();}
});

test('UIDOD native revocation during actual browser digest delivery is rechecked after verification before synchronous fact commit',async()=>{
 const f=await browserFixture549();let live;
 try{
  live=await launch549(f);const page=await live.context.newPage();await start549(page,f);
  await page.evaluate(()=>{const digest=crypto.subtle.digest.bind(crypto.subtle);let first=true;window.actualDigestEntered=false;const held=new Promise(resolve=>{window.releaseActualDigest=resolve;});crypto.subtle.digest=async(...args)=>{const bytes=await digest(...args);if(first){first=false;window.actualDigestEntered=true;await held;}return bytes;};window.restoreActualDigest=()=>{crypto.subtle.digest=digest;};});
  await enter549(page);await page.waitForFunction(()=>window.actualDigestEntered);const cached=await page.locator('body').getAttribute('data-context-revision');assert.equal((await request527(f.tls,'/t/tenant-a/workspace/logout',{cookie:live.who.cookieHeader,origin:f.tls.origin},'POST')).status,200);assert.equal((await request527(f.tls,'/t/tenant-a/workspace/context',{cookie:live.who.cookieHeader})).status,401);
  await page.evaluate(()=>window.releaseActualDigest());await page.waitForFunction(()=>document.querySelector('[data-backend="analysis"]')?.getAttribute('data-outcome')!=='LOADING');assert.equal(await page.locator('[data-backend="analysis"]').getAttribute('data-outcome'),'DENIED');await noFacts(page);assert.equal(await page.locator('body').getAttribute('data-context-revision'),cached);await responsive549(page,'native-revoke-after-real-digest-denied',f,live.browser,{observerFault:'Held actual WebCrypto output only; real server logout revoked the native session while cached browser context stayed unchanged'});await page.evaluate(()=>window.restoreActualDigest());f.unchanged();
 }finally{await live?.context.close();await f.close();}
});

test('UIDOD actual revoked native read without an explicit synchronous live predicate must not commit direct facts',async()=>{
 const f=await browserFixture549();let live;
 try{
  live=await launch549(f);const page=await live.context.newPage();await start549(page,f);await directModule549(f,page);const value=f.reader.read({cookie:live.who.cookieHeader,origin:f.tls.origin},directSelector549);
  assert.equal((await request527(f.tls,'/t/tenant-a/workspace/logout',{cookie:live.who.cookieHeader,origin:f.tls.origin},'POST')).status,200);assert.equal((await request527(f.tls,'/t/tenant-a/workspace/context',{cookie:live.who.cookieHeader})).status,401);
  const observed=await page.evaluate(async({value,selector})=>{
   const{renderWorkspaceAnalysisResultV1:render}=await import('/owned-reviewed-direct-analysis.js');const results=[];
   for(const predicate of [undefined,null,()=>false,async()=>false,()=>1]){
    const target=document.createElement('section');document.querySelector('main').append(target);let denied=false;try{await render(target,value,value.binding,predicate,selector);}catch{denied=true;}results.push({denied,cells:target.querySelectorAll('[data-analysis-value]').length,state:target.getAttribute('data-outcome')});target.remove();
   }return results;
  },{value,selector:directSelector549});assert.equal(observed.length,5);assert.ok(observed.every(x=>x.denied&&x.cells===0&&x.state!=='READBACK_RECEIVED'));
  const freshSession=await live.login(f.issue()),fresh=f.reader.read({cookie:freshSession.cookieHeader,origin:f.tls.origin},directSelector549);
  const positive=await page.evaluate(async({value,selector})=>{
   const{renderWorkspaceAnalysisResultV1:render}=await import('/owned-reviewed-direct-analysis.js');const admission=await fetch('/t/tenant-a/workspace/context');if(admission.status!==200)throw new Error('ACTUAL_DIRECT_NATIVE_CONTEXT_NOT_CONFIRMED');const current=await admission.json();const target=document.createElement('section');document.querySelector('main').append(target);const capturedHash=location.hash;let liveRead=current.tenantId===value.binding.tenantId;
   const predicate=()=>liveRead&&target.isConnected&&location.hash===capturedHash;await render(target,value,value.binding,predicate,selector);const row={state:target.getAttribute('data-outcome'),cells:target.querySelectorAll('[data-analysis-value]').length};liveRead=false;return row;
  },{value:fresh,selector:directSelector549});assert.deepEqual(positive,{state:'READBACK_RECEIVED',cells:6});f.unchanged();
 }finally{await live?.context.close();await f.close();}
});

test('UIDOD nested open or closed shadow-root attachment removal and reattachment retires held direct digest ownership',async()=>{
 const f=await browserFixture549();let live;
 try{
  live=await launch549(f);const page=await live.context.newPage();await start549(page,f);await directModule549(f,page);const value=f.reader.read({cookie:live.who.cookieHeader,origin:f.tls.origin},directSelector549);
  const observed=await page.evaluate(async({value,selector})=>{
   const{renderWorkspaceAnalysisResultV1:render}=await import('/owned-reviewed-direct-analysis.js');const results=[];
   for(const mode of ['open','closed']){
    const outer=document.createElement('div');document.querySelector('main').append(outer);const outerRoot=outer.attachShadow({mode}),inner=document.createElement('div');outerRoot.append(inner);const innerRoot=inner.attachShadow({mode}),target=document.createElement('section');innerRoot.append(target);const capturedHash=location.hash,isCurrent=()=>target.isConnected&&location.hash===capturedHash;
    const digest=crypto.subtle.digest.bind(crypto.subtle);let entered,release,first=true;const began=new Promise(r=>{entered=r;}),held=new Promise(r=>{release=r;});crypto.subtle.digest=async(...args)=>{const bytes=await digest(...args);if(first){first=false;entered();await held;}return bytes;};
    try{const old=render(target,value,value.binding,isCurrent,selector).then(()=>false,()=>true);await began;inner.remove();outerRoot.append(inner);release();const rejected=await old;const row={mode,rejected,cells:target.querySelectorAll('[data-analysis-value]').length};await render(target,value,value.binding,isCurrent,selector);row.newCells=target.querySelectorAll('[data-analysis-value]').length;results.push(row);}finally{release();crypto.subtle.digest=digest;outer.remove();}
   }return results;
  },{value,selector:directSelector549});assert.deepEqual(observed,[{mode:'open',rejected:true,cells:0,newCells:6},{mode:'closed',rejected:true,cells:0,newCells:6}]);f.unchanged();
 }finally{await live?.context.close();await f.close();}
});

test('UIDOD live predicate transitions cannot revive removed attachments or supersede a newer renderer owner',async()=>{
 const f=await browserFixture549();let live;
 try{
  live=await launch549(f);const page=await live.context.newPage();await start549(page,f);await directModule549(f,page);const value=f.reader.read({cookie:live.who.cookieHeader,origin:f.tls.origin},directSelector549),latest=f.reader.read({cookie:live.who.cookieHeader,origin:f.tls.origin},{...directSelector549,asOf:null});
  const observed=await page.evaluate(async({value,latest,selector})=>{
   const{renderWorkspaceAnalysisResultV1:render}=await import('/owned-reviewed-direct-analysis.js');const results=[];
   for(const transition of ['detach-on-final-check','detach-on-initial-check','new-owner-on-final-check','new-owner-on-initial-check']){
    const parent=document.createElement('div'),target=document.createElement('section');parent.append(target);document.querySelector('main').append(parent);let calls=0,newer;const predicate=()=>{
     if(++calls===(transition.endsWith('initial-check')?1:2)){
      if(transition.startsWith('detach-')){parent.remove();document.querySelector('main').append(parent);}
      else newer=render(target,latest,latest.binding,()=>target.isConnected,{...selector,asOf:null}).then(()=>true,()=>false);
     }return true;
    };
    let rejected=false;try{await render(target,value,value.binding,predicate,selector);}catch{rejected=true;}
    const row={transition,rejected,cells:target.querySelectorAll('[data-analysis-value]').length};
    if(newer){row.newerSucceeded=await newer;row.newCells=target.querySelectorAll('[data-analysis-value]').length;row.currentCutoffShown=target.innerText.includes('Aktueller nativer Stand');}
    if(transition==='detach-on-initial-check'){let freshSucceeded=false;try{await render(target,value,value.binding,()=>target.isConnected,selector);freshSucceeded=true;}catch{}row.freshSucceeded=freshSucceeded;row.freshCells=target.querySelectorAll('[data-analysis-value]').length;}
    results.push(row);parent.remove();
   }return results;
  },{value,latest,selector:directSelector549});assert.deepEqual(observed,[{transition:'detach-on-final-check',rejected:true,cells:0},{transition:'detach-on-initial-check',rejected:true,cells:0,freshSucceeded:true,freshCells:6},{transition:'new-owner-on-final-check',rejected:true,cells:0,newerSucceeded:true,newCells:6,currentCutoffShown:true},{transition:'new-owner-on-initial-check',rejected:true,cells:0,newerSucceeded:true,newCells:6,currentCutoffShown:true}]);f.unchanged();
 }finally{await live?.context.close();await f.close();}
});

test('UIDOD focused skip link remains readable without obstructing the workspace heading at desktop and390',async()=>{
 const f=await browserFixture549();let live;
 try{
  live=await launch549(f);const page=await live.context.newPage();await start549(page,f);
  assert.equal(await page.locator('.product-brand strong').innerText(),'PanSphaira','PRODUCT_BRAND_IS_NOT_THE_NATIVE_WORKSPACE_HEADING');for(const width of [1280,390]){await page.setViewportSize({width,height:900});await page.locator('.skip-link').focus();const measured=await page.evaluate(()=>{const link=document.querySelector('.skip-link').getBoundingClientRect(),heading=document.querySelector('main h1').getBoundingClientRect();return {overlap:link.left<heading.right&&link.right>heading.left&&link.top<heading.bottom&&link.bottom>heading.top,visible:link.width>0&&link.height>0&&link.left>=0&&link.right<=innerWidth};});assert.equal(measured.overlap,false,'PAN549_OBSERVED_FOCUSED_SKIP_LINK_MUST_NOT_HIDE_HEADING');assert.equal(measured.visible,true);await screenshot549(page,width+'-focus-skip-link-without-header-overlap',f,live.browser);await page.locator('.skip-link').press('Enter');await page.waitForFunction(()=>document.activeElement?.id==='shell.main');}f.unchanged();
 }finally{await live?.context.close();await f.close();}
});

test('PAN shared profile presentation keeps captured MAIN during native analysis and fresh back navigation',{timeout:30000},async()=>{
 const f=await browserFixture549();let live;const profile=deferred(),releaseProfile=deferred(),read=deferred(),releaseRead=deferred(),done=deferred();let heldProfile=false;
 try{
  live=await launch549(f);const page=await live.context.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.route('**/workspace/profile',async route=>{const req=route.request(),headers=await req.allHeaders();delete headers['content-length'];const actual=await request527(f.tls,new URL(req.url()).pathname,headers,req.method(),req.postData()?req.postDataJSON():undefined);assert.equal(actual.status,200);if(!heldProfile){heldProfile=true;profile.resolve();await releaseProfile.promise;}await route.fulfill({status:actual.status,contentType:'application/json',body:actual.body});});
  let heldRead=false;await page.route('**/workspace/analysis',async route=>{try{const actual=await forward549(f,route);assert.equal(actual.status,200);assert.equal(actual.tlsAuthorized,true);if(!heldRead){heldRead=true;read.resolve();await releaseRead.promise;}await route.fulfill({status:actual.status,contentType:'application/json',body:actual.body});}finally{done.resolve();}});
  await start549(page,f);await profile.promise;
  await page.evaluate(()=>{const main=document.getElementById('shell.main');globalThis.__panMainRemovals=[];globalThis.__panMainObserver=new MutationObserver(records=>{for(const r of records)for(const n of r.removedNodes)if(n===main||(n instanceof Element&&n.contains(main)))globalThis.__panMainRemovals.push({parent:r.target.id,removed:n.id??n.nodeName});});globalThis.__panMainObserver.observe(document.documentElement,{childList:true,subtree:true});});
  await enter549(page);await read.promise;await page.locator('[data-backend="analysis"][data-outcome="LOADING"]').waitFor();releaseProfile.resolve();await showCurrentProfileDetailsUI(page);await page.locator('[data-profile-state="READY"]').waitFor();
  await showCurrentProfileDetailsUI(page);await page.locator('[id="profile.controls"]').getByRole('button',{name:'Darstellung anpassen',exact:true}).click();await page.getByRole('button',{name:'Hauptfläche nach unten',exact:true}).click();assert.equal(await page.locator('[id="shell.main"]').evaluate(e=>e.previousElementSibling?.id),'shell.widgets');await page.getByRole('button',{name:'Hauptfläche nach oben',exact:true}).click();
  const reply=page.waitForResponse(r=>new URL(r.url()).pathname.endsWith('/workspace/analysis')&&r.status()===200);releaseRead.resolve();const delivered=await(await reply).json();await done.promise;assert.equal(delivered.rows.find(r=>r.key==='physical').value,2);
  assert.equal(await page.evaluate(()=>globalThis.__panMainRemovals.length),0,'PAN_BASE_PROFILE_MUST_NOT_REMOVE_HELD_ANALYSIS_MAIN');await page.locator('[data-backend="analysis"][data-outcome="READBACK_RECEIVED"]').waitFor();assert.equal(await page.locator('[data-analysis-value]').count(),6);
  await page.getByRole('button',{name:'Einrichtung und Betriebszustand',exact:true}).click();await page.locator('[data-backend="setup"][data-outcome="READBACK_RECEIVED"]').waitFor();await page.goBack();await page.locator('[data-backend="analysis"][data-outcome="READBACK_RECEIVED"]').waitFor();assert.equal(await page.locator('tr[data-analysis-key="physical"] td[data-analysis-value]').innerText(),'2');assert.equal(await page.evaluate(()=>globalThis.__panMainRemovals.length),0);assert.deepEqual(errors,[]);f.unchanged();
 }finally{releaseProfile.resolve();releaseRead.resolve();await live?.context.close();await f.close();}
});

async function showCurrentProfileDetailsUI(page){const d=page.locator('[id="workspace.profile-details"]');if(await d.getAttribute('open')===null)await d.locator(':scope > summary').click();}

// PAN549_HEADER_READABILITY_STATIC_BEGIN
import {createHash as headerHash549} from 'node:crypto';
import {WORKSPACE_DESIGN_PROFILES_V1 as headerProfiles549} from '../../dist/packages/contracts/src/browser-profile-v1.js';
const headerCSS549=readFileSync(new URL('../../packages/browser-workspace/src/analysis-v1.css',import.meta.url),'utf8');
function headerRGB549(value){
 const s=value.trim();if(/^#[a-f0-9]{6}$/i.test(s))return [1,3,5].map(i=>parseInt(s.slice(i,i+2),16));
 const m=/^rgba?\(\s*(\d+(?:\.\d+)?)\s*,\s*(\d+(?:\.\d+)?)\s*,\s*(\d+(?:\.\d+)?)(?:\s*,\s*([\d.]+))?\s*\)$/.exec(s);
 assert.ok(m&&(!m[4]||Number(m[4])===1),'PAN549_HEADER_REQUIRES_OPAQUE_RESOLVED_COLOR:'+s);return m.slice(1,4).map(Number);
}
function headerContrast549(fg,bg){
 const luminance=value=>{const rgb=headerRGB549(value).map(n=>{const s=n/255;return s<=0.04045?s/12.92:((s+0.055)/1.055)**2.4;});return rgb[0]*0.2126+rgb[1]*0.7152+rgb[2]*0.0722;};
 const a=luminance(fg),b=luminance(bg);return (Math.max(a,b)+0.05)/(Math.min(a,b)+0.05);
}
function headerDeclaredPair549(tokens){
 const rules=[...headerCSS549.matchAll(/\.analysis-table-scroll\s+thead\s*\{([^}]*)\}/g)];assert.equal(rules.length,1,'PAN549_ONE_SHARED_HEADER_RULE_REQUIRED');
 const declarations=Object.fromEntries(rules[0][1].split(';').map(v=>v.trim()).filter(Boolean).map(v=>{const i=v.indexOf(':');return [v.slice(0,i).trim(),v.slice(i+1).trim()];}));
 const resolve=value=>{const v=/^var\(--ui-([a-z]+),\s*(#[a-f0-9]{6})\)$/i.exec(value);return v?(tokens[v[1]]??v[2]):value;};
 return {foreground:resolve(declarations.color??tokens.text??'#17324a'),background:resolve(declarations.background??declarations['background-color'])};
}
test('PUI-08 shared readonly header declares one paired generic semantic foreground/background with safe legacy fallback',()=>{
 assert.match(headerCSS549,/background:\s*var\(--ui-raised,\s*#eaf3f7\)/);assert.match(headerCSS549,/color:\s*var\(--ui-text,\s*#17324a\)/);
 const pair=headerDeclaredPair549({});assert.ok(headerContrast549(pair.foreground,pair.background)>=4.5,'PAN549_HEADER_LEGACY_FALLBACK_CONTRAST');
});
for(const profile of headerProfiles549)test('PUI-08 source-declared shared readonly header normal-text contrast '+profile.id,()=>{
 const pair=headerDeclaredPair549(profile.tokens),ratio=headerContrast549(pair.foreground,pair.background);assert.ok(ratio>=4.5,'PAN549_HEADER_TOKEN_CONTRAST:'+profile.id+':'+ratio.toFixed(3));
});
test('PUI-08 shared readonly header opaque unthemed fallback normal-text contrast',()=>{const pair=headerDeclaredPair549({});assert.ok(headerContrast549(pair.foreground,pair.background)>=4.5,'PAN549_HEADER_UNTHEMED_CONTRAST');});
// PAN549_HEADER_READABILITY_STATIC_END

// PAN549_HEADER_READABILITY_NATIVE_BEGIN
// Changed rendering only: preserve existing493 invoice/drilldown/business proof, do not rerun that unchanged journey here.
test('PUI-08 actual native stock table computed header contrast tracks all five curated profiles without changing focus rows or readonly effects',{timeout:120000},async()=>{
 const f=await browserFixture549({cohort:'EMPTY',surfaces:true});let live;const observations=[];const errors=[];
 try{
  live=await launch549(f);const existingHeaderPages=live.context.pages();assert.equal(existingHeaderPages.length,1,'PAN549_EXACTLY_ONE_PERSISTENT_STARTUP_PAGE');const [page]=existingHeaderPages;page.setDefaultTimeout(10000);page.on('pageerror',e=>errors.push(e.message));await start549(page,f);
  for(const profile of [...headerProfiles549.filter(p=>p.id!=='notebook'),...headerProfiles549.filter(p=>p.id==='notebook')]){
   await page.locator('[id="workspace.appearance"][data-state="READY"], [id="workspace.appearance"][data-state="SAVED_AND_READBACK_CONFIRMED"]').waitFor();
   await page.getByRole('button',{name:'Design und Layout konfigurieren',exact:true}).click();await page.getByRole('combobox',{name:'Designprofil',exact:true}).selectOption(profile.id);await page.getByRole('button',{name:'Kuratierte Vorlage als Vorschau',exact:true}).click();await page.getByRole('button',{name:'Änderungen prüfen',exact:true}).click();await page.getByRole('button',{name:'Genau diese Erscheinung bestätigen und speichern',exact:true}).click();await page.locator('[id="workspace.appearance"][data-state="SAVED_AND_READBACK_CONFIRMED"]').waitFor();await page.getByRole('button',{name:'Zur Arbeitsfläche',exact:true}).click();
   assert.equal(await page.locator('body').getAttribute('data-design-profile'),profile.id);await enter549(page);await page.locator('[data-backend="analysis"][data-outcome="READBACK_RECEIVED"]').waitFor();assert.equal(await page.locator('tr[data-analysis-key]').count(),6);assert.equal(await page.locator('tr[data-analysis-key="physical"] td[data-analysis-value]').innerText(),'2');assert.equal(f.usage.consentStatus().state,'DISABLED');
   const region=page.getByRole('region',{name:'Bestandswerte — Tabelle lokal horizontal scrollbar',exact:true});
   for(const viewport of [{width:1280,height:900},{width:390,height:844}]){
    await page.setViewportSize(viewport);await region.focus();assert.equal(await region.evaluate(n=>n===document.activeElement),true);
    const headers=await region.getByRole('columnheader').evaluateAll(nodes=>nodes.map(n=>{let owner=n,bg='';while(owner){bg=getComputedStyle(owner).backgroundColor;if(!['transparent','rgba(0, 0, 0, 0)'].includes(bg))break;owner=owner.parentElement;}return {text:n.textContent,foreground:getComputedStyle(n).color,background:bg,fontSize:getComputedStyle(n).fontSize,fontWeight:getComputedStyle(n).fontWeight};}));
    assert.equal(headers.length,5);for(const h of headers){assert.ok(headerContrast549(h.foreground,h.background)>=4.5,'PAN549_ACTUAL_HEADER_CONTRAST:'+profile.id+':'+viewport.width+':'+h.text);assert.deepEqual(headerRGB549(h.foreground),headerRGB549(profile.tokens.text));assert.deepEqual(headerRGB549(h.background),headerRGB549(profile.tokens.raised));}
    if(viewport.width===390){await page.waitForFunction(()=>new Promise(resolve=>{requestAnimationFrame(()=>requestAnimationFrame(()=>{const el=document.querySelector('[role="region"][aria-label="Bestandswerte — Tabelle lokal horizontal scrollbar"]');resolve(!!el&&el===document.activeElement&&innerWidth===390&&el.scrollWidth>el.clientWidth);}));}));await region.press('ArrowRight');await page.waitForFunction(()=>document.querySelector('[role="region"][aria-label="Bestandswerte — Tabelle lokal horizontal scrollbar"]')?.scrollLeft>0);}
    const dims=await region.evaluate(n=>{const r=n.getBoundingClientRect();return {x:r.x,right:r.right,clientWidth:n.clientWidth,scrollWidth:n.scrollWidth,scrollLeft:n.scrollLeft,documentWidth:document.documentElement.scrollWidth,viewport:innerWidth,overflow:getComputedStyle(n).overflowX};});assert.ok(dims.documentWidth<=dims.viewport&&dims.x>=0&&dims.right<=dims.viewport);if(viewport.width===390)assert.ok(dims.scrollWidth>dims.clientWidth&&dims.scrollLeft>0&&dims.overflow==='auto');
    observations.push({profile:profile.id,scheme:profile.scheme,viewport,headers,dims});
    if(['prism','insight'].includes(profile.id)){
     const file=join(process.env.PAN549_BROWSER_EVIDENCE,viewport.width+'-'+profile.id+'-actual-native-header-readability.png');await region.scrollIntoViewIfNeeded();const captureHeaderBounds=await region.getByRole('columnheader',{name:'Fachwert',exact:true}).boundingBox();assert.ok(captureHeaderBounds&&captureHeaderBounds.height>0&&captureHeaderBounds.y>=0&&captureHeaderBounds.y+captureHeaderBounds.height<=viewport.height,'PAN549_ACTUAL_HEADER_WITHIN_CAPTURE_VIEWPORT');await page.screenshot({path:file,fullPage:false});const candidatePins=Object.fromEntries(['packages/browser-workspace/src/analysis-v1.css','tests/pan549/browser-lifecycle-analysis.test.mjs','packages/contracts/src/browser-profile-v1.ts','packages/browser-workspace/src/profile-editor-v1.ts','packages/browser-workspace/src/workspace.css'].map(p=>[p,headerHash549('sha256').update(readFileSync(p)).digest('hex')]));
     const {writeFileSync}=await import('node:fs');writeFileSync(file+'.json',JSON.stringify({imageSHA256:headerHash549('sha256').update(readFileSync(file)).digest('hex'),actualNative:true,syntheticData:true,physicalDevice:false,visualAcceptance:false,candidatePins,profile:profile.id,scheme:profile.scheme,viewport,headers,dims,captureHeaderBounds},null,2)+'\n');
    }
   }
  }
  assert.equal(observations.length,10);f.unchanged();assert.deepEqual(errors,[]);assert.equal(await page.evaluate(()=>isSecureContext),true);assert.equal(await page.evaluate(()=>document.cookie),'');
  const {writeFileSync}=await import('node:fs');writeFileSync(join(process.env.PAN549_BROWSER_EVIDENCE,'actual-native-header-readability-computed-styles.json'),JSON.stringify({actualNative:true,observations,nativeStockEventsUnchanged:true,modelAudioNetworkConsentUnchanged:true,wholeUIAccepted:false,visualAcceptance:false},null,2)+'\n');
 }finally{await live?.context.close();await f.close();}
});
// PAN549_HEADER_READABILITY_NATIVE_END

// PAN549_RESPONSIVE_WORKSPACE_NATIVE_BEGIN
import responsiveTest549 from 'node:test';
import responsiveAssert549 from 'node:assert/strict';
import {mkdirSync as responsiveMkdir549} from 'node:fs';
import {join as responsiveJoin549} from 'node:path';
responsiveTest549('PAN549 shared responsive registered navigation and five preset native tools retain input and context without model or business writes',{timeout:120000},async()=>{
 const root=new URL('../../',import.meta.url),load=p=>import(new URL(p,root).href);
 const{browserFixture549,launch549}=await load('tests/pan549/browser-fixture.mjs');
 const{enableWorkspaceBrowserV1}=await load('src/pan541/workspace-browser.mjs');
 const{createNativeErvReadAdapterV1}=await load('src/pan541/native-erv-read-adapter.mjs');
 const{initializeNativeErvHumanBackendV1}=await load('src/pan542/native-human-backend.mjs');
 const{protectedGuidedOwnerContextV1}=await load('src/pan527/origin-session-adapter.mjs');
 const{createAgentConfigurationDraftStoreV1}=await load('src/pan563/draft-store.mjs');
 const{pan441EmployeeProfileV1}=await load('dist/packages/contracts/src/pan441-employee-profile.js');
 const{bindRuntimeTemplateV1}=await load('src/pan529/runtime-template-contract.mjs');
 const{nativeRows}=await load('tests/fixtures/pan515/native-trade-fixture.mjs');
 let fixture,browser,workspace,configuration;
 try{
  fixture=await browserFixture549({cohort:'EMPTY',analysis:true});fixture.unmount();
  initializeNativeErvHumanBackendV1({root:fixture.native.root,owner:'LOCAL_SYNTHETIC_OWNER',sessionBinding:fixture.sessions.binding});
  const owner=protectedGuidedOwnerContextV1(fixture.tls.gateway,{optIn:true,tenantId:'tenant-a',origin:fixture.tls.origin,identityDigest:fixture.sessions.binding.identityDigest});
  const draftRoot=responsiveJoin549(owner.productRoot,'responsive-configuration');responsiveMkdir549(draftRoot,{mode:0o700});
  configuration=createAgentConfigurationDraftStoreV1({root:draftRoot,profile:pan441EmployeeProfileV1(),template:bindRuntimeTemplateV1(owner.identity)});
  workspace=enableWorkspaceBrowserV1({optIn:true,gateway:fixture.tls.gateway,tenantId:'tenant-a',origin:fixture.tls.origin,nativeReader:createNativeErvReadAdapterV1({tenantId:'tenant-a',root:fixture.native.root}),analysisReader:fixture.reader,contextSelection:true,moduleViews:{schemaVersion:'pansphaira.workspace-native-module-views/owner-v1',humanRoot:fixture.native.root},humanDecisions:true,agentRuns:true,modelConnections:[],invoiceNavigation:true,administration:true,configurationDrafts:configuration});
  const before=JSON.stringify(nativeRows(fixture.native.root,'SELECT revision,effect_key,command,event FROM pan516_events ORDER BY revision'));
  browser=await launch549(fixture);await browser.login(fixture.sessions.issueOwnerSession({subjectId:'synthetic:erv-reviewer',role:'reviewer',expiresAtMs:Date.now()+600000}));
  const pages=browser.context.pages();responsiveAssert549.equal(pages.length,1);const[page]=pages;page.setDefaultTimeout(10000);
  const errors=[],requests=[];page.on('pageerror',e=>errors.push(e.message));page.on('request',r=>requests.push({method:r.method(),path:new URL(r.url()).pathname}));
  await page.goto(fixture.tls.origin+'/t/tenant-a/workspace');await page.getByRole('button',{name:'Eingangsrechnungsprüfung — nur lesen',exact:true}).click();
  await page.locator('[id="shell.module-view"][data-state="CURRENT_NATIVE_VIEW"]').waitFor({state:'attached'});await page.locator('[id="workspace.appearance"][data-state="READY"]').waitFor({state:'attached'});
  const input=page.locator('#pan548-agent-intent'),text='Ungesendete lokale Ansichtsanfrage bleibt bei Profilwechsel erhalten.';await input.fill(text);
  const identity=await page.evaluateHandle(()=>({context:document.getElementById('shell.context-selection'),view:document.getElementById('shell.module-view'),input:document.getElementById('pan548-agent-intent')}));
  for(const profile of ['notebook','orbit','prism','insight','jarvis']){
   await page.getByRole('button',{name:'Design und Layout konfigurieren',exact:true}).click();await page.getByRole('combobox',{name:'Designprofil',exact:true}).selectOption(profile);await page.getByRole('button',{name:'Kuratierte Vorlage als Vorschau',exact:true}).click();await page.locator('[id="workspace.appearance-dialog"]').getByRole('button',{name:'Zur Arbeitsfläche',exact:true}).click();
   for(const viewport of [{width:1586,height:992},{width:1024,height:768},{width:390,height:844}]){
    await page.setViewportSize(viewport);await page.keyboard.press('Control+Home');await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
    const observed=await page.evaluate(()=>{const rect=e=>{const r=e.getBoundingClientRect();return{x:r.x,right:r.right,y:r.y,bottom:r.bottom,width:r.width,height:r.height};};return{width:innerWidth,height:innerHeight,documentWidth:document.documentElement.scrollWidth,navigation:[...document.querySelectorAll('[id="shell.navigation"] .nav-label')].filter(e=>e.checkVisibility()).map(e=>{const range=document.createRange();range.selectNodeContents(e);const r=range.getBoundingClientRect();return{x:r.x,right:r.right,width:r.width,height:r.height};}),tools:[...document.querySelectorAll('.agent-quick-actions button')].filter(e=>e.checkVisibility()).map(rect),input:rect(document.getElementById('pan548-agent-intent'))};});
    responsiveAssert549.ok(observed.documentWidth<=observed.width);responsiveAssert549.ok(observed.navigation.length>0&&observed.navigation.every(r=>r.x>=0&&r.right<=observed.width&&r.width>0&&r.height>0),'Registered navigation glyphs remain within viewport');
    if(profile==='jarvis'&&viewport.width<1200){responsiveAssert549.equal(observed.tools.length,4);responsiveAssert549.ok(observed.tools.every(r=>r.x>=0&&r.right<=observed.width&&r.y>=0&&r.bottom<=observed.height&&r.width>0&&r.height>0),'Initial local actions visible');responsiveAssert549.ok(observed.input.y>=0&&observed.input.bottom<=observed.height&&observed.input.height>0,'Initial input visible');}
   }
   await page.locator('[id="workspace.mode-task"]').click();responsiveAssert549.equal(await page.locator('[id="shell.main"]').isVisible(),true);
   await page.locator('[id="workspace.mode-assistant"]').click();responsiveAssert549.equal(await page.locator('[id="shell.agent-panel"]').isVisible(),true);
   await page.locator('.agent-quick-actions').getByRole('button',{name:'Ansicht bearbeiten',exact:true}).click();responsiveAssert549.equal(await page.locator('#pan546-instance-size').isVisible(),true);
   responsiveAssert549.equal(await input.inputValue(),text);responsiveAssert549.equal(await identity.evaluate(v=>v.context===document.getElementById('shell.context-selection')&&v.view===document.getElementById('shell.module-view')&&v.input===document.getElementById('pan548-agent-intent')),true);
   await page.locator('[id="workspace.mode-assistant"]').click();
  }
  await identity.dispose();responsiveAssert549.deepEqual(errors,[]);responsiveAssert549.equal(requests.filter(r=>r.method==='POST'&&/\/(?:agent-run\/(?:plan|start)|model-connection\/probe|erv-human\/decide)$/.test(r.path)).length,0);
  fixture.unchanged();responsiveAssert549.equal(JSON.stringify(nativeRows(fixture.native.root,'SELECT revision,effect_key,command,event FROM pan516_events ORDER BY revision')),before);
 }finally{try{await browser?.context.close();}finally{workspace?.close();configuration?.close();await fixture?.close();}}
});
// RUN86/RUN87: registered real-browser regression for the guidance-VISIBLE connection-limited
// state. Explicit fixture choice (RUN87): the already-qualified nativeViewBrowserFixture546 owns
// this native565→548 journey with the genuine current native owners — no fullchannel549
// dependency, and the separately unaccepted full549 prerequisites stay exactly that. The genuine
// EMPTY modelConnections catalogue renders NO_AUTHORIZED_CONNECTION; one explicit user plan click
// is denied by the unchanged native owner (PLAN_DENIED — the proven owner behaviour for an empty
// catalogue), followed by the pure guided navigation. RUN87 corrections from the parent-run
// evidence: (1) the optional565 root is observed ATTACHED with its real data-state because the
// Jarvis ASSISTANT area legitimately hides it — no invented visible-wait for an operation the UI
// never performs; (2) the Rechnungswert selection uses the REAL task-area toggle plus the existing
// module-editor disclosure before the profile switch, and the journey returns through the real
// workspace.mode-assistant control afterwards; (3) the oracle spells what the product actually
// renders — 'autorisierte Modellroute' and '…neuer Plan…'; the earlier 'autoriserte' misspelling
// was a test-oracle defect, not a product change. It asserts full action-label containment inside
// each hit target, guidance-row containment, and the unsent textarea inside the initial viewport
// at tablet1024 and phone390 with scrollY pinned to 0 — the first viewport is proven without any
// scroll assistance, never by scrolling into view. Finally it walks the native dialog's OWN
// keyboard Escape return inside the real task area.
responsiveTest549('PAN549_RUN86 guided recovery denial keeps honest guidance, all four full action labels inside their hit targets and the unsent textarea in the first viewport at tablet1024 and phone390; pure navigation to the existing area adds no request, keeps the unsent text and the native dialog Escape return stays usable; NOT LLM',{timeout:120000},async()=>{
 const root=new URL('../../',import.meta.url),load=p=>import(new URL(p,root).href);
 const{nativeViewBrowserFixture546}=await load('tests/pan546/browser-fixture.mjs');
 const{writeFileSync:write86}=await import('node:fs');
 let f;
 try{
  // Explicit, honest fixture choice: the SAME already-qualified native546 owner assembly the
  // registered 565 UI integration cases use, with the genuine EMPTY modelConnections catalogue.
  // Real current native546 owners (strictTLS, nonpersistent); no fake DTO, route, grant, probe,
  // consent or start, no local fake model server and no new role.
  f=await nativeViewBrowserFixture546({subjectId:'synthetic:erv-reviewer',humanDecisions:true,agentRuns:true,invoiceNavigation:true,configurationDrafts:true,modelConnections:[]});
  const page=f.page,before=f.business(),taskToggle=page.locator('[id="workspace.mode-task"]'),assistantToggle=page.locator('[id="workspace.mode-assistant"]');
  await page.setViewportSize({width:1586,height:992});await page.goto(f.tls.origin+'/t/tenant-a/workspace');
  const contextRoot=page.locator('[id="shell.context-selection"]');
  try{
   // RUN86 exercises guided recovery from the native view, not navigation during bootstrap.
   await page.locator('[id="shell.context-selection"][data-state="CURRENT_CONTEXT"][data-module="pan.setup"]').waitFor({state:'attached'});
   await page.getByRole('button',{name:'Eingangsrechnungsprüfung — nur lesen',exact:true}).click();
   await page.locator('[id="shell.module-view"][data-state="CURRENT_NATIVE_VIEW"]').waitFor({state:'attached'});
   assert.equal(await contextRoot.getAttribute('data-module'),'pan.erv');
  }catch(error){
   const states=await page.evaluate(()=>['shell.context-selection','shell.module-view'].map(id=>{const el=document.getElementById(id);return [el?.dataset.state??null,el?.dataset.module??null];}));
   const reads=f.responses.filter(r=>/\/workspace\/(context-selection|module-view)(\/|$)/.test(r.path)).slice(-12).map(r=>[r.path.split('/workspace/').pop(),r.method,r.status]);
   throw new Error('RUN86 navigation readback: '+JSON.stringify({states,reads}),{cause:error});
  }
  await page.locator('[id="workspace.appearance"][data-state="READY"]').waitFor({state:'attached'});
  // The REAL native task-area contract before the Jarvis profile hides the view (the same
  // registered disclosure opener as #548): real area toggle when visible, THEN the existing
  // module-editor disclosure, THEN the card focus+Enter. No forced click on hidden DOM.
  if(await taskToggle.isVisible())await taskToggle.click();
  const viewDetails=page.locator('[id="workspace.module-editor-details"]');await viewDetails.waitFor({state:'attached'});
  if(await viewDetails.getAttribute('open')===null)await viewDetails.locator(':scope > summary').click();
  await page.locator('[id="shell.module-view"]').getByRole('button',{name:'Rechnungswert',exact:true}).focus();await page.keyboard.press('Enter');
  await page.waitForFunction(()=>document.querySelector('[id="shell.context-selection"] button[aria-pressed="true"]')?.textContent==='Kontextauswahl: Persönliches Viewelement: invoice-value');
  await page.getByRole('button',{name:'Design und Layout konfigurieren',exact:true}).click();await page.getByRole('combobox',{name:'Designprofil',exact:true}).selectOption('jarvis');await page.getByRole('button',{name:'Kuratierte Vorlage als Vorschau',exact:true}).click();await page.locator('[id="workspace.appearance-dialog"]').getByRole('button',{name:'Zur Arbeitsfläche',exact:true}).click();
  responsiveAssert549.equal(await page.locator('body').getAttribute('data-design-profile'),'jarvis');
  // The actual native565 readback for an owner with zero authorized routes — observed truthfully:
  // the root is ATTACHED and its data-state IS the connection-limited state. The Jarvis ASSISTANT
  // area legitimately hides the optional module, so no visible-wait invents an operation the UI
  // never performs; the panel guidance names exactly this real state.
  await page.locator('[id="shell.model-connection"]').waitFor({state:'attached'});
  await page.waitForFunction(()=>document.getElementById('shell.model-connection')?.dataset.state==='NO_AUTHORIZED_CONNECTION');
  const unsent='Ungesendeter Auftrag: geführte Wiederherstellung';await page.locator('#pan548-agent-intent').fill(unsent);
  await page.evaluate(()=>{window.__run86Nodes={input:document.getElementById('pan548-agent-intent'),agent:document.getElementById('shell.agent-panel'),model:document.getElementById('shell.model-connection')};});
  await page.locator('[id="shell.agent-panel"]').getByRole('button',{name:'Gebundenen Auftrag und Angebot planen',exact:true}).click();
  await page.locator('[id="shell.agent-panel"][data-state="PLAN_DENIED"]').waitFor();
  const guidance=page.locator('[id="shell.agent-panel"] [data-agent-connection-guidance="true"]');
  responsiveAssert549.equal(await guidance.isVisible(),true,'PAN549_RUN86 GUIDANCE ABSENT IN THE ACTUAL CONNECTION-LIMITED DENIAL');
  const guidanceText=await guidance.innerText();
  // Oracle against the ACTUAL rendered product copy (workspace-agent-panel-v1.ts): 'autorisierte
  // Modellroute' and '…ein ausdrücklicher neuer Plan liefern…' — the test spells what the product
  // speaks; the previous 'autoriserte'/'neuen Plan' oracle strings matched nothing real.
  responsiveAssert549.ok(guidanceText.includes('Fehlender Schritt')&&guidanceText.includes('Verbindungsbereich öffnen')&&guidanceText.includes('autorisierte Modellroute')&&guidanceText.includes('neuer Plan'),'PAN549_RUN86 GUIDANCE NOT HONEST ABOUT THE MISSING STEP AND THE MANUAL REQUALIFICATION: '+guidanceText);
  for(const viewport of [{width:1024,height:768},{width:390,height:844}]){
   await page.setViewportSize(viewport);
   if(await assistantToggle.isVisible())await assistantToggle.click();
   await page.keyboard.press('Control+Home');await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
   const observed=await page.evaluate(()=>{const rect=e=>{const r=e.getBoundingClientRect();return{x:r.x,right:r.right,y:r.y,bottom:r.bottom,width:r.width,height:r.height};};const textRect=e=>{const range=document.createRange();range.selectNodeContents(e);const r=range.getBoundingClientRect();return{x:r.x,right:r.right,y:r.y,bottom:r.bottom};};const buttons=[...document.querySelectorAll('.agent-quick-actions button')].filter(e=>e.checkVisibility());const guidanceEl=document.querySelector('[data-agent-connection-guidance="true"]');const input=document.getElementById('pan548-agent-intent');return{width:innerWidth,height:innerHeight,documentWidth:document.documentElement.scrollWidth,documentHeight:document.documentElement.scrollHeight,scrollY:scrollY,buttons:buttons.map(rect),labels:buttons.map(textRect),guidance:rect(guidanceEl),guidanceLabel:textRect(guidanceEl),input:rect(input)};});
   responsiveAssert549.equal(observed.scrollY,0,'PAN549_RUN86 FIRST VIEWPORT MUST BE PROVEN WITHOUT SCROLL ASSISTANCE');
   responsiveAssert549.ok(observed.documentWidth<=observed.width,'PAN549_RUN86_GLOBAL_OVERFLOW_'+viewport.width);
   responsiveAssert549.equal(observed.buttons.length,4,'PAN549_RUN86_FOUR_GUIDED_ACTIONS_MISSING_'+viewport.width);
   observed.buttons.forEach((b,i)=>{
    responsiveAssert549.ok(b.x>=0&&b.right<=observed.width&&b.y>=0&&b.bottom<=observed.height&&b.width>0&&b.height>0,'PAN549_RUN86_ACTION_HIT_TARGET_OUTSIDE_FIRST_VIEWPORT_'+viewport.width+':'+i);
    responsiveAssert549.ok(observed.labels[i].x>=b.x-1&&observed.labels[i].right<=b.right+1&&observed.labels[i].y>=b.y-1&&observed.labels[i].bottom<=b.bottom+1,'PAN549_RUN86_FULL_ACTION_LABEL_NOT_INSIDE_HIT_TARGET_'+viewport.width+':'+i);
   });
   responsiveAssert549.ok(observed.input.x>=0&&observed.input.right<=observed.width&&observed.input.y>=0&&observed.input.bottom<=observed.height&&observed.input.height>0,'PAN549_RUN86_UNSENT_TEXTAREA_OUTSIDE_FIRST_VIEWPORT_'+viewport.width);
   responsiveAssert549.ok(observed.guidance.x>=0&&observed.guidance.right<=observed.width&&observed.guidance.width>0&&observed.guidance.height>0&&observed.guidance.bottom<=observed.documentHeight,'PAN549_RUN86_GUIDANCE_ROW_NOT_CONTAINED_'+viewport.width);
   responsiveAssert549.ok(observed.guidanceLabel.x>=observed.guidance.x-1&&observed.guidanceLabel.right<=observed.guidance.right+1&&observed.guidanceLabel.y>=observed.guidance.y-1&&observed.guidanceLabel.bottom<=observed.guidance.bottom+1,'PAN549_RUN86_GUIDANCE_TEXT_OUTSIDE_ITS_ROW_'+viewport.width);
   const image=responsiveJoin549(process.env.PAN546_BROWSER_EVIDENCE,'run86-guidance-visible-'+viewport.width+'.png');await page.screenshot({path:image,fullPage:false});
   write86(image+'.json',JSON.stringify({actualNative:true,fixture:'nativeViewBrowserFixture546',syntheticData:true,physicalDevice:false,visualAcceptance:false,wholeVisualAcceptance:false,state:'PLAN_DENIED',connectionAreaState:'NO_AUTHORIZED_CONNECTION',guidanceText,viewport,observed},null,2)+'\n');
  }
  // The pure navigation itself: zero requests of its own, the denial truth stands, the typed text survives.
  responsiveAssert549.equal(f.requests.filter(r=>r.method==='POST'&&r.path.endsWith('/agent-run/plan')).length,1,'PAN549_RUN86_DENIAL_REACHED_WITHOUT_THE_EXACT_ONE_MANUAL_PLAN_REQUEST');
  const requestsBeforeNav=f.requests.length;
  await page.getByRole('button',{name:'Vorhandenen sicheren Verbindungsbereich öffnen und fokussieren — keine automatische Anfrage, keine Auswahländerung',exact:true}).click();
  await page.locator('[id="shell.agent-panel"][data-state="CONNECTION_AREA_FOCUSED"]').waitFor();
  const statusText=await page.locator('[id="shell.agent-panel"] [role="status"]').first().innerText();
  responsiveAssert549.ok(statusText.includes('Vorhandener Verbindungsbereich geöffnet und fokussiert')&&statusText.includes('Keine Anfrage, keine Freigabe, keine Planung'),'PAN549_RUN86 NAVIGATION OUTCOME NOT TRUTHFUL FOR THE EMPTY-ROUTE AREA: '+statusText);
  responsiveAssert549.equal(await guidance.isHidden(),true,'PAN549_RUN86 GUIDANCE OUTLIVED THE CONNECTION-LIMITED STATE');
  responsiveAssert549.equal(f.requests.length,requestsBeforeNav,'PAN549_RUN86_PURE_NAVIGATION_ADDED_A_REQUEST');
  responsiveAssert549.equal(f.requests.filter(r=>r.method==='POST'&&(r.path.endsWith('/agent-run/start')||r.path.includes('/model-connection/probe')||r.path.endsWith('/erv-human/decide'))).length,0,'PAN549_RUN86_GUIDED_RECOVERY_SENT_AN_AUTOMATIC_REQUEST');
  // The dialog's OWN keyboard contract inside the REAL task area: the guided navigation reopened
  // the dialog through its own opener; Escape from the focused dialog control closes it and hands
  // focus back to that opener — with zero requests of its own.
  await taskToggle.click();
  const dialogOpener=page.locator('[id="shell.model-connection"] > button');
  await page.locator('#pan565-connection-body').waitFor();await dialogOpener.waitFor();
  responsiveAssert549.equal(await dialogOpener.innerText(),'Verbindungsdialog schließen','PAN549_RUN86 GUIDED NAVIGATION DID NOT REOPEN THE NATIVE DIALOG THROUGH ITS OWN OPENER');
  await page.locator('#pan565-read').focus();
  await page.keyboard.press('Escape');
  responsiveAssert549.equal(await page.locator('#pan565-connection-body').isHidden(),true,'PAN549_RUN86 NATIVE ESCAPE DID NOT CLOSE THE GUIDED DIALOG');
  responsiveAssert549.equal(await dialogOpener.getAttribute('aria-expanded'),'false','PAN549_RUN86 NATIVE ESCAPE LEFT THE DIALOG EXPANDED');
  responsiveAssert549.equal(await page.evaluate(()=>document.activeElement?.textContent==='Sichere Modellverbindung öffnen'),true,'PAN549_RUN86 ESCAPE DID NOT RETURN FOCUS TO THE REAL OPENER');
  // Same native nodes, caret position and unchanged NO_AUTHORIZED connection truth after the whole guided journey.
  responsiveAssert549.equal(await page.evaluate(()=>{const saved=window.__run86Nodes,input=document.getElementById('pan548-agent-intent'),model=document.getElementById('shell.model-connection');return saved.input===input&&saved.agent===document.getElementById('shell.agent-panel')&&saved.model===model&&input.value==='Ungesendeter Auftrag: geführte Wiederherstellung'&&input.selectionStart===input.value.length&&input.selectionEnd===input.value.length&&model.dataset.state==='NO_AUTHORIZED_CONNECTION';}),true,'PAN549_RUN86 GUIDED RECOVERY MOVED NODES, CARET OR CONNECTION TRUTH');
  await assistantToggle.click();
  responsiveAssert549.equal(await page.locator('#pan548-agent-intent').inputValue(),unsent,'PAN549_RUN86_GUIDED_RECOVERY_LOST_THE_UNSENT_TEXT');
  responsiveAssert549.equal(f.requests.length,requestsBeforeNav,'PAN549_RUN86_ESCAPE_OR_AREA_RETURN_ADDED_A_REQUEST');
  responsiveAssert549.deepEqual(f.errors,[]);
  responsiveAssert549.equal(f.business(),before,'PAN549_RUN86_GUIDED_RECOVERY_TOUCHED_THE_BUSINESS_SOURCE');
  responsiveAssert549.equal(f.readPersisted().revision,0,'PAN549_RUN86_GUIDED_RECOVERY_PERSISTED_A_PROFILE_REVISION');
 }finally{await f?.close();}
});
// PAN549_RESPONSIVE_WORKSPACE_NATIVE_END
