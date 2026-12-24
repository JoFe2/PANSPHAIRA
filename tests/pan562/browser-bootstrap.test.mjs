import test from 'node:test';import assert from'node:assert/strict';import{readFileSync,writeFileSync}from'node:fs';import{join}from'node:path';
import{processBrowserFixture562,capture562}from'./browser-process-fixture.mjs';
const entry='/t/tenant-a/bootstrap';
test('565 regular owner CLI registers one pinned route; browser selection does not contact the target',async()=>{
 const {createServer}=await import('node:net'),{createHash}=await import('node:crypto'),{connectionOptions565}=await import('../pan565/native-fixture.mjs');
 let contacts=0,digest,id,f;const sink=createServer(socket=>{contacts++;socket.destroy();});await new Promise(ok=>sink.listen(0,'127.0.0.1',ok));
 try{
  f=await processBrowserFixture562({modelRouteDigest:()=>digest,prepareInstance({root,identity}){
   const {summary}=connectionOptions565({origin:'unused'},null,{grant:false});Object.assign(summary,{authMethod:'NONE_LOCAL',secretReference:null,connectionId:'connection:local-preview',provider:'provider:local-preview',model:'model:local-preview',evidenceClass:'OWNER_BOUND_NOT_QUALIFIED'});id=summary.connectionId;
   const {tenantId,instanceId,generation}=identity,bytes=JSON.stringify({schemaVersion:'pansphaira.workspace-model/local-route-assignment/v1',tenantId,instanceId,generation,subjectId:'owner:local-demo',purpose:'purpose:ui-view-proposal',expiresAtMs:Date.now()+120000,port:sink.address().port,summary,pricing:null,productGrant:null});
   writeFileSync(join(root,'workspace-model-route-owner-v1.json'),bytes,{mode:0o600,flag:'wx'});digest=createHash('sha256').update(bytes).digest('hex');
  }});
  const p=f.page,path='/t/tenant-a/workspace/model-connection',read=()=>p.waitForResponse(r=>new URL(r.url()).pathname===path&&r.request().method()==='GET');
  await login(p,f,f.grants[0].grant);await p.getByRole('link',{name:'Fortsetzen — gespeicherten Entwurf öffnen'}).click();
  const open=()=>p.getByRole('button',{name:'Sichere Modellverbindung öffnen',exact:true}).click();await Promise.all([read(),open()]);await p.locator('#pan565-connection-choice').selectOption(id);
  await Promise.all([read(),p.getByRole('button',{name:'Genau diese Referenz setzen',exact:true}).click()]);await p.reload();const [r]=await Promise.all([read(),open()]);const result=await r.json();
  assert.equal(result.reason,'REFERENCE_ONLY');assert.equal(result.inferenceOffer,null);assert.equal(result.connections[0].model,'model:local-preview');assert.ok(Object.values(result.connections[0].availability).every(x=>x===false));
  for(const phase of Object.keys(result.checks))assert.equal(await p.locator('#pan565-probe-'+phase).isDisabled(),true);
  assert.equal(result.selectedConnectionId,id);assert.equal(result.consent,'NOT_GRANTED');assert.equal(result.readyForInference,false);assert.ok(Object.values(result.checks).every(c=>c.state==='NOT_RUN'));assert.equal(contacts,0);
 }finally{await f?.close();await new Promise(ok=>sink.close(ok));}
});
test('565 AC01 regular starter assigns only the existing private file reference; reload, rotation and explicit reassignment',async()=>{
 const {connectionOptions565,syntheticCredential565}=await import('../pan565/native-fixture.mjs');
 const {DatabaseSync}=await import('node:sqlite');
 const subjectId='owner:local-demo',handle='credential-handle:synthetic-model-v1';let file,id;
 function prepareInstance({root,identity}){
  file=join(root,'workspace-model-synthetic-reference-v1');writeFileSync(file,syntheticCredential565,{mode:0o600,flag:'wx'});
  const {summary}=connectionOptions565({origin:'unused'},file,{grant:false});id=summary.connectionId;
  writeFileSync(join(root,'workspace-model-reference-owner-v1.json'),JSON.stringify({schemaVersion:'pansphaira.workspace-model/synthetic-file-reference/v1',tenantId:identity.tenantId,subjectId,instanceId:identity.instanceId,generation:identity.generation,summary}),{mode:0o600,flag:'wx'});
 }
 const path='/t/tenant-a/workspace/model-connection';
 // The same files alone must not enable anything in the ordinary starter.
 const off=await processBrowserFixture562({prepareInstance});try{
  const p=off.page;await login(p,off,off.grants[0].grant);await p.getByRole('link',{name:'Fortsetzen — gespeicherten Entwurf öffnen'}).click();const [response]=await Promise.all([p.waitForResponse(r=>new URL(r.url()).pathname===path&&r.request().method()==='GET'),p.getByRole('button',{name:'Sichere Modellverbindung öffnen',exact:true}).click()]);assert.equal(response.status(),200);assert.deepEqual((await response.json()).connections,[]);
 }finally{await off.close();}
 const f=await processBrowserFixture562({syntheticModelReference:true,prepareInstance});try{
  const p=f.page,read=()=>p.waitForResponse(r=>new URL(r.url()).pathname===path&&r.request().method()==='GET');
  const open=()=>p.getByRole('button',{name:'Sichere Modellverbindung öffnen',exact:true}).click();
  await login(p,f,f.grants[0].grant);await p.getByRole('link',{name:'Fortsetzen — gespeicherten Entwurf öffnen'}).click();const [first]=await Promise.all([read(),open()]);const initial=await first.json();assert.deepEqual(initial.connections.map(c=>c.secretReference),[handle]);assert.equal(initial.revision,0);assert.equal(initial.binding.subjectId,subjectId);assert.equal(initial.binding.tenantId,f.identity.tenantId);
  await p.locator('#pan565-connection-choice').selectOption(id);assert.ok(await p.locator('#pan565-choice-capabilities').getByText(handle,{exact:true}).isVisible());
  const [write,independent]=await Promise.all([p.waitForResponse(r=>new URL(r.url()).pathname===path+'/select'),read(),p.getByRole('button',{name:'Diese Secretreferenz zuordnen'}).click()]);assert.equal(write.status(),200);assert.deepEqual(write.request().postDataJSON(),{schemaVersion:'pansphaira.workspace-model-connection/select/v1',expectedRevision:0,connectionId:id});assert.equal((await independent.json()).revision,1);
  const reload=async(revision=1)=>{await p.reload();const [resp]=await Promise.all([read(),open()]);assert.equal(resp.status(),200);const r=await resp.json();assert.equal(r.revision,revision);assert.equal(r.consent,'NOT_GRANTED');assert.equal(r.inferenceOffer,null);assert.equal(r.readyForInference,false);assert.ok(Object.values(r.checks).every(c=>c.state==='NOT_RUN'));return r;};
  const saved=await reload();assert.equal(saved.selectedConnectionId,id);assert.equal(saved.connections[0].secretReference,handle);await p.locator('#pan565-confirmed-reference').filter({hasText:id}).waitFor();
  const db=new DatabaseSync(join(f.root,'existing-product','browser-profiles.sqlite'),{readOnly:true});try{const rows=db.prepare('SELECT tenant,subject,revision,state FROM workspace_model_connections').all();assert.equal(rows.length,1);assert.equal(rows[0].tenant,f.identity.tenantId);assert.equal(rows[0].subject,subjectId);assert.equal(rows[0].revision,1);assert.equal(JSON.parse(rows[0].state).connectionId,id);for(const data of [rows[0].state,JSON.stringify(saved),await p.locator('body').innerText(),...f.stdout,...f.stderr])for(const forbidden of [file,syntheticCredential565])assert.ok(!data.includes(forbidden));}finally{db.close();}
  writeFileSync(file,'SYNTHETIC_ROTATED_NOT_A_REAL_CREDENTIAL');const r=await reload();assert.equal(r.selectedConnectionId,null);assert.equal(r.identityDigest,null);assert.equal(r.connections[0].selectable,true);await p.locator('#pan565-confirmed-reference').filter({hasText:'keine persistierte Referenz bestätigt'}).waitFor();
  await p.locator('#pan565-connection-choice').selectOption(id);const [second]=await Promise.all([read(),p.getByRole('button',{name:'Diese Secretreferenz zuordnen'}).click()]);assert.equal((await second.json()).revision,2);assert.equal((await reload(2)).selectedConnectionId,id);await p.locator('#pan565-confirmed-reference').filter({hasText:id}).waitFor();
  assert.deepEqual(f.requests.filter(r=>r.path.startsWith(path)&&r.method==='POST').map(r=>r.path),[path+'/select',path+'/select']);assert.deepEqual(f.errors,[]);
 }finally{await f.close();}
});
test('565 AC04 revised owner configuration can be explicitly reassigned after protected restart',async()=>{
 const {connectionOptions565,syntheticCredential565}=await import('../pan565/native-fixture.mjs');
 let manifest,record;
 const f=await processBrowserFixture562({syntheticModelReference:true,prepareInstance({root,identity}){
  const file=join(root,'workspace-model-synthetic-reference-v1');writeFileSync(file,syntheticCredential565,{mode:0o600});
  const {summary}=connectionOptions565({origin:'unused'},file,{grant:false});
  manifest=join(root,'workspace-model-reference-owner-v1.json');record={schemaVersion:'pansphaira.workspace-model/synthetic-file-reference/v1',tenantId:identity.tenantId,subjectId:'owner:local-demo',instanceId:identity.instanceId,generation:identity.generation,summary};writeFileSync(manifest,JSON.stringify(record),{mode:0o600});
 }});
 try{
  const p=f.page,path='/t/tenant-a/workspace/model-connection',id=record.summary.connectionId;
  const read=()=>p.waitForResponse(r=>new URL(r.url()).pathname===path&&r.request().method()==='GET');
  async function enter(){await login(p,f,f.grants.at(-1).grant);await p.getByRole('link',{name:'Fortsetzen — gespeicherten Entwurf öffnen'}).click();const [r]=await Promise.all([read(),p.getByRole('button',{name:'Sichere Modellverbindung öffnen',exact:true}).click()]);return r.json();}
  async function assign(){await p.locator('#pan565-connection-choice').selectOption(id);const [r]=await Promise.all([read(),p.getByRole('button',{name:'Diese Secretreferenz zuordnen'}).click()]);return r.json();}
  await enter();const first=await assign();assert.equal(first.selectedConnectionId,id);
  await p.getByRole('button',{name:'Abmelden',exact:true}).click();await p.getByRole('heading',{name:'Abgemeldet',exact:true}).waitFor();await f.stop();
  record.summary.identity.configurationRevision=2;writeFileSync(manifest,JSON.stringify(record));await f.restart();
  const changed=await enter();assert.equal(changed.selectedConnectionId,null);assert.equal(changed.identityDigest,null);assert.equal(changed.revision,first.revision);assert.deepEqual(changed.connections.map(c=>[c.connectionId,c.identity.configurationRevision]),[[id,2]]);
  await p.locator('#pan565-connection-choice').selectOption(id);
  assert.match(await p.locator('#pan565-choice-capabilities').innerText(),/Konfigurationsrevision\s+2\b/);
  for(const [width,zoom] of [[1280,1],[390,2]]){await p.setViewportSize({width,height:900});await p.evaluate(z=>{document.body.style.zoom=String(z);},zoom);await p.locator('#pan565-choice-capabilities').screenshot({path:join(process.env.PAN562_BROWSER_EVIDENCE,`565-revised-reference-${width}-${zoom}.png`)});}
  const saved=await assign();assert.equal(saved.revision,first.revision+1);assert.equal(saved.selectedConnectionId,id);assert.notEqual(saved.identityDigest,first.identityDigest);assert.equal(saved.consent,'NOT_GRANTED');assert.equal(saved.readyForInference,false);assert.ok(Object.values(saved.checks).every(c=>c.state==='NOT_RUN'));
  assert.deepEqual(f.requests.filter(r=>r.path.startsWith(path)&&r.method==='POST').map(r=>r.path),[path+'/select',path+'/select']);
  await p.getByRole('button',{name:'Abmelden',exact:true}).click();await p.getByRole('heading',{name:'Abgemeldet',exact:true}).waitFor();await f.stop();
  record.summary.identity.configurationRevision=3;record.summary.identity.deploymentId='different-synthetic-deployment';writeFileSync(manifest,JSON.stringify(record));await f.restart();
  const unrelated=await enter();assert.deepEqual(unrelated.connections,[]);assert.equal(unrelated.revision,saved.revision);assert.equal(unrelated.readyForInference,false);assert.ok(await p.locator('#pan565-connection-choice').isDisabled());
 }finally{await f.close();}
});
test('605 AC04: explicitly place own second window on a selected virtual display',async()=>{
 const f=await processBrowserFixture562(); let c;
 try {
  const {chromium}=await import(process.env.PAN527_BROWSER_MODULE);
  c=await chromium.launchPersistentContext(f.root+'/placement-profile',{headless:true,channel:'chromium',viewport:null,env:{...process.env,HOME:f.root+'/isolated-browser-home'},args:['--no-proxy-server','--disable-background-networking']});
  await c.route('**/*',r=>new URL(r.request().url()).origin===f.tls.origin?r.continue():r.abort());
  const p=c.pages()[0], d=await c.newCDPSession(p); p.setDefaultTimeout(6000);
  const primary=(await d.send('Emulation.getScreenInfos')).screenInfos[0];
  const {screenInfo:target}=await d.send('Emulation.addScreen',{left:primary.left+primary.width,top:0,width:1600,height:1000,label:'AC04 Virtual Right'});
  await p.goto(f.tls.origin+'/t/tenant-a/bootstrap');await p.getByLabel('Kurzlebiger einmaliger Besitz- oder Wiederanmeldenachweis',{exact:true}).fill(f.grants[0].grant.proof);await p.locator('form button').press('Enter');await p.getByRole('link',{name:'Fortsetzen — gespeicherten Entwurf öffnen',exact:true}).click();
  const a=p.locator('.workspace-surfaces');await a.getByRole('link',{name:'Arbeitsplatz-Adresse für das zweite Fenster'}).waitFor();
  const state=()=>p.evaluate(async()=>({capability:typeof window.getScreenDetails,extended:screen.isExtended,permission:(await navigator.permissions.query({name:'window-management'})).state}));
  const before=await state();console.log({primary,target,before});assert.deepEqual(before,{capability:'function',extended:true,permission:'prompt'});
  const consent=a.getByRole('button',{name:'Bildschirmauswahl erlauben',exact:true}); assert.ok(await consent.isVisible(),'surface owner missing explicit placement consent');
  // Accept the browser permission only for this synthetic origin/profile, not a native prompt UI test.
  await d.send('Browser.setPermission',{permission:{name:'window-management'},setting:'granted',origin:f.tls.origin});
  assert.equal((await state()).permission,'granted');assert.equal(await a.getByLabel('Zielbildschirm',{exact:true}).isVisible(),false);await consent.click();
  const pick=a.getByLabel('Zielbildschirm',{exact:true});await pick.waitFor();assert.equal(await pick.inputValue(),'');assert.equal(c.pages().length,1);await pick.selectOption({label:'AC04 Virtual Right'});
  const [q]=await Promise.all([c.waitForEvent('page'),a.getByRole('button',{name:'Persönliches Fenster auf Zielbildschirm öffnen',exact:true}).click()]);await q.locator('.workspace-surfaces').getByRole('link',{name:'Arbeitsplatz-Adresse für das zweite Fenster'}).waitFor();
  const bounds=async page=>(await (await c.newCDPSession(page)).send('Browser.getWindowForTarget'));const parent=await bounds(p),child=await bounds(q);
  const observed=await q.evaluate(async()=>{const s=(await window.getScreenDetails()).currentScreen;return {label:s.label,x:screenX,y:screenY,w:outerWidth,h:outerHeight,noOpener:opener===null};});console.log(JSON.stringify({version:c.browser().version(),parent,child,observed}));
  assert.notEqual(parent.windowId,child.windowId);assert.ok(parent.bounds.left<target.left);assert.equal(q.url(),f.tls.origin+'/t/tenant-a/workspace');assert.equal(observed.label,target.label);assert.ok(observed.noOpener);assert.equal(child.bounds.left,observed.x);assert.equal(child.bounds.top,observed.y);assert.ok(observed.w>0&&observed.h>0&&observed.x>=target.left&&observed.y>=target.top&&observed.x+observed.w<=target.left+target.width&&observed.y+observed.h<=target.top+target.height);
 } finally {await c?.close();await f.close();}
});

