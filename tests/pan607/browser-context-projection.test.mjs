import test from 'node:test';import assert from 'node:assert/strict';import {mkdirSync,readFileSync,writeFileSync} from 'node:fs';import {join} from 'node:path';import {createHash} from 'node:crypto';
import {nativeViewBrowserFixture546} from '../pan546/browser-fixture.mjs';import {forward549} from '../pan549/browser-fixture.mjs';
const panel='.workspace-context-projection',editor='[id="shell.module-view"]',hash=bytes=>createHash('sha256').update(bytes).digest('hex');
async function fixture(pairedPreview=false){const f=await nativeViewBrowserFixture546({pairedPreview,surfaces:true,subjectId:'synthetic:erv-reviewer'});try{await f.page.goto(f.tls.origin+'/t/tenant-a/workspace');await f.page.locator(panel).waitFor();await f.page.locator('.workspace-surfaces[data-state="SURFACE_READY"]').waitFor();await f.page.getByRole('button',{name:'Eingangsrechnungsprüfung — nur lesen',exact:true}).click();await showCurrentViewDetailsUI(f.page);await f.page.locator(editor+'[data-state="CURRENT_NATIVE_VIEW"]').waitFor();return f;}catch(e){await f.close();throw e;}}
async function prepare(f,keyboard=false){const [response]=await Promise.all([f.page.waitForResponse(r=>r.url().endsWith('/context-projection/prepare')),keyboard?f.page.getByRole('button',{name:'Main-Vertragssnapshot fixieren',exact:true}).press('Enter'):f.page.getByRole('button',{name:'Main-Vertragssnapshot fixieren',exact:true}).click()]);assert.equal(response.status(),200);await f.page.locator(panel+'[data-state="PREPARED"]').waitFor();return response.json();}
async function clickPhase(f,label,phase,suffix){const [response]=await Promise.all([f.page.waitForResponse(r=>r.url().endsWith('/context-projection/'+suffix)),f.page.getByRole('button',{name:label,exact:true}).click()]);assert.equal(response.status(),200);await f.page.locator(panel+'[data-state="'+phase+'"]').waitFor();return response.json();}
async function capture(f,name,page=f.page){const dir=process.env.PAN607_BROWSER_EVIDENCE;assert.ok(dir);mkdirSync(dir,{recursive:true,mode:0o700});const file=join(dir,name+'.png');await page.screenshot({path:file,fullPage:true});const geometry=await page.evaluate(()=>({viewport:{width:innerWidth,height:innerHeight},documentWidth:document.documentElement.scrollWidth,cssZoom:getComputedStyle(document.body).zoom,phase:document.querySelector('.workspace-context-projection')?.getAttribute('data-state'),checkpointPhase:document.querySelector('.workspace-context-projection')?.getAttribute('data-checkpoint-phase'),snapshotDigest:document.querySelector('.workspace-context-projection')?.getAttribute('data-snapshot-digest'),contextBox:(()=>{const r=document.querySelector('.workspace-context-projection')?.getBoundingClientRect();return r?{x:r.x,y:r.y+scrollY,width:r.width,height:r.height}:null;})(),focused:document.activeElement?.id??null,controls:[...document.querySelectorAll('.workspace-context-projection button,.workspace-context-projection select')].filter(e=>e.getClientRects().length).map(e=>{const r=e.getBoundingClientRect();return {label:e.textContent,left:r.left,right:r.right,width:r.width,height:r.height};})}));assert.ok(geometry.documentWidth<=geometry.viewport.width,'607_ACTUAL_CONTEXT_UI_HORIZONTAL_OVERFLOW');assert.ok(geometry.controls.every(c=>c.left>=0&&c.right<=geometry.viewport.width&&c.height>0&&c.width>0),'607_ACTUAL_CONTEXT_UI_CONTROL_CLIPPING');const paths=['dist/browser-workspace/app.js','dist/browser-workspace/workspace-context-projection.js','dist/browser-workspace/workspace-invocations.js','packages/browser-workspace/src/workspace-context-projection-v1.css'],pins=Object.fromEntries(paths.map(p=>[p,hash(readFileSync(p))]));writeFileSync(file+'.json',JSON.stringify({file,sha256:hash(readFileSync(file)),pins,geometry,persistedRevision:f.readPersisted().revision,visualSighted:false,nativeBrowserZoomClaim:false,physicalDeviceClaim:false,realModelAcceptance:false},null,2)+'\n');}
for(const [width,zoom] of [[1280,1],[390,1],[390,2]])test(`595 keyboard checkpoint: independent recovery without replay at ${width}px zoom ${zoom}`,async()=>{
 const f=await fixture();try{
  const page=f.page,root=page.locator(panel),button=name=>root.getByRole('button',{name,exact:true});
  await page.setViewportSize({width,height:844});await page.evaluate(z=>{document.body.style.zoom=String(z);},zoom);
  const read=button('Abschluss und Delta unabhängig lesen'),notice=root.getByRole('status',{name:'Checkpoint-Status',exact:true});
  const include=button('Fixierte Requestbytes lokal prüfen'),check=button('Resultat unabhängig prüfen');
  const p=await prepare(f,true),ops=[];
  page.on('request',r=>{const path=new URL(r.url()).pathname;if(path.startsWith('/t/tenant-a/workspace/context-projection/'))ops.push(path.split('/').pop());});
  async function recoveryVisible(){
   assert.equal(await read.evaluate(b=>b===document.activeElement),true,'Focus must stay on the independent read');
   for(const el of [read,notice])assert.equal(await el.evaluate(e=>{const b=e.getBoundingClientRect();return b.width>0&&b.height>0&&b.top>=0&&b.bottom<=innerHeight&&b.left>=0&&b.right<=innerWidth;}),true,'Read control and message must be visible together');
  }
  for(const [op,action,phase]of [['request',include,'INCLUDED_IN_PROMPT'],['result',check,'RESULT_CHECKED']]){
   let accepted;await page.route('**/workspace/context-projection/'+op,async route=>{
    const reply=await forward549(f,route);accepted=reply.tlsAuthorized&&reply.status===200&&JSON.parse(reply.body).requestId===p.requestId;await route.abort('connectionclosed');
   },{times:1});
   await action.focus();await page.keyboard.press('Enter');await page.locator(panel+'[data-state="OUTCOME_UNCONFIRMED"]').waitFor();
   assert.equal(accepted,true);assert.equal(await action.isDisabled(),true);await recoveryVisible();
   await page.keyboard.press('Enter');await page.locator(panel+'[data-state="INDEPENDENT_READBACK"]').waitFor();
   assert.equal(await root.getAttribute('data-checkpoint-phase'),phase);await recoveryVisible();
  }
  assert.deepEqual(ops,['request','reconcile','snapshot','read','result','reconcile','snapshot','read']);assert.equal(f.readPersisted().revision,0);
 }finally{await f.close();}
});
test('595 keyboard checkpoint: an interrupted response must not steal a newer focus',async()=>{
 const f=await fixture();let release;try{
  const page=f.page,root=page.locator(panel),draft=page.getByLabel('Finaler Auftragstext',{exact:true});await prepare(f);
  let received;const ready=new Promise(r=>{received=r;}),held=new Promise(r=>{release=r;});
  await page.route('**/workspace/context-projection/request',async route=>{const reply=await forward549(f,route);received(reply.status);await held;await route.abort('connectionclosed');},{times:1});
  await root.getByRole('button',{name:'Fixierte Requestbytes lokal prüfen',exact:true}).press('Enter');
  assert.equal(await Promise.race([ready,new Promise(r=>AbortSignal.timeout(6000).addEventListener('abort',()=>r(null),{once:true}))]),200);
  await draft.fill('Entwurf behalten');release();await page.locator(panel+'[data-state="OUTCOME_UNCONFIRMED"]').waitFor();
  assert.equal(await draft.evaluate(e=>e===document.activeElement),true);assert.equal(await draft.inputValue(),'Entwurf behalten');
 }finally{release?.();await f.close();}
});
test('612 CONTEXT: recover lost local request and result replies from the original checkpoint without replay',async()=>{
 const f=await fixture();try{
  const page=f.page,root=page.locator(panel),button=name=>page.getByRole('button',{name,exact:true});
  const include=button('Fixierte Requestbytes lokal prüfen'),check=button('Resultat unabhängig prüfen'),next=button('Main-Vertragssnapshot fixieren');
  const calls=[],business=f.business();page.on('request',r=>{const path=new URL(r.url()).pathname;if(path.startsWith('/t/tenant-a/workspace/context-projection/'))calls.push(path.split('/').pop());});
  const p=await prepare(f);
  for(const [operation,action,phase]of [['request',include,'INCLUDED_IN_PROMPT'],['result',check,'RESULT_CHECKED']]){
   let accepted;
   await page.route('**/workspace/context-projection/'+operation,async route=>{
    const reply=await forward549(f,route);accepted={status:reply.status,secure:reply.tlsAuthorized,body:JSON.parse(reply.body)};await route.abort('connectionclosed');
   },{times:1});
   await action.click();await page.locator(panel+'[data-state="OUTCOME_UNCONFIRMED"]').waitFor();
   assert.equal(accepted.status,200);assert.equal(accepted.secure,true);assert.equal(accepted.body.requestId,p.requestId);
   assert.equal(accepted.body.phase,phase);assert.equal(accepted.body.observedRequestDigest,p.promptDigest);
   const blocked=await action.isDisabled(),before=calls.length;
   await button('Abschluss und Delta unabhängig lesen').click();await page.locator(panel+'[data-state="INDEPENDENT_READBACK"]').waitFor();
   assert.equal(await root.getAttribute('data-checkpoint-phase'),phase);assert.equal(blocked,true);
   assert.deepEqual(calls.slice(before),['reconcile','snapshot','read']);assert.equal(await action.isDisabled(),true);
   assert.equal(await check.isEnabled(),operation==='request');assert.equal(await next.isEnabled(),operation==='result');
  }
  const [following]=await Promise.all([page.waitForResponse(r=>r.url().endsWith('/context-projection/prepare')),next.click()]);
  assert.equal(following.status(),200);const input=following.request().postDataJSON();assert.equal(input.previousRequestId,p.requestId);assert.equal(input.boundary,'TOOL');assert.equal(input.cursor,p.streamHead.seq);
  const successor=await following.json();assert.notEqual(successor.requestId,p.requestId);assert.equal(successor.model,'NOT_RUN');assert.equal(successor.constraints.noSend,true);
  assert.equal(calls.filter(s=>s==='request').length,1);assert.equal(calls.filter(s=>s==='result').length,1);
  assert.equal(f.business(),business);assert.equal(f.readPersisted().revision,0);
 }finally{await f.close();}
});
test('612 CONTEXT: wrong checkpoint and late owner read after local stop cannot revive a lost reply',async()=>{
 const f=await fixture();let release;const gate=new Promise(r=>release=r);try{
  const page=f.page,root=page.locator(panel),button=name=>page.getByRole('button',{name,exact:true});
  const include=button('Fixierte Requestbytes lokal prüfen'),check=button('Resultat unabhängig prüfen'),read=button('Abschluss und Delta unabhängig lesen');
  const p=await prepare(f);let requests=0,results=0;
  page.on('request',r=>{if(r.url().endsWith('/context-projection/request'))requests++;if(r.url().endsWith('/context-projection/result'))results++;});
  await page.route('**/workspace/context-projection/request',async route=>{
   const response=await forward549(f,route);assert.equal(response.status,200);assert.equal(JSON.parse(response.body).requestId,p.requestId);await route.abort('connectionclosed');
  },{times:1});
  await include.click();await page.locator(panel+'[data-state="OUTCOME_UNCONFIRMED"]').waitFor();
  let received,reads=0;const observed=new Promise(r=>received=r);
  await page.route('**/workspace/context-projection/read',async route=>{
   const reply=await forward549(f,route),body=JSON.parse(reply.body);assert.equal(reply.status,200);assert.equal(body.requestId,p.requestId);assert.equal(body.phase,'INCLUDED_IN_PROMPT');
   if(++reads===1){body.taskId='different-task';await route.fulfill({status:200,body:JSON.stringify(body),contentType:'application/json'});return;}
   received();await gate;await route.fulfill({status:200,body:reply.body,contentType:'application/json'});
  });
  const altered=page.waitForResponse(r=>r.url().endsWith('/context-projection/read'));await read.click();await (await altered).finished();
  await page.waitForFunction(()=>!Array.from(document.querySelectorAll('.workspace-context-projection button')).find(e=>e.textContent==='Abschluss und Delta unabhängig lesen')?.disabled);
  assert.equal(await root.getAttribute('data-state'),'OUTCOME_UNCONFIRMED');assert.equal(await check.isDisabled(),true);assert.equal(await include.isDisabled(),true);
  await read.click();await observed;await button('Lokalen Checkpoint anhalten').click();
  const returned=page.waitForResponse(r=>r.url().endsWith('/context-projection/read'));release();await (await returned).finished();
  await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r()))));
  assert.equal(await root.getAttribute('data-state'),'LOCAL_STOPPED');assert.equal(await root.getAttribute('data-checkpoint-phase'),'READY');assert.equal(await root.getAttribute('data-snapshot-digest'),'');
  assert.equal(await check.isDisabled(),true);assert.equal(await include.isDisabled(),true);assert.deepEqual([requests,results,reads],[1,0,2]);
 }finally{release();await f.close();}
});
for(const correction of [true,false])test('612 recovery: '+(correction?'location correction drops an unanswered checkpoint':'owner digest rejects changed decision and foreign result evidence'),async()=>{
 const f=await fixture();try{
  const page=f.page,root=page.locator(panel),button=name=>page.getByRole('button',{name,exact:true});
  const read=button('Abschluss und Delta unabhängig lesen'),next=button('Main-Vertragssnapshot fixieren');
  const p=await prepare(f);let reads=0,results=0,native;
  await clickPhase(f,'Fixierte Requestbytes lokal prüfen','INCLUDED_IN_PROMPT','request');
  await page.route('**/workspace/context-projection/result',async route=>{
   const response=await forward549(f,route);results++;native=JSON.parse(response.body);await route.abort('connectionclosed');
  });
  await button('Resultat unabhängig prüfen').click();await page.locator(panel+'[data-state="OUTCOME_UNCONFIRMED"]').waitFor();
  assert.equal(native.phase,'RESULT_CHECKED');assert.equal(native.requestId,p.requestId);
  await page.route('**/workspace/context-projection/read',async route=>{
   const reply=await forward549(f,route),body=JSON.parse(reply.body);reads++;
   if(reads===1)body.result.decision='HOLD_UNKNOWN';
   if(reads===2)body.result.independentlyChecked.push({taskId:'other-task',proofRef:'foreign',kind:'PAN597_DOCUMENT_RENDERED'});
   await route.fulfill({status:reply.status,body:JSON.stringify(body),contentType:'application/json'});
  });
  if(correction){
   await page.getByLabel('Lokaler Standortconstraint, keine ERP-Änderung',{exact:true}).selectOption('WAREHOUSE_B');
   await clickPhase(f,'Standortconstraint korrigieren','RESOURCE_INVALIDATED','correction');
   await read.click();await page.locator(panel+'[data-state="INDEPENDENT_READBACK"]').waitFor();
   assert.equal(reads,0);assert.doesNotMatch(await root.innerText(),/Empfang lokal bestätigt|Resultat lokal bestätigt/);
   assert.equal(await root.getAttribute('data-checkpoint-phase'),'READY');
  }else{
   assert.equal(native.result.decision,'CONTINUE_LOCAL_NO_SEND');
   for(let i=1;i<=2;i++){
    const response=page.waitForResponse(r=>r.url().endsWith('/context-projection/read'));await read.click();await (await response).finished();
    await page.waitForFunction(()=>Array.from(document.querySelectorAll('.workspace-context-projection button')).some(e=>e.textContent==='Abschluss und Delta unabhängig lesen'&&!e.disabled));
    assert.equal(reads,i);assert.equal(await root.getAttribute('data-state'),'OUTCOME_UNCONFIRMED');assert.equal(await next.isDisabled(),true);
   }
   await read.click();await page.locator(panel+'[data-state="INDEPENDENT_READBACK"]').waitFor();
   assert.equal(reads,3);assert.equal(await root.getAttribute('data-checkpoint-phase'),'RESULT_CHECKED');
  }
  const [following]=await Promise.all([page.waitForResponse(r=>r.url().endsWith('/context-projection/prepare')),next.click()]);
  const input=following.request().postDataJSON();assert.equal(following.status(),200);assert.equal(input.previousRequestId,correction?null:p.requestId);
  assert.equal(input.boundary,correction?'TURN':'TOOL');assert.equal(results,1);assert.equal(f.readPersisted().revision,0);
 }finally{await f.close();}
});
test('607 actual existing Browser keyboard/fixed Main contract survives unrelated native card preview, exact local request bytes/result check, source delta/proof and desktop390CSS200',async()=>{const f=await fixture();try{
 const business=f.business(),p=await prepare(f,true);assert.equal(p.phase,'PREPARED');assert.equal(p.realModelAcceptance,false);assert.equal(JSON.parse(p.snapshotBytes).constraints.noSend,true);await capture(f,'desktop607-fixed-native-contract-prepared');
 await f.page.getByLabel('Native Karte für Auftrag',{exact:true}).selectOption('native-review');await f.page.locator('.workspace-invocations').getByText('Native Karte ausgewählt; finalen Text vollständig prüfen.',{exact:true}).waitFor();await showCurrentViewDetailsUI(f.page);await f.page.locator(editor+'[data-state="CURRENT_NATIVE_VIEW"]').waitFor();await f.page.getByLabel('Finaler Auftragstext',{exact:true}).fill('Mach die Karte kleiner');await f.page.getByRole('button',{name:'Finalen Auftrag prüfen',exact:true}).click();await f.page.locator('.workspace-invocations[data-state="PREVIEW_RENDERED"]').waitFor();assert.equal(await f.page.locator(panel).getAttribute('data-checkpoint-phase'),'PREPARED');assert.equal(await f.page.locator(editor+' [data-instance="native-review"]').getAttribute('data-size'),'compact');
 const [response]=await Promise.all([f.page.waitForResponse(r=>r.url().endsWith('/context-projection/request')),f.page.getByRole('button',{name:'Fixierte Requestbytes lokal prüfen',exact:true}).click()]);assert.equal(response.status(),200);assert.equal(response.request().postData(),p.promptBytes);await f.page.locator(panel+'[data-state="INCLUDED_IN_PROMPT"]').waitFor();const included=await response.json();assert.equal(included.observedRequestDigest,p.promptDigest);assert.equal(included.realModelAcceptance,false);
 const checked=await clickPhase(f,'Resultat unabhängig prüfen','RESULT_CHECKED','result');assert.equal(checked.result.contractResultAccepted,true);assert.equal(checked.result.realModelAcceptance,false);await f.page.getByRole('button',{name:'Abschluss und Delta unabhängig lesen',exact:true}).click();await f.page.locator(panel+'[data-state="INDEPENDENT_READBACK"]').waitFor();await f.page.getByRole('button',{name:'Zielbeleg unabhängig auflösen',exact:true}).click();await f.page.locator(panel+'[data-state="TARGET_PROOF_RESOLVED"]').waitFor();assert.equal(f.readPersisted().revision,0);assert.equal(f.business(),business);
 await f.page.setViewportSize({width:390,height:844});await capture(f,'390607-current-native-context-result-and-proof');await f.page.evaluate(()=>{document.body.style.zoom='2';});await capture(f,'390607-css200-current-native-context');await f.page.evaluate(()=>{document.body.style.zoom='1';});assert.deepEqual(f.errors,[]);
 }finally{await f.close();}});