test('540 saved draft: stale verify gives manual recovery only; reload, administration and Back reread revision one',async()=>{
 const f=await processBrowserFixture562();try{
  const p=f.page, button=name=>p.getByRole('button',{name,exact:true}), panel=p.locator('[id="shell.agent-panel"]');
  const route=path=>'/t/tenant-a/workspace/'+path;
  const response=(path,method)=>p.waitForResponse(r=>new URL(r.url()).pathname===route(path)&&r.request().method()===method);
  const current=module=>p.locator(`[id="shell.context-selection"][data-state="CURRENT_CONTEXT"][data-module="${module}"]`).waitFor({state:'attached'});
  const openPanel=()=>p.locator('[id="shell.navigation"] [data-reference-module="agent"]').click();
  const read=()=>button('Vorhandenen Konfigurationsentwurf unabhängig nativ lesen').click();
  const hint=panel.getByText('Die Ansicht ist veraltet. Ansicht neu laden, dann den gespeicherten Entwurf erneut lesen.',{exact:true});
  await login(p,f,f.grants[0].grant);await p.getByRole('link',{name:'Fortsetzen — gespeicherten Entwurf öffnen'}).click();await p.locator('[id="shell.context-selection"][data-state="CURRENT_CONTEXT"]').waitFor({state:'attached'});
  await button('Agentenkonfiguration — Entwurf').click();await current('pan.configuration');
  await p.locator('#configuration-value').selectOption({label:'Begrenzte Unterstützung bei der Arbeit'});
  const [write,baseline]=await Promise.all([response('configuration','POST'),response('configuration','GET'),button('Bestätigen und Entwurf speichern').click()]);
  assert.equal(write.status(),200);assert.equal(baseline.status(),200);const saved=await baseline.json();assert.equal(saved.revision,1);assert.equal(saved.persisted,true);assert.equal(saved.activationAuthorized,false);assert.equal(saved.draft.fields['goal.purpose'].value,'employee.business.help');
  await p.locator('[data-backend="configuration"][data-outcome="PERSISTED"]').waitFor();await openPanel();const index=f.requests.length;
  const [verify]=await Promise.all([response('context-selection/verify','POST'),read()]);assert.equal(verify.status(),409);
  await p.locator('[data-state="EXISTING_DRAFT_DENIED"]').waitFor();assert.ok(await hint.isVisible());assert.ok(!f.requests.slice(index).some(r=>r.path===route('configuration')));
  await p.reload();await current('pan.configuration');const doc=await p.evaluateHandle(()=>document);
  async function check(module){await current(module);await openPanel();const [r]=await Promise.all([response('configuration','GET'),read()]);assert.equal(r.status(),200);assert.deepEqual(await r.json(),saved);await p.locator('[data-state="EXISTING_DRAFT_READBACK"]').waitFor();assert.deepEqual(await panel.locator('[data-agent-draft] li').allTextContents(),saved.questions.map(q=>q.label));assert.ok(await p.evaluate(d=>d===document,doc));}
  await check('pan.configuration');const [admin]=await Promise.all([response('administration/read','POST'),button('Administration — geschützt').click()]);assert.equal(admin.status(),200);assert.equal(admin.request().postDataJSON().operation,'READ');await check('pan.setup');await p.goBack();await check('pan.configuration');
  // Isolated client negative: another 409 on the same verification must not imply staleness.
  await p.route('**/workspace/context-selection/verify',r=>r.fulfill({status:409,contentType:'application/json',body:JSON.stringify({error:'CONTEXT_ATTACHMENT_RETIRED'})}),{times:1});await read();await p.locator('[data-state="EXISTING_DRAFT_DENIED"]').waitFor();assert.ok(!await hint.isVisible());assert.ok(await panel.getByText('Vorhandener Entwurf oder aktuelle Bindung nicht bestätigt. Kein Ersatzstore und kein Erfolgsstatus.',{exact:true}).isVisible());
  assert.equal(f.requests.filter(r=>r.method==='POST'&&r.path===route('configuration')).length,1);assert.deepEqual(f.errors,[]);
 }finally{await f.close();}
});
// Renderer-only regression. No login, issued grant, seeded source or transport.
// The two-profile process test below independently checks the actual route catalogue.
test('605 pairing help explains a catalogue without documents without requiring a source on the receiver',async()=>{
 const {chromium}=await import(process.env.PAN527_BROWSER_MODULE),{build}=await import('esbuild');
 const {outputFiles}=await build({entryPoints:['packages/browser-workspace/src/workspace-browser-pairing-v1.ts'],bundle:true,format:'iife',globalName:'PairPanel',write:false});
 const browser=await chromium.launch();try{
  const page=await browser.newPage();await page.addScriptTag({content:outputFiles[0].text});
  await page.evaluate(()=>{window.PairPanel.createWorkspaceBrowserPairingV1({container:document.body,signal:new AbortController().signal,ready:()=>true,surfaceId:()=>undefined,selected:()=>({kind:'MONITOR'}),request:()=>{throw Error('NO_TRANSPORT');}});});
  const help=page.locator('[id="browser-pair.offer-help"]');assert.ok(await help.isVisible());assert.match(await help.innerText(),/Ist dort kein Dokument aufgeführt, kann dieses Profil keinen Code erzeugen/);
  assert.ok(await page.getByRole('button',{name:'Kopplungscode für Dokument erzeugen'}).isDisabled());assert.ok(await page.getByLabel('Code aus dem anderen Browserprofil',{exact:true}).isEditable());
 }finally{await browser.close();}
});
test('595 AC04 select the earlier monitor by its own target window after reload',{timeout:45000},async()=>{
 const f=await processBrowserFixture562();try{
  const p=f.page,area=p.locator('.workspace-surfaces'),button=name=>area.getByRole('button',{name,exact:true});await p.setViewportSize({width:390,height:844});await login(p,f,f.grants[0].grant);await p.getByRole('link',{name:'Fortsetzen — gespeicherten Entwurf öffnen'}).click();await area.locator('[id="surface.route"] option').first().waitFor({state:'attached'});
  const ops=[];f.context.on('request',r=>{if(/\/surfaces\/(accept|ack|load)$/.test(r.url()))ops.push([r.url().split('/').pop(),r.postDataJSON().commandId]);});const orders=[];
  const name='Werkbank';for(let i=0;i<2;i++){
   const [target]=await Promise.all([f.context.waitForEvent('page'),button('Zweite Browserfläche öffnen').click()]);const targetArea=target.locator('.workspace-surfaces');await targetArea.getByLabel('Name dieses Fensters').fill(name);await targetArea.getByRole('button',{name:'Fensternamen speichern'}).click();await target.locator('.workspace-surfaces[data-label="'+name+'"]').waitFor();
   const ownId=(await targetArea.getByText(/^Fläche Werkbank · surface:/).innerText()).match(/surface:[a-f0-9]{32}/)[0];await button('Flächen und Quellen aktualisieren').click();const targets=area.getByLabel('Zielfläche',{exact:true}),option=targets.getByRole('option',{name:new RegExp('^'+name+' · '+ownId+' · ')});await option.waitFor({state:'attached'});await targets.selectOption({label:await option.textContent()});await area.getByLabel('Auftrag für den Einrichtungsmonitor').fill('Einrichtungsstatus anzeigen');await button('Monitorauftrag vorbereiten').click();await area.getByRole('status').first().filter({hasText:'Noch nicht gesendet'}).waitFor();const [accept]=await Promise.all([p.waitForResponse(r=>r.url().endsWith('/surfaces/accept')),button('Auf Zielfläche anzeigen').click()]);assert.equal(accept.status(),200);const original=(await accept.json()).originalCommand;orders.push(original);await target.locator('.workspace-surfaces[data-delivery="RENDERED"][data-command-id="'+original.commandId+'"]').waitFor();
  }
  assert.notEqual(orders[0].targetSurfaceId,orders[1].targetSurfaceId);assert.equal(orders[0].routeId,orders[1].routeId);const before=structuredClone(ops);for(const op of ['accept','load','ack'])assert.deepEqual(before.filter(([k])=>k===op).map(([,id])=>id),orders.map(x=>x.commandId));
  await p.reload();await area.getByLabel('Zielfläche',{exact:true}).getByRole('option',{name:/Werkbank/}).nth(1).waitFor({state:'attached'});const picker=area.getByLabel('Gesendeten Auftrag auswählen',{exact:true}),labels=await picker.locator('option').allTextContents();assert.equal(labels.length,2);const choices=orders.map(order=>labels.filter(s=>s.includes(name)&&s.includes(order.targetSurfaceId)));assert.ok(choices.every(matches=>matches.length===1),'Kein eindeutiges Zielfenster in '+JSON.stringify(labels));assert.notEqual(choices[0][0],choices[1][0]);assert.notEqual(choices[0][0].split(' · ')[0],choices[1][0].split(' · ')[0],'Gleichnamige Fenster brauchen vorne eine sichtbare Kennung');
  const [fresh]=await Promise.all([p.waitForResponse(r=>r.url().endsWith('/surfaces/read')&&r.request().postDataJSON().commandId===orders[0].commandId),picker.selectOption({label:choices[0][0]})]);assert.equal(fresh.status(),200);const result=await fresh.json();assert.deepEqual(result.originalCommand,orders[0]);assert.equal(result.render.surfaceId,orders[0].targetSurfaceId);await area.getByRole('status').first().filter({hasText:orders[0].commandId}).waitFor();await picker.scrollIntoViewIfNeeded();await p.screenshot({path:join(process.env.PAN562_BROWSER_EVIDENCE,'595-history-window.png')});assert.deepEqual(ops,before);assert.deepEqual(f.errors,[]);writeFileSync(join(process.env.PAN562_BROWSER_EVIDENCE,'595-history-window.json'),JSON.stringify({labels,chosen:choices[0][0],freshStatus:fresh.status(),original:orders[0].commandId,read:result.originalCommand.commandId,opsBeforeReload:before,opsAfterSelection:ops},null,2)+'\n');
 }finally{await f.close();}
});
test('595 cold manual agent panel opens the separate monitor and rereads its one confirmed command',{timeout:45000},async()=>{
 const f=await processBrowserFixture562();try{
  const p=f.page;await p.setViewportSize({width:390,height:844});await login(p,f,f.grants[0].grant);
  await p.getByRole('link',{name:'Fortsetzen — gespeicherten Entwurf öffnen',exact:true}).click();
  await p.getByRole('button',{name:'Assistent',exact:true}).click();
  const panel=p.locator('[id="shell.agent-panel"]'),locked=panel.getByRole('button',{name:'Genau diesen synthetischen Lauf starten',exact:true});
  await locked.waitFor();assert.equal(await locked.isDisabled(),true);
  const open=panel.getByRole('button',{name:/Einrichtungsmonitor öffnen/i});assert.equal(await open.isVisible(),true,'no visible entry from locked panel to separate monitor');await open.scrollIntoViewIfNeeded();await p.screenshot({path:join(process.env.PAN562_BROWSER_EVIDENCE,'595-locked-panel-monitor-entry.png')});await open.click();
  const area=p.locator('.workspace-surfaces'),intent=area.getByLabel('Auftrag für den Einrichtungsmonitor',{exact:true});await intent.waitFor();assert.ok(await intent.evaluate(e=>document.activeElement===e));
  assert.equal(await p.locator('.workspace-invocations,[id="shell.module-view"],.workspace-context-projection').count(),0);
  const acceptCount=()=>f.requests.filter(r=>r.path.endsWith('/surfaces/accept')).length;assert.equal(acceptCount(),0);
  const [target]=await Promise.all([f.context.waitForEvent('page'),area.getByRole('button',{name:'Zweite Browserfläche öffnen'}).click()]);await target.locator('[id="surface.route"] option').first().waitFor({state:'attached'});
  await area.getByRole('button',{name:'Flächen und Quellen aktualisieren'}).click();await area.locator('[id="surface.target"] option').first().waitFor({state:'attached'});
  await intent.fill('Einrichtungsstatus anzeigen');await area.getByRole('button',{name:'Monitorauftrag vorbereiten'}).click();await area.getByRole('status').first().filter({hasText:'Noch nicht gesendet'}).waitFor();assert.equal(acceptCount(),0);
  const response=op=>p.waitForResponse(r=>r.url().endsWith('/workspace/surfaces/'+op)&&r.request().method()==='POST');const [accepted]=await Promise.all([response('accept'),area.getByRole('button',{name:'Auf Zielfläche anzeigen'}).click()]);assert.equal(accepted.status(),200);const original=(await accepted.json()).originalCommand;assert.equal(original.routeId,'pan.setup.monitor.v2');
  await target.locator('.workspace-surfaces[data-delivery="RENDERED"][data-command-id="'+original.commandId+'"]').waitFor();
  await p.reload();await area.locator('[id="surface.original"] option').first().waitFor({state:'attached'});
  const [fresh]=await Promise.all([response('read'),area.getByRole('button',{name:'Ursprünglichen Befehl wiederlesen'}).click()]);assert.equal(fresh.status(),200);const row=await fresh.json();assert.deepEqual(row.originalCommand,original);assert.equal(row.task.commandId,original.commandId);assert.equal(row.task.state,'COMPLETED');assert.equal(row.task.executionAuthorityGranted,false);assert.equal(row.render.dataRevision,original.expectedRevision);
  const status=area.getByRole('status').first();await status.filter({hasText:original.commandId}).waitFor();assert.ok((await status.innerText()).includes('Taskrevision '+row.task.revision));assert.equal(acceptCount(),1);assert.equal(f.requests.filter(r=>r.path.includes('/agent-run/')).length,0);assert.deepEqual(f.errors,[]);
  writeFileSync(join(process.env.PAN562_BROWSER_EVIDENCE,'595-panel-monitor-read.json'),JSON.stringify({commandId:original.commandId,routeId:original.routeId,acceptCount:acceptCount(),freshReadStatus:fresh.status(),delivery:row.status,taskState:row.task.state,taskRevision:row.task.revision,sourceRevision:row.render.dataRevision,executionAuthorityGranted:row.task.executionAuthorityGranted})+'\n');
 }finally{await f.close();}
});
test('595 named work sessions swap windows and reread one bounded setup task without redispatch',{timeout:45000},async()=>{
 const f=await processBrowserFixture562();try{
  const p=f.page;await login(p,f,f.grants[0].grant);await p.getByRole('link',{name:'Fortsetzen — gespeicherten Entwurf öffnen'}).click();const area=p.locator('.workspace-surfaces');await area.locator('[id="surface.route"] option').first().waitFor({state:'attached'});
  const picker=x=>x.getByLabel('Arbeitssitzung in diesem Fenster',{exact:true});await picker(p).waitFor({timeout:4000});
  async function create(name){await p.getByLabel('Neue Arbeitssitzung').fill(name);await p.getByRole('button',{name:'Sitzung anlegen',exact:true}).click();await picker(p).locator('option:checked').filter({hasText:name}).waitFor({state:'attached'});return picker(p).inputValue();}
  const alpha=await create('Buchhaltung'),beta=await create('Prüfung');assert.notEqual(alpha,beta);await picker(p).selectOption(alpha);
  const [q]=await Promise.all([f.context.waitForEvent('page'),area.getByRole('button',{name:'Zweite Browserfläche öffnen'}).click()]);await picker(q).selectOption(beta);const windowId=async page=>{const c=await f.context.newCDPSession(page);try{return (await c.send('Browser.getWindowForTarget')).windowId;}finally{await c.detach();}};const windows=[await windowId(p),await windowId(q)];assert.notEqual(...windows);
  const runs=[];f.context.on('request',req=>{if(req.url().endsWith('/surfaces/accept')&&req.postDataJSON().op==='run')runs.push(req.postDataJSON());});
  const [started]=await Promise.all([p.waitForResponse(r=>r.url().endsWith('/surfaces/accept')&&r.request().postDataJSON().op==='run'),p.getByRole('button',{name:'Einrichtungsstatus einmal lesen'}).click()]);const initial=await started.json();assert.equal(initial.id,alpha);assert.ok(initial.task.result.stages.length);const id=initial.task.commandId;const attached=x=>x.locator('[data-work-status]').filter({hasText:id+' · COMPLETED'});await attached(p).waitFor();await picker(p).selectOption(beta);await picker(q).selectOption(alpha);await attached(q).waitFor();assert.equal(await attached(p).count(),0);
  const [fresh]=await Promise.all([q.waitForResponse(r=>r.url().endsWith('/surfaces/read')&&r.request().postDataJSON().op==='read'),q.reload()]);const result=await fresh.json();assert.equal(result.id,alpha);assert.equal(result.task.commandId,id);assert.equal(result.task.state,'COMPLETED');await attached(q).waitFor();assert.equal(await picker(q).inputValue(),alpha);assert.equal(await picker(p).inputValue(),beta);assert.deepEqual(result.task,initial.task);assert.deepEqual(runs,[{schemaVersion:'pansphaira.work-session/v1',op:'run',id:alpha}]);assert.equal(f.requests.filter(r=>r.path.endsWith('/surfaces/accept')).length,1);await attached(q).scrollIntoViewIfNeeded();await q.screenshot({path:join(process.env.PAN562_BROWSER_EVIDENCE,'595-named-session.png')});await q.setViewportSize({width:390,height:844});await attached(q).scrollIntoViewIfNeeded();await q.screenshot({path:join(process.env.PAN562_BROWSER_EVIDENCE,'595-named-session-390.png')});writeFileSync(join(process.env.PAN562_BROWSER_EVIDENCE,'595-named-readback.json'),JSON.stringify({windows,alpha,beta,runs,fresh:result},null,2));assert.deepEqual(f.errors,[]);
 }finally{await f.close();}
});
test('595 address the setup read from the assistant by exact personal session name',{timeout:45000},async()=>{
 const f=await processBrowserFixture562();try{
  const p=f.page;await p.setViewportSize({width:390,height:844});await login(p,f,f.grants[0].grant);await p.getByRole('link',{name:'Fortsetzen — gespeicherten Entwurf öffnen'}).click();const picker=p.getByLabel('Arbeitssitzung in diesem Fenster',{exact:true});
  async function create(n){const [res]=await Promise.all([p.waitForResponse(r=>r.url().endsWith('/surfaces/state')&&r.request().postDataJSON().op==='create'),(async()=>{await p.getByLabel('Neue Arbeitssitzung').fill(n);await p.getByRole('button',{name:'Sitzung anlegen',exact:true}).click();})()]);const {id}=await res.json();await p.waitForFunction(id=>document.querySelector('.work-session-picker select').value===id,id);return id;}
  const duplicate='Prüfung der Eingangsrechnungen im Dezemberarchiv',unique=await create('Einkauf'),twin1=await create(duplicate),twin2=await create(duplicate);assert.notEqual(twin1,twin2);await p.getByRole('button',{name:'Assistent',exact:true}).click();const box=p.locator('[id="shell.agent-panel"]'),input=box.getByLabel('Auftrag an eine Arbeitssitzung',{exact:true}),check=box.getByRole('button',{name:'Sitzungsauftrag prüfen',exact:true}),send=box.getByRole('button',{name:'Leseauftrag ausführen',exact:true}),message=box.locator('[data-session-intent-status]'),choice=box.getByRole('group',{name:'Zielsitzung auswählen',exact:true});await input.waitFor({timeout:3000});
  const requests=[];f.context.on('request',req=>{if(req.url().endsWith('/surfaces/accept'))requests.push(req.postDataJSON());});async function prepare(n){await input.fill('Einrichtungsstatus lesen für '+n);await check.click();}
  await prepare('Fehlt');await message.filter({hasText:'Keine eigene Sitzung'}).waitFor();assert.ok(await send.isDisabled());await prepare(duplicate);await message.filter({hasText:'Mehrere Sitzungen'}).waitFor();assert.equal(await choice.count(),1,'both complete identities must be visible outside a closed select');assert.equal(await choice.getByRole('radio',{checked:true}).count(),0);assert.ok(await send.isDisabled());assert.deepEqual(requests,[]);for(const id of [twin1,twin2]){const code=choice.getByText(id,{exact:true});await code.scrollIntoViewIfNeeded();assert.equal(await code.evaluate(e=>{const r=document.createRange();r.selectNodeContents(e);const rect=e.closest('fieldset').getBoundingClientRect();return [...r.getClientRects()].every(b=>b.left>=rect.left&&b.right<=Math.min(rect.right,innerWidth))&&getComputedStyle(e).textOverflow!=='ellipsis';}),true);}await choice.scrollIntoViewIfNeeded();await p.screenshot({path:join(process.env.PAN562_BROWSER_EVIDENCE,'595-dialog-clarify-390.png')});
  async function execute(id){const [r]=await Promise.all([p.waitForResponse(r=>r.url().endsWith('/surfaces/accept')),send.click()]);assert.equal(r.status(),200);const v=await r.json();assert.equal(v.id,id);assert.equal(v.task.state,'COMPLETED');await message.filter({hasText:v.task.commandId}).waitFor();assert.ok(await send.isDisabled());return v.task.commandId;}
  await choice.getByRole('radio',{name:duplicate+' '+twin1,exact:true}).check();const t=await execute(twin1);await prepare('Einkauf');await message.filter({hasText:unique}).waitFor();const u=await execute(unique);assert.notEqual(t,u);await message.scrollIntoViewIfNeeded();await p.screenshot({path:join(process.env.PAN562_BROWSER_EVIDENCE,'595-dialog-completed-390.png')});assert.equal(await picker.inputValue(),twin2);// Hold only the real owner list response on reload, not the dialog preview or either confirmed run.
  const cdp=await f.context.newCDPSession(p);let resume;try{
   await cdp.send('Fetch.enable',{patterns:[{urlPattern:'*/workspace/surfaces/list',requestStage:'Response'}]});
   const held=new Promise(resolve=>cdp.on('Fetch.requestPaused',e=>{if(JSON.parse(e.request.postData??'{}').op==='list'){resume=()=>cdp.send('Fetch.continueRequest',{requestId:e.requestId});resolve(e);}else void cdp.send('Fetch.continueRequest',{requestId:e.requestId});}));
   await p.reload();const reply=await held;assert.equal(reply.responseStatusCode,200);await picker.waitFor();assert.ok(await picker.isDisabled());assert.equal(await picker.inputValue(),'');assert.deepEqual(requests.map(r=>r.id),[twin1,unique]);
   await resume();resume=null;
   // Only the independent read of the restored ID populates this visible owner-bound note.
   const note=p.locator('[data-selected-work-id]');await note.filter({hasText:twin2}).waitFor();
   assert.equal(await note.innerText(),'Kennung dieser Arbeitssitzung: '+twin2);assert.equal(await picker.inputValue(),twin2);
  }finally{if(resume)await resume();await cdp.detach();}
  await p.locator('[data-work-status]').filter({hasText:'Noch kein Auftrag'}).waitFor();await picker.selectOption(unique);await p.locator('[data-work-status]').filter({hasText:u}).waitFor();assert.deepEqual(requests.map(r=>r.id),[twin1,unique]);assert.deepEqual(f.errors,[]);
  writeFileSync(join(process.env.PAN562_BROWSER_EVIDENCE,'595-named-dialog.json'),JSON.stringify({unique,twin1,twin2,requests,completed:[t,u]},null,2));
 }finally{await f.close();}
});
test('595 manual window picker shows the entire selected ID before any start at 390px',{timeout:45000},async()=>{
 const f=await processBrowserFixture562();try{
  const p=f.page;await p.setViewportSize({width:390,height:844});await login(p,f,f.grants[0].grant);await p.getByRole('link',{name:'Fortsetzen — gespeicherten Entwurf öffnen'}).click();const group=p.locator('.work-session-picker'),pick=group.getByLabel('Arbeitssitzung in diesem Fenster'),empty='Noch kein Auftrag in dieser Sitzung.',status=group.locator('[data-work-status]'),note=group.locator('[data-selected-work-id]');
  const label='Prüfung der Eingangsrechnungen im Dezemberarchiv';async function create(){await group.getByLabel('Neue Arbeitssitzung').fill(label);const [res]=await Promise.all([p.waitForResponse(r=>r.url().endsWith('/surfaces/state')&&r.request().postDataJSON().op==='create'),group.getByRole('button',{name:'Sitzung anlegen',exact:true}).click()]);const {id}=await res.json();await p.waitForFunction(id=>document.querySelector('.work-session-picker select').value===id,id);await status.filter({hasText:empty}).waitFor();return id;}
  const a=await create(),b=await create();assert.notEqual(a,b);await pick.scrollIntoViewIfNeeded();const labelExceedsControl=await pick.evaluate(e=>{const c=document.createElement('canvas').getContext('2d');c.font=getComputedStyle(e).font;return c.measureText(e.selectedOptions[0].textContent).width>e.clientWidth;});assert.ok(labelExceedsControl);
  if(await note.count()===0)await p.screenshot({path:join(process.env.PAN562_BROWSER_EVIDENCE,'595-picker-before.png')});assert.equal(await note.count(),1,'closed select clips the label and no separate ID is shown');
  async function visible(id){await note.filter({hasText:id}).waitFor();await note.scrollIntoViewIfNeeded();assert.equal(await note.innerText(),'Kennung dieser Arbeitssitzung: '+id);assert.ok(await note.evaluate(e=>{const range=document.createRange();range.selectNodeContents(e);const b=e.closest('fieldset').getBoundingClientRect();return [...range.getClientRects()].every(r=>r.left>=Math.max(0,b.left)&&r.right<=Math.min(innerWidth,b.right))&&getComputedStyle(e).overflowWrap==='anywhere';}));}
  await visible(b);await pick.focus();await pick.press('ArrowUp');await visible(a);assert.equal(await pick.inputValue(),a);await status.filter({hasText:empty}).waitFor();await p.screenshot({path:join(process.env.PAN562_BROWSER_EVIDENCE,'595-picker-after.png')});await pick.press('Home');await status.filter({hasText:'Keine Arbeitssitzung ausgewählt.'}).waitFor();assert.equal(await note.textContent(),'');assert.ok(await note.isHidden());
  await pick.press('ArrowDown');await visible(a);await p.route('**/workspace/surfaces/list',route=>route.request().postDataJSON().op==='list'?route.abort():route.continue());await group.getByRole('button',{name:'Liste aktualisieren'}).click();await status.filter({hasText:'Sitzungen nicht bestätigt'}).waitFor();assert.equal(await pick.inputValue(),'');assert.equal(await note.textContent(),'');assert.ok(await note.isHidden());assert.equal(f.requests.filter(r=>r.path.endsWith('/surfaces/accept')).length,0);
 }finally{await f.close();}
});
async function login(page,f,grant){await page.goto(f.tls.origin+entry);await page.locator('[data-bootstrap-status][data-state="PROOF_PENDING"], [data-bootstrap-status][data-state="INITIALIZED"]').waitFor();await page.getByLabel('Kurzlebiger einmaliger Besitz- oder Wiederanmeldenachweis',{exact:true}).fill(grant.proof);await page.locator('form button').click();await page.locator('[data-bootstrap-entry][data-outcome="SESSION_BOUND"]').waitFor();await page.getByText('Geschützte Sitzung frisch geprüft.',{exact:false}).waitFor();}
test('595 AC04 lost native monitor acceptance survives regular process restart and authenticated session renewal without redispatch', {timeout:45000}, async()=>{
 const f=await processBrowserFixture562();let cdp,releaseLoad;
 try{
  const p=f.page,area=p.locator('.workspace-surfaces'),ops=[];
  f.context.on('request',req=>{const op=req.url().split('/workspace/surfaces/')[1];if(['accept','ack','read'].includes(op))ops.push({op,id:req.postDataJSON().commandId});});
  const enter=()=>p.getByRole('link',{name:'Fortsetzen — gespeicherten Entwurf öffnen',exact:true}).click();
  const session=()=>p.evaluate(async()=>{const r=await fetch(location.pathname+'/context',{cache:'no-store'});if(r.status!==200)throw Error('No current session');return (await r.json()).sessionId;});
  await login(p,f,f.grants[0].grant);await enter();const firstSession=await session();
  await area.locator('[id="surface.route"] option').first().waitFor({state:'attached'});
  const popup=f.context.waitForEvent('page');await area.getByRole('button',{name:'Zweite Browserfläche öffnen'}).click();const target=await popup;
  await target.locator('[id="surface.route"] option').first().waitFor({state:'attached'});
  await area.getByRole('button',{name:'Flächen und Quellen aktualisieren'}).click();await area.locator('[id="surface.target"] option').first().waitFor({state:'attached'});
  const load=Promise.withResolvers(),gate=Promise.withResolvers();releaseLoad=gate.resolve;
  await target.route('**/workspace/surfaces/load',async route=>{load.resolve();await gate.promise;await route.abort().catch(()=>{});});
  await area.getByLabel('Auftrag für den Einrichtungsmonitor',{exact:true}).fill('Einrichtungsstatus anzeigen');await area.getByRole('button',{name:'Monitorauftrag vorbereiten'}).click();
  cdp=await f.context.newCDPSession(p);await cdp.send('Fetch.enable',{patterns:[{urlPattern:'*/workspace/surfaces/accept',requestStage:'Response'}]});
  const paused=new Promise(r=>cdp.once('Fetch.requestPaused',r));const click=area.getByRole('button',{name:'Auf Zielfläche anzeigen'}).click();const ev=await paused;
  assert.equal(ev.responseStatusCode,200);const body=await cdp.send('Fetch.getResponseBody',{requestId:ev.requestId});const row=JSON.parse(Buffer.from(body.body,body.base64Encoded?'base64':'utf8'));const original=JSON.parse(ev.request.postData);
  assert.equal(original.routeId,'pan.setup.monitor.v2');assert.deepEqual(row.originalCommand,original);assert.equal(row.commandId,original.commandId);assert.equal(row.status,'ACCEPTED');assert.equal(row.render,null);
  await cdp.send('Fetch.failRequest',{requestId:ev.requestId,errorReason:'Failed'});await click;await p.locator('.workspace-surfaces[data-state="SURFACE_ACCEPT_UNKNOWN"]').waitFor();await load.promise;await cdp.detach();cdp=null;
  // Pre-session-binding storage contains the authentic proof and original, but no sessionId.
  await p.evaluate(id=>{const key='pan597.surface.v2:'+location.origin+location.pathname,record=JSON.parse(sessionStorage.getItem(key));if(!record.sessionId||!record.surfaceProof||!record.originals.some(c=>c.commandId===id))throw Error('Missing authentic stored command');delete record.sessionId;if(Object.keys(record).sort().join(',')!=='localGeneration,originals,pinned,surfaceId,surfaceProof')throw Error('Legacy PAN597 record shape changed');sessionStorage.setItem(key,JSON.stringify(record));},original.commandId);
  await p.getByRole('button',{name:'Abmelden',exact:true}).click();await p.getByRole('heading',{name:'Abgemeldet',exact:true}).waitFor();await f.restart();assert.deepEqual(f.exits,[{code:0,signal:null}]);assert.equal(f.grants.at(-1).purpose,'RESUME');releaseLoad();await target.unroute('**/workspace/surfaces/load');
  await login(p,f,f.grants.at(-1).grant);const registration=p.waitForResponse(r=>r.url().endsWith('/surfaces/register'));await enter();assert.notEqual(await session(),firstSession);
  const registered=await registration;assert.equal(registered.status(),200);const payload=registered.request().postDataJSON();assert.equal(payload.previousSurfaceId,null);assert.equal(payload.previousProof,null);
  assert.notEqual((await registered.json()).surfaceId,original.sourceSurfaceId);
  const picker=area.getByLabel('Gesendeten Auftrag auswählen',{exact:true});await picker.locator('option[value="'+original.commandId+'"]').waitFor({state:'attached'});
  await p.locator('.workspace-surfaces[data-delivery="OUTCOME_UNCONFIRMED"]').waitFor();
  const [response]=await Promise.all([p.waitForResponse(r=>r.url().endsWith('/surfaces/read')&&r.request().postDataJSON().commandId===original.commandId),area.getByRole('button',{name:'Ursprünglichen Befehl wiederlesen'}).click()]);
  assert.equal(response.status(),200);const read=await response.json();assert.deepEqual(read.originalCommand,original);assert.equal(read.status,'OUTCOME_UNCONFIRMED');assert.equal(read.task.state,'OUTCOME_UNCONFIRMED');assert.equal(read.render,null);
  assert.deepEqual(ops.filter(x=>x.op==='accept'),[{op:'accept',id:original.commandId}]);assert.equal(ops.filter(x=>x.op==='ack').length,0);assert.equal(await target.locator('[data-surface-render-v2="true"]').count(),0);
 }finally{releaseLoad?.();await cdp?.detach().catch(()=>{});await f.close();}
});
test('595 manual target navigation takes precedence over a delayed real render acknowledgement',{timeout:45000},async()=>{
 const f=await processBrowserFixture562();let cdp,paused;
 try{
  const p=f.page;await login(p,f,f.grants[0].grant);await p.getByRole('link',{name:'Fortsetzen — gespeicherten Entwurf öffnen',exact:true}).click();
  const a=p.locator('.workspace-surfaces'),opened=f.context.waitForEvent('page');await a.getByRole('button',{name:'Zweite Browserfläche öffnen'}).click();const target=await opened,t=target.locator('.workspace-surfaces');
  await t.locator('[id="surface.route"] option').first().waitFor({state:'attached'});await a.getByRole('button',{name:'Flächen und Quellen aktualisieren'}).click();await a.locator('[id="surface.target"] option').first().waitFor({state:'attached'});
  cdp=await f.context.newCDPSession(target);await cdp.send('Fetch.enable',{patterns:[{urlPattern:'*/workspace/surfaces/ack',requestStage:'Response'}]});
  const held=new Promise(resolve=>cdp.once('Fetch.requestPaused',event=>{paused=event.requestId;resolve(event);}));
  await a.getByLabel('Auftrag für den Einrichtungsmonitor',{exact:true}).fill('Einrichtungsstatus anzeigen');await a.getByRole('button',{name:'Monitorauftrag vorbereiten'}).click();
  const [accept]=await Promise.all([p.waitForResponse(r=>r.url().endsWith('/surfaces/accept')),a.getByRole('button',{name:'Auf Zielfläche anzeigen'}).click()]);assert.equal(accept.status(),200);const {originalCommand}=await accept.json();
  const ack=await held;assert.equal(ack.responseStatusCode,200);assert.equal(JSON.parse(ack.request.postData).commandId,originalCommand.commandId);await target.locator('[data-surface-render-v2="true"]').waitFor();
  const back=t.getByRole('button',{name:'Zur Fachnavigation zurück',exact:true});await back.press('Enter');await target.locator('[data-surface-render-v2="true"]').waitFor({state:'detached'});
  await target.locator('[data-backend="setup"][data-outcome="READBACK_RECEIVED"]').waitFor();await target.waitForFunction(()=>document.activeElement===document.querySelector('main'));const focus=()=>target.evaluate(()=>document.activeElement?.id),before=await focus();const settled=target.waitForResponse(r=>r.url().endsWith('/surfaces/events'));await cdp.send('Fetch.continueRequest',{requestId:paused});paused=null;await settled;
  assert.notEqual(await t.getAttribute('data-state'),'SURFACE_RENDERED','historical ACK must not replace current target status');assert.equal(await target.locator('[data-surface-render-v2="true"]').count(),0);assert.equal(await focus(),before);
  await p.reload();await a.getByLabel('Gesendeten Auftrag auswählen',{exact:true}).selectOption(originalCommand.commandId);const [read]=await Promise.all([p.waitForResponse(r=>r.url().endsWith('/surfaces/read')),a.getByRole('button',{name:'Ursprünglichen Befehl wiederlesen'}).click()]);const row=await read.json();assert.deepEqual(row.originalCommand,originalCommand);assert.equal(row.status,'RENDERED');assert.equal(row.task.state,'COMPLETED');assert.equal(row.render.surfaceId,originalCommand.targetSurfaceId);assert.equal(f.requests.filter(r=>r.path.endsWith('/surfaces/accept')).length,1);
 }finally{if(paused)await cdp?.send('Fetch.continueRequest',{requestId:paused}).catch(()=>{});await cdp?.detach().catch(()=>{});await f.close();}
});
test('FIRST starts while another TCP listener owns the released gateway port',async()=>{
 const {createServer}=await import('node:net'),occupant=createServer();let f;
 try{
  f=await processBrowserFixture562({async prepareInstance({releasedGatewayPort}){
   await new Promise((ok,no)=>occupant.once('error',no).listen(releasedGatewayPort,'127.0.0.1',ok));
  }});
  assert.notEqual(f.tls.port,occupant.address().port);assert.equal(f.grants.length,1);
  assert.equal((await f.page.goto(f.tls.origin+entry)).status(),200);
  assert.ok(occupant.listening);
 }finally{try{await f?.close();}finally{if(occupant.listening)await new Promise(ok=>occupant.close(ok));}}
});
test('Restart lease survives the real stop; explicit TCP occupancy rejects native resume without disturbing the occupant',async()=>{
 const {createSocket}=await import('node:dgram'),{createServer}=await import('node:net');
 const bind=(s,port)=>new Promise((ok,no)=>s.once('error',no).bind(port,'127.0.0.1',ok));
 const f=await processBrowserFixture562();const port=f.tls.port,other=createSocket('udp4'),tcp=createServer();
 try{await f.context.close();await f.stop();assert.ok(port>=Number(readFileSync('/proc/sys/net/ipv4/ip_unprivileged_port_start','utf8')));await assert.rejects(bind(other,port),{code:'EADDRINUSE'});
  await new Promise((ok,no)=>tcp.once('error',no).listen(port,'127.0.0.1',ok));await assert.rejects(f.restart(),/^Error: ACTUAL_BOOTSTRAP_PROCESS_EXIT_BEFORE_READY mode=RESUME phase=LISTEN reason=EADDRINUSE exit=2 signal=NONE$/);assert.equal(tcp.listening,true);assert.equal(f.grants.length,1);
 }finally{if(tcp.listening)await new Promise(ok=>tcp.close(ok));other.close();await f.close();}
 const fresh=createSocket('udp4');try{await bind(fresh,port);}finally{fresh.close();}
});
for(const scenario of ['withdraw bound catalog source','parallel authorized target creation'])test('704 AC04 '+scenario+' denies the waiting confirmation',async()=>{
 const tenantId='panskys-zoo-demo',marker='workspace-offer-owner-v1.json',f=await processBrowserFixture562({tenantId,prepareInstance({root,identity}){writeFileSync(join(root,marker),JSON.stringify({schemaVersion:'pansphaira.workspace-offer/local-synthetic-v1',tenantId,instanceId:identity.instanceId,generation:identity.generation}),{mode:0o600,flag:'wx'});}});
 try{const p=f.page,fs=await import('node:fs'),path=join(f.root,'existing-product/local-offer/pan453-owned-v2'),bytes=n=>fs.existsSync(join(path,n))?readFileSync(join(path,n),'utf8'):null,measure=()=>({target:bytes('offer-draft-line-v1.json'),journal:bytes('effects.json'),approval:bytes('approvals.json')}),btn=(page,name)=>page.getByRole('button',{name,exact:true});
 const enter=async page=>{await btn(page,'Administration — geschützt').click();await btn(page,'Lokalen Angebotsentwurf prüfen').click();await page.getByText(/^Keine Position →/).waitFor();await page.getByLabel('Diese Angebotsposition mit diesen Quellen einmalig freigeben',{exact:true}).check();};
 const save=async page=>{const [r]=await Promise.all([page.waitForResponse(r=>r.url().endsWith('/administration/approval')&&r.request().postDataJSON().operation==='SAVE'),btn(page,'Genau diese Entwurfsposition speichern').press('Enter')]);return r.status();};await p.goto(f.tls.origin+'/t/'+tenantId+'/bootstrap');await p.getByLabel('Kurzlebiger einmaliger Besitz- oder Wiederanmeldenachweis',{exact:true}).fill(f.grants[0].grant.proof);await p.locator('form button').click();await p.getByRole('link',{name:'Fortsetzen — gespeicherten Entwurf öffnen',exact:true}).click();await enter(p);const original=measure(),[proposal]=Object.values(JSON.parse(original.approval).proposals);assert.equal(original.target,null);assert.equal(original.journal,null);assert.equal(Object.keys(JSON.parse(original.approval).decisions).length,0);
 if(scenario==='withdraw bound catalog source'){const file=join(f.root,marker),owner=JSON.parse(readFileSync(file,'utf8'));const ref=proposal.businessDiff.after.catalog.ref;assert.equal(ref,'SYN-CATALOG-01/v1#SYN-CLIP');writeFileSync(file+'.next',JSON.stringify({...owner,revokedSourceRefs:[ref]}),{mode:0o600,flag:'wx'});fs.renameSync(file+'.next',file);assert.deepEqual(JSON.parse(readFileSync(file,'utf8')).revokedSourceRefs,[ref]);}
 else{const second=await f.context.newPage();await second.goto(f.tls.origin+'/t/'+tenantId+'/workspace');await enter(second);assert.equal(await save(second),200);const changed=measure();assert.deepEqual(JSON.parse(changed.target).line,proposal.businessDiff.after);assert.equal(Object.keys(JSON.parse(changed.journal).effects).length,1);await second.close();}
 const before=measure(),status=await save(p),after=measure();console.log(JSON.stringify({scenario,status,originalEffects:0,permittedEffects:before.journal?Object.keys(JSON.parse(before.journal).effects).length:0,finalEffects:after.journal?Object.keys(JSON.parse(after.journal).effects).length:0}));assert.ok(status>=400,'waiting confirmation must be refused');assert.deepEqual(after,before,'no additional target, decision, reservation or effect');assert.deepEqual(f.errors,[]);
 }finally{await f.close();}
});
test('704 local source bootstrap: owner opts into one offer, approves and independently reopens it',async()=>{
 const tenantId='panskys-zoo-demo',f=await processBrowserFixture562({tenantId,prepareInstance({root,identity}){writeFileSync(join(root,'workspace-offer-owner-v1.json'),JSON.stringify({schemaVersion:'pansphaira.workspace-offer/local-synthetic-v1',tenantId,instanceId:identity.instanceId,generation:identity.generation}),{mode:0o600,flag:'wx'});}});
 try{const p=f.page,btn=name=>p.getByRole('button',{name,exact:true});await p.goto(f.tls.origin+'/t/'+tenantId+'/bootstrap');await p.getByLabel('Kurzlebiger einmaliger Besitz- oder Wiederanmeldenachweis',{exact:true}).fill(f.grants[0].grant.proof);await p.locator('form button').click();await p.getByRole('link',{name:'Fortsetzen — gespeicherten Entwurf öffnen',exact:true}).click();await btn('Administration — geschützt').click();await p.locator('[data-backend="administration"][data-outcome="READBACK_RECEIVED"]').waitFor();await btn('Lokalen Angebotsentwurf prüfen').waitFor();assert.equal(await btn('Bestehenden synthetischen Fachproposal nur vorbereiten').isDisabled(),true);await btn('Lokalen Angebotsentwurf prüfen').click();await p.getByText('Keine Position → SYN-CLIP · 3 Stück zu 125 Cent EUR',{exact:true}).waitFor();const path=join(f.root,'existing-product','local-offer','pan453-owned-v2'),fs=await import('node:fs');assert.equal(fs.existsSync(join(path,'offer-draft-line-v1.json')),false);assert.equal(await btn('Genau diese Entwurfsposition speichern').isDisabled(),true);await p.getByLabel('Diese Angebotsposition mit diesen Quellen einmalig freigeben',{exact:true}).check();await btn('Genau diese Entwurfsposition speichern').click();await p.getByText('Speicherantwort ist kein Nachweis. Position unabhängig lesen.',{exact:true}).waitFor();await p.reload();await btn('Gespeicherte Entwurfsposition lesen').click();await p.getByText('Gespeicherte Position: SYN-CLIP · 3 Stück zu 125 Cent EUR',{exact:true}).waitFor();const read=name=>JSON.parse(fs.readFileSync(join(path,name),'utf8')),row=read('offer-draft-line-v1.json');assert.deepEqual([row.id,row.line.position,row.line.article,row.line.quantity,row.line.unitPriceMinor,row.line.currency],['SYN-OFFER-01/1',1,'SYN-CLIP',3,125,'EUR']);for(const ref of [row.line.request,row.line.catalog])await p.getByText(ref.ref+' · '+ref.digest,{exact:true}).waitFor();assert.equal(Object.keys(read('effects.json').effects).length,1);assert.equal(f.requests.filter(r=>r.operation==='SAVE').length,1);assert.deepEqual(f.errors,[]);
 }finally{await f.close();}
});
test('701 AC01 original offer source refuses missing binding, replaced version, locator, digest and decision fields',async()=>{
 const {originalOfferSource,offerAction}=await import('../../src/pan704/local-offer-line-v1.mjs'),{payload:{body:line}}=offerAction('admin-ai:poc:offer:'+'a'.repeat(40));
 for(const kind of ['request','catalog']){assert.ok(originalOfferSource(kind,line));for(const binding of [null,{...line[kind],ref:line[kind].ref.replace('/v1','/v2')},{...line[kind],ref:line[kind].ref+'-other'},{...line[kind],digest:'0'.repeat(64)}])assert.equal(originalOfferSource(kind,{...line,[kind]:binding}),null);assert.equal(originalOfferSource(kind,{...line,article:'DIFFERENT'}),null);}
 assert.equal(originalOfferSource('request',{...line,quantity:4}),null);assert.equal(originalOfferSource('catalog',{...line,unitPriceMinor:126}),null);
});
test('701 AC01 open both original offer sources from the persisted position by keyboard',async()=>{
 const tenantId='panskys-zoo-demo',f=await processBrowserFixture562({tenantId,prepareInstance({root,identity}){writeFileSync(join(root,'workspace-offer-owner-v1.json'),JSON.stringify({schemaVersion:'pansphaira.workspace-offer/local-synthetic-v1',tenantId,instanceId:identity.instanceId,generation:identity.generation}),{mode:0o600,flag:'wx'});}});
 try{const p=f.page,btn=name=>p.getByRole('button',{name,exact:true});await p.goto(f.tls.origin+'/t/'+tenantId+'/bootstrap');await p.getByLabel('Kurzlebiger einmaliger Besitz- oder Wiederanmeldenachweis',{exact:true}).fill(f.grants[0].grant.proof);await p.locator('form button').click();await p.getByRole('link',{name:'Fortsetzen — gespeicherten Entwurf öffnen',exact:true}).click();await btn('Administration — geschützt').click();await p.locator('[data-backend="administration"][data-outcome="READBACK_RECEIVED"]').waitFor();await btn('Lokalen Angebotsentwurf prüfen').waitFor();assert.equal(await btn('Bestehenden synthetischen Fachproposal nur vorbereiten').isDisabled(),true);await btn('Lokalen Angebotsentwurf prüfen').click();await p.getByText('Keine Position → SYN-CLIP · 3 Stück zu 125 Cent EUR',{exact:true}).waitFor();const path=join(f.root,'existing-product','local-offer','pan453-owned-v2'),fs=await import('node:fs');assert.equal(fs.existsSync(join(path,'offer-draft-line-v1.json')),false);assert.equal(await btn('Genau diese Entwurfsposition speichern').isDisabled(),true);await p.getByLabel('Diese Angebotsposition mit diesen Quellen einmalig freigeben',{exact:true}).check();await btn('Genau diese Entwurfsposition speichern').click();await p.getByText('Speicherantwort ist kein Nachweis. Position unabhängig lesen.',{exact:true}).waitFor();await p.reload();await btn('Gespeicherte Entwurfsposition lesen').click();await p.getByText('Gespeicherte Position: SYN-CLIP · 3 Stück zu 125 Cent EUR',{exact:true}).waitFor();const read=name=>JSON.parse(fs.readFileSync(join(path,name),'utf8')),row=read('offer-draft-line-v1.json');assert.deepEqual([row.id,row.line.position,row.line.article,row.line.quantity,row.line.unitPriceMinor,row.line.currency],['SYN-OFFER-01/1',1,'SYN-CLIP',3,125,'EUR']);for(const ref of [row.line.request,row.line.catalog])await p.getByText(ref.ref+' · '+ref.digest,{exact:true}).waitFor();const requests=[],bytes=name=>fs.readFileSync(join(path,name),'utf8'),files=['offer-draft-line-v1.json','effects.json','approvals.json'],before=files.map(bytes);p.on('request',r=>{if(r.url().endsWith('/administration/approval'))requests.push(r.postDataJSON().operation);});
  for(const [kind,label] of [['request','Anfragezeile öffnen'],['catalog','Katalogartikel öffnen']]){const b=btn(label);assert.equal(await b.count(),1,label);await b.focus();await p.keyboard.press('Enter');const detail=p.getByRole('group',{name:'Originalquelle der gespeicherten Position'});await detail.getByText(row.line[kind].ref+' · '+row.line[kind].digest,{exact:true}).waitFor();await detail.getByText(kind==='request'?'Anfrage: SYN-CLIP · 3 Stück':'Katalog: SYN-CLIP · 125 Cent EUR',{exact:true}).waitFor();await detail.getByText('Gespeicherte Entscheidung: SYN-CLIP · 3 Stück zu 125 Cent EUR',{exact:true}).waitFor();assert.ok(await detail.evaluate(e=>e===document.activeElement));}
  assert.deepEqual(files.map(bytes),before);assert.deepEqual(requests,['REQUEST_SOURCE','CATALOG_SOURCE']);
  // Controlled loss of the stored binding after render; never fall back to the catalog constant.
  const changed=structuredClone(row);changed.line.catalog.digest='0'.repeat(64);fs.writeFileSync(join(path,files[0]),JSON.stringify(changed));await btn('Katalogartikel öffnen').press('Enter');await p.getByText('Originalquelle für diese Position nicht nachweisbar.',{exact:true}).waitFor();assert.equal(await p.getByText('Katalog: SYN-CLIP · 125 Cent EUR',{exact:true}).count(),0);assert.deepEqual(files.slice(1).map(bytes),before.slice(1));assert.deepEqual(read(files[0]),changed);
  assert.equal(Object.keys(read('effects.json').effects).length,1);assert.equal(f.requests.filter(r=>r.operation==='SAVE').length,1);assert.deepEqual(f.errors,[]);
 }finally{await f.close();}
});
test('704 pause before offer mutation, inspect the stored proposal, return and resume before saving',async()=>{
 const tenantId='panskys-zoo-demo',f=await processBrowserFixture562({tenantId,prepareInstance({root,identity}){writeFileSync(join(root,'workspace-offer-owner-v1.json'),JSON.stringify({schemaVersion:'pansphaira.workspace-offer/local-synthetic-v1',tenantId,instanceId:identity.instanceId,generation:identity.generation}),{mode:0o600,flag:'wx'});}});
 try{const p=f.page,btn=name=>p.getByRole('button',{name,exact:true});await p.goto(f.tls.origin+'/t/'+tenantId+'/bootstrap');await p.getByLabel('Kurzlebiger einmaliger Besitz- oder Wiederanmeldenachweis',{exact:true}).fill(f.grants[0].grant.proof);await p.locator('form button').click();await p.getByRole('link',{name:'Fortsetzen — gespeicherten Entwurf öffnen',exact:true}).click();await btn('Administration — geschützt').click();await p.locator('[data-backend="administration"][data-outcome="READBACK_RECEIVED"]').waitFor();await btn('Lokalen Angebotsentwurf prüfen').waitFor();assert.equal(await btn('Bestehenden synthetischen Fachproposal nur vorbereiten').isDisabled(),true);await btn('Lokalen Angebotsentwurf prüfen').click();await p.getByText('Keine Position → SYN-CLIP · 3 Stück zu 125 Cent EUR',{exact:true}).waitFor();const path=join(f.root,'existing-product','local-offer','pan453-owned-v2'),fs=await import('node:fs');assert.equal(fs.existsSync(join(path,'offer-draft-line-v1.json')),false);assert.equal(await btn('Genau diese Entwurfsposition speichern').isDisabled(),true);const stale=await f.context.newPage();await stale.goto(f.tls.origin+'/t/'+tenantId+'/workspace');await stale.getByRole('button',{name:'Administration — geschützt',exact:true}).click();await stale.getByRole('button',{name:'Gespeicherte Entwurfsposition lesen',exact:true}).click();await stale.getByText(/^Keine Position →/).waitFor();await stale.getByLabel('Diese Angebotsposition mit diesen Quellen einmalig freigeben',{exact:true}).check();assert.equal(await btn('Vor dem Speichern pausieren').count(),1,'regular proposal has no pause transition');await btn('Vor dem Speichern pausieren').click();await p.getByText('Neue Aktionen sind angehalten.',{exact:true}).waitFor();await stale.getByRole('button',{name:'Genau diese Entwurfsposition speichern',exact:true}).click();await stale.getByText('Entwurf nicht bestätigt. Nur unabhängig lesen, nicht erneut speichern.',{exact:true}).waitFor();assert.equal(fs.existsSync(join(path,'offer-draft-line-v1.json')),false);assert.equal(Object.keys(JSON.parse(fs.readFileSync(join(path,'approvals.json'),'utf8')).decisions).length,0);await stale.close();await btn('Aufgezeichnete Vorschlagsquellen lesen').click();const saved=Object.values(JSON.parse(fs.readFileSync(join(path,'approvals.json'),'utf8')).proposals)[0];await p.getByText('Historischer Vorschlag · '+saved.proposalDigest,{exact:true}).waitFor();for(const source of [saved.businessDiff.after.request,saved.businessDiff.after.catalog])await p.getByText(source.ref+' · '+source.digest,{exact:true}).waitFor();assert.equal(await btn('Genau diese Entwurfsposition speichern').isDisabled(),true);await btn('Zum aktuellen Vorschlag').click();await p.getByText(/^Keine Position →/).waitFor();assert.equal(fs.existsSync(join(path,'offer-draft-line-v1.json')),false);assert.equal(await btn('Genau diese Entwurfsposition speichern').isDisabled(),true);await btn('Neue Aktionen ausdrücklich fortsetzen').click();await p.getByText('Aktueller Vorschlag nach Wiederaufnahme.',{exact:true}).waitFor();assert.equal(await btn('Genau diese Entwurfsposition speichern').isDisabled(),true);await p.getByLabel('Diese Angebotsposition mit diesen Quellen einmalig freigeben',{exact:true}).check();await btn('Genau diese Entwurfsposition speichern').click();await p.getByText('Speicherantwort ist kein Nachweis. Position unabhängig lesen.',{exact:true}).waitFor();await p.reload();await btn('Gespeicherte Entwurfsposition lesen').click();await p.getByText('Gespeicherte Position: SYN-CLIP · 3 Stück zu 125 Cent EUR',{exact:true}).waitFor();const read=name=>JSON.parse(fs.readFileSync(join(path,name),'utf8')),row=read('offer-draft-line-v1.json');assert.deepEqual([row.id,row.line.position,row.line.article,row.line.quantity,row.line.unitPriceMinor,row.line.currency],['SYN-OFFER-01/1',1,'SYN-CLIP',3,125,'EUR']);for(const ref of [row.line.request,row.line.catalog])await p.getByText(ref.ref+' · '+ref.digest,{exact:true}).waitFor();assert.equal(Object.keys(read('effects.json').effects).length,1);assert.equal(f.requests.filter(r=>r.operation==='SAVE').length,1);assert.deepEqual(f.errors,[]);
 }finally{await f.close();}
});
test('704 failed proposal checkpoint cannot publish an incomplete proposal across restart',async()=>{
 const tenantId='panskys-zoo-demo',f=await processBrowserFixture562({tenantId,prepareInstance({root,identity}){writeFileSync(join(root,'workspace-offer-owner-v1.json'),JSON.stringify({schemaVersion:'pansphaira.workspace-offer/local-synthetic-v1',tenantId,instanceId:identity.instanceId,generation:identity.generation}),{mode:0o600,flag:'wx'});}});
 try{const p=f.page,btn=name=>p.getByRole('button',{name,exact:true}),fs=await import('node:fs'),{DatabaseSync}=await import('node:sqlite');
 const enter=async()=>{await p.goto(f.tls.origin+'/t/'+tenantId+'/bootstrap');await p.getByLabel('Kurzlebiger einmaliger Besitz- oder Wiederanmeldenachweis',{exact:true}).fill(f.grants.at(-1).grant.proof);await p.locator('form button').click();await p.getByRole('link',{name:'Fortsetzen — gespeicherten Entwurf öffnen',exact:true}).click();await btn('Administration — geschützt').click();await btn('Lokalen Angebotsentwurf prüfen').waitFor();};
 const restart=async()=>{await btn('Abmelden').click();await p.getByRole('heading',{name:'Abgemeldet',exact:true}).waitFor();await f.restart();await enter();};const path=join(f.root,'existing-product/local-offer/pan453-owned-v2'),dbpath=join(f.root,'existing-product/native-ui-displays-v2/resource-budget.sqlite');const withDb=fn=>{const db=new DatabaseSync(dbpath);try{return fn(db);}finally{db.close();}};
 const prepare=async()=>{const [r]=await Promise.all([p.waitForResponse(r=>r.url().endsWith('/administration/approval')&&r.request().postDataJSON().operation==='PREPARE'),btn('Lokalen Angebotsentwurf prüfen').click()]);return {status:r.status(),body:r.ok()?await r.json():null};};const state=()=>{const file=join(path,'approvals.json'),approvals=fs.existsSync(file)?JSON.parse(readFileSync(file,'utf8')):{proposals:{},decisions:{}};return {proposals:Object.values(approvals.proposals),decisions:Object.keys(approvals.decisions),events:withDb(db=>db.prepare('SELECT bytes FROM workspace_ui_context_outbox_v1 ORDER BY seq').all().map(r=>JSON.parse(r.bytes)).filter(e=>e.payload.resourceRefs?.offer)),position:fs.existsSync(join(path,'offer-draft-line-v1.json')),effects:fs.existsSync(join(path,'effects.json'))?Object.keys(JSON.parse(readFileSync(join(path,'effects.json'),'utf8')).effects):[]};};
 await enter();withDb(db=>db.exec("CREATE TRIGGER review_checkpoint_failure BEFORE INSERT ON workspace_ui_tasks_v2 BEGIN SELECT RAISE(ABORT,'controlled checkpoint write failure'); END"));assert.equal((await prepare()).status,503);await restart();assert.deepEqual(state(),{proposals:[],decisions:[],events:[],position:false,effects:[]});await btn('Gespeicherte Entwurfsposition lesen').click();await p.getByText('Keine gespeicherte Entwurfsposition.',{exact:true}).waitFor();assert.ok(await btn('Genau diese Entwurfsposition speichern').isDisabled());withDb(db=>db.exec('DROP TRIGGER review_checkpoint_failure'));
 const retry=await prepare();assert.equal(retry.status,200);assert.equal(retry.body.phase,'PENDING');const before=state();await restart();assert.deepEqual(state(),before);assert.equal((await prepare()).body.proposalDigest,retry.body.proposalDigest);assert.deepEqual(state(),before);assert.equal(before.proposals.length,1);const [proposal]=before.proposals;assert.equal(proposal.proposalDigest,retry.body.proposalDigest);assert.deepEqual(before.events.map(e=>e.kind),['INTENT_ACCEPTED','INTENT_COMPLETED']);for(const e of before.events)assert.deepEqual(e.payload.resourceRefs.offer,{proposalDigest:proposal.proposalDigest,actionDigest:proposal.actionDigest});assert.equal(before.events[0].taskId,before.events[1].taskId);assert.deepEqual([before.decisions,before.effects,before.position],[[],[],false]);console.log('checkpoint failure 503; restart: 0 proposals/0 events; explicit retry 200/PENDING; reopened: 1 proposal/2 bound events/0 decisions/0 effects');
 }finally{await f.close();}
});
test('704 explicit prepare reuses only the complete matching signed checkpoint after publication failure',async()=>{
 const tenantId='panskys-zoo-demo',f=await processBrowserFixture562({tenantId,prepareInstance({root,identity}){writeFileSync(join(root,'workspace-offer-owner-v1.json'),JSON.stringify({schemaVersion:'pansphaira.workspace-offer/local-synthetic-v1',tenantId,instanceId:identity.instanceId,generation:identity.generation}),{mode:0o600,flag:'wx'});}});
 try{const p=f.page,btn=name=>p.getByRole('button',{name,exact:true}),fs=await import('node:fs'),{DatabaseSync}=await import('node:sqlite');
 const enter=async()=>{await p.goto(f.tls.origin+'/t/'+tenantId+'/bootstrap');await p.getByLabel('Kurzlebiger einmaliger Besitz- oder Wiederanmeldenachweis',{exact:true}).fill(f.grants.at(-1).grant.proof);await p.locator('form button').click();await p.getByRole('link',{name:'Fortsetzen — gespeicherten Entwurf öffnen',exact:true}).click();await btn('Administration — geschützt').click();await btn('Lokalen Angebotsentwurf prüfen').waitFor();};
 const restart=async()=>{await btn('Abmelden').click();await p.getByRole('heading',{name:'Abgemeldet',exact:true}).waitFor();await f.restart();await enter();};const path=join(f.root,'existing-product/local-offer/pan453-owned-v2'),dbpath=join(f.root,'existing-product/native-ui-displays-v2/resource-budget.sqlite');const withDb=fn=>{const db=new DatabaseSync(dbpath);try{return fn(db);}finally{db.close();}};
 const prepare=async()=>{const [r]=await Promise.all([p.waitForResponse(r=>r.url().endsWith('/administration/approval')&&r.request().postDataJSON().operation==='PREPARE'),btn('Lokalen Angebotsentwurf prüfen').click()]);return {status:r.status(),body:r.ok()?await r.json():null};};const state=()=>{const file=join(path,'approvals.json'),approvals=fs.existsSync(file)?JSON.parse(readFileSync(file,'utf8')):{proposals:{},decisions:{}};return {proposals:Object.values(approvals.proposals),decisions:Object.keys(approvals.decisions),events:withDb(db=>db.prepare('SELECT bytes FROM workspace_ui_context_outbox_v1 ORDER BY seq').all().map(r=>JSON.parse(r.bytes)).filter(e=>e.payload.resourceRefs?.offer)),position:fs.existsSync(join(path,'offer-draft-line-v1.json')),effects:fs.existsSync(join(path,'effects.json'))?Object.keys(JSON.parse(readFileSync(join(path,'effects.json'),'utf8')).effects):[]};};
 await enter();const tmp=join(path,'approvals.json.tmp');fs.mkdirSync(tmp);assert.equal((await prepare()).status,503);fs.rmdirSync(tmp);const orphan=state();assert.deepEqual([orphan.proposals.length,orphan.events.length,orphan.decisions.length,orphan.effects.length,orphan.position],[0,2,0,0,false]);await restart();await btn('Gespeicherte Entwurfsposition lesen').click();await p.getByText('Keine gespeicherte Entwurfsposition.',{exact:true}).waitFor();assert.deepEqual(state(),orphan);
 const id=orphan.events[0].taskId,hash=x=>createHash('sha256').update(x).digest('hex'),{createHash}=await import('node:crypto'),{canonicalJson}=await import('../../demo/runtime/enforcement-gate.mjs');const rows=()=>withDb(db=>db.prepare('SELECT * FROM workspace_ui_context_outbox_v1 WHERE task_id=? ORDER BY seq').all(id)),original=rows(),ids=original.map(r=>[r.event_key,hash(r.bytes)]);assert.equal(ids.length,2);
 // Replace only the stored command's action binding, with a matching row hash.
 const row=withDb(db=>db.prepare('SELECT original_command,request_digest FROM workspace_ui_tasks_v2 WHERE command_id=?').get(id)),wrong=JSON.parse(row.original_command);wrong.arguments.actionDigest='0'.repeat(64);const setCommand=(bytes,digest)=>withDb(db=>db.prepare('UPDATE workspace_ui_tasks_v2 SET original_command=?,request_digest=? WHERE command_id=?').run(bytes,digest,id));setCommand(canonicalJson(wrong),hash(canonicalJson(wrong)));assert.ok((await prepare()).status>=400);assert.deepEqual(state(),orphan);setCommand(row.original_command,row.request_digest);
 // A surviving intent without its authentic completion must also fail; restore
 // only the original fixture bytes before exercising the positive retry.
 const last=original[1];withDb(db=>db.prepare('DELETE FROM workspace_ui_context_outbox_v1 WHERE principal_digest=? AND seq=?').run(last.principal_digest,last.seq));assert.ok((await prepare()).status>=400);assert.deepEqual(rows(),original.slice(0,1));assert.deepEqual(state().proposals,[]);withDb(db=>db.prepare('INSERT INTO workspace_ui_context_outbox_v1(principal_digest,seq,event_key,task_id,task_revision,kind,privacy_epoch,bytes,signature) VALUES(?,?,?,?,?,?,?,?,?)').run(last.principal_digest,last.seq,last.event_key,last.task_id,last.task_revision,last.kind,last.privacy_epoch,last.bytes,last.signature));
 const good=await prepare();assert.equal(good.status,200);assert.equal(good.body.phase,'PENDING');assert.equal(good.body.proposalDigest,orphan.events[0].payload.resourceRefs.offer.proposalDigest);await restart();assert.equal((await prepare()).body.proposalDigest,good.body.proposalDigest);const final=state();assert.equal(final.proposals.length,1);assert.equal(final.proposals[0].proposalDigest,good.body.proposalDigest);assert.deepEqual(rows(),original);assert.deepEqual([final.decisions,final.effects,final.position],[[],[],false]);console.log(JSON.stringify({checkpointIdsAndDigests:ids,proposals:1,decisions:0,effects:0,position:false}));
 }finally{await f.close();}
});
test('704 AC03 scrub and play recorded proposal steps before the one offer write',async()=>{
 const tenantId='panskys-zoo-demo',f=await processBrowserFixture562({tenantId,prepareInstance({root,identity}){writeFileSync(join(root,'workspace-offer-owner-v1.json'),JSON.stringify({schemaVersion:'pansphaira.workspace-offer/local-synthetic-v1',tenantId,instanceId:identity.instanceId,generation:identity.generation}),{mode:0o600,flag:'wx'});}});
 try{const p=f.page,btn=name=>p.getByRole('button',{name,exact:true});await p.goto(f.tls.origin+'/t/'+tenantId+'/bootstrap');await p.getByLabel('Kurzlebiger einmaliger Besitz- oder Wiederanmeldenachweis',{exact:true}).fill(f.grants[0].grant.proof);await p.locator('form button').click();await p.getByRole('link',{name:'Fortsetzen — gespeicherten Entwurf öffnen',exact:true}).click();await btn('Administration — geschützt').click();await p.locator('[data-backend="administration"][data-outcome="READBACK_RECEIVED"]').waitFor();await btn('Lokalen Angebotsentwurf prüfen').waitFor();assert.equal(await btn('Bestehenden synthetischen Fachproposal nur vorbereiten').isDisabled(),true);await btn('Lokalen Angebotsentwurf prüfen').click();await p.getByText('Keine Position → SYN-CLIP · 3 Stück zu 125 Cent EUR',{exact:true}).waitFor();const path=join(f.root,'existing-product','local-offer','pan453-owned-v2'),fs=await import('node:fs');assert.equal(fs.existsSync(join(path,'offer-draft-line-v1.json')),false);assert.equal(await btn('Genau diese Entwurfsposition speichern').isDisabled(),true);await btn('Vor dem Speichern pausieren').click();await p.getByText('Neue Aktionen sind angehalten.',{exact:true}).waitFor();await btn('Aufgezeichnete Vorschlagsquellen lesen').click();const saved=Object.values(JSON.parse(fs.readFileSync(join(path,'approvals.json'),'utf8')).proposals)[0],rec=p.locator('[data-workspace-task-history]').filter({hasText:saved.proposalDigest});await rec.waitFor();const measure=()=>({position:fs.existsSync(join(path,'offer-draft-line-v1.json')),effects:fs.existsSync(join(path,'effects.json'))?Object.keys(JSON.parse(fs.readFileSync(join(path,'effects.json'),'utf8')).effects).length:0});const zero={position:false,effects:0};assert.deepEqual(measure(),zero);const {DatabaseSync}=await import('node:sqlite');const db=new DatabaseSync(join(f.root,'existing-product/native-ui-displays-v2/resource-budget.sqlite'),{readOnly:true});let rows;try{rows=db.prepare('SELECT seq,kind,bytes FROM workspace_ui_context_outbox_v1 ORDER BY seq').all().filter(r=>JSON.parse(r.bytes).payload.resourceRefs?.offer?.proposalDigest===saved.proposalDigest);}finally{db.close();}assert.deepEqual(rows.map(r=>r.kind),['INTENT_ACCEPTED','INTENT_COMPLETED']);const sels=rec.getByLabel('Aufgezeichnete Ownersequenz'),seen=[];p.on('request',r=>{if(r.url().endsWith('/administration/approval'))seen.push(r.postDataJSON());});
  await sels.selectOption(String(rows[1].seq));await btn('Historie lesen').click();await rec.getByText('Aufgezeichneter Schritt '+rows[1].seq+' · INTENT_COMPLETED',{exact:true}).waitFor();assert.deepEqual(measure(),zero);await sels.selectOption(String(rows[0].seq));await btn('Historie abspielen').click();await rec.getByText('Ende der Wiedergabe',{exact:true}).waitFor();assert.deepEqual(measure(),zero);await btn('Zum aktuellen Vorschlag').click();await p.getByText(/^Keine Position →/).waitFor();assert.deepEqual(seen.map(r=>r.operation),['OFFER_STEP','OFFER_STEP','OFFER_STEP','CURRENT']);for(const [i,r] of seen.slice(0,3).entries()){const event=rows[[1,0,1][i]];assert.equal(r.ownerSeq,event.seq);assert.equal(r.expectedProposalDigest,saved.proposalDigest);assert.equal(r.eventDigest,(await import('node:crypto')).createHash('sha256').update(event.bytes).digest('hex'));}await btn('Neue Aktionen ausdrücklich fortsetzen').click();await p.getByText('Aktueller Vorschlag nach Wiederaufnahme.',{exact:true}).waitFor();assert.deepEqual(measure(),zero);await p.getByLabel('Diese Angebotsposition mit diesen Quellen einmalig freigeben',{exact:true}).check();await btn('Genau diese Entwurfsposition speichern').press('Enter');await p.getByText('Speicherantwort ist kein Nachweis. Position unabhängig lesen.',{exact:true}).waitFor();const final=measure();assert.deepEqual(final,{position:true,effects:1});const result=JSON.parse(fs.readFileSync(join(path,'offer-draft-line-v1.json'),'utf8'));assert.deepEqual(result.line,saved.businessDiff.after);assert.equal(seen.filter(r=>r.operation==='SAVE').length,1);console.log(JSON.stringify({proposal:saved.proposalDigest,recorded:rows.map(r=>[r.seq,r.kind]),scrubAndPlayback:seen.filter(r=>r.operation==='OFFER_STEP').map(r=>r.ownerSeq),beforeSave:zero,afterSave:final,target:result.id}));
 }finally{await f.close();}
});
test('704 opened Taskverlauf owns the selected offer receipt and returns focus on current read',async()=>{
 const tenantId='panskys-zoo-demo',f=await processBrowserFixture562({tenantId,prepareInstance({root,identity}){writeFileSync(join(root,'workspace-offer-owner-v1.json'),JSON.stringify({schemaVersion:'pansphaira.workspace-offer/local-synthetic-v1',tenantId,instanceId:identity.instanceId,generation:identity.generation}),{mode:0o600,flag:'wx'});}});
 try{const p=f.page,btn=name=>p.getByRole('button',{name,exact:true});await p.goto(f.tls.origin+'/t/'+tenantId+'/bootstrap');await p.getByLabel('Kurzlebiger einmaliger Besitz- oder Wiederanmeldenachweis',{exact:true}).fill(f.grants[0].grant.proof);await p.locator('form button').click();await p.getByRole('link',{name:'Fortsetzen — gespeicherten Entwurf öffnen',exact:true}).click();await btn('Administration — geschützt').click();await p.locator('[data-backend="administration"][data-outcome="READBACK_RECEIVED"]').waitFor();await btn('Lokalen Angebotsentwurf prüfen').waitFor();assert.equal(await btn('Bestehenden synthetischen Fachproposal nur vorbereiten').isDisabled(),true);await btn('Lokalen Angebotsentwurf prüfen').click();await p.getByText('Keine Position → SYN-CLIP · 3 Stück zu 125 Cent EUR',{exact:true}).waitFor();const path=join(f.root,'existing-product','local-offer','pan453-owned-v2'),fs=await import('node:fs');assert.equal(fs.existsSync(join(path,'offer-draft-line-v1.json')),false);assert.equal(await btn('Genau diese Entwurfsposition speichern').isDisabled(),true);await btn('Vor dem Speichern pausieren').click();await p.getByText('Neue Aktionen sind angehalten.',{exact:true}).waitFor();
  const saved=Object.values(JSON.parse(fs.readFileSync(join(path,'approvals.json'),'utf8')).proposals)[0],digest=saved.proposalDigest,label='Historischer Vorschlag · '+digest,region=p.locator('[data-workspace-task-history]'),area=p.getByRole('region',{name:'Lokaler synthetischer Angebotsentwurf'}),seen=[];p.on('request',r=>{if(r.url().endsWith('/administration/approval')){const b=r.postDataJSON();seen.push([b.operation,b.expectedProposalDigest]);}});
  const existing=await region.count()?await region.elementHandle():null;await btn('Aufgezeichnete Vorschlagsquellen lesen').click();await p.getByText(label,{exact:true}).waitFor();assert.equal(await region.getByText(label,{exact:true}).count(),1,'selected proposal proof belongs inside the opened Taskverlauf');assert.equal(await area.getByText(label,{exact:true}).count(),0);assert.ok(existing);assert.ok(await existing.evaluate(e=>e.isConnected&&e.contains(document.activeElement)));assert.equal(await region.isVisible(),true);assert.ok(await region.evaluate(e=>e.contains(document.activeElement)));for(const source of [saved.businessDiff.after.request,saved.businessDiff.after.catalog])await region.getByText(source.ref+' · '+source.digest,{exact:true}).waitFor();await region.getByRole('button',{name:'Zum aktuellen Vorschlag',exact:true}).press('Enter');await area.getByText(/^Keine Position →/).waitFor();assert.ok(await area.evaluate(e=>e.contains(document.activeElement)));assert.equal(await region.getByText(label,{exact:true}).count(),0);assert.deepEqual(seen,[['HISTORY',digest],['CURRENT',digest]]);assert.equal(await btn('Genau diese Entwurfsposition speichern').isDisabled(),true);assert.equal(fs.existsSync(join(path,'offer-draft-line-v1.json')),false);assert.equal(Object.keys(JSON.parse(fs.readFileSync(join(path,'approvals.json'),'utf8')).decisions).length,0);
 }finally{await f.close();}
});
test('Bootstrap exit before READY exposes only bounded launch diagnostics',async()=>{
 await assert.rejects(processBrowserFixture562({proofTtlMs:0}),error=>{assert.match(error.message,/^ACTUAL_BOOTSTRAP_PROCESS_EXIT_BEFORE_READY mode=FIRST phase=COMPOSE reason=HOSTED_BOOTSTRAP_OWNER_DENIED exit=2 signal=NONE$/);return true;});
});
test('regular workspace maps one owner-selected synthetic stock source to the local analysis view',async()=>{
 const {execFileSync}=await import('node:child_process');const {DatabaseSync}=await import('node:sqlite');const {createHash}=await import('node:crypto');
 let source,expected,history;const rows=()=>{const db=new DatabaseSync(join(source,'target.sqlite'),{readOnly:true});try{return db.prepare('SELECT revision,event FROM pan515_events ORDER BY revision').all();}finally{db.close();}};
 const f=await processBrowserFixture562({prepareInstance({root,identity}){
  source=join(root,'pan472-owned-v1');const run=(action,...args)=>execFileSync(process.execPath,['scripts/run-pan515-trade-state.mjs',action,'--root',source,'--owner','LOCAL_SYNTHETIC_OWNER',...args],{stdio:['ignore','pipe','pipe']});
  run('prepare','--case','COMMON-TRADE-01');run('apply-common');history=rows();const cutoff='2026-06-30T23:59:59+02:00';const events=history.map(r=>JSON.parse(r.event)).filter(e=>Date.parse(e.effectiveAt)<=Date.parse(cutoff));assert.ok(events.every(e=>e.articleId==='ARTICLE-A'&&e.warehouseId==='WH-01'&&e.unit==='STK'));
  expected={quantity:events.reduce((a,e)=>a+e.movementDelta,0),unit:events[0].unit,revision:events.at(-1).revision};assert.deepEqual(expected,{quantity:2,unit:'STK',revision:4});
  const db=new DatabaseSync(join(source,'target.sqlite'),{readOnly:true});let binding;try{binding=db.prepare('SELECT binding FROM pan515_binding WHERE id=1').get().binding;}finally{db.close();}
  writeFileSync(join(root,'workspace-stock-owner-v1.json'),JSON.stringify({schemaVersion:'pansphaira.workspace-stock/local-common-trade-read/v1',tenantId:identity.tenantId,instanceId:identity.instanceId,generation:identity.generation,bindingDigest:createHash('sha256').update(binding).digest('hex')}),{mode:0o600,flag:'wx'});
 }});try{
  const p=f.page;await login(p,f,f.grants[0].grant);await p.getByRole('link',{name:'Fortsetzen — gespeicherten Entwurf öffnen',exact:true}).click();
  const stock=p.getByRole('button',{name:'Gebundene Bestandsanalyse — nur lesen',exact:true});await p.locator('[id="shell.context-selection"][data-state="CURRENT_CONTEXT"]').waitFor({state:'attached'});assert.equal(await stock.count(),1,'REGULAR_STOCK_BINDING_MISSING');
  for(const width of [1440,390]){await p.setViewportSize({width,height:900});const [wire]=await Promise.all([p.waitForResponse(r=>r.url().endsWith('/workspace/analysis')&&r.request().method()==='POST'),stock.press('Enter')]);assert.equal(wire.status(),200);const v=await wire.json();assert.equal(v.binding.tenantId,f.identity.tenantId);assert.equal(v.source.snapshot.nativeRevision,expected.revision);const row=p.locator('tr[data-analysis-key="physical"] td');await row.first().waitFor();assert.equal(await row.nth(1).innerText(),String(expected.quantity));assert.equal(await row.nth(2).innerText(),expected.unit);const main=p.locator('main');assert.match(await main.innerText(),/articleId=ARTICLE-A/);assert.match(await main.innerText(),/warehouseId=WH-01/);assert.equal(await main.getByText('Native Quellrevision',{exact:true}).locator('xpath=following-sibling::dd[1]').innerText(),String(expected.revision));
   await row.nth(2).scrollIntoViewIfNeeded();await capture562(p,'regular-stock-'+width,{source:'COMMON-TRADE-01',...expected});
   const physical=v.rows.find(r=>r.key==='physical');assert.deepEqual({quantity:physical.value,unit:physical.unit,revision:v.source.snapshot.nativeRevision},expected);writeFileSync(join(process.env.PAN562_BROWSER_EVIDENCE,'stock-source-wire-'+width+'.json'),JSON.stringify({width,source:{caseId:'COMMON-TRADE-01',cutoff:v.source.snapshot.asOf,...expected},wire:{status:wire.status(),grain:v.source.grain,physical,revision:v.source.snapshot.nativeRevision},display:{quantity:await row.nth(1).innerText(),unit:await row.nth(2).innerText()}},null,2));await p.getByRole('button',{name:'Administration — geschützt',exact:true}).press('Enter');await p.locator('[data-backend="administration"][data-outcome="READBACK_RECEIVED"]').waitFor();}
  const area=p.locator('.workspace-surfaces');const [catalog]=await Promise.all([p.waitForResponse(r=>r.url().endsWith('/workspace/surfaces/catalog')),area.getByRole('button',{name:'Flächen und Quellen aktualisieren',exact:true}).click()]);assert.ok(!(await catalog.json()).routes.some(r=>r.kind==='ANALYSIS'));await area.getByText('Keine Analysequelle für die Zweitfläche freigegeben.',{exact:true}).waitFor();assert.deepEqual(rows(),history);assert.deepEqual(f.errors,[]);
 }finally{await f.close();}
});
test('P0 standalone analysis availability comes from the native catalog, not a zero metric or a KS pairing',async()=>{
 const f=await processBrowserFixture562();try{
  const p=f.page;await login(p,f,f.grants[0].grant);await p.getByRole('link',{name:'Fortsetzen — gespeicherten Entwurf öffnen',exact:true}).press('Enter');
  const area=p.locator('.workspace-surfaces');await area.locator('[id="surface.route"] option').first().waitFor({state:'attached'});
  for(const width of [1440,390]){
   await p.setViewportSize({width,height:900});const [wire]=await Promise.all([p.waitForResponse(r=>r.url().endsWith('/workspace/surfaces/catalog')),area.getByRole('button',{name:'Flächen und Quellen aktualisieren',exact:true}).press('Enter')]);
   assert.equal(wire.status(),200);assert.equal(wire.request().method(),'POST');const {routes}=await wire.json();assert.ok(routes.some(r=>r.kind==='MONITOR'));assert.ok(!routes.some(r=>r.kind==='ANALYSIS'));
   const note=area.getByText('Keine bestätigte Analysequelle. Der Bestandswert ist unbekannt, nicht null.',{exact:true});await note.waitFor();await note.scrollIntoViewIfNeeded();await capture562(p,'analysis-source-unknown-'+width,{source:'native-surface-catalog',analysisRoute:false});
  }
  assert.equal(await p.locator('[id="surface.target"] option').count(),0);const b=p.getByRole('button',{name:'Administration — geschützt',exact:true});await b.press('Enter');await p.locator('[data-backend="administration"][data-outcome="READBACK_RECEIVED"]').waitFor();assert.ok(f.requests.some(r=>r.path.endsWith('/administration/read')&&r.operation==='READ'));assert.ok(!f.requests.some(r=>r.path.endsWith('/workspace/analysis')||r.path.endsWith('/surfaces/accept')));assert.deepEqual(f.errors,[]);assert.equal(await p.evaluate(async()=> (await fetch('/t/tenant-a/workspace/analysis',{method:'POST',headers:{'content-type':'application/json'},body:'{}'})).status),404);
 }finally{await f.close();}
});
test('P0 catalog refresh commits only current complete reads; late success and failure cannot replace controls or focus',{timeout:45000},async()=>{
 const f=await processBrowserFixture562();let release;try{
  const p=f.page;await login(p,f,f.grants[0].grant);await p.getByRole('link',{name:'Fortsetzen — gespeicherten Entwurf öffnen',exact:true}).press('Enter');
  const a=p.locator('.workspace-surfaces'),help=a.locator('[id="surface.analysis-availability"]'),refresh=a.getByRole('button',{name:'Flächen und Quellen aktualisieren',exact:true});await refresh.press('Enter');await help.filter({hasText:'Keine bestätigte Analysequelle'}).waitFor();
  const opened=f.context.waitForEvent('page');await a.getByRole('button',{name:'Zweite Browserfläche öffnen'}).click();const second=await opened;await second.locator('[id="surface.route"] option').first().waitFor({state:'attached'});
  const path='**/workspace/surfaces/catalog',pending=()=>{let resolve;const promise=new Promise(r=>resolve=r);return{promise,resolve};};
  for(const scenario of ['old-error','old-success','context']){
   const first=pending(),allow=pending(),done=pending();release=allow.resolve;let count=0;
   await p.route(path,async route=>{const n=++count;if(n===1){const {forward549}=await import('../pan549/browser-fixture.mjs');const actual=await forward549(f,route);assert.equal(actual.status,200);first.resolve();await allow.promise;
    try{if(scenario==='old-error')await route.abort('failed');else await route.fulfill({status:actual.status,headers:actual.headers,body:actual.body});}finally{done.resolve();}}
    else if(scenario==='old-success')await route.abort('failed');else await route.continue();});
   const previousOptions=await a.locator('[id="surface.target"]').innerHTML();await refresh.press('Enter');await first.promise;assert.equal(await a.locator('[id="surface.target"]').innerHTML(),previousOptions,'No list or label changes before the catalog validates');
   if(scenario==='context'){await p.getByRole('button',{name:'Administration — geschützt',exact:true}).press('Enter');await p.locator('[data-backend="administration"][data-outcome="READBACK_RECEIVED"]').waitFor();}
   else {await refresh.press('Enter');if(scenario==='old-error')await a.locator('[id="surface.target"] option').first().waitFor({state:'attached'});else {await a.locator('[role=status]').first().filter({hasText:/Quellenkatalog nicht bestätigt/}).waitFor();assert.equal(await help.innerText(),'');assert.ok(await a.getByRole('button',{name:'Auf Zielfläche anzeigen'}).isDisabled());}}
   const input=a.getByLabel('Auftrag für den Einrichtungsmonitor',{exact:true});await input.focus();
   const snapshot=()=>a.evaluate(node=>{const pick=id=>node.querySelector('[id="surface.'+id+'"]');return{targets:pick('target').innerHTML,target:pick('target').value,routes:pick('route').innerHTML,route:pick('route').value,help:pick('analysis-availability').textContent,status:node.querySelector('[role=status]').textContent,state:node.dataset.state,label:pick('name').value,focus:document.activeElement.id};});
   const before=await snapshot(),targetNode=await a.locator('[id="surface.route"] option').first().elementHandle();const terminal=p.waitForEvent(scenario==='old-error'?'requestfailed':'requestfinished',r=>r.url().endsWith('/surfaces/catalog'));allow.resolve();await Promise.all([terminal,done.promise]);await p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));assert.deepEqual(await snapshot(),before,scenario);assert.ok(await targetNode.evaluate(n=>n.isConnected),scenario+' replaced options');await p.unroute(path);release=null;
  }
  assert.deepEqual(f.errors,[]);assert.ok(!f.requests.some(r=>r.path.endsWith('/surfaces/accept')));
 }finally{release?.();await f.close();}
});
test('P0 regular bootstrap: read original model-free monitor task and revision after reload without another acceptance',{timeout:45000},async()=>{
 const f=await processBrowserFixture562();try{
  const p=f.page;await login(p,f,f.grants[0].grant);await p.getByRole('link',{name:'Fortsetzen — gespeicherten Entwurf öffnen',exact:true}).click();
  const area=p.locator('.workspace-surfaces');await area.locator('[id="surface.route"] option').first().waitFor({state:'attached'});
  const popup=f.context.waitForEvent('page');await area.getByRole('button',{name:'Zweite Browserfläche öffnen'}).click();const target=await popup;
  await target.locator('[id="surface.route"] option').first().waitFor({state:'attached'});await area.getByRole('button',{name:'Flächen und Quellen aktualisieren'}).click();await area.locator('[id="surface.target"] option').first().waitFor({state:'attached'});
  const response=op=>p.waitForResponse(res=>res.url().endsWith('/workspace/surfaces/'+op),{timeout:5000});
  const entry=area.getByLabel('Auftrag für den Einrichtungsmonitor',{exact:true});await entry.fill('Dokument versenden');await entry.press('Enter');await area.locator('[role="status"]').first().filter({hasText:'Kein passender Monitorauftrag'}).waitFor();
  const pickerTarget=area.getByLabel('Zielfläche',{exact:true});await pickerTarget.selectOption(await target.locator('.workspace-surfaces').getAttribute('data-surface-id'));
  const textOrder=area.locator('[id="surface.monitor-intent"]');await textOrder.fill('Zeige das ausgewählte Dokument rechts');await textOrder.press('Enter');
  assert.equal(await area.getAttribute('data-state'),'SURFACE_INTENT_UNAVAILABLE');await area.getByRole('button',{name:'Auf Zielfläche anzeigen'}).click();
  assert.equal(await area.getAttribute('data-state'),'SURFACE_SELECTION_STALE');await textOrder.fill('');
  await entry.fill('Einrichtungsstatus anzeigen');await entry.press('Enter');await area.locator('[role="status"]').first().filter({hasText:'Noch nicht gesendet'}).waitFor();assert.equal(f.requests.filter(req=>req.path.endsWith('/surfaces/accept')).length,0);
  const [accepted]=await Promise.all([response('accept'),area.getByRole('button',{name:'Auf Zielfläche anzeigen'}).click()]);assert.equal(accepted.status(),200);const original=(await accepted.json()).originalCommand;
  assert.equal(original.routeId,'pan.setup.monitor.v2');await target.locator('.workspace-surfaces[data-delivery="RENDERED"]').waitFor();
  await Promise.all([response('catalog'),area.getByRole('button',{name:'Flächen und Quellen aktualisieren'}).click()]);
  await entry.press('Enter');
  const [second]=await Promise.all([response('accept'),area.getByRole('button',{name:'Auf Zielfläche anzeigen'}).click()]);const secondId=(await second.json()).originalCommand.commandId;assert.notEqual(secondId,original.commandId);
  await target.locator('.workspace-surfaces[data-delivery="RENDERED"][data-command-id="'+secondId+'"]').waitFor();await p.reload();await area.locator('[id="surface.route"] option').first().waitFor({state:'attached'});
  await area.locator('[role="status"]').first().filter({hasText:secondId}).waitFor();
  const picker=area.getByLabel('Gesendeten Auftrag auswählen',{exact:true});const [read]=await Promise.all([response('read'),picker.selectOption(original.commandId)]);assert.equal(await picker.locator('option').count(),2);
  await area.getByRole('status').first().filter({hasText:'Abgeschlossen: Das Zielfenster hat die Anzeige bestätigt.'}).waitFor();assert.equal(read.status(),200);const row=await read.json();assert.deepEqual(row.originalCommand,original);assert.equal(row.task.commandId,original.commandId);assert.equal(row.task.state,'COMPLETED');assert.equal(row.render.dataRevision,original.expectedRevision);assert.equal(row.task.executionAuthorityGranted,false);
  const status=area.locator('[role="status"]').first();await status.filter({hasText:original.commandId}).waitFor();assert.ok((await status.innerText()).includes('Taskrevision '+row.task.revision));assert.ok((await status.innerText()).includes(original.objectId+' · Quellenrevision '+original.expectedRevision));assert.equal(f.requests.filter(req=>req.path.endsWith('/surfaces/accept')).length,2);
  for(const width of [1440,390]){await p.setViewportSize({width,height:900});await status.scrollIntoViewIfNeeded();const box=await status.boundingBox();assert.ok(box&&box.width>0&&box.x>=0&&box.x+box.width<=width);await p.screenshot({path:join(process.env.PAN562_BROWSER_EVIDENCE,'p595-monitor-read-'+width+'.png')});}
  // Replay the earlier genuine response only in this reordered-response leg. Its
  // success (or transport failure) cannot replace the newly selected task.
  for(const fail of [false,true]){
   const path='**/workspace/surfaces/read',held=Promise.withResolvers(),release=Promise.withResolvers();
   await p.route(path,async route=>{if(route.request().postDataJSON().commandId!==original.commandId)return route.continue();held.resolve();await release.promise;return fail?route.abort():route.fulfill({json:row});});
   try{
    await area.getByRole('button',{name:'Ursprünglichen Befehl wiederlesen'}).click();await held.promise;
    await picker.selectOption(secondId);await status.filter({hasText:secondId}).waitFor();const before=await status.innerText();
    const settled=p.waitForEvent(fail?'requestfailed':'requestfinished',r=>r.url().endsWith('/surfaces/read')&&r.postDataJSON().commandId===original.commandId);
    release.resolve();await settled;await p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));assert.equal(await status.innerText(),before);assert.equal(await area.getAttribute('data-command-id'),secondId);
   }finally{release.resolve();await p.unroute(path);}
   await picker.selectOption(original.commandId);await status.filter({hasText:original.commandId}).waitFor();
  }
  // Deliberate transport corruption only in this negative leg; the successful
  // task above was rendered and read from the actual protected native owner.
  assert.deepEqual(row.task.result,row.render);
  let disputed;
  await p.route('**/workspace/surfaces/read',route=>disputed?route.fulfill({json:disputed}):route.continue());
  const reread=()=>area.getByRole('button',{name:'Ursprünglichen Befehl wiederlesen'}).click();
  for(const bad of [{...row,task:{...row.task,result:{...row.task.result,dataRevision:row.render.dataRevision+1}}},{...row,task:{...row.task,commandId:'display:'+'0'.repeat(32)}},{...row,render:{...row.render,resultRevision:'0'.repeat(64)}}]){
   disputed=bad;await reread();await status.filter({hasText:'Ergebnis UNKNOWN/verweigert'}).waitFor();assert.equal(await area.getAttribute('data-delivery'),null);assert.doesNotMatch(await status.innerText(),/RENDERED|COMPLETED/);
   disputed=null;await reread();await status.filter({hasText:/Delivery RENDERED · Task COMPLETED/}).waitFor();assert.equal(await area.getAttribute('data-command-id'),original.commandId);
  }
  assert.equal(f.requests.filter(req=>req.path.endsWith('/surfaces/accept')).length,2);assert.deepEqual(f.errors,[]);
 }finally{await f.close();}
});
test('P0 prepared monitor order refuses a reconnected target until a new visible proposal',async()=>{
 const f=await processBrowserFixture562();try{
  const p=f.page;await login(p,f,f.grants[0].grant);await p.getByRole('link',{name:'Fortsetzen — gespeicherten Entwurf öffnen',exact:true}).click();
  const area=p.locator('.workspace-surfaces');await area.locator('[id="surface.route"] option').first().waitFor({state:'attached'});
  const popup=f.context.waitForEvent('page');await area.getByRole('button',{name:'Zweite Browserfläche öffnen'}).click();const target=await popup;
  await target.locator('[id="surface.route"] option').first().waitFor({state:'attached'});await area.getByRole('button',{name:'Flächen und Quellen aktualisieren'}).click();await area.locator('[id="surface.target"] option').first().waitFor({state:'attached'});
  const response=op=>p.waitForResponse(res=>res.url().endsWith('/workspace/surfaces/'+op),{timeout:5000});
  const prepare=area.getByRole('button',{name:'Monitorauftrag vorbereiten'}),send=area.getByRole('button',{name:'Auf Zielfläche anzeigen'}),status=area.locator('[role="status"]').first();
  await area.getByLabel('Auftrag für den Einrichtungsmonitor',{exact:true}).fill('Einrichtungsstatus anzeigen');await prepare.click();await status.filter({hasText:'Verbindung 1'}).waitFor();
  await target.reload();await target.locator('.workspace-surfaces[data-connection-epoch="2"] [id="surface.route"] option').first().waitFor({state:'attached'});
  await send.click();await status.filter({hasText:'Monitorauftrag erneut vorbereiten'}).waitFor({timeout:3000});
  if(await send.isEnabled())await send.click();assert.equal(f.requests.filter(r=>r.path.endsWith('/surfaces/accept')).length,0);
  await prepare.click();await status.filter({hasText:/Noch nicht gesendet:.*Verbindung 2/}).waitFor();const [accepted]=await Promise.all([response('accept'),send.click()]);const original=(await accepted.json()).originalCommand;assert.equal(original.targetConnectionEpoch,2);
  await target.locator('.workspace-surfaces[data-delivery="RENDERED"][data-command-id="'+original.commandId+'"]').waitFor();assert.equal(f.requests.filter(r=>r.path.endsWith('/surfaces/accept')).length,1);assert.deepEqual(f.errors,[]);
 }finally{await f.close();}
});
async function withRegularInvoiceSurfaces(check,viewport){
 const {prepareDemoInvoice562}=await import('./bootstrap-fixture.mjs');
 let native;
 const f=await processBrowserFixture562({async prepareInstance(options){
  const demo=await prepareDemoInvoice562(options);native=demo.native;
  writeFileSync(demo.file,JSON.stringify(demo.binding),{mode:0o600,flag:'wx'});
 }});

 try{
  const a=f.page;if(viewport)await a.setViewportSize(viewport);
  await login(a,f,f.grants[0].grant);
  await a.getByRole('link',{name:'Fortsetzen — gespeicherten Entwurf öffnen'}).click();
  await a.locator('.surface-browser-pairing[data-state="PAIR_READY"]').waitFor();
  assert.ok(await a.evaluate(async()=>{const r=await fetch(location.pathname+'/context',{cache:'no-store'});return r.ok&&!!(await r.json()).sessionId;}));
  const routes=a.getByLabel('Native Referenz',{exact:true});
  // Pairing becomes ready before the asynchronous native route catalog is rendered.
  await routes.getByRole('option',{name:`DOCUMENT · ${native.invoiceId} · Datenrevision ${native.revision}`,exact:true}).waitFor({state:'attached'});
  const documents=await routes.locator('option').evaluateAll(ns=>ns.map(n=>JSON.parse(n.value)).filter(v=>v.kind==='DOCUMENT'));
  const wanted=documents.find(d=>d.objectId===native.invoiceId);assert.ok(wanted,'Bound invoice missing from the regular workspace');assert.equal(wanted.dataRevision,native.revision);
  const [erv]=await Promise.all([a.waitForResponse(r=>new URL(r.url()).pathname.endsWith('/workspace/erv')),a.getByRole('button',{name:'Eingangsrechnungsprüfung — nur lesen',exact:true}).click()]);
  assert.equal(erv.status(),200);assert.equal((await erv.json()).invoiceId,native.invoiceId);
  await a.locator('[id="shell.context-selection"][data-state="CURRENT_CONTEXT"][data-module="pan.erv"]').waitFor({state:'attached'});
  await a.getByRole('button',{name:'Aktuellen ERV-Vorgang wählen',exact:true}).click();
  await a.locator('.workspace-surfaces[data-state="SURFACE_CURRENT_DOCUMENT_SELECTED"]').waitFor();
  assert.equal(JSON.parse(await routes.inputValue()).objectId,native.invoiceId);
  const area=a.locator('.workspace-surfaces'),button=name=>area.getByRole('button',{name,exact:true}), count=()=>f.requests.filter(r=>r.path.endsWith('/surfaces/accept')).length;
  const [target]=await Promise.all([f.context.waitForEvent('page'),button('Zweite Browserfläche öffnen').click()]);target.setDefaultTimeout(10000);
  target.on('pageerror',e=>f.errors.push(e.message));const right=target.locator('.workspace-surfaces');await target.locator('[id="surface.route"] option').first().waitFor({state:'attached'});
  const id=await right.getAttribute('data-surface-id');assert.ok(id);
  await button('Flächen und Quellen aktualisieren').click();await area.locator('[id="surface.target"] option').first().waitFor({state:'attached'});
  const targets=area.getByLabel('Zielfläche',{exact:true}),send=button('Auf Zielfläche anzeigen');
  const choose=async()=>{await button('Aktuellen ERV-Vorgang wählen').click();await a.locator('.workspace-surfaces[data-state="SURFACE_CURRENT_DOCUMENT_SELECTED"]').waitFor();};
  const stale=async()=>{await send.click();await a.locator('.workspace-surfaces[data-state="SURFACE_SELECTION_STALE"]').waitFor({timeout:3000});assert.equal(count(),0);};
  const intent=area.locator('[id="surface.monitor-intent"]'),feedback=area.locator('[id="surface.delivery-status"]');
  const prepare=async()=>{await intent.fill('Zeige das ausgewählte Dokument rechts');await intent.press('Enter');};
  await area.getByText(/Zeige das ausgewählte Dokument rechts/).waitFor();
  await check({a,f,native,routes,area,button,count,target,id,targets,send,choose,stale,intent,feedback,prepare});
 }finally{await f.close();}
}
test('595 regular invoice text prepares an explicit target without sending until confirmed, then rereads the same command',()=>
 withRegularInvoiceSurfaces(async({a,f,native,routes,area,button,count,target,id,targets,send,choose,stale,intent,feedback,prepare})=>{
  await prepare();assert.equal(await area.getAttribute('data-state'),'SURFACE_INTENT_UNAVAILABLE');assert.equal(count(),0);
  await targets.selectOption(id);await choose();
  assert.equal(JSON.parse(await routes.inputValue()).objectId,native.invoiceId);assert.equal(count(),0);
  await prepare();assert.equal(count(),0);assert.match(await feedback.innerText(),/Noch nicht gesendet/);
  assert.ok((await feedback.innerText()).includes(native.invoiceId));assert.ok((await feedback.innerText()).includes(id));
  assert.ok((await feedback.innerText()).includes('Quellenrevision '+native.revision));
  await intent.fill('Zeige ein anderes Dokument');await stale();
  await prepare();assert.match(await feedback.innerText(),/Noch nicht gesendet/);
  await intent.fill('');assert.equal(await intent.inputValue(),'');
  await send.click();assert.equal(await area.getAttribute('data-state'),'SURFACE_SELECTION_STALE');
  const [other]=await Promise.all([f.context.waitForEvent('page'),button('Zweite Browserfläche öffnen').click()]);
  await other.locator('[id="surface.route"] option').first().waitFor({state:'attached'});
  const otherId=await other.locator('.workspace-surfaces').getAttribute('data-surface-id');assert.notEqual(otherId,id);
  await button('Flächen und Quellen aktualisieren').click();await targets.locator(`option[value="${otherId}"]`).waitFor({state:'attached'});
  await prepare();assert.match(await feedback.innerText(),/Noch nicht gesendet/);
  await targets.selectOption(otherId);await stale();await targets.selectOption(id);await stale();
  await other.close();
  await prepare();await routes.selectOption({label:await routes.locator('option').filter({hasText:'MONITOR ·'}).first().textContent()});await stale();
  await prepare();assert.equal(await area.getAttribute('data-state'),'SURFACE_INTENT_UNAVAILABLE');
  await choose();await prepare();assert.match(await feedback.innerText(),/Noch nicht gesendet/);
  await target.reload();await target.locator('.workspace-surfaces[data-connection-epoch="2"] [id="surface.route"] option').first().waitFor({state:'attached'});
  await stale();await prepare();assert.equal(await area.getAttribute('data-state'),'SURFACE_INTENT_UNAVAILABLE');
  await targets.selectOption(id);
  // Only negative probes alter a real catalog response, never the identity or the positive path.
  const {forward549}=await import('../pan549/browser-fixture.mjs');
  for(const change of ['revision','ambiguous','missing']){
   await prepare();assert.match(await feedback.innerText(),/Noch nicht gesendet:.*Verbindung 2/);
   await a.route('**/workspace/surfaces/catalog',async route=>{
    const actual=await forward549(f,route);assert.equal(actual.status,200);
    const catalog=JSON.parse(actual.body),doc=catalog.routes.find(r=>r.objectId===native.invoiceId);
    assert.equal(doc.dataRevision,native.revision);
    if(change==='revision')doc.dataRevision++;
    if(change==='ambiguous')catalog.routes.push(doc);
    if(change==='missing')catalog.routes=catalog.routes.filter(r=>r!==doc);
    await route.fulfill({status:200,json:catalog});
   },{times:1});
   await stale();await choose();
  }
  await prepare();assert.equal(count(),0);assert.match(await feedback.innerText(),/Noch nicht gesendet:.*Verbindung 2/);
  const response=op=>a.waitForResponse(r=>r.url().endsWith('/workspace/surfaces/'+op)&&r.request().method()==='POST');
  const [accepted]=await Promise.all([response('accept'),button('Auf Zielfläche anzeigen').click()]);assert.equal(accepted.status(),200);const original=(await accepted.json()).originalCommand;
  assert.equal(original.objectId,native.invoiceId);assert.equal(original.expectedRevision,native.revision);assert.equal(original.targetSurfaceId,id);assert.equal(original.targetConnectionEpoch,2);
  await target.locator('.workspace-surfaces[data-delivery="RENDERED"][data-command-id="'+original.commandId+'"]').waitFor();
  assert.deepEqual(JSON.parse(await target.locator('.surface-content').textContent()),native);
  await target.locator('[data-readable-native="DOCUMENT"]').waitFor();
  await a.reload();await area.locator('[id="surface.original"] option').first().waitFor({state:'attached'});
  await feedback.filter({hasText:original.commandId}).waitFor();
  const [fresh]=await Promise.all([response('read'),button('Ursprünglichen Befehl wiederlesen').click()]);assert.equal(fresh.status(),200);
  const row=await fresh.json();assert.deepEqual(row.originalCommand,original);assert.equal(row.task.commandId,original.commandId);assert.equal(row.task.state,'COMPLETED');assert.equal(row.task.executionAuthorityGranted,false);assert.equal(row.render.dataRevision,native.revision);assert.equal(count(),1);assert.equal(f.requests.filter(r=>r.path.includes('/agent-run/')).length,0);assert.deepEqual(f.errors,[]);
  assert.equal(row.task.model,'NOT_RUN');assert.equal(row.render.surfaceId,id);assert.equal(row.render.objectId,native.invoiceId);assert.deepEqual(row.task.result,row.render);
  await feedback.filter({hasText:'Task COMPLETED'}).filter({hasText:original.commandId}).filter({hasText:native.invoiceId+' · Quellenrevision '+native.revision}).waitFor();
  // The target stays open: logging out the shared session must retire its live projection too.
  const rendered=target.locator('[data-readable-native="DOCUMENT"]');assert.ok(await rendered.isVisible());
  // A hint without a server-side sign-out is not authority to close a valid session.
  const [check]=await Promise.all([
   target.waitForResponse(r=>r.url().endsWith('/workspace/context')&&r.request().method()==='GET'),
   a.evaluate(()=>{const bus=new BroadcastChannel('pan.workspace.session-change/v1:'+location.pathname.replace(/\/workspace$/,''));bus.postMessage('recheck');bus.close();})
  ]);
  assert.equal(check.status(),200);await check.finished();assert.ok(await rendered.isVisible());
  const [logout]=await Promise.all([a.waitForResponse(r=>r.url().endsWith('/workspace/logout')),a.getByRole('button',{name:'Abmelden',exact:true}).click()]);
  assert.equal(logout.status(),200);await a.getByRole('heading',{name:'Abgemeldet',exact:true}).waitFor();
  assert.equal(await target.evaluate(async()=>(await fetch(location.pathname+'/context',{cache:'no-store'})).status),401);
  await rendered.waitFor({state:'detached',timeout:5000});
  await target.getByRole('heading',{name:'Sitzung nicht mehr bestätigt',exact:true}).waitFor();
  assert.equal(await target.locator('.surface-content,.workspace-surfaces,[data-surface-object-id]').count(),0);
  assert.equal(await target.evaluate(id=>document.body.textContent.includes(id),native.invoiceId),false);
  assert.ok(await target.getByRole('button',{name:'Abmelden',exact:true}).isDisabled());
  assert.equal(count(),1);assert.equal(f.requests.filter(r=>r.path.endsWith('/workspace/logout')).length,1);assert.deepEqual(f.errors,[]);
 }));