test('607 actual Browser location correction blocks old checked request, emits actual local constraint and fixes new request only at checkpoint without ERP writes',async()=>{const f=await fixture();try{
 const business=f.business(),p=await prepare(f);await clickPhase(f,'Fixierte Requestbytes lokal prüfen','INCLUDED_IN_PROMPT','request');await f.page.getByLabel('Lokaler Standortconstraint, keine ERP-Änderung',{exact:true}).selectOption('WAREHOUSE_B');const correction=await clickPhase(f,'Standortconstraint korrigieren','RESOURCE_INVALIDATED','correction');assert.equal(correction.invalidated,1);assert.equal(correction.businessEffectProduced,false);assert.equal(correction.rightsGranted,false);assert.equal(await f.page.getByRole('button',{name:'Resultat unabhängig prüfen',exact:true}).isDisabled(),true);
 const next=await prepare(f);assert.notEqual(next.requestId,p.requestId);assert.notEqual(next.snapshotBytes,p.snapshotBytes);assert.equal(p.phase,'PREPARED');assert.ok(JSON.parse(next.snapshotBytes).events.some(e=>e.kind==='USER_CONSTRAINT'));assert.equal(f.business(),business);assert.equal(f.readPersisted().revision,0);await f.page.setViewportSize({width:390,height:844});await capture(f,'390607-resource-specific-correction-new-fixed-snapshot');assert.deepEqual(f.errors,[]);
 }finally{await f.close();}});