for(const [action,first,next] of [
 ['Main-Vertragssnapshot fixieren','snapshot','prepare'],
 ['Abschluss und Delta unabhängig lesen','reconcile','snapshot'],
 ['Abschluss und Delta unabhängig lesen','snapshot','reconcile']
])test(`612 regular invoice: stopping a held ${first} prevents ${next} until an explicit new action`,()=>
 withRegularInvoiceSurfaces(async({a,f,count})=>{
  const {forward549}=await import('../pan549/browser-fixture.mjs');
  const press=name=>a.getByRole('button',{name,exact:true}).click();
  const panel=a.locator('.workspace-context-projection'),text=a.getByLabel('Finaler Auftragstext',{exact:true});
  const path=op=>'/t/tenant-a/workspace/context-projection/'+op;
  const held=Promise.withResolvers(),release=Promise.withResolvers();
  await a.route('**'+path(first),async route=>{
   try{
    const response=await forward549(f,route);
    assert.equal(response.status,200);assert.equal(response.tlsAuthorized,true);
    held.resolve();await release.promise;
    await route.fulfill({status:200,body:response.body,contentType:'application/json'});
   }catch(error){held.reject(error);await route.abort();}
  },{times:1});
  try{
   const operations=from=>f.requests.slice(from).map(r=>r.path).filter(p=>p.includes(path('')));
   const from=f.requests.length;await press(action);
   const {setTimeout:delay}=await import('node:timers/promises');
   await Promise.race([held.promise,delay(5000,null,{ref:false}).then(()=>{throw Error('Missing native '+first+' response');})]);
   if(next==='reconcile')assert.deepEqual(operations(from),[path('snapshot')]);
   await press('Lokalen Checkpoint anhalten');await text.focus();
   assert.equal(await panel.getAttribute('data-state'),'LOCAL_STOPPED');
   const before=f.requests.length,returned=a.waitForResponse(r=>r.url().endsWith(path(first)));
   release.resolve();assert.equal(await (await returned).finished(),null);
   // Bound only the observation of a forbidden follow-up to the real, completed response.
   await a.waitForTimeout(500);
   assert.deepEqual(operations(before),[]);
   assert.equal(await panel.getAttribute('data-state'),'LOCAL_STOPPED');
   assert.equal(await panel.getAttribute('data-snapshot-digest'),'');
   assert.ok(await text.evaluate(el=>document.activeElement===el));
   const [fresh]=await Promise.all([a.waitForResponse(r=>r.url().endsWith(path(next))),press(action)]);
   assert.equal(fresh.status(),200);assert.equal(f.requests.slice(before).filter(r=>r.path.endsWith(path(next))).length,1);
   const state=next==='prepare'?'PREPARED':'INDEPENDENT_READBACK';
   await a.locator('.workspace-context-projection[data-state="'+state+'"]').waitFor();
   // A delayed bootstrap token must not prime the next independent read.
   if(next==='reconcile')assert.deepEqual(operations(before),[path('snapshot'),path('reconcile'),path('snapshot')]);
   assert.equal(count(),0);assert.deepEqual(f.errors,[]);
  }finally{release.resolve();}
 }));

for(const stage of ['prepared','pending','loading'])test(`595 peer revocation retires a ${stage} invoice checkpoint without replay`,()=>
 withRegularInvoiceSurfaces(async({a,f,target,count})=>{
  const {forward549}=await import('../pan549/browser-fixture.mjs');
  const path=op=>'/t/tenant-a/workspace/context-projection/'+op;
  const button=(page,name)=>page.getByRole('button',{name,exact:true});
  const panel=a.locator('.workspace-context-projection'),text=a.getByLabel('Finaler Auftragstext',{exact:true});
  const include=button(a,'Fixierte Requestbytes lokal prüfen'),prepare=button(a,'Main-Vertragssnapshot fixieren');
  const held=Promise.withResolvers(),release=Promise.withResolvers();
  const delayed=stage!=='prepared',cold=stage==='loading';
  await a.route('**'+path(cold?'snapshot':'prepare'),async route=>{
   try{
    const response=await forward549(f,route);assert.equal(response.status,200);assert.equal(response.tlsAuthorized,true);
    held.resolve({request:route.request(),turn:JSON.parse(response.body)});if(delayed)await release.promise;
    await route.fulfill({status:200,body:response.body,contentType:'application/json'});
   }catch(error){held.reject(error);await route.abort();}
  },{times:1});
  try{
   await prepare.click();
   const {setTimeout:delay}=await import('node:timers/promises');
   const {request,turn}=await Promise.race([held.promise,delay(5000,null,{ref:false}).then(()=>{throw Error('Missing native response');})]);
   assert.equal(JSON.parse(turn.snapshotBytes).constraints.noSend,true);if(!cold)assert.equal(turn.model,'NOT_RUN');
   if(!delayed){await a.locator('.workspace-context-projection[data-state="PREPARED"]').waitFor();assert.ok(await include.isEnabled());assert.equal(await panel.getAttribute('data-snapshot-digest'),turn.snapshotDigest);}
   await text.fill('Mein neuer Entwurf');await text.focus();
   const [r]=await Promise.all([target.waitForResponse(r=>new URL(r.url()).pathname===path('revoke')),button(target,'Kontextprojektion entziehen').click()]);
   assert.equal(r.status(),200);const receipt=await r.json();assert.equal(receipt.revoked,true);assert.equal(receipt.cachedProjectionBytesRetained,0);assert.equal(receipt.model,'NOT_RUN');
   await target.locator('.workspace-context-projection[data-state="PRIVACY_REVOKED"]').waitFor();
   await a.getByRole('region',{name:'Taskverlauf'}).getByText(/LIVE erneut laden/).waitFor({state:'attached'});
   if(delayed){const returned=a.waitForResponse(r=>r.request()===request);release.resolve();assert.equal(await (await returned).finished(),null);await a.waitForTimeout(500);}
   assert.equal(await panel.getAttribute('data-snapshot-digest'),'','Revoked invoice snapshot must not be usable in the other window');
   assert.ok(await include.isDisabled());assert.ok(await prepare.isDisabled());assert.equal(await text.inputValue(),'Mein neuer Entwurf');assert.ok(await text.evaluate(el=>document.activeElement===el));
   assert.equal(f.requests.filter(r=>r.path===path('prepare')).length,cold?0:1);
   const [reset]=await Promise.all([a.waitForResponse(r=>new URL(r.url()).pathname===path('session')||new URL(r.url()).pathname===path('snapshot')&&r.status()!==200),button(a,'Neue lokale Vertragsession').click()]);
   assert.equal(new URL(reset.url()).pathname,path('session'),'The explicit session action must work after revocation');
   assert.equal(reset.status(),200);const resumed=await reset.json();assert.equal(resumed.oldProjectionBytesRetained,0);assert.equal(resumed.modelProviderCreated,false);
   await a.locator('.workspace-context-projection[data-state="READY"]').waitFor();assert.ok(await include.isDisabled());
   const [fresh]=await Promise.all([a.waitForResponse(r=>new URL(r.url()).pathname===path('prepare')),prepare.click()]);
   assert.equal(fresh.status(),200);const next=await fresh.json();if(!cold)assert.notEqual(next.requestId,turn.requestId);assert.notEqual(next.snapshotDigest,turn.snapshotDigest);
   assert.equal(JSON.parse(next.snapshotBytes).privacyEpoch,resumed.privacyEpoch);assert.equal(JSON.parse(next.promptBytes).modelDispatch,false);
   await a.locator('.workspace-context-projection[data-state="PREPARED"]').waitFor();assert.ok(await include.isEnabled());
   assert.equal(f.requests.filter(r=>r.path===path('request')||r.path.includes('/agent-run/')).length,0);assert.equal(count(),0);assert.deepEqual(f.errors,[]);
  }finally{release.resolve();}
 }));