test('607 actual native HTTP request response delayed past privacy revoke changes no DOM/focus/cached payload; explicit new contract session never revives old bytes',async()=>{const f=await fixture();let release;try{
 await prepare(f);let seen;const received=new Promise(r=>seen=r),gate=new Promise(r=>release=r),calls=[];f.page.on('request',r=>{if(r.url().endsWith('/context-projection/request'))calls.push(r.url());});await f.page.route('**/workspace/context-projection/request',async route=>{const response=await forward549(f,route);assert.equal(response.status,200);assert.equal(response.tlsAuthorized,true);seen();await gate;await route.fulfill({status:response.status,body:response.body,contentType:'application/json'});});await f.page.getByRole('button',{name:'Fixierte Requestbytes lokal prüfen',exact:true}).click();await Promise.race([received,new Promise((_,reject)=>setTimeout(()=>reject(Error('607_ACTUAL_RECEIVER_RESPONSE_NOT_OBSERVED')),5000))]);
 await f.page.getByRole('button',{name:'Kontextprojektion entziehen',exact:true}).click();await f.page.locator(panel+'[data-state="PRIVACY_REVOKED"]').waitFor();await f.page.getByLabel('Finaler Auftragstext',{exact:true}).focus();const before=await f.page.locator(panel).innerHTML(),returned=f.page.waitForResponse(r=>r.url().endsWith('/context-projection/request'));release();await returned;await f.page.getByRole('button',{name:'Neue lokale Vertragsession',exact:true}).waitFor();await f.page.waitForFunction(()=>document.querySelector('.workspace-context-projection')?.getAttribute('data-state')==='PRIVACY_REVOKED'&&[...document.querySelectorAll('.workspace-context-projection button')].some(b=>b.textContent==='Neue lokale Vertragsession'&&!b.disabled));assert.equal(await f.page.locator(panel).innerHTML(),before);assert.equal(await f.page.getByLabel('Finaler Auftragstext',{exact:true}).evaluate(e=>e===document.activeElement),true);assert.equal(await f.page.locator(panel).getAttribute('data-snapshot-digest'),'');assert.equal(calls.length,1);await f.page.setViewportSize({width:390,height:844});await capture(f,'390607-native-revoke-late-request-discarded');await f.page.unroute('**/workspace/context-projection/request');await clickPhase(f,'Neue lokale Vertragsession','READY','session');const fresh=await prepare(f);assert.equal(fresh.model,'NOT_RUN');assert.equal(fresh.realModelAcceptance,false);assert.ok(JSON.parse(fresh.snapshotBytes).tasks.some(t=>t.privacyRedacted));assert.deepEqual(f.errors,[]);
 }finally{release?.();await f.close();}});
test('607 actual Browser denies altered native snapshot no-send/omission even with rehashed caller values; actual document DOMACK proof comes only from existing target owner',async()=>{const f=await fixture();try{
 let requests=0;f.page.on('request',r=>{if(r.url().endsWith('/context-projection/request'))requests++;});await f.page.route('**/workspace/context-projection/prepare',async route=>{const response=await forward549(f,route);assert.equal(response.status,200);const v=JSON.parse(response.body),snapshot=JSON.parse(v.snapshotBytes);snapshot.constraints.noSend=false;snapshot.omittedSequences=[991];v.snapshotBytes=JSON.stringify(snapshot);v.snapshotDigest=hash(v.snapshotBytes);await route.fulfill({status:200,body:JSON.stringify(v),contentType:'application/json'});});await f.page.getByRole('button',{name:'Main-Vertragssnapshot fixieren',exact:true}).click();await f.page.locator(panel+'[data-state="OUTCOME_UNCONFIRMED"]').waitFor();assert.equal(requests,0);await f.page.setViewportSize({width:390,height:844});await capture(f,'390607-false-nosend-omission-byte-bound-denied');await f.page.unroute('**/workspace/context-projection/prepare');
 await f.page.getByRole('button',{name:'Kontextprojektion entziehen',exact:true}).click();await f.page.locator(panel+'[data-state="PRIVACY_REVOKED"]').waitFor();await clickPhase(f,'Neue lokale Vertragsession','READY','session');const target=await showDocumentInSecondSurface(f);
 await f.page.getByRole('button',{name:'Abschluss und Delta unabhängig lesen',exact:true}).click();await f.page.locator(panel+'[data-state="INDEPENDENT_READBACK"]').waitFor();const [proofResponse]=await Promise.all([f.page.waitForResponse(r=>r.url().endsWith('/context-projection/proof')),f.page.getByRole('button',{name:'Zielbeleg unabhängig auflösen',exact:true}).click()]);assert.equal(proofResponse.status(),200);const proof=await proofResponse.json();assert.equal(proof.kind,'PAN597_DOCUMENT_RENDERED');assert.equal(proof.independentOwnerRegisterVerified,true);assert.equal(proof.evidence.nativeReadVerified,true);assert.equal(proof.evidence.clientReportedDomCommit,true);assert.equal(proof.evidence.physicalPixelSightCertified,false);await f.page.locator(panel+'[data-state="TARGET_PROOF_RESOLVED"]').waitFor();await capture(f,'390607-existing597-real-document-target-owner-proof');await capture(f,'desktop607-existing597-actual-document-target',target);assert.equal(f.readPersisted().revision,0);assert.deepEqual(f.errors,[]);
 }finally{await f.close();}});