test('595 regular confirmed invoice and reversible personal card share the same local no-send context',()=>
 withRegularInvoiceSurfaces(async({a,f,native,button,count,target,id,targets,choose,feedback,prepare})=>{
  const press=label=>a.getByRole('button',{name:label,exact:true}).click(),text=a.getByLabel('Finaler Auftragstext',{exact:true});
  const received=(path,method='POST')=>a.waitForResponse(r=>r.url().endsWith('/workspace/'+path)&&r.request().method()===method);
  const phase=async(label,op,state)=>{
   const [r]=await Promise.all([received('context-projection/'+op),press(label)]);assert.equal(r.status(),200);
   await a.locator('.workspace-context-projection[data-state="'+state+'"]').waitFor();return r;
  };
  await choose();await targets.selectOption(id);
  // Hold a real local checkpoint across both short actions. No model is dispatched.
  const turn=await phase('Main-Vertragssnapshot fixieren','prepare','PREPARED');
  const first=await turn.json(),initial=turn.request().postDataJSON();
  assert.equal(initial.boundary,'TURN');assert.equal(initial.previousRequestId,null);
  assert.equal(JSON.parse(first.snapshotBytes).constraints.noSend,true);
  assert.equal(JSON.parse(first.promptBytes).modelDispatch,false);
  await prepare();
  assert.equal(count(),0);assert.match(await feedback.innerText(),/Noch nicht gesendet/);
  assert.ok((await feedback.innerText()).includes(native.invoiceId));assert.ok((await feedback.innerText()).includes(id));
  assert.ok((await feedback.innerText()).includes('Quellenrevision '+native.revision));
  await feedback.scrollIntoViewIfNeeded();assert.ok(await feedback.evaluate(el=>el.clientWidth>=el.scrollWidth&&el.getBoundingClientRect().right<=innerWidth));
  await a.screenshot({path:join(process.env.PAN562_BROWSER_EVIDENCE,'595-display-check-390.png')});
  const response=op=>a.waitForResponse(r=>r.url().endsWith('/workspace/surfaces/'+op)&&r.request().method()==='POST');
  const [accepted]=await Promise.all([response('accept'),button('Auf Zielfläche anzeigen').click()]);assert.equal(accepted.status(),200);const original=(await accepted.json()).originalCommand;
  assert.equal(original.objectId,native.invoiceId);assert.equal(original.expectedRevision,native.revision);assert.equal(original.targetSurfaceId,id);assert.equal(original.targetConnectionEpoch,1);
  await target.locator('.workspace-surfaces[data-delivery="RENDERED"][data-command-id="'+original.commandId+'"]').waitFor();
  assert.deepEqual(JSON.parse(await target.locator('.surface-content').textContent()),native);
  await target.locator('[data-readable-native="DOCUMENT"]').waitFor();
  await target.locator('[data-readable-native="DOCUMENT"]').scrollIntoViewIfNeeded();
  await target.screenshot({path:join(process.env.PAN562_BROWSER_EVIDENCE,'595-rendered-invoice.png')});
  const [delivery]=await Promise.all([response('read'),button('Ursprünglichen Befehl wiederlesen').click()]);
  const display=await delivery.json();assert.deepEqual(display.originalCommand,original);assert.equal(display.task.state,'COMPLETED');
  assert.deepEqual(display.task.result,display.render);assert.equal(display.task.model,'NOT_RUN');assert.equal(display.render.surfaceId,id);
  assert.equal(display.render.objectId,native.invoiceId);assert.equal(display.render.dataRevision,native.revision);
  const editor=a.locator('[id="shell.module-view"]'),card=a.getByLabel('Native Karte für Auftrag',{exact:true});
  assert.equal(await editor.count(),1,'The regular workspace has no personal invoice view for the selected, readable invoice');
  assert.equal(await card.count(),1,'No native card to select');
  const details=a.locator('[id="workspace.module-editor-details"]');
  if(await details.getAttribute('open')===null)await details.locator(':scope > summary').click();
  const invoice=editor.locator('[data-instance="invoice-value"]'),invocations=a.locator('.workspace-invocations');
  await invoice.waitFor();assert.equal(await invoice.getAttribute('data-size'),'regular');
  assert.equal(await editor.getAttribute('data-revision'),'0');
  assert.deepEqual(await card.locator('option').evaluateAll(nodes=>nodes.map(n=>n.value)),['','invoice-value','invoice-table']);
  assert.equal(await a.locator('[data-instance="native-review"],[id="invocation.target"]').count(),0);
  const requests=path=>f.requests.filter(r=>r.path.endsWith('/'+path)).length;
  // Probe forbidden fields against the same valid context, not a missing tab proof.
  const {forward549}=await import('../pan549/browser-fixture.mjs');
  await a.route('**/workspace/module-view/data',async route=>{
   for(const field of ['erv.human.reviewState','erv.invoice.orderReference']){
    const denied=await forward549(f,route,q=>{q.fieldIds.push(field);});
    assert.equal(denied.status,403);assert.equal(JSON.parse(denied.body).error,'DATA_FIELD_DENIED');
   }
   await route.continue();
  },{times:1});
  const [data]=await Promise.all([received('module-view/data'),card.selectOption('invoice-value')]);
  const row=await data.json();assert.equal(row.objectId,original.objectId);assert.deepEqual(row.sourceRevisions,{erv:original.expectedRevision});
  assert.deepEqual(row.components,['VALUE','TABLE']);assert.equal(row.budgets.maximumNativeObjects,1);
  assert.deepEqual(row.fields.map(f=>f.fieldId),['erv.invoice.amountMinor','erv.invoice.currency','erv.invoice.liabilityStatus']);
  assert.deepEqual(Object.fromEntries(row.cells.map(c=>[c.fieldId,c.value])),{'erv.invoice.amountMinor':native.invoiceAmountMinor,'erv.invoice.currency':native.currency,'erv.invoice.liabilityStatus':native.status});
  assert.ok(row.cells.every(c=>c.source==='ERV_NATIVE'&&c.sourceRevision===native.revision&&c.leadingStore===native.leadingStore));
  await a.locator('[id="shell.context-selection"][data-selection="pan.erv.module-card"]').waitFor({state:'attached'});
  await a.locator('[id="shell.module-view"][data-state="CURRENT_NATIVE_VIEW"] [data-instance="invoice-value"][data-selected="true"]').waitFor();
  // Even with a real destination, the card form must not offer a display executable.
  await a.route('**/workspace/invocations/resolve',async route=>{
   const denied=await forward549(f,route,q=>{q.targetSurfaceId=id;});
   assert.equal(denied.status,200);assert.equal(JSON.parse(denied.body).set,null);assert.equal(JSON.parse(denied.body).outcome,'NONE');
   await route.continue();
  },{times:1});
  await text.fill('Zeige das ausgewählte Dokument rechts');await text.press('Enter');
  await a.locator('.workspace-invocations[data-state="NONE"]').waitFor();
  assert.equal(requests('invocations/admit'),0);assert.equal(count(),1);
  await invocations.getByText(/die Anzeige separat bestätigen/).scrollIntoViewIfNeeded();
  await a.screenshot({path:join(process.env.PAN562_BROWSER_EVIDENCE,'595-display-refused-390.png')});
  const geometry=[{width:1280,zoom:1},{width:390,zoom:2},{width:390,zoom:1}];
  async function measureCard(phase){
   for(const sample of geometry){
    const {width,zoom}=sample;
    await a.setViewportSize({width,height:900});await a.evaluate(z=>{document.body.style.zoom=String(z);},zoom);
    await invoice.scrollIntoViewIfNeeded();
    const box=await invoice.evaluate(async el=>{
     await document.fonts.ready;
     const {left,right,width,height}=el.getBoundingClientRect();
     return {selected:el.dataset.selected,width,height,fits:left>=0&&right<=innerWidth};
    });
    assert.equal(box.selected,'true');assert.ok(box.fits&&box.height>0);
    if(phase==='before')sample.cardWidth=box.width;
    assert.equal(box.width,sample.cardWidth);sample[phase]=box.height;
    if(phase==='preview')await a.screenshot({path:join(process.env.PAN562_BROWSER_EVIDENCE,`595-invoice-preview-${width}-${zoom}.png`)});
   }
  }
  await measureCard('before');
  await text.fill('Mach die Karte kleiner');
  const [effect]=await Promise.all([received('invocations/execute'),press('Finalen Auftrag prüfen')]);
  await a.locator('.workspace-invocations[data-state="PREVIEW_RENDERED"]').waitFor();
  const {invocationId,result}=await effect.json();assert.equal(await invocations.getAttribute('data-invocation-id'),invocationId);
  assert.equal(result.phase,'PREVIEW_VALIDATED');assert.equal(result.personalProfileSaved,false);
  assert.equal(await invoice.getAttribute('data-size'),'compact');assert.equal(await editor.getAttribute('data-revision'),'0');
  const confirm='Genau diese persönliche View bestätigen und speichern';
  await measureCard('preview');
  // A directly confirmed PAN597 display has no invocation parent. Its real proof
  // and the preview can be checked in CONTEXT, not asserted as a RULES pair.
  const receiver=await phase('Fixierte Requestbytes lokal prüfen','request','INCLUDED_IN_PROMPT');
  assert.equal(receiver.request().postData(),first.promptBytes);
  assert.equal((await receiver.json()).observedRequestDigest,first.promptDigest);
  const baseline=(await (await phase('Resultat unabhängig prüfen','result','RESULT_CHECKED')).json()).result;
  assert.equal(baseline.requestId,first.requestId);assert.equal(baseline.decision,'CONTINUE_LOCAL_NO_SEND');
  assert.equal(baseline.realModelAcceptance,false);
  const tool=await phase('Main-Vertragssnapshot fixieren','prepare','PREPARED');
  const next=tool.request().postDataJSON();
  assert.equal(next.boundary,'TOOL');assert.equal(next.previousRequestId,first.requestId);assert.equal(next.cursor,baseline.cursor);
  const prepared=await tool.json(),snapshot=JSON.parse(prepared.snapshotBytes);
  assert.notEqual(prepared.requestId,first.requestId);
  assert.notEqual(prepared.snapshotDigest,first.snapshotDigest);
  assert.ok(snapshot.streamHead.seq>baseline.cursor);
  const earlier=JSON.parse(first.snapshotBytes).tasks.map(t=>t.taskId);
  assert.ok(!earlier.includes(original.commandId)&&!earlier.includes(invocationId));
  assert.equal(prepared.realModelAcceptance,false);assert.equal(prepared.checkpointRequestSent,false);assert.equal(snapshot.constraints.noSend,true);
  assert.equal(JSON.parse(prepared.promptBytes).modelDispatch,false);assert.equal(prepared.model,'NOT_RUN');assert.equal(prepared.executionAuthorityGranted,false);
  const tasks=[original.commandId,invocationId].map(id=>snapshot.tasks.find(t=>t.taskId===id));
  assert.deepEqual(tasks.map(t=>t.resultPhase),['DOCUMENT_RENDERED','PREVIEW_VALIDATED']);
  assert.ok(tasks.every(t=>t.state==='COMPLETED'&&t.independentTargetEffectVerified&&t.resourceRefs.objectRef.objectId===native.invoiceId&&t.constraints.noSend&&!t.proof.personalViewPersistenceProduced));
  assert.equal(tasks[0].sourceBinding,null);assert.equal(tasks[0].resourceRefs.documentRef.dataRevision,native.revision);
  assert.equal(tasks[0].resourceRefs.target.surfaceId,id);assert.equal(tasks[1].resourceRefs.objectRef.instanceId,'invoice-value');
  const included=await phase('Fixierte Requestbytes lokal prüfen','request','INCLUDED_IN_PROMPT');
  assert.equal(included.request().postData(),prepared.promptBytes);assert.equal((await included.json()).observedRequestDigest,prepared.promptDigest);
  const checked=(await (await phase('Resultat unabhängig prüfen','result','RESULT_CHECKED')).json()).result;
  assert.equal(checked.decision,'CONTINUE_LOCAL_NO_SEND');assert.equal(checked.requestId,prepared.requestId);
  assert.equal(checked.contractResultAccepted,true);assert.equal(checked.realModelAcceptance,false);assert.equal(checked.constraints.noSend,true);
  for(const task of tasks)assert.ok(checked.independentlyChecked.some(p=>p.taskId===task.taskId&&p.proofRef===task.proof.proofRef&&p.kind===task.proof.issuerKind));
  assert.equal(requests('module-view/confirm'),0);
  const profile=[];
  async function save(candidate,revision,size){
   const button=editor.getByRole('button',{name:confirm,exact:true});await button.focus();assert.ok(await button.evaluate(e=>document.activeElement===e));
   const [write,read]=await Promise.all([received('module-view/confirm'),received('module-view','GET'),button.press('Enter')]);
   assert.equal(write.status(),200);assert.equal(read.status(),200);
   const receipt=await write.json(),fresh=await read.json();assert.equal(receipt.kind,candidate.kind);assert.equal(receipt.independentReadbackRequired,true);
   assert.equal(receipt.confirmedCandidateDigest,candidate.candidateDigest);assert.equal(fresh.confirmedCandidateDigest,candidate.candidateDigest);
   assert.equal(fresh.viewDigest,candidate.afterDigest);assert.equal(fresh.independentNativeRead,true);assert.equal(fresh.revision,revision);
   assert.equal(fresh.view.instances.find(i=>i.instanceId==='invoice-value').size,size);
   await a.locator('[id="shell.module-view"][data-state="SAVED_AND_NATIVE_READBACK_CONFIRMED"][data-revision="'+revision+'"]').waitFor();
   assert.equal(await invoice.getAttribute('data-size'),size);assert.equal(requests('module-view/confirm'),revision);
   profile.push({kind:receipt.kind,revision:fresh.revision,digest:fresh.viewDigest,size:await invoice.getAttribute('data-size')});
  }
  const compare=async(saved,proposed)=>{await editor.getByRole('button',{name:'Gespeicherten Stand ansehen',exact:true}).click();assert.equal(await invoice.getAttribute('data-size'),saved);assert.ok(await editor.getByRole('button',{name:confirm,exact:true}).isDisabled());await editor.getByRole('button',{name:'Zur Vorschau wechseln',exact:true}).click();assert.equal(await invoice.getAttribute('data-size'),proposed);};
  await compare('regular','compact');await save(result.preview,1,'compact');
  assert.equal(await invocations.getAttribute('data-state'),'PREVIEW_ENDED');
  assert.match(await invocations.innerText(),/Vorschau beendet/);
  assert.doesNotMatch(await invocations.innerText(),/Kartenvorschau tatsächlich gerendert/);
  assert.equal(await invocations.getAttribute('data-invocation-id'),invocationId);
  const [reread]=await Promise.all([received('module-view','GET'),press('Neu lesen — Entwurf behalten')]);
  const current=await reread.json();assert.equal(current.revision,1);assert.equal(current.viewDigest,result.preview.afterDigest);
  await a.locator('[id="shell.module-view"][data-state="CURRENT_NATIVE_VIEW"][data-revision="1"]').waitFor();
  const [undo]=await Promise.all([received('module-view/undo-preview'),press('Letzten gespeicherten Viewstand zurückholen')]);
  const previous=await undo.json();assert.equal(previous.kind,'UNDO');assert.equal(previous.afterDigest,result.preview.beforeDigest);
  await a.locator('[id="shell.module-view"][data-state="PREVIEW_ONLY"]').waitFor();assert.equal(requests('module-view/confirm'),1);
  await compare('compact','regular');
  // Withhold the recipient's revoke before it reaches the owner. Its displayed
  // document must disappear now, independently of the sender's pending undo.
  let entered,release;const held=new Promise(resolve=>entered=resolve),gate=new Promise(resolve=>release=resolve);
  await target.route('**/workspace/surfaces/revoke',async route=>{entered();await gate;await route.continue();},{times:1});
  const revoke=target.waitForResponse(r=>r.url().endsWith('/workspace/surfaces/revoke'));
  try{await target.getByRole('button',{name:'Diese Fläche widerrufen',exact:true}).click();await held;assert.equal(await target.locator('[data-readable-native="DOCUMENT"],.surface-content').count(),0);assert.equal(await target.locator('[id="shell.main"]').getAttribute('data-surface-object-id'),null);await save(previous,2,'regular');}finally{release();}
  assert.equal((await revoke).status(),200);await target.locator('.workspace-surfaces[data-state="SURFACE_REVOKED"]').waitFor();
  const [history]=await Promise.all([response('read'),button('Ursprünglichen Befehl wiederlesen').click()]);const former=await history.json();assert.deepEqual(former.originalCommand,original);assert.deepEqual(former.render,display.render);assert.equal(await target.locator('[data-readable-native="DOCUMENT"]').count(),0);
  assert.equal(await editor.getAttribute('data-effect-phase'),'RESTORED');
  assert.equal(await invocations.getAttribute('data-state'),'PREVIEW_ENDED');
  await measureCard('undo');
  for(const {width,zoom,before,preview,undo} of geometry){
   assert.equal(undo,before,`Undo must restore the selected card height at ${width}px zoom ${zoom}`);
   assert.ok(preview<before,`Compact must shrink the selected card at ${width}px zoom ${zoom}: ${before} → ${preview} → ${undo}`);
  }
  assert.equal(count(),1);assert.equal(requests('invocations/execute'),1);assert.equal(requests('invocations/admit'),1);
  assert.equal(f.requests.filter(r=>r.path.includes('/agent-run/')||r.path.includes('/erv-human/')).length,0);assert.deepEqual(f.errors,[]);
  writeFileSync(join(process.env.PAN562_BROWSER_EVIDENCE,'595-regular-invoice.json'),JSON.stringify({
   invoiceId:display.render.objectId,revision:display.render.dataRevision,surfaceId:display.render.surfaceId,displayTask:original.commandId,previewTask:invocationId,
   resumedFrom:first.requestId,continuedAt:prepared.requestId,decision:checked.decision,
   displaySourceBinding:tasks[0].sourceBinding,phases:tasks.map(t=>t.resultPhase),checkpoint:checked.phase,noSend:checked.constraints.noSend,model:checked.model,
   verified:checked.independentlyChecked.map(p=>({task:p.taskId,kind:p.kind})),displayAccepts:count(),executions:requests('invocations/execute'),profile,geometry
  },null,2)+'\n');
 },{width:390,height:844}));
test('540 regular setup opens the selected bound native invoice through the search owner',async()=>{
 const {prepareDemoInvoice562}=await import('./bootstrap-fixture.mjs');let expected;
 const f=await processBrowserFixture562({async prepareInstance(options){const demo=await prepareDemoInvoice562(options);expected=demo.native;writeFileSync(demo.file,JSON.stringify(demo.binding),{mode:0o600,flag:'wx'});}});
 try{
  const p=f.page;await login(p,f,f.grants[0].grant);await p.getByRole('link',{name:'Fortsetzen — gespeicherten Entwurf öffnen',exact:true}).click();await p.locator('[data-backend="configuration"]').waitFor();
  const search=p.getByRole('searchbox',{name:'Native Vorgangs-ID suchen',exact:true});await search.fill(expected.invoiceId);await p.getByRole('button',{name:'Native Rechnungen suchen',exact:true}).click();
  const response=op=>p.waitForResponse(r=>r.url().endsWith('/workspace/invoice-navigation/'+op)&&r.request().method()==='POST');
  const [read,ack]=await Promise.all([response('read'),response('ack'),p.locator('.invoice-navigation-candidates').getByRole('button',{name:new RegExp(expected.invoiceId)}).click()]);
  assert.equal(read.status(),200);assert.equal(ack.status(),200);const receipt=await read.json(),acknowledged=await ack.json();assert.deepEqual(receipt.invoice,expected);assert.equal(acknowledged.requestHandle,receipt.requestHandle);
  await p.locator('[id="shell.invoice-navigation"][data-state="BROWSER_RENDERED_AND_ACK_REPORTED"]').waitFor();assert.match(await p.locator('[id="shell.main"]').innerText(),new RegExp(expected.invoiceId));
  const details=p.locator('[id="workspace.module-editor-details"]');if(await details.getAttribute('open')===null)await details.locator(':scope > summary').click();
  const editor=p.locator('[id="shell.module-view"]'),button=name=>editor.getByRole('button',{name,exact:true});await button('View bearbeiten').click();await p.locator('#pan546-instance-size').selectOption('compact');
  const received=(op,method)=>p.waitForResponse(r=>r.url().endsWith('/workspace/module-view'+op)&&r.request().method()===method);
  const [preview]=await Promise.all([received('/preview','POST'),button('Vorher/Nachher prüfen').click()]);const proposed=await preview.json();assert.equal(proposed.persistenceProduced,false);
  const [written,fresh]=await Promise.all([received('/confirm','POST'),received('','GET'),button('Genau diese persönliche View bestätigen und speichern').click()]);assert.equal(written.status(),200);const saved=await fresh.json();assert.equal(saved.revision,1);assert.equal(saved.confirmedCandidateDigest,proposed.candidateDigest);assert.equal(saved.viewDigest,proposed.afterDigest);assert.equal(saved.independentNativeRead,true);
  const other='AP-PAN516-PARTIAL-01';assert.notEqual(expected.invoiceId,other);await search.fill(other);await p.getByRole('button',{name:'Native Rechnungen suchen',exact:true}).click();
  const [next,nextAck]=await Promise.all([response('read'),response('ack'),p.locator('.invoice-navigation-candidates').getByRole('button',{name:new RegExp(other)}).click()]);const invoice=(await next.json()).invoice,render=(await nextAck.json()).rendered;
  assert.equal(invoice.invoiceId,other);assert.equal(render.objectId,other);assert.equal(render.dataRevision,invoice.revision);const main=p.locator('[id="shell.main"]');await main.getByRole('heading',{name:'Eingangsrechnungsprüfung',exact:true}).waitFor();await main.locator('.erv-workspace-subtitle:visible').getByText('Aktuelle Eingangsrechnung · '+other,{exact:true}).waitFor();
  const back=p.getByRole('button',{name:'Zurück zur persönlichen Rechnungsansicht',exact:true});await back.waitFor({state:'visible'});
  await search.fill(expected.invoiceId);await search.press('Enter');const hit=p.locator('.invoice-navigation-candidates').getByRole('button',{name:new RegExp(expected.invoiceId)});await hit.waitFor();
  await search.fill('ABSENT-123');assert.equal(await hit.count(),0,'editing the search must retire results for the previous ID');await search.press('Enter');await p.locator('[id="shell.invoice-navigation"][data-state="NO_NATIVE_MATCH"]').waitFor();assert.equal(await back.isVisible(),true,'searching without navigating must preserve the way back');
  const [backRead,backAck,view]=await Promise.all([response('read'),response('ack'),received('','GET'),back.click()]);assert.deepEqual((await backRead.json()).invoice,expected);assert.equal((await backAck.json()).rendered.objectId,expected.invoiceId);const restored=await view.json();assert.equal(restored.viewDigest,saved.viewDigest);assert.equal(restored.revision,saved.revision);await main.locator('.erv-workspace-subtitle:visible').getByText('Aktuelle Eingangsrechnung · '+expected.invoiceId,{exact:true}).waitFor();assert.equal(f.requests.filter(r=>r.path.endsWith('/module-view/confirm')).length,1);assert.deepEqual(f.errors,[]);
 }finally{await f.close();}
});
test('605 regular owner pairs one explicitly bound demo invoice, renders only approved fields and revokes access',async()=>{
 const {prepareDemoInvoice562}=await import('./bootstrap-fixture.mjs');
 let native;
 const f=await processBrowserFixture562({async prepareInstance(options){
  const demo=await prepareDemoInvoice562(options);native=demo.native;
  writeFileSync(demo.file,JSON.stringify(demo.binding),{mode:0o600,flag:'wx'});
 }});
 let second;
 try{
  const a=f.page,open=async page=>{
   await page.getByRole('link',{name:'Fortsetzen — gespeicherten Entwurf öffnen'}).click();
   await page.locator('.surface-browser-pairing[data-state="PAIR_READY"]').waitFor();
   return page.evaluate(async()=>{const r=await fetch(location.pathname+'/context',{cache:'no-store'});if(!r.ok)throw Error('Missing session');return (await r.json()).sessionId;});
  };
  await login(a,f,f.grants[0].grant);const firstSession=await open(a);
  second=await f.newSeparateProfile({width:980,height:850});const b=second.pages()[0];b.setDefaultTimeout(8000);
  await b.goto(await a.getByRole('link',{name:'Arbeitsplatz-Adresse für ein separat angemeldetes Profil'}).getAttribute('href'));
  await b.locator('[data-bootstrap-status][data-state="INITIALIZED"]').waitFor();
  await b.getByLabel('Kurzlebiger einmaliger Besitz- oder Wiederanmeldenachweis',{exact:true}).fill((await f.resumeForSeparateProfile()).proof);
  await b.getByRole('button',{name:'Geschützt wieder anmelden'}).click();await b.locator('[data-bootstrap-entry][data-outcome="SESSION_BOUND"]').waitFor();
  const secondSession=await open(b);assert.ok(firstSession&&secondSession&&firstSession!==secondSession);
  const routes=a.getByLabel('Native Referenz',{exact:true});
  const documents=await routes.locator('option').evaluateAll(ns=>ns.map(n=>JSON.parse(n.value)).filter(v=>v.kind==='DOCUMENT'));
  const wanted=documents.find(d=>d.objectId===native.invoiceId);assert.ok(wanted,'Bound invoice missing from the regular workspace');assert.equal(wanted.dataRevision,native.revision);
  const [erv]=await Promise.all([a.waitForResponse(r=>new URL(r.url()).pathname.endsWith('/workspace/erv')),a.getByRole('button',{name:'Eingangsrechnungsprüfung — nur lesen',exact:true}).click()]);
  assert.equal(erv.status(),200);assert.equal((await erv.json()).invoiceId,native.invoiceId);
  await a.locator('[id="shell.context-selection"][data-state="CURRENT_CONTEXT"][data-module="pan.erv"]').waitFor({state:'attached'});
  await a.getByRole('button',{name:'Aktuellen ERV-Vorgang wählen',exact:true}).click();
  await a.locator('.workspace-surfaces[data-state="SURFACE_CURRENT_DOCUMENT_SELECTED"]').waitFor();
  assert.equal(JSON.parse(await routes.inputValue()).objectId,native.invoiceId);
  const press=(page,name)=>page.getByRole('button',{name,exact:true}).click();
  const paired=state=>Promise.all([a,b].map(p=>p.locator('.surface-browser-pairing[data-state="'+state+'"]').waitFor()));
  await press(a,'Kopplungscode für Dokument erzeugen');await a.locator('.surface-browser-pairing[data-state="PAIR_OFFERED"]').waitFor();
  const input=b.getByLabel('Code aus dem anderen Browserprofil',{exact:true});
  await input.fill(await a.getByLabel('Einmaliger Code für das andere Browserprofil',{exact:true}).inputValue());await input.press('Enter');
  await paired('PAIR_CLAIMED');await press(a,'Empfänger und Referenz bestätigen');await paired('PAIR_PAIRED');
  assert.equal(await b.locator('.native-display-frame').count(),0);
  const display=(p,op)=>p.waitForResponse(r=>r.url().endsWith('/workspace/surfaces/display-session-v1')&&r.request().postDataJSON()?.operation===op);
  const [offer]=await Promise.all([display(a,'offer'),press(a,'Begrenzte native Dokumentpräsentation freigeben')]);
  assert.equal(offer.status(),200);const grant=await offer.json();
  const allow=['invoiceId','revision','currency','invoiceAmountMinor','status'];assert.deepEqual(grant.grant.fields,allow);
  const accept=b.getByRole('button',{name:'Begrenzte Dokumentanzeige als Empfänger bestätigen',exact:true});
  const [stream,ack]=await Promise.all([b.waitForRequest(r=>r.url()===grant.displayOrigin+'/display/events'),b.waitForResponse(r=>r.url()===grant.displayOrigin+'/display/ack'&&r.request().postDataJSON()?.sessionId===grant.sessionId),accept.click()]);
  assert.equal(ack.status(),200);
  const frame=b.frameLocator('.native-display-frame');await frame.locator('body[data-state="DISPLAY_RENDERED"]').waitFor();
  assert.equal(await frame.locator('[data-field]').count(),allow.length);
  const fields=await frame.locator('[data-field]').evaluateAll(ns=>Object.fromEntries(ns.map(n=>[n.dataset.field,n.textContent])));
  assert.deepEqual(fields,Object.fromEntries(allow.map(k=>[k,String(native[k])])));
  const [wire]=await Promise.all([display(a,'revoke'),press(a,'Dokumentpräsentation widerrufen')]);
  assert.equal(wire.status(),200);assert.equal((await wire.json()).state,'REVOKED');assert.ok(Date.now()<grant.expiresAtMs);
  await b.locator('.native-display-frame').waitFor({state:'detached'});assert.equal(await b.locator('.native-display-host').textContent(),'');
  const headers=await stream.allHeaders();assert.ok(headers.authorization&&!headers.cookie);
  const {get}=await import('node:https');
  const status=await new Promise((ok,no)=>{
   const req=get(stream.url(),{ca:readFileSync(f.tls.options.tls.certPath),headers:{origin:grant.displayOrigin,authorization:headers.authorization}},res=>{ok(res.statusCode);res.destroy();});
   req.on('error',no);req.setTimeout(3000,()=>req.destroy(Error('Display read timeout')));
  });
  assert.equal(status,403);assert.deepEqual(f.errors,[]);
 }finally{try{await second?.close();}finally{await f.close();}}
});
test('605 separate profile follows the public sign-in address, uses its own resume proof and can log out independently',async()=>{
 const f=await processBrowserFixture562(),profiles=[];try{
  for(const width of [1440,390])profiles.push(await f.newSeparateProfile({width,height:900}));
  const [a,b]=profiles.map(c=>c.pages()[0]);for(const page of [a,b])page.setDefaultTimeout(7000);
  const open=async page=>{await page.getByRole('link',{name:'Fortsetzen — gespeicherten Entwurf öffnen'}).click();await page.locator('.surface-browser-pairing[data-state="PAIR_READY"]').waitFor();};
  await login(a,f,f.grants[0].grant);await open(a);
  const address=a.getByRole('link',{name:'Arbeitsplatz-Adresse für ein separat angemeldetes Profil'});await address.waitFor();const href=await address.getAttribute('href');assert.equal(href,f.tls.origin+'/t/tenant-a/workspace');
  // The user opens the address in the other profile, not another tab of the source profile.
  await b.goto(href);assert.equal(b.url(),f.tls.origin+entry);await b.locator('[data-bootstrap-status][data-state="INITIALIZED"]').waitFor();
  const proof=await f.resumeForSeparateProfile();await b.getByLabel('Kurzlebiger einmaliger Besitz- oder Wiederanmeldenachweis',{exact:true}).fill(proof.proof);
  const [res]=await Promise.all([b.waitForResponse(r=>r.url().endsWith('/bootstrap/resume')),b.getByRole('button',{name:'Geschützt wieder anmelden'}).click()]);assert.equal(res.status(),200);await b.locator('[data-bootstrap-entry][data-outcome="SESSION_BOUND"]').waitFor();await open(b);
  const session=page=>page.evaluate(async()=>{const r=await fetch(location.pathname+'/context',{cache:'no-store'});if(r.status!==200)throw Error('No current session');return (await r.json()).sessionId;});const sourceSession=await session(a);assert.notEqual(sourceSession,await session(b));
  for(const [page,width] of [[a,1440],[b,390]]){
   const link=page.getByRole('link',{name:'Arbeitsplatz-Adresse für ein separat angemeldetes Profil'});await link.focus();assert.equal(await link.evaluate(el=>el===document.activeElement),true);await link.scrollIntoViewIfNeeded();const box=await link.boundingBox();assert.ok(box&&box.width>0&&box.x>=0&&box.x+box.width<=width);
   await page.screenshot({path:join(process.env.PAN562_BROWSER_EVIDENCE,'605-profile-entry-'+width+'.png')});
  }
  for(const page of [a,b]){
   const routes=page.getByLabel('Native Referenz',{exact:true});await routes.locator('option').first().waitFor({state:'attached'});
   assert.deepEqual(await routes.locator('option').evaluateAll(opts=>opts.map(opt=>JSON.parse(opt.value).kind)),['MONITOR']);
   const pair=page.locator('.surface-browser-pairing'),offer=pair.getByRole('button',{name:'Kopplungscode für Dokument erzeugen',exact:true});
   assert.equal(await offer.isDisabled(),true,'Monitor-only catalog must not invite a document offer');
   assert.equal(await pair.getByText('Keine Dokumentreferenz ausgewählt.',{exact:false}).isVisible(),true);
   assert.equal(await pair.getByText('Ist dort kein Dokument aufgeführt, kann dieses Profil keinen Code erzeugen.',{exact:false}).isVisible(),true);
   assert.equal(await pair.getByLabel('Code aus dem anderen Browserprofil',{exact:true}).isEditable(),true);
  }
  // The receiver can check a code without a document; neither profile gets a pairing.
  const checkDenied=async(page,status,reason,message)=>{
   const pair=page.locator('.surface-browser-pairing'),input=pair.getByLabel('Code aus dem anderen Browserprofil',{exact:true});
   await input.fill('0'.repeat(20));const [wire]=await Promise.all([page.waitForResponse(r=>r.url().endsWith('/surfaces/browser-pair-v1')&&r.request().postDataJSON()?.operation==='claim'),input.press('Enter')]);
   assert.equal(wire.status(),status);assert.equal((await wire.json()).error,reason);await pair.getByText(message,{exact:false}).waitFor();assert.equal(await input.inputValue(),'');assert.equal(await pair.getByRole('button',{name:'Browserkopplung widerrufen',exact:true}).isDisabled(),true);
  };
  for(let n=0;n<5;n++)await checkDenied(b,400,'SURFACE_BROWSER_PAIR_CODE_DENIED','Code nicht angenommen.');
  await checkDenied(b,429,'SURFACE_BROWSER_PAIR_ATTEMPT_LIMIT_CAPACITY_DENIED','Prüfversuche begrenzt.');
  await checkDenied(a,400,'SURFACE_BROWSER_PAIR_CODE_DENIED','Code nicht angenommen.');
  for(const [page,width] of [[a,1440],[b,390]]){
   const feedback=page.locator('.surface-browser-pairing > [role="status"]');await feedback.scrollIntoViewIfNeeded();
   await page.screenshot({path:join(process.env.PAN562_BROWSER_EVIDENCE,'605-code-check-'+width+'.png')});
  }
  for(const p of [a,b]){const pair=p.locator('.surface-browser-pairing');const [wire]=await Promise.all([p.waitForResponse(r=>r.url().endsWith('/surfaces/browser-pair-v1')&&r.request().postDataJSON()?.operation==='list'),pair.getByRole('button',{name:'Kopplungsstatus prüfen'}).click()]);assert.equal(wire.status(),200);assert.deepEqual((await wire.json()).pairs,[]);}
  // Actual normal ERV route, no native reader injection. No pair or field grant is expected here.
  const [erv]=await Promise.all([b.waitForResponse(r=>new URL(r.url()).pathname.endsWith('/workspace/erv')),b.getByRole('button',{name:'Eingangsrechnungsprüfung — nur lesen',exact:true}).click()]);assert.equal(erv.status(),503);await b.getByText('Keine Rechnungsquelle angebunden.',{exact:false}).waitFor();
  await b.getByRole('button',{name:'Abmelden',exact:true}).click();await b.getByRole('heading',{name:'Abgemeldet',exact:true}).waitFor();assert.equal(await session(a),sourceSession);
 }finally{for(const c of profiles)await c.close();await f.close();}
});
test('P0 cold bootstrap: distinguish missing authorized invoice source from login failure; no personal preview after reload',async()=>{
 const f=await processBrowserFixture562();try{
  const p=f.page;await login(p,f,f.grants[0].grant);await p.getByRole('link',{name:'Fortsetzen — gespeicherten Entwurf öffnen',exact:true}).click();
  await p.locator('[data-backend="configuration"]').waitFor();
  const sessions=Object.values(JSON.parse(readFileSync(join(f.root,'protected-session','sessions.json'),'utf8')).payload.sessions);assert.deepEqual(sessions.map(({subjectId,role})=>({subjectId,role})),[{subjectId:'owner:local-demo',role:'reviewer'}]);
  const read=()=>p.waitForResponse(r=>new URL(r.url()).pathname==='/t/tenant-a/workspace/erv',{timeout:7000});
  for(const action of [()=>p.getByRole('button',{name:'Eingangsrechnungsprüfung — nur lesen',exact:true}).click(),()=>p.reload()]){
   const [response]=await Promise.all([read(),action()]);assert.equal(response.status(),503);assert.equal(await p.locator('body').getAttribute('data-erv-source-unconfigured'),'true');
   await p.getByText('Keine Rechnungsquelle angebunden. Ohne aktuellen Beleg ist keine persönliche Kartenvorschau möglich.',{exact:true}).waitFor();assert.equal(await p.locator('.erv-record-card,.workspace-invocations').count(),0);
  }
  const message=p.getByText('Keine Rechnungsquelle angebunden. Ohne aktuellen Beleg ist keine persönliche Kartenvorschau möglich.',{exact:true});
  for(const width of [1440,390]){await p.setViewportSize({width,height:900});await message.scrollIntoViewIfNeeded();const box=await message.boundingBox();assert.ok(box&&box.width>0&&box.x>=0&&box.x+box.width<=width);await p.screenshot({path:join(process.env.PAN562_BROWSER_EVIDENCE,'p595-erv-source-'+width+'.png')});}
  assert.equal(f.requests.some(r=>r.path.includes('/invocations/execute')),false);assert.deepEqual(f.errors,[]);
 }finally{await f.close();}
});
test('A1 actual fresh supported native bootstrap process to protected browser draft and native restart/resume without terminal business parameters',async()=>{
 const f=await processBrowserFixture562();let second;
 try{assert.equal(f.grants.length,1);await f.page.goto(f.tls.origin+entry);await f.page.locator('[data-bootstrap-status][data-state="PROOF_PENDING"]').waitFor();await capture562(f.page,'desktop-fresh-protected-entry');
  await f.page.setViewportSize({width:390,height:844});await capture562(f.page,'390-fresh-long-proof-label');await f.page.setViewportSize({width:1440,height:960});
  await login(f.page,f,f.grants[0].grant);assert.equal(await f.page.locator('input[name="proof"]').inputValue(),'');
  assert.equal(f.requests.filter(r=>r.path.endsWith('/bootstrap/claim')&&r.method==='POST').length,1);assert.equal(f.requests.some(r=>r.query.includes('proof')),false);
  await f.page.getByRole('link',{name:'Fortsetzen — gespeicherten Entwurf öffnen',exact:true}).click();await f.page.locator('[data-backend="configuration"]').waitFor();await f.page.getByRole('button',{name:'Ohne KI fortfahren',exact:true}).click();await f.page.locator('[data-backend="configuration"][data-outcome="PERSISTED"]').waitFor();
  assert.match(await f.page.locator('[data-backend="configuration"]').innerText(),/Revision 1/);
  await capture562(f.page,'desktop-confirmed-existing-draft');
  await f.page.reload();await f.page.locator('[data-backend="configuration"]').filter({hasText:'Gespeicherten Entwurf gelesen. Revision 1.'}).waitFor();assert.match(await f.page.locator('[data-backend="configuration"]').innerText(),/Revision 1/);
  await f.context.close();await f.stop();
  const sameOrigin=f.tls.origin,[lo,hi]=readFileSync('/proc/sys/net/ipv4/ip_local_port_range','utf8').trim().split(/\s+/).map(Number),port=Number(new URL(sameOrigin).port);
  assert.ok(port<lo||port>hi,'restart origin must not re-enter automatic allocation between real processes');assert.deepEqual(f.exits,[{code:0,signal:null}]);await f.restart();assert.equal(f.tls.origin,sameOrigin);assert.equal(f.grants.at(-1).purpose,'RESUME');
  second=await f.newContext();const page=await second.newPage();page.setDefaultTimeout(8000);await login(page,f,f.grants.at(-1).grant);await page.getByRole('link',{name:'Einrichten — bestehende Administration',exact:true}).click();await page.locator('[data-backend="administration"][data-outcome="READBACK_RECEIVED"]').waitFor();
  await page.getByRole('button',{name:'Agentenkonfiguration — Entwurf',exact:true}).click();await page.locator('[data-backend="configuration"]').filter({hasText:'Gespeicherten Entwurf gelesen. Revision 1.'}).waitFor();assert.match(await page.locator('[data-backend="configuration"]').innerText(),/Revision 1/);
  const actual=await page.evaluate(async()=>{const response=await fetch('/t/tenant-a/workspace/configuration',{credentials:'same-origin',cache:'no-store'});return{status:response.status,value:await response.json()};});assert.equal(actual.status,200);assert.equal(actual.value.revision,1);assert.equal(actual.value.draft.fields['model.reference'].value,'NONE');
  await page.getByRole('button',{name:'Administration — geschützt',exact:true}).click();await page.locator('[data-backend="administration"][data-outcome="READBACK_RECEIVED"]').waitFor();assert.match(await page.locator('[data-admin-diff="setup"]').innerText(),/Vorher: 1[\s\S]*Nachher geplant: 7/);
  await page.setViewportSize({width:390,height:844});await page.locator('[data-admin-diff="setup"]').scrollIntoViewIfNeeded();await capture562(page,'390-restarted-existing-admin-proposal',{draftRevision:actual.value.revision});
  assert.equal(f.stdout.join('').includes(f.grants[0].grant.proof),false);assert.equal(f.stderr.join('').includes(f.grants[0].grant.proof),false);assert.deepEqual(f.errors,[]);
  writeFileSync(join(process.env.PAN562_BROWSER_EVIDENCE,'actual-supported-process-browser-restart-readback.json'),JSON.stringify({instance:f.identity.instanceId,actualNativeProcessExits:f.exits,sourceCommit:f.identity.sourceCommit,sourceTree:f.identity.sourceTree,identityShapeNotDockerReadiness:true,actualProtectedBrowserFirstClaimRequests:1,actualRestartSeparateResume:true,actualPersistedDraftRevision:actual.value.revision,noAgentOrBusinessTerminalParameters:true,noProofURLLogsBrowserPersistence:true,notModelOrAudioOrProductionAcceptance:true},null,2)+'\n');
 }finally{await second?.close();await f.close();}
});
test('A1 actual browser lost native claim response remains UNKNOWN, does not repeat and reads current initialized target',async()=>{
 const f=await processBrowserFixture562();let cdp;
 try{await f.page.goto(f.tls.origin+entry);await f.page.locator('[data-bootstrap-status][data-state="PROOF_PENDING"]').waitFor();cdp=await f.context.newCDPSession(f.page);await cdp.send('Fetch.enable',{patterns:[{urlPattern:f.tls.origin+entry+'/claim',requestStage:'Response'}]});
  cdp.on('Fetch.requestPaused',async event=>{assert.equal(event.responseStatusCode,200);await cdp.send('Fetch.failRequest',{requestId:event.requestId,errorReason:'ConnectionClosed'});});
  await f.page.getByLabel('Kurzlebiger einmaliger Besitz- oder Wiederanmeldenachweis',{exact:true}).fill(f.grants[0].grant.proof);await f.page.locator('form button').click();await f.page.locator('[data-bootstrap-entry][data-outcome="UNKNOWN"]').waitFor();assert.equal(await f.page.locator('form button').isDisabled(),true);
  await cdp.send('Fetch.disable');await f.page.getByRole('button',{name:'Status erneut lesen — keine Mutation',exact:true}).click();await f.page.locator('[data-bootstrap-status][data-state="INITIALIZED"]').waitFor();assert.equal(f.requests.filter(r=>r.path.endsWith('/bootstrap/claim')&&r.method==='POST').length,1);assert.equal(await f.page.locator('form button').isDisabled(),true);
  await f.page.setViewportSize({width:390,height:844});await capture562(f.page,'390-real-lost-response-unknown-reconciliation');assert.deepEqual(f.errors,[]);
 }finally{await cdp?.detach();await f.close();}
});