async function showDocumentInSecondSurface(f){const popup=f.context.waitForEvent('page');await f.page.getByRole('button',{name:'Zweite Browserfläche öffnen',exact:true}).click();const target=await popup;target.setDefaultTimeout(10000);await target.locator('.workspace-surfaces[data-state="SURFACE_READY"]').waitFor();const id=await target.locator('.workspace-surfaces').getAttribute('data-surface-id');await f.page.getByRole('button',{name:'Native Zielflächen lesen',exact:true}).click();await f.page.getByLabel('Zielfläche für Dokument',{exact:true}).selectOption(id);await f.page.getByLabel('Finaler Auftragstext',{exact:true}).fill('Zeige das ausgewählte Dokument rechts');await f.page.getByRole('button',{name:'Finalen Auftrag prüfen',exact:true}).click();await target.locator('.workspace-surfaces[data-delivery="RENDERED"]').waitFor();const data=JSON.parse(await target.locator('.surface-content').textContent());assert.deepEqual(data,f.reader.read({tenantId:'tenant-a',objectId:data.invoiceId,expectedRevision:data.revision}));return target;}
async function showCurrentViewDetailsUI(page){const d=page.locator('[id="workspace.module-editor-details"]');await d.waitFor({state:'attached'});if(await d.getAttribute('open')===null)await d.locator(':scope > summary').click();}
test('700 recorder drops a pending placeholder render on a local invalidation; a fresh render works',async()=>{
 const {createRecorderFence}=await import('../../dist/browser-workspace/workspace-context-projection.js');
 const bus=new BroadcastChannel('pan700-isolated-render-test'),peer=new BroadcastChannel(bus.name);
 try{for(const mode of ['HISTORIE','LIVE']){
  let view='neutral';const fence=createRecorderFence(bus,()=>{view='neutral';});
  fence.render(fence.begin(),()=>{view=mode+' previous';});assert.equal(view,mode+' previous');
  const pending=fence.begin(),observed=new Promise(resolve=>bus.addEventListener('message',resolve,{once:true}));
  peer.postMessage(null);await observed;fence.render(pending,()=>{view=mode+' A';});assert.equal(view,'neutral');
  fence.render(fence.begin(),()=>{view=mode+' B';});assert.equal(view,mode+' B');fence.detach();
 }}finally{bus.close();peer.close();}
});
test('700 retired selection stays in HISTORIE without stale LIVE rows; LIVE rereads the owner',async()=>{
 const f=await fixture();try{
  await clickPhase(f,'Standortconstraint korrigieren','RESOURCE_INVALIDATED','correction');
  const rec=f.page.getByRole('region',{name:'Taskverlauf'}),load=rec.getByRole('button',{name:'LIVE laden'}),row=rec.getByRole('listitem');
  await load.click();await row.filter({hasText:/ · COMPLETED$/}).waitFor();
  // Another tab retires the source while the first still has its genuine sequence selected.
  const other=await f.context.newPage();await other.goto(f.page.url());await other.locator('.workspace-surfaces[data-state="SURFACE_READY"]').waitFor();
  await other.getByRole('button',{name:'Eingangsrechnungsprüfung — nur lesen',exact:true}).click();
  await other.getByRole('button',{name:'Kontextprojektion entziehen',exact:true}).click();await other.locator(panel+'[data-state="PRIVACY_REVOKED"]').waitFor();
  await other.getByRole('button',{name:'Neue lokale Vertragsession',exact:true}).click();await other.locator(panel+'[data-state="READY"]').waitFor();await other.close();
  const business=f.business(),persisted=f.readPersisted(),posts=[];f.page.on('request',r=>{if(r.method()==='POST'&&!['/surfaces/events','/surfaces/browser-pair-v1'].some(s=>new URL(r.url()).pathname.endsWith(s)))posts.push(new URL(r.url()).pathname);});
  const response=op=>f.page.waitForResponse(r=>r.url().endsWith('/context-projection/'+op));
  const [history]=await Promise.all([response('read'),rec.getByRole('button',{name:'Historie lesen'}).click()]);const unavailable=JSON.parse((await history.json()).snapshotBytes);assert.equal(unavailable.gap.reason,'SOURCE_RETIRED');
  await rec.getByText(/LIVE erneut laden/).waitFor();assert.match(await rec.innerText(),/HISTORIE · Sequenz 1/);assert.match(await rec.innerText(),/nicht rekonstruierbar/i);assert.equal(await row.count(),0);
  assert.equal(await rec.getByLabel('Aufgezeichnete Ownersequenz',{exact:true}).evaluate(select=>select.options.length),0);
  assert.deepEqual(await rec.locator('option').allTextContents(),['Halbes Tempo','Normal','Doppeltes Tempo'],'only static pace choices may remain');
  await rec.screenshot({path:join(process.env.PAN607_BROWSER_EVIDENCE,'700-retired.png')});
  const [fresh]=await Promise.all([response('snapshot'),load.click()]);const snapshot=JSON.parse((await fresh.json()).snapshotBytes);assert.equal(snapshot.privacyEpoch,unavailable.privacyEpoch);assert.ok(snapshot.tasks.some(t=>t.privacyRedacted));
  await rec.getByText('LIVE',{exact:true}).waitFor();assert.deepEqual(await row.allTextContents(),snapshot.tasks.map(t=>`${t.taskId} · ${t.state}`));assert.doesNotMatch(await rec.innerText(),/ · COMPLETED/);
  assert.deepEqual(posts,['read','snapshot'].map(x=>'/t/tenant-a/workspace/context-projection/'+x));assert.equal(f.business(),business);assert.deepEqual(f.readPersisted(),persisted);assert.deepEqual(f.errors,[]);
 }finally{await f.close();}
});
for(const route of ['document','monitor'])test(`700 recorder shows route-neutral target acknowledgements for the real ${route} display without repeating it`,async()=>{
 const f=await fixture();try{
  let monitorId=null;
  if(route==='document')await showDocumentInSecondSurface(f);
  else {
   const area=f.page.locator('.workspace-surfaces');const [target]=await Promise.all([f.context.waitForEvent('page'),area.getByRole('button',{name:'Zweite Browserfläche öffnen'}).click()]);await target.locator('.workspace-surfaces[data-state="SURFACE_READY"]').waitFor();
   await area.getByRole('button',{name:'Flächen und Quellen aktualisieren'}).click();await area.locator('[id="surface.target"] option').first().waitFor({state:'attached'});
   await area.getByLabel('Auftrag für den Einrichtungsmonitor',{exact:true}).fill('Einrichtungsstatus anzeigen');await area.getByRole('button',{name:'Monitorauftrag vorbereiten'}).click();
   const [accepted]=await Promise.all([f.page.waitForResponse(r=>r.url().endsWith('/surfaces/accept')),area.getByRole('button',{name:'Auf Zielfläche anzeigen'}).click()]);const command=(await accepted.json()).originalCommand;assert.equal(command.routeId,'pan.setup.monitor.v2');monitorId=command.commandId;await target.locator('.workspace-surfaces[data-delivery="RENDERED"][data-command-id="'+monitorId+'"]').waitFor();
  }
  const rec=f.page.getByRole('region',{name:'Taskverlauf'}),seq=rec.getByLabel('Aufgezeichnete Ownersequenz');
  const read=async(op,label)=>{const [r]=await Promise.all([f.page.waitForResponse(r=>r.url().endsWith('/context-projection/'+op)),rec.getByRole('button',{name:label}).click()]);assert.equal(r.status(),200);return JSON.parse((await r.json()).snapshotBytes);};
  const before=f.business(),personal=f.readPersisted(),posts=[];f.page.on('request',r=>{if(r.method()==='POST'&&!['/surfaces/events','/surfaces/browser-pair-v1'].some(s=>new URL(r.url()).pathname.endsWith(s)))posts.push(new URL(r.url()).pathname);});
  const head=await read('snapshot','LIVE laden');await rec.getByText('LIVE',{exact:true}).waitFor();const ack=head.events.find(e=>e.kind==='TARGET_ACCEPTED'&&e.taskId.startsWith('display:')),render=head.events.find(e=>e.kind==='TARGET_RENDERED'&&e.taskId===ack.taskId);assert.ok(render.seq>ack.seq);if(monitorId)assert.equal(ack.taskId,monitorId);
  const intent=head.events.find(e=>e.taskId===ack.taskId&&e.kind==='INTENT_ACCEPTED');assert.ok(intent.seq<ack.seq);await seq.selectOption(String(intent.seq));await read('read','Historie lesen');await rec.getByText('HISTORIE · Sequenz '+intent.seq,{exact:true}).waitFor();assert.doesNotMatch(await rec.getByRole('listitem').filter({hasText:ack.taskId}).innerText(),/Anzeige:|Dokumentansicht:/,'task acceptance alone is not target acceptance');
  await seq.selectOption(String(ack.seq));const past=await read('read','Historie lesen');await rec.getByText('HISTORIE · Sequenz '+ack.seq,{exact:true}).waitFor();assert.equal(past.steps.at(-1).eventDigest,ack.eventDigest);assert.equal(past.steps.at(-1).kind,'TARGET_ACCEPTED');
  const row=rec.getByRole('listitem').filter({hasText:ack.taskId});const earlier=await row.innerText();assert.doesNotMatch(earlier,/Darstellung bestätigt/);await rec.screenshot({path:join(process.env.PAN607_BROWSER_EVIDENCE,'700-'+route+'-history.png')});
  const fresh=await read('snapshot','LIVE laden');await rec.getByText('LIVE',{exact:true}).waitFor();const proof=fresh.tasks.find(t=>t.taskId===ack.taskId).proof;assert.equal(proof.issuerKind,'PAN597_DOCUMENT_RENDERED');assert.equal(proof.clientReportedDomCommit,true);const later=await row.innerText();assert.deepEqual([earlier,later].map(s=>s.split(' · ').at(-1)),['Anzeige: Ziel hat angenommen','Anzeige: Darstellung bestätigt (DOM-Rückmeldung)']);await rec.screenshot({path:join(process.env.PAN607_BROWSER_EVIDENCE,'700-'+route+'-live.png')});
  assert.deepEqual(posts,['snapshot','read','read','snapshot'].map(x=>'/t/tenant-a/workspace/context-projection/'+x));assert.equal(f.business(),before);assert.deepEqual(f.readPersisted(),personal);assert.deepEqual(f.errors,[]);
 }finally{await f.close();}
});
test('701 inspect the selected document step proof, not a later rendering receipt',async()=>{
 const f=await fixture();try{await showDocumentInSecondSurface(f);const rec=f.page.getByRole('region',{name:'Taskverlauf'}),seq=rec.getByLabel('Aufgezeichnete Ownersequenz');
  const read=async(op,label)=>{const [r]=await Promise.all([f.page.waitForResponse(r=>r.url().endsWith('/context-projection/'+op)),rec.getByRole('button',{name:label,exact:true}).click()]);assert.equal(r.status(),200);const v=await r.json();return v.snapshotBytes?JSON.parse(v.snapshotBytes):v;};
  const live=await read('snapshot','LIVE laden');await rec.getByText('LIVE',{exact:true}).waitFor();const ack=live.events.find(e=>e.kind==='TARGET_RENDERED'&&e.taskId.startsWith('display:')),start=live.events.find(e=>e.kind==='INTENT_ACCEPTED'&&e.taskId===ack.taskId);const before=f.business(),profile=f.readPersisted(),posts=[];f.page.on('request',r=>{if(r.method()==='POST'&&!['/surfaces/events','/surfaces/browser-pair-v1'].some(s=>new URL(r.url()).pathname.endsWith(s)))posts.push(new URL(r.url()).pathname);});
  for(const [e,present] of [[ack,true],[start,false]]){await seq.selectOption(String(e.seq));await read('read','Historie lesen');await rec.getByText('HISTORIE · Sequenz '+e.seq,{exact:true}).waitFor();const label='Beleg für diesen Schritt lesen';assert.equal(await rec.getByRole('button',{name:label}).count(),1,'selected step must be inspectable from the workspace');const d=await read('read',label);assert.deepEqual(Object.keys(d).sort(),['eventDigest','proof','schemaVersion']);assert.equal(d.eventDigest,e.eventDigest);assert.equal(d.proof.present,present);await rec.getByText(present?'Darstellungsquittung des Zielbrowsers':'Kein Zielbeleg an diesem Schritt aufgezeichnet.',{exact:true}).waitFor();if(present)await rec.getByText(d.proof.proofRef,{exact:true}).waitFor();else assert.equal(await rec.getByText('Darstellungsquittung des Zielbrowsers',{exact:true}).count(),0);
   const control=rec.getByRole('button',{name:'Aktuellen Pausenstand lesen',exact:true});assert.equal(await control.count(),1,'historical inspection must allow an independent check of current dispatch control');
   const state=await read('read','Aktuellen Pausenstand lesen');assert.equal(state.eventDigest,e.eventDigest);assert.deepEqual(state.control,{schemaVersion:'pansphaira.workspace-invocation/control/v1',state:'RUNNING',controlRevision:0,ownerBound:false});
   const report=control.locator('xpath=following-sibling::p[1]');await report.filter({hasText:/Beim Lesen:|nicht verfügbar/}).waitFor();assert.equal(await report.innerText(),'Beim Lesen: Aktueller Pausenstand nicht verfügbar.');
  }
  assert.deepEqual(posts,Array(6).fill('/t/tenant-a/workspace/context-projection/read'));assert.equal(f.business(),before);assert.deepEqual(f.readPersisted(),profile);assert.deepEqual(f.errors,[]);
 }finally{await f.close();}
});
test('701 missing original receipt is not replaced by an earlier acceptance or the current task',async()=>{
 const f=await fixture();try{await showDocumentInSecondSurface(f);const rec=f.page.getByRole('region',{name:'Taskverlauf'}),seq=rec.getByLabel('Aufgezeichnete Ownersequenz');
  const read=async(op,label)=>{const [r]=await Promise.all([f.page.waitForResponse(r=>r.url().endsWith('/context-projection/'+op)),rec.getByRole('button',{name:label,exact:true}).click()]);return r;};
  const head=JSON.parse((await (await read('snapshot','LIVE laden')).json()).snapshotBytes);await rec.getByText('LIVE',{exact:true}).waitFor();const ack=head.events.find(e=>e.kind==='TARGET_RENDERED'&&e.taskId.startsWith('display:'));assert.ok(ack.payload.proofRef);await seq.selectOption(String(ack.seq));await read('read','Historie lesen');await rec.getByText('HISTORIE · Sequenz '+ack.seq,{exact:true}).waitFor();
  const {DatabaseSync}=await import('node:sqlite');const db=new DatabaseSync(join(f.root,'native-ui-displays-v2/resource-budget.sqlite'));try{assert.equal(db.prepare('DELETE FROM workspace_ui_context_proofs_v1 WHERE proof_id=?').run(ack.payload.proofRef).changes,1);assert.ok(db.prepare("SELECT 1 FROM workspace_ui_context_proofs_v1 WHERE task_id=? AND kind='PAN597_DOCUMENT_ACCEPTED'").get(ack.taskId));}finally{db.close();}
  const business=f.business(),profile=f.readPersisted(),posts=[];f.page.on('request',r=>{if(r.method()==='POST'&&!['/surfaces/events','/surfaces/browser-pair-v1'].some(s=>new URL(r.url()).pathname.endsWith(s)))posts.push(new URL(r.url()).pathname);});
  const r=await read('read','Beleg für diesen Schritt lesen');assert.equal(r.status(),200,'a verified step with an unavailable reference must be distinct from an unauthorized step');const d=await r.json();assert.equal(d.eventDigest,ack.eventDigest);assert.deepEqual(d.proof,{present:false,reason:'REFERENCED_PROOF_UNAVAILABLE'});await rec.getByText('Dieser Schritt verweist auf einen Zielbeleg. Das Original ist beim Lesen nicht verfügbar.',{exact:true}).waitFor();assert.equal(await rec.locator('code').count(),0);assert.deepEqual(posts,['/t/tenant-a/workspace/context-projection/read']);assert.equal(f.business(),business);assert.deepEqual(f.readPersisted(),profile);assert.deepEqual(f.errors,[]);
 }finally{await f.close();}
});
test('701 historical inspection shows RUNNING only after explicit native owner resume',async()=>{
 const f=await nativeViewBrowserFixture546({surfaces:true,subjectId:'synthetic:erv-reviewer'});try{
  const {createNativeWorkspaceUiTaskProjectionV2,nativeWorkspaceUiTaskOwnerConnectionV2}=await import('../../src/pan548/native-ui-task-projection-v2.mjs');
  // Set up the persisted native control with the real logged-in browser principal, never via the reader.
  // The normal workspace reopens this same ledger; never run two writers concurrently.
  const headers={cookie:f.session().cookieHeader,origin:f.tls.origin};let resumed;
  f.restartWorkspaceReadonlySource(()=>{const tasks=createNativeWorkspaceUiTaskProjectionV2({sessions:f.sessions,root:join(f.root,'native-ui-displays-v2')});try{
   const journal=nativeWorkspaceUiTaskOwnerConnectionV2(tasks,f.sessions.binding).contextJournal;
   assert.equal(journal.pause(headers,0).state,'PAUSE_REQUESTED');assert.equal(journal.pause(headers,1).state,'PAUSED');resumed=journal.resume(headers,2);
   assert.deepEqual(resumed,{schemaVersion:'pansphaira.workspace-invocation/control/v1',state:'RUNNING',controlRevision:3,ownerBound:true});
  }finally{tasks.close();}});
  await f.page.goto(f.tls.origin+'/t/tenant-a/workspace');await f.page.locator('.workspace-surfaces[data-state="SURFACE_READY"]').waitFor();await f.page.getByRole('button',{name:'Eingangsrechnungsprüfung — nur lesen',exact:true}).click();await showCurrentViewDetailsUI(f.page);await f.page.locator(editor+'[data-state="CURRENT_NATIVE_VIEW"]').waitFor();
  await clickPhase(f,'Standortconstraint korrigieren','RESOURCE_INVALIDATED','correction');const rec=f.page.getByRole('region',{name:'Taskverlauf'}),posts=[],business=f.business(),profile=f.readPersisted();
  f.page.on('request',r=>{if(r.method()==='POST'&&!['/surfaces/events','/surfaces/browser-pair-v1'].some(s=>new URL(r.url()).pathname.endsWith(s)))posts.push([new URL(r.url()).pathname,r.postDataJSON().schemaVersion]);});
  await rec.getByRole('button',{name:'LIVE laden'}).click();await rec.getByText('LIVE',{exact:true}).waitFor();const seq=await rec.getByLabel('Aufgezeichnete Ownersequenz').inputValue();await rec.getByRole('button',{name:'Historie lesen'}).click();await rec.getByText('HISTORIE · Sequenz '+seq,{exact:true}).waitFor();await rec.getByText('Aufgezeichnete Schritte',{exact:true}).click();
  const [response]=await Promise.all([f.page.waitForResponse(r=>r.url().endsWith('/context-projection/read')),rec.getByRole('button',{name:'Aktuellen Pausenstand lesen'}).click()]);assert.equal(response.status(),200);assert.deepEqual((await response.json()).control,resumed);
  await rec.getByText('Beim Lesen: Neue Aktionen sind nicht angehalten. Die Historie pausiert den Livebetrieb nicht.',{exact:true}).waitFor();assert.deepEqual(posts,['snapshot','history','current-control'].map((op,i)=>['/t/tenant-a/workspace/context-projection/'+(i?'read':'snapshot'),'pansphaira.workspace-context-projection/'+op+'-request/v1']));assert.equal(f.business(),business);assert.deepEqual(f.readPersisted(),profile);assert.deepEqual(f.errors,[]);
 }finally{await f.close();}
});
test('695 local playback pace spaces actual historical reads without dispatch or a profile write',async t=>{
 const f=await fixture();try{
  await clickPhase(f,'Standortconstraint korrigieren','RESOURCE_INVALIDATED','correction');
  const rec=f.page.getByRole('region',{name:'Taskverlauf'}),seq=rec.getByLabel('Aufgezeichnete Ownersequenz');
  await rec.getByRole('button',{name:'LIVE laden'}).click();await rec.getByText('LIVE',{exact:true}).waitFor();
  const ids=await seq.locator('option').evaluateAll(os=>os.map(o=>o.value));assert.ok(ids.length>=2);
  const pace=rec.getByRole('combobox',{name:'Abspieltempo (nur Historie)',exact:true});
  assert.equal(await pace.count(),1,'separate local playback pace required');assert.equal(await pace.inputValue(),'1');
  const before=f.business(),profile=f.readPersisted(),calls=[];
  f.page.on('request',r=>{
   const path=new URL(r.url()).pathname;
   if(r.method()==='POST'&&!['/surfaces/events','/surfaces/browser-pair-v1'].some(s=>path.endsWith(s)))calls.push({path,seq:r.postDataJSON().ownerSeq,at:performance.now()});
  });
  const intervals=[];
  for(const [key,rate,delay] of [['Home','0.5',1500],['ArrowDown','1',750],['End','2',375]]){
   await seq.selectOption(ids.at(-2));await pace.focus();await pace.press(key);assert.equal(await pace.inputValue(),rate);
   assert.deepEqual(calls,[],'selecting a pace must not dispatch');
   await rec.getByRole('button',{name:'Historie abspielen'}).press('Enter');
   await rec.getByText('Ende der Wiedergabe',{exact:true}).waitFor();
   assert.deepEqual(calls.map(c=>[c.path,c.seq]),ids.slice(-2).map(s=>['/t/tenant-a/workspace/context-projection/read',Number(s)]));
   const elapsed=calls[1].at-calls[0].at;
   assert.ok(elapsed>=delay-50,`premature history read at ${rate}× after ${elapsed} ms`);
   intervals.push(elapsed);t.diagnostic(JSON.stringify({rate,intervalMs:elapsed,sequences:calls.map(c=>c.seq)}));
   calls.length=0;
  }
  assert.ok(intervals[0]>intervals[1]&&intervals[1]>intervals[2],'faster playback must shorten the interval between reads');
  assert.equal(f.business(),before);assert.deepEqual(f.readPersisted(),profile);assert.deepEqual(f.errors,[]);
 }finally{await f.close();}
});
test('700 AC02 plays recorded sequences without dispatch; a stopped late read cannot overwrite the end',async()=>{
 const f=await fixture();let release;const gate=new Promise(r=>release=r);try{
  await clickPhase(f,'Standortconstraint korrigieren','RESOURCE_INVALIDATED','correction');const rec=f.page.getByRole('region',{name:'Taskverlauf'}),seq=rec.getByLabel('Aufgezeichnete Ownersequenz');
  await rec.getByRole('button',{name:'LIVE laden'}).click();await rec.getByText('LIVE',{exact:true}).waitFor();const ids=await seq.locator('option').evaluateAll(os=>os.map(o=>Number(o.value)));assert.ok(ids.length>=2);
  const play=rec.getByRole('button',{name:'Historie abspielen'}),stop=rec.getByRole('button',{name:'Wiedergabe stoppen'});assert.equal(await play.count(),1,'workspace offers playback, not just individual seeks');
  const business=f.business(),personal=f.readPersisted(),calls=[],posts=[];let received,delivered;const waiting=new Promise(r=>received=r),finished=new Promise(r=>delivered=r);
  f.page.on('request',r=>{if(r.method()==='POST'&&!['/surfaces/events','/surfaces/browser-pair-v1'].some(s=>new URL(r.url()).pathname.endsWith(s)))posts.push(new URL(r.url()).pathname);});
  await f.page.route('**/context-projection/read',async route=>{const q=route.request().postDataJSON();assert.equal(q.schemaVersion,'pansphaira.workspace-context-projection/history-request/v1');calls.push(q.ownerSeq);const first=calls.length===1,r=await forward549(f,route);assert.equal(r.status,200);assert.equal(r.tlsAuthorized,true);if(first){received();await gate;}await route.fulfill({status:200,body:r.body,contentType:'application/json'});if(first)delivered();});
  const playback=rec.getByRole('status',{name:'Wiedergabestatus',exact:true});await play.click();await waiting;assert.equal(await playback.innerText(),'Wiedergabe läuft');await stop.click();await rec.getByText('Wiedergabe gestoppt',{exact:true}).waitFor();assert.equal(await playback.innerText(),'Wiedergabe gestoppt');assert.equal(await rec.getByRole('listitem').count(),0);
  await play.click();for(const n of ids)await rec.getByText('HISTORIE · Sequenz '+n,{exact:true}).waitFor();await rec.getByText('Ende der Wiedergabe',{exact:true}).waitFor();assert.equal(await playback.innerText(),'Ende der Wiedergabe');const end=await rec.innerText();
  release();await finished;await f.page.waitForLoadState('networkidle');assert.equal(await rec.innerText(),end);assert.equal(await stop.isDisabled(),true);assert.deepEqual(calls,[ids[0],...ids]);assert.deepEqual(posts,calls.map(()=>'/t/tenant-a/workspace/context-projection/read'));assert.equal(f.business(),business);assert.deepEqual(f.readPersisted(),personal);assert.deepEqual(f.errors,[]);
 }finally{release();await f.close();}
});
for(const missing of [1,2])test(`700 AC03 incomplete history gives no invented retention reason (missing sequence ${missing})`,async()=>{
 const f=await fixture();try{
  await f.page.getByLabel('Native Karte für Auftrag',{exact:true}).selectOption('native-review');await f.page.locator('.workspace-invocations').getByText('Native Karte ausgewählt; finalen Text vollständig prüfen.',{exact:true}).waitFor();await showCurrentViewDetailsUI(f.page);
  await f.page.getByLabel('Finaler Auftragstext',{exact:true}).fill('Mach die Karte kleiner');await f.page.getByRole('button',{name:'Finalen Auftrag prüfen',exact:true}).click();await f.page.locator('.workspace-invocations[data-state="PREVIEW_RENDERED"]').waitFor();
  const rec=f.page.getByRole('region',{name:'Taskverlauf'}),seq=rec.getByLabel('Aufgezeichnete Ownersequenz');await rec.getByRole('button',{name:'LIVE laden'}).click();await rec.getByText('LIVE',{exact:true}).waitFor();const end=Number(await seq.locator('option').last().getAttribute('value'));assert.ok(end>2);await seq.selectOption(String(end));
  const {DatabaseSync}=await import('node:sqlite');const db=new DatabaseSync(join(f.root,'native-ui-displays-v2/resource-budget.sqlite'));try{
   // Damage only this fixture's recorded stream, after LIVE selected a genuine sequence.
   assert.equal(db.prepare('DELETE FROM workspace_ui_context_outbox_v1 WHERE seq=?').run(missing).changes,1);
   const business=f.business(),personal=f.readPersisted(),posts=[];f.page.on('request',r=>{if(r.method()==='POST'&&!['/surfaces/events','/surfaces/browser-pair-v1'].some(s=>new URL(r.url()).pathname.endsWith(s)))posts.push(new URL(r.url()).pathname);});
   const [r]=await Promise.all([f.page.waitForResponse(r=>r.url().endsWith('/context-projection/read')),rec.getByRole('button',{name:'Historie lesen'}).click()]);assert.equal(r.status(),200);const h=JSON.parse((await r.json()).snapshotBytes);assert.deepEqual(h.gap,{reason:'EVENT_GAP',requestedSeq:end});assert.equal(h.streamHead,null);assert.deepEqual(h.steps,[]);
   await rec.getByText(/LIVE erneut laden/).waitFor();assert.equal(await rec.locator('[aria-live="polite"]').innerText(),`HISTORIE · Sequenz ${end}: Die Aufzeichnung ist unvollständig. Welche Ereignisse fehlen und warum, ist unbekannt. LIVE erneut laden.`);assert.equal(await rec.getByRole('listitem').count(),0);assert.equal(await seq.locator('option').count(),0);
   assert.deepEqual(posts,['/t/tenant-a/workspace/context-projection/read']);assert.equal(f.business(),business);assert.deepEqual(f.readPersisted(),personal);assert.deepEqual(f.errors,[]);
   if(process.env.PAN607_BROWSER_EVIDENCE)await rec.screenshot({path:join(process.env.PAN607_BROWSER_EVIDENCE,`700-incomplete-${missing}.png`)});
  }finally{db.close();}
 }finally{await f.close();}
});
test('700 AC03 reads only the recorded candidate-set relation or unknown at the selected step',async()=>{
 const f=await fixture();try{
  await f.page.getByLabel('Native Karte für Auftrag',{exact:true}).selectOption('native-review');await f.page.locator('.workspace-invocations').getByText('Native Karte ausgewählt; finalen Text vollständig prüfen.',{exact:true}).waitFor();await showCurrentViewDetailsUI(f.page);
  await f.page.getByLabel('Finaler Auftragstext',{exact:true}).fill('Mach die Karte kleiner');await f.page.getByRole('button',{name:'Finalen Auftrag prüfen',exact:true}).click();await f.page.locator('.workspace-invocations[data-state="PREVIEW_RENDERED"]').waitFor();
  await clickPhase(f,'Standortconstraint korrigieren','RESOURCE_INVALIDATED','correction');
  const rec=f.page.getByRole('region',{name:'Taskverlauf'}),seq=rec.getByLabel('Aufgezeichnete Ownersequenz'),response=op=>f.page.waitForResponse(r=>r.url().endsWith('/context-projection/'+op));
  const [fresh]=await Promise.all([response('snapshot'),rec.getByRole('button',{name:'LIVE laden'}).click()]);const events=JSON.parse((await fresh.json()).snapshotBytes).events;await rec.getByText('LIVE',{exact:true}).waitFor();
  const business=f.business(),personal=f.readPersisted(),posts=[];f.page.on('request',r=>{if(r.method()==='POST'&&!['/surfaces/events','/surfaces/browser-pair-v1'].some(s=>new URL(r.url()).pathname.endsWith(s)))posts.push(new URL(r.url()).pathname);});
  for(const [family,expected] of [['invocation:','Bezug zu einer aufgezeichneten Kandidatengruppe.'],['checkpoint:','Bezug zu einer Kandidatengruppe: unbekannt.']]){
   const event=events.find(e=>e.kind==='INTENT_ACCEPTED'&&e.taskId.startsWith(family));assert.ok(event);await seq.selectOption(String(event.seq));await rec.getByRole('button',{name:'Historie lesen'}).click();await rec.getByText('HISTORIE · Sequenz '+event.seq,{exact:true}).waitFor();await rec.getByText('Aufgezeichnete Schritte',{exact:true}).click();
   const read=rec.getByRole('button',{name:'Bezug dieses Schritts lesen'});assert.equal(await read.count(),1);await read.click();await rec.getByText(expected+' Abhängigkeit oder parallele Ausführung ist nicht belegt.',{exact:true}).waitFor();
  }
  assert.deepEqual(posts,Array(4).fill('/t/tenant-a/workspace/context-projection/read'));assert.equal(f.business(),business);assert.deepEqual(f.readPersisted(),personal);assert.deepEqual(f.errors,[]);
 }finally{await f.close();}
});
test('700 AC04 reads neutral historical steps after the original document surface is gone',async()=>{
 const f=await fixture();try{
  const target=await showDocumentInSecondSurface(f);await target.close();
  const rec=f.page.getByRole('region',{name:'Taskverlauf'}),seq=rec.getByLabel('Aufgezeichnete Ownersequenz');
  const response=op=>f.page.waitForResponse(r=>r.url().endsWith('/context-projection/'+op));
  const [live]=await Promise.all([response('snapshot'),rec.getByRole('button',{name:'LIVE laden'}).click()]);
  const selected=JSON.parse((await live.json()).snapshotBytes).events.find(e=>e.kind==='TARGET_RENDERED'&&e.taskId.startsWith('display:'));assert.ok(selected);
  await rec.getByText('LIVE',{exact:true}).waitFor();const posts=[],before=f.business(),personal=f.readPersisted(),route=f.page.url();
  f.page.on('request',r=>{if(r.method()==='POST'&&!['/surfaces/events','/surfaces/browser-pair-v1'].some(s=>new URL(r.url()).pathname.endsWith(s)))posts.push(new URL(r.url()).pathname);});
  await seq.selectOption(String(selected.seq));const [past]=await Promise.all([response('read'),rec.getByRole('button',{name:'Historie lesen'}).click()]);
  const h=JSON.parse((await past.json()).snapshotBytes);assert.equal(h.steps.at(-1).eventDigest,selected.eventDigest);await rec.getByText('HISTORIE · Sequenz '+selected.seq,{exact:true}).waitFor();
  const summary=rec.getByText('Aufgezeichnete Schritte',{exact:true});assert.equal(await summary.count(),1,'history must offer an ordered list without the old document surface');assert.equal(await rec.locator('ol').isVisible(),true);
  const steps=h.steps.filter(e=>e.taskId===selected.taskId&&e.privacyEpoch===h.privacyEpoch&&e.kind!=='PRIVACY_REDACTED');assert.ok(steps.length>=2);
  assert.ok(h.taskStates.some(t=>t.taskId!==selected.taskId&&t.state==='COMPLETED'),'fixture includes the other completed order');
  assert.ok(steps.every(e=>e.seq<=selected.seq));const last=steps.at(-1);assert.equal(last.seq,selected.seq);
  assert.deepEqual(await rec.getByRole('listitem').allTextContents(),[`${selected.taskId} · ${last.state} · Anzeige: Darstellung bestätigt (DOM-Rückmeldung)`,...steps.map(e=>`#${e.seq} · ${e.kind} · ${e.state}`)],'all visible history rows belong to the selected order at the selected sequence');
  assert.equal(await rec.locator('.surface-content, .erv-document-card').count(),0);assert.equal(f.page.url(),route);assert.equal(f.context.pages().length,1);
  assert.deepEqual(posts,['/t/tenant-a/workspace/context-projection/read']);assert.equal(f.business(),before);assert.deepEqual(f.readPersisted(),personal);assert.deepEqual(f.errors,[]);
  if(process.env.PAN607_BROWSER_EVIDENCE)await rec.screenshot({path:join(process.env.PAN607_BROWSER_EVIDENCE,'700-ac04-neutral-steps.png')});
 }finally{await f.close();}
});
test('700 AC04 renders only neutral steps for an unrecognized projector version',async()=>{
 const f=await fixture();try{
  await clickPhase(f,'Standortconstraint korrigieren','RESOURCE_INVALIDATED','correction');
  const rec=f.page.getByRole('region',{name:'Taskverlauf'});await rec.getByRole('button',{name:'LIVE laden'}).click();await rec.getByText('LIVE',{exact:true}).waitFor();
  const seq=rec.getByLabel('Aufgezeichnete Ownersequenz');await seq.selectOption(await seq.locator('option').last().getAttribute('value'));
  const before=f.business(),personal=f.readPersisted(),posts=[];let calls=0,steps=[];
  f.page.on('request',r=>{if(r.method()==='POST'&&!['/surfaces/events','/surfaces/browser-pair-v1'].some(s=>new URL(r.url()).pathname.endsWith(s)))posts.push(new URL(r.url()).pathname);});
  // Compatibility control: keep the actual authorized owner events and selection; change only the projector version.
  await f.page.route('**/context-projection/read',async route=>{calls++;const res=await forward549(f,route);assert.equal(res.status,200);assert.equal(res.tlsAuthorized,true);const v=JSON.parse(res.body),s=JSON.parse(v.snapshotBytes);s.projectorVersion='INCOMPATIBLE_TEST_PROJECTOR';const bytes=JSON.stringify(s);steps=s.steps.filter(e=>e.taskId===s.steps.at(-1).taskId&&e.privacyEpoch===s.privacyEpoch&&e.kind!=='PRIVACY_REDACTED');await route.fulfill({status:200,json:{...v,projectorVersion:s.projectorVersion,snapshotBytes:bytes,snapshotDigest:hash(bytes)}});});
  await rec.getByRole('button',{name:'Historie lesen'}).click();await rec.getByText('HISTORIE · Sequenz '+await seq.inputValue(),{exact:true}).waitFor();
  assert.ok(steps.length>=2);assert.equal(await rec.locator('ol').isVisible(),true);assert.deepEqual(await rec.getByRole('listitem').allTextContents(),steps.map(e=>`#${e.seq} · ${e.kind} · ${e.state}`));assert.equal(calls,1);assert.deepEqual(posts,['/t/tenant-a/workspace/context-projection/read']);assert.equal(f.business(),before);assert.deepEqual(f.readPersisted(),personal);assert.deepEqual(f.errors,[]);
 }finally{await f.close();}
});
test('700 seek reads the recorded preview card sizes, never a later preview at an earlier sequence',async()=>{
 const f=await fixture();try{
  await f.page.getByLabel('Native Karte für Auftrag',{exact:true}).selectOption('native-review');await f.page.locator('.workspace-invocations').getByText('Native Karte ausgewählt; finalen Text vollständig prüfen.',{exact:true}).waitFor();await showCurrentViewDetailsUI(f.page);
  await f.page.getByLabel('Finaler Auftragstext',{exact:true}).fill('Mach die Karte kleiner');await f.page.getByRole('button',{name:'Finalen Auftrag prüfen',exact:true}).click();await f.page.locator('.workspace-invocations[data-state="PREVIEW_RENDERED"]').waitFor();
  const rec=f.page.getByRole('region',{name:'Taskverlauf'}),seq=rec.getByLabel('Aufgezeichnete Ownersequenz'),business=f.business(),personal=f.readPersisted(),posts=[];
  f.page.on('request',r=>{if(r.method()==='POST'&&!['/surfaces/events','/surfaces/browser-pair-v1'].some(s=>new URL(r.url()).pathname.endsWith(s)))posts.push(new URL(r.url()).pathname);});
  const read=async(op,label)=>{const [r]=await Promise.all([f.page.waitForResponse(r=>r.url().endsWith('/context-projection/'+op)),rec.getByRole('button',{name:label}).click()]);assert.equal(r.status(),200);return JSON.parse((await r.json()).snapshotBytes);};
  const live=await read('snapshot','LIVE laden');await rec.getByText('LIVE',{exact:true}).waitFor();const done=live.events.find(e=>e.kind==='INTENT_COMPLETED'&&e.taskId.startsWith('invocation:')),intent=live.events.find(e=>e.kind==='INTENT_ACCEPTED'&&e.taskId===done.taskId);
  for(const [event,expected] of [[done,'Kartengröße der Vorschau: regular → compact'],[intent,'Kartengröße der Vorschau: nicht aufgezeichnet']]){
   await seq.selectOption(String(event.seq));await read('read','Historie lesen');await rec.getByText('HISTORIE · Sequenz '+event.seq,{exact:true}).waitFor();assert.ok((await rec.innerText()).includes(expected),expected);if(event===intent)assert.doesNotMatch(await rec.innerText(),/→ compact/);
   if(process.env.PAN607_BROWSER_EVIDENCE)await rec.screenshot({path:join(process.env.PAN607_BROWSER_EVIDENCE,`700-preview-size-${event.kind}.png`)});
  }
  assert.deepEqual(posts,['snapshot','read','read','read'].map(x=>'/t/tenant-a/workspace/context-projection/'+x));assert.equal(f.business(),business);assert.deepEqual(f.readPersisted(),personal);assert.deepEqual(f.errors,[]);
 }finally{await f.close();}
});
test('700 existing workspace selects a recorded checkpoint and reads fresh LIVE without dispatch',async()=>{
 const f=await fixture();try{
  // Existing local-only constraint records two owner states; not part of recorder navigation.
  await clickPhase(f,'Standortconstraint korrigieren','RESOURCE_INVALIDATED','correction');
  const before=f.business(), paths=[]; f.page.on('request',r=>{if(r.method()==='POST')paths.push(new URL(r.url()).pathname);});
  const recorder=f.page.getByRole('region',{name:'Taskverlauf'});
  assert.equal(await recorder.count(),1,'workspace exposes the recorder');
  await recorder.getByRole('button',{name:'LIVE laden'}).click();
  const seq=recorder.getByLabel('Aufgezeichnete Ownersequenz'),read=recorder.getByRole('button',{name:'Historie lesen'});
  await recorder.getByText('LIVE',{exact:true}).waitFor();const end=Number(await seq.locator('option').last().getAttribute('value'));assert.ok(end>1);
  for(let i=0;i<100;i++){
   const n=i%2===0?end:1;await seq.selectOption(String(n));
   const [response]=await Promise.all([f.page.waitForResponse(r=>r.url().endsWith('/context-projection/read')),read.click()]);
   assert.equal(response.status(),200);const h=await response.json();assert.equal(h.ownerSeq,n);assert.equal(h.availability,'AVAILABLE');
   await recorder.getByText('HISTORIE · Sequenz '+n,{exact:true}).waitFor();
   assert.equal(await recorder.getByRole('listitem').innerText(),h.taskStates[0].taskId+' · '+(n===1?'ACCEPTED':'COMPLETED'));
   assert.equal(f.business(),before);
  }

  const row=recorder.getByRole('listitem');await row.filter({hasText:/ · ACCEPTED$/}).waitFor();const task=(await row.innerText()).split(' · ')[0];
  await recorder.screenshot({path:join(process.env.PAN607_BROWSER_EVIDENCE,'700-history.png')});
  await recorder.getByRole('button',{name:'LIVE laden'}).click();
  await recorder.getByText('LIVE',{exact:true}).waitFor();await row.filter({hasText:/ · COMPLETED$/}).waitFor();assert.equal(await row.innerText(),task+' · COMPLETED');
  await recorder.screenshot({path:join(process.env.PAN607_BROWSER_EVIDENCE,'700-live.png')});
  // Existing surface polling is independent of the recorder; permit only its two known reads.
  const polls=new Set(['browser-pair-v1','events'].map(s=>'/t/tenant-a/workspace/surfaces/'+s));
  assert.deepEqual(paths.filter(s=>!polls.has(s)),['snapshot',...Array(100).fill('read'),'snapshot'].map(op=>'/t/tenant-a/workspace/context-projection/'+op));assert.equal(f.business(),before);assert.equal(f.readPersisted().revision,0);assert.deepEqual(f.errors,[]);
  // Stop clears visible rows. Restore a read-only view, then leave its current context.
  await f.page.getByRole('button',{name:'Lokalen Checkpoint anhalten',exact:true}).click();assert.equal(await row.count(),0);
  await recorder.getByRole('button',{name:'LIVE laden'}).click();await row.waitFor();
  await f.page.getByRole('button',{name:'Einrichtung und Betriebszustand',exact:true}).click();
  await f.page.locator('[id="shell.context-selection"][data-module="pan.setup"]').waitFor({state:'attached'});
  assert.equal(await row.count(),0,'context change clears rows even without an active checkpoint');assert.equal(await seq.locator('option').count(),0);
  await recorder.getByRole('button',{name:'LIVE laden'}).click();await row.waitFor();
  // Invalidate a genuine in-flight seek before its response reaches the browser.
  let received,release;const observed=new Promise(r=>received=r),gate=new Promise(r=>release=r);
  await f.page.route('**/workspace/context-projection/read',async route=>{const response=await forward549(f,route);received(response.status);await gate;await route.fulfill({status:response.status,body:response.body,contentType:'application/json'});});
  try{await recorder.getByRole('button',{name:'Historie lesen'}).click();assert.equal(await observed,200);
   await f.page.getByRole('button',{name:'Kontextprojektion entziehen',exact:true}).click();await f.page.locator(panel+'[data-state="PRIVACY_REVOKED"]').waitFor();
   const returned=f.page.waitForResponse(r=>r.url().endsWith('/context-projection/read'));release();await (await returned).finished();
   assert.equal(await row.count(),0);assert.equal(await seq.locator('option').count(),0);assert.equal(await recorder.getByRole('button',{name:'LIVE laden'}).isDisabled(),true);
  }finally{release();}
 }finally{await f.close();}
});