test('A1 actual browser expired proof and unavailable native bootstrap remain explicit non-success; keyboard and CSS200',async()=>{
 const f=await processBrowserFixture562({proofTtlMs:1});
 try{await f.page.goto(f.tls.origin+entry);await f.page.locator('[data-bootstrap-status][data-state="PROOF_EXPIRED"]').waitFor();assert.equal(await f.page.locator('form button').isDisabled(),true);assert.match(await f.page.locator('[data-bootstrap-message]').innerText(),/abgelaufen/);
  await f.page.setViewportSize({width:390,height:844});await f.page.evaluate(()=>document.documentElement.style.zoom='2');await capture562(f.page,'390-css200-real-expired-proof');
  const refresh=f.page.getByRole('button',{name:'Status erneut lesen — keine Mutation',exact:true});await refresh.focus();assert.equal(await refresh.evaluate(e=>e===document.activeElement),true);await refresh.press('Enter');await f.page.locator('[data-bootstrap-status][data-state="PROOF_EXPIRED"]').waitFor();assert.equal(f.requests.filter(r=>r.path.endsWith('/claim')).length,0);
  await f.page.evaluate(()=>document.documentElement.style.zoom='1');await f.stop();await refresh.click();await f.page.getByText('Bootstrapdienst nicht erreichbar oder Statusvertrag ungültig.',{exact:false}).waitFor();assert.equal(await f.page.locator('form button').isDisabled(),true);await capture562(f.page,'390-actual-stopped-bootstrap-unavailable');assert.deepEqual(f.errors,[]);
 }finally{await f.close();}
});

test('A1 actual browser session expiry uses fixed bootstrap redirect and server denies stale CSRF without effect',async()=>{
 const f=await processBrowserFixture562({sessionTtlMs:1000});
 try{await login(f.page,f,f.grants[0].grant);const cookies=await f.context.cookies(),cookie=cookies.find(c=>c.name==='__Host-pan527-session');assert.ok(cookie);assert.equal(cookie.httpOnly,true);assert.equal(cookie.secure,true);
  await new Promise(resolve=>setTimeout(resolve,1200));await f.page.goto(f.tls.origin+'/t/tenant-a/workspace');assert.equal(f.page.url(),f.tls.origin+entry);await f.page.locator('[data-bootstrap-status][data-state="INITIALIZED"]').waitFor();assert.match(await f.page.locator('[data-bootstrap-message]').innerText(),/Wiederanmeldenachweis/);
  const denied=await f.page.evaluate(async()=>{const r=await fetch('/t/tenant-a/workspace/configuration',{method:'POST',headers:{'content-type':'application/json','x-pan563-context':'session:stale'},body:JSON.stringify({schemaVersion:'pansphaira.agent-configuration/answers/v1',expectedRevision:0,answers:[{field:'model.reference',value:'NONE',confirmation:'CONFIRM'}]})});return r.status;});assert.equal(denied,401);
  assert.equal(f.requests.filter(r=>r.path.endsWith('/bootstrap/claim')&&r.method==='POST').length,1);await f.page.setViewportSize({width:390,height:844});await capture562(f.page,'390-real-session-expired-current-initialized-state');
  assert.equal(await f.page.evaluate(()=>JSON.stringify({...localStorage,...sessionStorage})).then(value=>value.includes(f.grants[0].grant.proof)),false);assert.deepEqual(f.errors,[]);
 }finally{await f.close();}
});