// Exercise the published KS consent affordance through the ordinary selected history UI.
test('KS321 paired browser confirms only the selected real preview receipt for the invited receiver',async()=>{
 const f=await fixture(true);try{
  const receiverRoot=join(f.native.parent,'local-receiver');mkdirSync(receiverRoot,{mode:0o700});
  const {createKs321ReceiverOwnerV1}=await import('../../src/pan548/ks321-receiver-owner-v1.mjs');
  const origin='https://127.0.0.1:4443',routeBinding={schemaVersion:'pansphaira.hosted-origin-session/protected-route-binding/v1',componentId:'kaleidosphere-bi-control',entrypointPath:'services/bi-control/src/server.mjs',sourceCommit:'67c611c6b523d8d8ee329a65f8a00a589de81e1e',sourceTree:'a'.repeat(40),entrypointSha256:'8b4e3bed4aec797dd4d556148c48530736fe991fa25cfaae1412c8b97319eda1',runtime:{name:'node',version:process.version.slice(1)},instanceId:'ks293-control-shape',tenantId:'tenant-a',generation:1};
  const owner=createKs321ReceiverOwnerV1({optIn:true,origin,routeBinding,stateRoot:receiverRoot});
  const issue=()=>owner.sessions.issueOwnerSession({subjectId:'synthetic-network-reader',role:'reader',expiresAtMs:Date.now()+60000});
  const invited=issue(),other=issue(),invitation=owner.invite(invited);
  const headers=s=>({origin,cookie:s.cookieHeader,'x-pan527-csrf':s.csrf});
  const waiting=owner.readInvited(headers(invited));assert.equal(waiting.status,202);
  const p=f.page,rec=p.getByRole('region',{name:'Taskverlauf'}),before=f.business();
  await p.getByLabel('Native Karte für Auftrag',{exact:true}).selectOption('native-review');await p.locator('.workspace-invocations').getByText('Native Karte ausgewählt; finalen Text vollständig prüfen.',{exact:true}).waitFor();await showCurrentViewDetailsUI(p);
  await p.getByLabel('Finaler Auftragstext',{exact:true}).fill('Mach die Karte kleiner');await p.getByRole('button',{name:'Finalen Auftrag prüfen',exact:true}).click();await p.locator('.workspace-invocations[data-state="PREVIEW_RENDERED"]').waitFor();
  async function click(label,suffix){const [r]=await Promise.all([p.waitForResponse(r=>r.url().endsWith('/context-projection/'+suffix)),rec.getByRole('button',{name:label,exact:true}).click()]);assert.equal(r.status(),200,suffix);return r;}
  const snap=await click('LIVE laden','snapshot');const live=JSON.parse((await snap.json()).snapshotBytes);
  const done=live.events.find(e=>e.kind==='INTENT_COMPLETED'&&e.taskId.startsWith('invocation:'));assert.ok(done);
  const source=await snap.request().allHeaders();const inbox=await f.workspace.pairedExistingInbox(done.seq);inbox.import(source);const {eventId}=inbox.read(source);
  f.workspace.stageExistingReceipt(done.seq,eventId,invitation);
  await rec.getByLabel('Aufgezeichnete Ownersequenz').selectOption(String(done.seq));await click('Historie lesen','read');
  await rec.getByText('HISTORIE · Sequenz '+done.seq,{exact:true}).waitFor();await rec.getByText('Aufgezeichnete Schritte',{exact:true}).click();
  assert.deepEqual(await (await click('KS-Empfängersitzung für diesen Beleg prüfen','ks-invitation')).json(),{eventId,invitationId:waiting.value.invitationId});
  assert.equal(owner.readInvited(headers(invited)).status,202);
  assert.deepEqual(await (await click('Genau diesen Beleg für diese KS-Sitzung bestätigen','ks-confirm')).json(),{status:'CONFIRMED',eventId});
  await rec.getByText('Ausgewählten Beleg bestätigt.',{exact:true}).waitFor();
  assert.equal(owner.readInvited(headers(invited)).value.eventId,eventId);assert.throws(()=>owner.readInvited(headers(other)),/RECEIVER_SESSION_DENIED/);
  assert.equal(f.business(),before);assert.deepEqual(f.errors,[]);
 }finally{await f.close();}
});