test('P0 module navigation: regular workspace identifies the active administration route independently of its setup owner',async()=>{
 const f=await processBrowserFixture562();try{
  const p=f.page;await login(p,f,f.grants[0].grant);
  // Diagnostic only: retain booleans/status, never request or response bodies, URLs or principals.
  await p.addInitScript(()=>{const d=window.adminNavigationProbe={focused:false,enter:false,clicked:false,adminRoute:false};
   const admin=e=>e.target?.closest?.('button[data-workspace-module="/workspace/administration"]');
   document.addEventListener('focusin',e=>{if(admin(e))d.focused=true;},true);
   document.addEventListener('keydown',e=>{if(e.key==='Enter'&&admin(e))d.enter=true;},true);
   document.addEventListener('click',e=>{if(admin(e))d.clicked=true;},true);
   window.addEventListener('hashchange',()=>{if(location.hash==='#/workspace/administration')d.adminRoute=true;});
  });
  const wire={requested:0,status:null,finished:false,failed:false},isRead=r=>r.method()==='POST'&&new URL(r.url()).pathname==='/t/tenant-a/workspace/administration/read';
  p.on('request',r=>{if(isRead(r))wire.requested++;});p.on('response',r=>{if(isRead(r.request()))wire.status=r.status();});
  p.on('requestfinished',r=>{if(isRead(r))wire.finished=true;});p.on('requestfailed',r=>{if(isRead(r))wire.failed=true;});
  await p.getByRole('link',{name:'Fortsetzen — gespeicherten Entwurf öffnen',exact:true}).click();
  const go=async(name,backend)=>{const b=p.getByRole('button',{name,exact:true});await b.focus();await b.press('Enter');await p.locator(`[data-backend="${backend}"][data-outcome="READBACK_RECEIVED"]`).waitFor();};
  let visible=false;try{await go('Administration — geschützt','administration');visible=true;}finally{
   const dom=await p.evaluate(()=>{const value=document.querySelector('[data-backend="administration"]')?.dataset.outcome;
    return {...window.adminNavigationProbe,onAdmin:location.hash==='#/workspace/administration',outcome:['LOADING','WAITING_CURRENT_CONTEXT','DENIED','READBACK_RECEIVED'].includes(value)?value:'OTHER_OR_ABSENT'};
   }).catch(()=>({pageUnavailable:true}));const diagnostic=JSON.stringify({...dom,...wire,visible});console.log('PAN562_ADMIN_NAV_DIAGNOSTIC '+diagnostic);
   if(visible)assert.ok(dom.focused&&dom.enter&&dom.clicked&&dom.onAdmin&&wire.requested>0&&wire.status===200,diagnostic);
  }
  assert.ok(f.requests.some(r=>r.path.includes('/workspace/administration/')&&r.operation==='READ'));
  assert.equal(await p.locator('[id="workspace.section-name"]').textContent(),'Administration');assert.equal(await p.locator('[id="workspace.sidebar-context"]').textContent(),'Administration');
  for(const width of [1440,390]){await p.setViewportSize({width,height:900});await p.getByRole('button',{name:'Administration — geschützt',exact:true}).scrollIntoViewIfNeeded();await capture562(p,'active-administration-'+width,{route:'/workspace/administration',operation:'READ'});}
  await p.setViewportSize({width:1440,height:900});
  const description=p.locator('.product-brand p'),adminDescription=await description.innerText();
  assert.equal(adminDescription,'Geschützte Einrichtung, Freigaben und Wiederaufnahme');
  await p.evaluate(()=>{location.hash='/workspace/not-registered';});
  await p.getByRole('heading',{name:'Deep Link verweigert',exact:true}).waitFor();
  assert.equal(await description.isVisible(),true);assert.equal(await description.innerText(),'Gemeinsamer Arbeitsplatz · native Fachansichten','refused route still advertises administration');
  await capture562(p,'refused-route-after-administration',{operation:'DENIED'});
  const reread=p.waitForResponse(r=>isRead(r.request())&&r.status()===200);await p.goBack();await reread;
  await p.locator('[data-backend="administration"][data-outcome="READBACK_RECEIVED"]').waitFor();assert.equal(await description.innerText(),adminDescription);
  await go('Einrichtung und Betriebszustand','setup');assert.equal(await p.locator('[id="workspace.section-name"]').textContent(),'Einrichtung');assert.ok(!f.requests.some(r=>r.operation==='RUN_SYNTHETIC_SETUP'));assert.deepEqual(f.errors,[]);
 }finally{await f.close();}
});
test('AC05 pending knowledge import: the chosen connection disclosure keeps keyboard focus and operation after failure',{timeout:30000},async()=>{
 const f=await processBrowserFixture562(),pending=Promise.withResolvers(),release=Promise.withResolvers();try{
  const p=f.page;await login(p,f,f.grants[0].grant);await p.getByRole('link',{name:'Fortsetzen — gespeicherten Entwurf öffnen',exact:true}).click();
  await p.route('**/workspace/knowledge/app.js',async route=>{pending.resolve();await release.promise;await route.abort('failed');});
  await p.getByRole('button',{name:'Wissen und Capability — nur lesen',exact:true}).press('Enter');await p.getByText('Wissensexplorer wird geladen …',{exact:true}).waitFor();await pending.promise;
  const details=p.locator('[id="shell.widgets"] > details.workspace-connection-details'),summary=details.locator('summary');assert.equal(await summary.innerText(),'Verbindung & Status');
  await summary.press('Enter');assert.ok(await details.evaluate(e=>e.open&&document.activeElement===e.querySelector('summary')));
  release.resolve();await p.getByText('Pluginansicht konnte nicht gerendert werden.',{exact:true}).waitFor();
  assert.ok(await summary.evaluate(e=>document.activeElement===e),'module failure displaced the chosen connection disclosure');assert.equal(await summary.innerText(),'Verbindung prüfen');assert.ok(await details.evaluate(e=>e.open));
  await p.keyboard.press('Enter');assert.equal(await details.evaluate(e=>e.open),false);await p.keyboard.press('Space');assert.ok(await details.evaluate(e=>e.open));assert.deepEqual(f.errors,[]);
 }finally{release.resolve();await f.close();}
});
test('AC05 pending configuration import preserves the latest focus choice in the header',async()=>{
 const f=await processBrowserFixture562(),gate=Promise.withResolvers();try{
  const p=f.page;await login(p,f,f.grants[0].grant);
  await p.route('**/workspace/configuration-editor/app.js',async r=>{await gate.promise;await r.continue();},{times:1});
  const loading=p.waitForRequest('**/workspace/configuration-editor/app.js');
  await p.getByRole('link',{name:'Fortsetzen — gespeicherten Entwurf öffnen',exact:true}).click();await loading;
  const admin=p.getByRole('button',{name:'Administration — geschützt',exact:true}),logout=p.getByRole('button',{name:'Abmelden',exact:true});
  await admin.focus();assert.ok(await admin.evaluate(e=>document.activeElement===e));
  await logout.focus();assert.ok(await logout.evaluate(e=>document.activeElement===e));gate.resolve();
  await p.locator('[id="shell.context-selection"][data-state="CURRENT_CONTEXT"][data-module="pan.configuration"]').waitFor({state:'attached'});
  assert.deepEqual(await logout.evaluate(e=>({connected:e.isConnected,enabled:!e.disabled,focused:document.activeElement.id})),{connected:true,enabled:true,focused:await logout.getAttribute('id')});
 }finally{gate.resolve();await f.close();}
});
for(const width of [1440,390])test('AC05 regular workspace: failed knowledge view receives focus and browser Back restores administration at '+width,async()=>{
 const f=await processBrowserFixture562();try{
  const p=f.page;await p.setViewportSize({width,height:900});await login(p,f,f.grants[0].grant);
  // Hold only the real initial view import until the user has chosen the next module.
  const gate=Promise.withResolvers();await p.route('**/workspace/configuration-editor/app.js',async r=>{await gate.promise;await r.continue();},{times:1});
  const loading=p.waitForRequest('**/workspace/configuration-editor/app.js');
  try{await p.getByRole('link',{name:'Fortsetzen — gespeicherten Entwurf öffnen',exact:true}).click();await loading;
   await p.getByRole('button',{name:'Administration — geschützt',exact:true}).focus();
  }finally{gate.resolve();}
  await p.locator('[id="shell.context-selection"][data-state="CURRENT_CONTEXT"][data-module="pan.configuration"]').waitFor({state:'attached'});
  const admin=p.locator('[data-backend="administration"][data-outcome="READBACK_RECEIVED"]');
  await p.keyboard.press('Enter');await admin.waitFor();
  const path='/t/tenant-a/workspace/knowledge/app.js';await p.route('**'+path,r=>r.abort('failed'));
  const failure=p.waitForEvent('requestfailed',r=>new URL(r.url()).pathname===path);
  await p.getByRole('button',{name:'Wissen und Capability — nur lesen',exact:true}).press('Enter');await failure;
  const error=p.getByText('Pluginansicht konnte nicht gerendert werden.',{exact:true});await error.waitFor();
  const focusInError=await error.evaluate(e=>e===document.activeElement||document.activeElement===e.closest('main'));
  await error.scrollIntoViewIfNeeded();await capture562(p,'failed-knowledge-focus-'+width,{route:'/workspace/knowledge',focusInError});
  const read=p.waitForResponse(r=>new URL(r.url()).pathname==='/t/tenant-a/workspace/administration/read'&&r.request().method()==='POST');await p.goBack();assert.equal((await read).status(),200);await admin.waitFor();
  assert.equal(await p.locator('[id="workspace.section-name"]').innerText(),'Administration');await p.waitForFunction(()=>document.activeElement===document.querySelector('main'));assert.equal(await error.count(),0);
  assert.ok(focusInError,'keyboard focus must reach the visible failed view');assert.deepEqual(f.errors,[]);
 }finally{await f.close();}
});
test('regular knowledge admits only the selected synthetic worked example edition and prepares without effects',async()=>{
 const {createHash}=await import('node:crypto');const path='packages/knowledge-solution/corpus/methods/margin-worked-example.md';
 const profile=JSON.parse(readFileSync('packages/knowledge-solution/profiles/corpus-profile.json','utf8')),bytes=readFileSync(path),sha=createHash('sha256').update(bytes).digest('hex');
 const entry=profile.files.find(f=>path.endsWith('/'+f.path));assert.equal(entry.expectedContentDigest,sha);assert.ok(entry.permittedUses.includes('CURATED_READ'));assert.equal(entry.licence,'CC0-1.0');
 const selector='knowledge:margin-worked-example',endpoint='/t/tenant-a/workspace/knowledge/read';
 const f=await processBrowserFixture562({prepareInstance({root,identity}){writeFileSync(join(root,'workspace-knowledge-owner-v1.json'),JSON.stringify({schemaVersion:'pansphaira.workspace-knowledge/local-curated-read/v1',tenantId:identity.tenantId,instanceId:identity.instanceId,generation:identity.generation,editionId:profile.editionId,readScope:selector}),{mode:0o600,flag:'wx'});}});
 try{const p=f.page;await login(p,f,f.grants[0].grant);await p.getByRole('link',{name:'Fortsetzen — gespeicherten Entwurf öffnen',exact:true}).click();await p.locator('[id="shell.context-selection"][data-state="CURRENT_CONTEXT"]').waitFor({state:'attached'});
  for(const width of [1440,390]){await p.setViewportSize({width,height:900});const next=op=>p.waitForResponse(r=>new URL(r.url()).pathname===endpoint&&r.request().method()==='POST'&&r.request().postDataJSON().operation===op);
   const [r]=await Promise.all([next('READ'),p.getByRole('button',{name:'Wissen und Capability — nur lesen',exact:true}).press('Enter')]);assert.equal(r.status(),200);const v=await r.json();assert.deepEqual(v.entries.map(e=>e.selector),[selector],'REGULAR_EDITION_READ_SCOPE_MISSING');const e=v.entries[0];assert.equal(e.source.path,path);assert.equal(e.source.version,profile.editionId);assert.equal(e.source.sha256,sha);assert.equal(e.content,bytes.toString());
   await p.locator('.knowledge-list button').press('Enter');const detail=p.locator('.knowledge-detail');await detail.getByText(profile.editionId,{exact:true}).waitFor();await detail.getByText(path,{exact:true}).waitFor();await detail.getByText(bytes.toString().trim(),{exact:true}).waitFor();await detail.scrollIntoViewIfNeeded();await capture562(p,'regular-edition-'+width,{edition:profile.editionId,selector,sha});
   const [reply]=await Promise.all([next('PREFLIGHT'),p.getByRole('button',{name:'Effect-free Qualitäts-/HMI-Preflight prüfen',exact:true}).click()]);assert.equal(reply.status(),200);const result=await reply.json();assert.equal(result.preflight.qualityOutcome,'PROPOSED');assert.equal(result.preflight.hmiPreparation,'PREPARATION_ONLY');assert.deepEqual(result.preflight.requestedRights,[]);assert.deepEqual(result.preflight.writeTargets,[]);assert.equal(result.preflight.publicationPerformed,false);assert.equal(result.preflight.submissionPerformed,false);assert.equal(result.authority,'NONE');assert.equal(result.activation,'NOT_AUTHORIZED');assert.equal(result.lifecycleState,'DESCRIBED_INACTIVE');assert.equal(result.effectsProduced,false);const proposal=p.locator('[data-knowledge-preflight="PROPOSED"]');await proposal.waitFor();await proposal.scrollIntoViewIfNeeded();await capture562(p,'regular-edition-proposal-'+width,{scope:selector,authority:result.authority,activation:result.activation});writeFileSync(join(process.env.PAN562_BROWSER_EVIDENCE,'knowledge-wire-'+width+'.json'),JSON.stringify({width,selector,source:e.source,text:e.content,outcome:result.preflight.qualityOutcome,hmiPreparation:result.preflight.hmiPreparation,authority:result.authority,activation:result.activation,submitted:result.preflight.submissionPerformed,published:result.preflight.publicationPerformed},null,2));
   await p.getByRole('button',{name:'Administration — geschützt',exact:true}).press('Enter');await p.locator('[data-backend="administration"][data-outcome="READBACK_RECEIVED"]').waitFor();}assert.deepEqual(f.errors,[]);
 }finally{await f.close();}
});
test('P0 regular knowledge consumer reads an empty source without authority; a native denial stays in its module',async()=>{
 const f=await processBrowserFixture562();try{
  const p=f.page;await login(p,f,f.grants[0].grant);await p.getByRole('link',{name:'Fortsetzen — gespeicherten Entwurf öffnen',exact:true}).click();
  const open=async name=>{const b=p.getByRole('button',{name,exact:true});await b.focus();await b.press('Enter');};
  const name='Wissen und Capability — nur lesen',path='/t/tenant-a/workspace/knowledge/read';
  for(const width of [1440,390]){
   await p.setViewportSize({width,height:900});const response=p.waitForResponse(r=>new URL(r.url()).pathname===path);await open(name);const r=await response,req=r.request(),v=await r.json();
   assert.equal(req.method(),'POST');assert.equal(req.postDataJSON().operation,'READ');assert.equal(r.status(),200);assert.deepEqual(v.entries,[]);assert.equal(v.preflight,null);assert.equal(v.authority,'NONE');assert.equal(v.activation,'NOT_AUTHORIZED');assert.equal(v.lifecycleState,'DESCRIBED_INACTIVE');assert.equal(v.effectsProduced,false);
   const view=p.locator('[data-backend="knowledge"][data-outcome="EMPTY"]');await view.waitFor();assert.ok((await view.innerText()).includes(v.generationDigest));assert.equal(await view.getByRole('button').count(),0);await view.locator('[role=status]').scrollIntoViewIfNeeded();await capture562(p,'knowledge-empty-'+width,{operation:'READ',outcome:'EMPTY'});
   await open('Administration — geschützt');await p.locator('[data-backend="administration"][data-outcome="READBACK_RECEIVED"]').waitFor();
  }
  // Forward the real authenticated read with an obsolete generation; never fulfil a synthetic response.
  await p.route('**'+path,route=>route.continue({postData:JSON.stringify({...route.request().postDataJSON(),generationDigest:'0'.repeat(64)})}));
  const denied=p.waitForResponse(r=>new URL(r.url()).pathname===path);await open(name);const failed=await denied;assert.equal(failed.status(),409);await p.locator('[data-backend="knowledge"][data-outcome="DENIED"]').waitFor();
  await open('Einrichtung und Betriebszustand');await p.locator('[data-backend="setup"][data-outcome="READBACK_RECEIVED"]').waitFor();assert.deepEqual(f.errors,[]);
 }finally{await f.close();}
});
test('A1 browser demo choice uses actual existing administration proposal and persists confirmed setup through logout/restart',async()=>{
 const f=await processBrowserFixture562();
 try{await login(f.page,f,f.grants[0].grant);await f.page.getByRole('link',{name:'Demo auswählen — bestehender synthetischer Setup-Pfad',exact:true}).click();await f.page.locator('[data-backend="administration"][data-outcome="READBACK_RECEIVED"]').waitFor();
  const {buildPocGuidedDemoSetupPlanV1,expectedPocGuidedDemoTemplatesV1}=await import('../../dist/packages/contracts/src/index.js');
  const plan=buildPocGuidedDemoSetupPlanV1(JSON.parse(readFileSync(new URL('../../examples/poc-release/showcase-v1.json',import.meta.url),'utf8')),expectedPocGuidedDemoTemplatesV1(),{templateId:'quick-tour'});
  const target=join(f.root,'existing-product',plan.storage.ownedStateRoot,'dashboard-status.json');
  assert.equal(JSON.parse(readFileSync(target,'utf8')).progress.completedStages,1);
  await f.page.locator('#pan550-setup-confirmation').check();await f.page.getByRole('button',{name:'Genau diese synthetische Einrichtung einmalig ausführen',exact:true}).click();await f.page.locator('[data-backend="administration"][data-outcome="OUTCOME_UNCONFIRMED"]').waitFor();
  assert.equal(JSON.parse(readFileSync(target,'utf8')).progress.completedStages,7);
  await f.page.getByRole('button',{name:'Aktuellen Kontext und persistiertes Setupziel unabhängig lesen',exact:true}).click();await f.page.locator('[data-backend="administration"][data-outcome="PERSISTED_TARGET_RECONCILED"]').waitFor();assert.equal(f.requests.filter(r=>r.operation==='RUN_SYNTHETIC_SETUP').length,1);
  await f.page.getByRole('button',{name:'Abmelden',exact:true}).click();await f.page.getByRole('heading',{name:'Abgemeldet',exact:true}).waitFor();assert.equal(Object.keys(JSON.parse(readFileSync(join(f.root,'protected-session','sessions.json'),'utf8')).payload.sessions).length,0);
  await f.restart();assert.equal(f.grants.at(-1).purpose,'RESUME');assert.equal(JSON.parse(readFileSync(target,'utf8')).progress.completedStages,7);
  await login(f.page,f,f.grants.at(-1).grant);await f.page.getByRole('link',{name:'Einrichten — bestehende Administration',exact:true}).click();await f.page.locator('[data-backend="administration"][data-outcome="READBACK_RECEIVED"]').waitFor();assert.match(await f.page.locator('[data-admin-diff="setup"]').innerText(),/Vorher: 7[\s\S]*Nachher geplant: 7/);
  assert.equal(await f.page.getByRole('button',{name:'Genau diese synthetische Einrichtung einmalig ausführen',exact:true}).isDisabled(),true);await capture562(f.page,'desktop-real-demo-persisted7-after-logout-restart',{setupStages:7});assert.deepEqual(f.errors,[]);
 }finally{await f.close();}
});

test('701 AC02 selected offer preparation shows its recorded policy reason, separate from a later summary',async()=>{
 const tenantId='panskys-zoo-demo',f=await processBrowserFixture562({tenantId,prepareInstance({root,identity}){writeFileSync(join(root,'workspace-offer-owner-v1.json'),JSON.stringify({schemaVersion:'pansphaira.workspace-offer/local-synthetic-v1',tenantId,instanceId:identity.instanceId,generation:identity.generation}),{mode:0o600,flag:'wx'});}});
 try{
  const p=f.page,btn=name=>p.getByRole('button',{name,exact:true});await p.goto(f.tls.origin+'/t/'+tenantId+'/bootstrap');await p.getByLabel('Kurzlebiger einmaliger Besitz- oder Wiederanmeldenachweis',{exact:true}).fill(f.grants[0].grant.proof);await p.locator('form button').click();await p.getByRole('link',{name:'Fortsetzen — gespeicherten Entwurf öffnen',exact:true}).click();await btn('Administration — geschützt').click();await btn('Lokalen Angebotsentwurf prüfen').click();await p.getByText(/^Keine Position →/).waitFor();await btn('Vor dem Speichern pausieren').click();await p.getByText('Neue Aktionen sind angehalten.',{exact:true}).waitFor();await btn('Aufgezeichnete Vorschlagsquellen lesen').click();
  const {DatabaseSync}=await import('node:sqlite'),fs=await import('node:fs'),dir=join(f.root,'existing-product/local-offer/pan453-owned-v2'),file=join(dir,'approvals.json'),original=fs.readFileSync(file,'utf8'),[proposal]=Object.values(JSON.parse(original).proposals);assert.deepEqual(proposal.reasonCodes,['LOCAL_OFFER_REQUIRES_OWNER']);assert.equal(proposal.outcome,'OWNER_ESCALATION');
  const db=new DatabaseSync(join(f.root,'existing-product/native-ui-displays-v2/resource-budget.sqlite'),{readOnly:true});let pair;try{pair=db.prepare('SELECT bytes FROM workspace_ui_context_outbox_v1 ORDER BY seq').all().map(row=>JSON.parse(row.bytes)).filter(e=>e.payload.resourceRefs?.offer?.proposalDigest===proposal.proposalDigest);}finally{db.close();}assert.deepEqual(pair.map(e=>e.kind),['INTENT_ACCEPTED','INTENT_COMPLETED']);assert.equal(pair[1].payload.resourceRefs.offer.actionDigest,proposal.actionDigest);
  const rec=p.locator('[data-workspace-task-history]').filter({hasText:proposal.proposalDigest}),seek=async e=>{await rec.getByLabel('Aufgezeichnete Ownersequenz').selectOption(String(e.seq));await rec.getByRole('button',{name:'Historie lesen',exact:true}).click();await rec.getByText('Aufgezeichneter Schritt '+e.seq+' · '+e.kind,{exact:true}).waitFor();};await seek(pair[1]);
  const reason=rec.getByRole('group',{name:'Aufgezeichnete Entscheidungsbegründung'});assert.equal(await reason.count(),1,'selected completion must display its original decision evidence');await reason.getByText('Die Angebotsposition erfordert die Freigabe durch den Owner.',{exact:true}).waitFor();await reason.getByText(proposal.reasonCodes[0],{exact:true}).waitFor();await reason.getByText(proposal.decisionDigest,{exact:true}).waitFor();await rec.getByText('Spätere Modellzusammenfassung: nicht vorhanden.',{exact:true}).waitFor();
  await seek(pair[0]);await reason.getByText('Für diesen Schritt ist keine Begründung belegt.',{exact:true}).waitFor();assert.equal(await rec.getByText(proposal.reasonCodes[0],{exact:true}).count(),0);assert.equal(fs.readFileSync(file,'utf8'),original);assert.equal(fs.existsSync(join(dir,'offer-draft-line-v1.json')),false);
  fs.unlinkSync(file);await rec.getByLabel('Aufgezeichnete Ownersequenz').selectOption(String(pair[1].seq));await rec.getByRole('button',{name:'Historie lesen',exact:true}).click();await rec.getByText('Schritt nicht verfügbar.',{exact:true}).waitFor();assert.equal(await rec.getByText(proposal.reasonCodes[0],{exact:true}).count(),0);assert.equal(fs.existsSync(file),false);
 }finally{await f.close();}
});

test('565 AC02 regular connection dialog explains owner availability without setting a reference',async()=>{
 const {nativeFixture527,request527}=await import('../pan527/helpers.mjs');
 const {createProtectedBrowserBootstrapV1}=await import('../../src/pan562/native-browser-bootstrap.mjs');
 const {connectionOptions565}=await import('../pan565/native-fixture.mjs');
 const {launch549}=await import('../pan549/browser-fixture.mjs');
 const {mkdirSync}=await import('node:fs');
 const tls=await nativeFixture527(),tenantId='tenant-a',subjectId='owner:local-demo';let app,b;
 try {
  await new Promise(r=>tls.gateway.server.close(r));const root=join(tls.root,'reference-only');mkdirSync(root,{mode:0o700});
  const {summary}=connectionOptions565({origin:'unused'},null,{grant:false});
  Object.assign(summary,{authMethod:'NONE_LOCAL',secretReference:null,availability:{runtime:false,provider:false,auth:false,model:false,functions:false}});
  app=createProtectedBrowserBootstrapV1({optIn:true,origin:tls.origin,tls:tls.options.tls,identity:tls.tenants[0].identity,root,subjectId,proofTtlMs:60000,sessionTtlMs:180000,modelReference:{tenantId,subjectId,summary}});await app.listen();
  b=await launch549({tls,issue:()=>app.sessions.issueOwnerSession({subjectId,role:'reader',expiresAtMs:Date.now()+120000})});
  const p=b.context.pages()[0],writes=[],base='/t/tenant-a/workspace/model-connection';
  p.on('request',r=>{if(new URL(r.url()).pathname.startsWith(base)&&r.method()!=='GET')writes.push(r.method());});
  await p.goto(tls.origin+app.workspacePath);await p.getByRole('button',{name:'Sichere Modellverbindung öffnen',exact:true}).click();
  await p.locator('#pan565-connection-choice').selectOption(summary.connectionId);
  const panel=p.locator('#pan565-choice-capabilities');await panel.waitFor({timeout:3000});
  const {createHash}=await import('node:crypto');
  const response=await request527(tls,base,{origin:tls.origin,cookie:b.who.cookieHeader,'x-pan565-session':'session:'+createHash('sha256').update(b.who.cookieHeader).digest('hex')});assert.equal(response.status,200);
  const saved=JSON.parse(response.body);assert.equal(saved.connections.length,1);const [c]=saved.connections;
  assert.equal(c.connectionId,summary.connectionId);assert.deepEqual(c.availability,summary.availability);assert.equal(c.authMethod,'NONE_LOCAL');
  assert.equal(saved.selectedConnectionId,null);assert.equal(saved.revision,0);assert.equal(saved.consent,'NOT_GRANTED');assert.equal(saved.readyForInference,false);
  assert.deepEqual(await panel.locator('dt').allTextContents(),['Runtime','Provider','Authverfahren','Modell','Funktionen']);
  assert.equal(saved.reason,'REFERENCE_ONLY');assert.ok(Object.values(saved.checks).every(check=>check.state==='NOT_RUN'));
  assert.deepEqual(await panel.locator('dd').allTextContents(),['Nicht geprüft',c.provider+' · Nicht geprüft','Keine Anmeldung (lokal) · Nicht geprüft',c.model+' · Nicht geprüft','Nicht geprüft']);
  assert.ok(await panel.getByText('Referenz ohne Transport. Die tatsächliche Verfügbarkeit wurde nicht geprüft.',{exact:true}).isVisible());
  for(const [width,zoom] of [[1280,1],[390,1],[390,2]]){await p.setViewportSize({width,height:900});await p.evaluate(z=>{document.body.style.zoom=String(z);},zoom);await panel.scrollIntoViewIfNeeded();assert.ok(await panel.evaluate(el=>[...el.querySelectorAll('dt,dd')].every(x=>x.offsetHeight>0&&x.scrollWidth<=x.clientWidth+1)));await panel.screenshot({path:join(process.env.PAN562_BROWSER_EVIDENCE,`565-ac02-${width}-${zoom}.png`)});}
  await p.locator('#pan565-connection-choice').selectOption('');assert.equal(await panel.isVisible(),false);assert.deepEqual(writes,[]);
 } finally {await b?.context.close();await app?.close();await tls.close();}
});

test('565 regular bootstrap selects only the owner-mapped synthetic reference and rereads it without a transport',async()=>{
 const {nativeFixture527,request527}=await import('../pan527/helpers.mjs');
 const {createProtectedBrowserBootstrapV1}=await import('../../src/pan562/native-browser-bootstrap.mjs');
 const {connectionOptions565}=await import('../pan565/native-fixture.mjs');
 const {mkdirSync}=await import('node:fs');const {createHash}=await import('node:crypto');
 const {launch549}=await import('../pan549/browser-fixture.mjs');
 const tls=await nativeFixture527();let app,b;
 const tenantId='tenant-a',subjectId='owner:local-demo',base='/t/tenant-a/workspace/model-connection';
 const {summary}=connectionOptions565({origin:'unused'},null,{grant:false});
 Object.assign(summary,{authMethod:'NONE_LOCAL',secretReference:null,availability:{runtime:false,provider:false,auth:false,model:false,functions:false}});
 const id=summary.connectionId;
 try {
  await new Promise(r=>tls.gateway.server.close(r));const root=join(tls.root,'reference-only');mkdirSync(root,{mode:0o700});
  app=createProtectedBrowserBootstrapV1({optIn:true,origin:tls.origin,tls:tls.options.tls,identity:tls.tenants[0].identity,root,subjectId,proofTtlMs:60000,sessionTtlMs:180000,modelReference:{tenantId,subjectId,summary}});await app.listen();
  const issue=(s,who)=>s.issueOwnerSession({subjectId:who,role:'reader',expiresAtMs:Date.now()+120000});
  b=await launch549({tls,issue:()=>issue(app.sessions,subjectId)});const p=b.context.pages()[0];p.setDefaultTimeout(7500);
  const open=()=>p.getByRole('button',{name:'Sichere Modellverbindung öffnen',exact:true}).click();
  const independent=()=>p.waitForResponse(r=>new URL(r.url()).pathname===base&&r.request().method()==='GET');
  const writes=[];p.on('request',r=>{if(r.url().includes(base)&&r.method()==='POST')writes.push(new URL(r.url()).pathname);});
  await p.goto(tls.origin+app.workspacePath);const [first]=await Promise.all([independent(),open()]);const available=await first.json();assert.deepEqual(available.connections.map(c=>c.connectionId),[id]);assert.equal(available.selectedConnectionId,null);
  await p.locator('#pan565-connection-choice').selectOption(id);assert.deepEqual(writes,[]);
  const [persisted]=await Promise.all([independent(),p.getByRole('button',{name:'Genau diese Referenz setzen',exact:true}).click()]);assert.equal((await persisted.json()).revision,1);
  await p.reload();const [fresh]=await Promise.all([independent(),open()]);const saved=await fresh.json();assert.equal(fresh.status(),200);assert.equal(saved.binding.subjectId,subjectId);assert.equal(saved.selectedConnectionId,id);assert.equal(saved.persisted,true);assert.equal(saved.revision,1);assert.equal(saved.consent,'NOT_GRANTED');assert.equal(saved.inferenceOffer,null);assert.equal(saved.readyForInference,false);assert.ok(Object.values(saved.checks).every(c=>c.state==='NOT_RUN'));await p.locator('#pan565-confirmed-reference').filter({hasText:id}).waitFor();assert.equal(await p.locator('#pan565-probe-REACHABILITY').isDisabled(),true);assert.deepEqual(writes,[base+'/select']);
  await p.locator('#pan565-confirmed-reference').scrollIntoViewIfNeeded();await p.screenshot({path:join(process.env.PAN562_BROWSER_EVIDENCE,'565-reference-only.png')});
  const select={schemaVersion:'pansphaira.workspace-model-connection/select/v1',expectedRevision:0,connectionId:id};
  const call=(issued,path,body)=>request527(tls,path,{cookie:issued.cookieHeader,origin:tls.origin,'x-pan565-session':'session:'+createHash('sha256').update(issued.cookieHeader).digest('hex')},body?'POST':'GET',body);
  const other=issue(app.sessions,'synthetic:other');const visible=JSON.parse((await call(other,base)).body);assert.deepEqual(visible.connections,[]);assert.equal(visible.selectedConnectionId,null);assert.equal((await call(other,base+'/select',select)).status,409);assert.equal((await call(other,base+'/select',{...select,subjectId,tenantId})).status,400);assert.equal(JSON.parse((await call(other,base)).body).revision,0);
  const foreign=issue(tls.gateway.sessionAdapter('tenant-b'),subjectId);for(const [path,body] of [[base,undefined],[base+'/select',select]]){const r=await call(foreign,path,body);assert.ok([401,403].includes(r.status));assert.ok(!r.body.includes(id));}
  const denied=await call(b.who,base+'/probe',{schemaVersion:'pansphaira.workspace-model-connection/probe/v1',expectedRevision:1,identityDigest:saved.identityDigest,phase:'REACHABILITY'});assert.equal(denied.status,400);assert.equal(JSON.parse((await call(b.who,base)).body).revision,1);
 } finally {await b?.context.close();await app?.close();await tls.close();}
});
