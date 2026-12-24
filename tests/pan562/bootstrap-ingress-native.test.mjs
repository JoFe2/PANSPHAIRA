import test from 'node:test';import assert from 'node:assert/strict';import {readFileSync}from'node:fs';import{join}from'node:path';
import {bootstrapFixture562,claimBody562}from'./bootstrap-fixture.mjs';
const entry='/t/tenant-a/bootstrap';
test('605 demo invoice needs a private matching binding and the actual authenticated local owner',async()=>{
 const {writeFileSync,chmodSync,unlinkSync}=await import('node:fs');
 const {prepareDemoInvoice562}=await import('./bootstrap-fixture.mjs');
 const f=await bootstrapFixture562();
 try{
  const {binding,file,native}=await prepareDemoInvoice562(f.options);
  const read=(subjectId,role='reviewer')=>{
   const {cookieHeader:cookie}=f.sessions.issueOwnerSession({subjectId,role,expiresAtMs:Date.now()+60000});
   return f.request('/t/tenant-a/workspace/erv?objectId='+native.invoiceId,{origin:f.tls.origin,cookie});
  };
  await f.restart();assert.equal((await read(binding.subjectId)).status,503,'A database alone must not grant access');
  const save=delta=>writeFileSync(file,JSON.stringify({...binding,...delta}),{mode:0o600});
  for(const delta of [{tenantId:'tenant-b'},{instanceId:'other'},{generation:binding.generation+1},{subjectId:'reader:other'},{bindingDigest:'0'.repeat(64)},{root:f.root}]){
   save(delta);await assert.rejects(f.restart(),/BROWSER_BOOTSTRAP_(ERV_)?OWNER_DENIED/);
  }
  save({});chmodSync(file,0o644);await assert.rejects(f.restart(),/HOSTED_AUTH_UNAVAILABLE/);chmodSync(file,0o600);
  await f.restart();assert.equal((await read(binding.subjectId)).status,200);
  assert.equal((await read('reader:other')).status,403,'A different user in the same tenant must not inherit invoice access');
  assert.equal((await read(binding.subjectId,'reader')).status,403);
  // Even a current session and its own valid tab are not a grant to another owner's card.
  const {createHash}=await import('node:crypto'),workspace='/t/tenant-a/workspace';
  for(const [subjectId,role,allowed] of [[binding.subjectId,'reviewer',true],['reader:other','reviewer',false],[binding.subjectId,'reader',false]]){
   const {cookieHeader:cookie}=f.sessions.issueOwnerSession({subjectId,role,expiresAtMs:Date.now()+60000});
   const headers={origin:f.tls.origin,cookie,'x-pan548-session':'session:'+createHash('sha256').update(cookie).digest('hex')};
   const boot=await f.request(workspace+'/context-selection/tab',headers,'POST',{});assert.equal(boot.status,200);
   const {tabProof,snapshot:{context:c}}=JSON.parse(boot.body),tabId=c.binding.tabId;
   const tab={...headers,'x-pan548-tab':tabProof,'x-pan548-tab-id':tabId};
   const search=await f.request(workspace+'/invoice-navigation/search',tab,'POST',{schemaVersion:'pansphaira.workspace-invoice-search/v1',context:{schemaVersion:'pansphaira.workspace-context/verify/v1',tabId,contextHandle:c.contextHandle},query:native.invoiceId});
   assert.equal(search.status,allowed?200:403);if(allowed)assert.deepEqual(JSON.parse(search.body).candidates.map(x=>x.objectId),[native.invoiceId]);else assert.ok(!search.body.includes(native.invoiceId));
   const claim=await f.request(workspace+'/context-selection',tab,'POST',{schemaVersion:'pansphaira.workspace-context/claim/v1',tabId,moduleId:'pan.erv',viewId:'pan.erv.view',primaryObjectId:native.invoiceId,selection:null,expected:{...c.revisions,domainRevision:native.revision,epoch:c.binding.epoch}});
   assert.equal(claim.status,allowed?200:403);
   if(!allowed)assert.equal(JSON.parse(claim.body).error,'HOSTED_ROLE_DENIED');
   const context=allowed?JSON.parse(claim.body).context:c;
   const view=await f.request(workspace+'/module-view',{...tab,'x-pan546-context':context.contextHandle});
   assert.equal(view.status,allowed?200:403);
   if(allowed){
    const preview=await f.request(workspace+'/module-view/preview',tab,'POST',{schemaVersion:'pansphaira.workspace-module-view/preview/v1',context:{schemaVersion:'pansphaira.workspace-context/verify/v1',tabId,contextHandle:context.contextHandle},delta:{schemaVersion:'pansphaira.workspace-module-view/delta/v1',operations:[{kind:'RESIZE',instanceId:'native-review',size:'compact'}]}});
    assert.equal(preview.status,400);assert.equal(JSON.parse(preview.body).error,'VIEW_INSTANCE_DENIED');
   }
  }
  unlinkSync(file);await f.restart();assert.equal((await read(binding.subjectId)).status,503);
 }finally{await f.close();}
});
test('548 scoped invoice task requires a separate native grant and live assignment for this owner',async()=>{
 const {writeFileSync,unlinkSync}=await import('node:fs');
 const {createHash}=await import('node:crypto');
 const {connectionOptions565}=await import('../pan565/native-fixture.mjs');
 const {prepareDemoInvoice562}=await import('./bootstrap-fixture.mjs');
 const f=await bootstrapFixture562(),base='/t/tenant-a/workspace/model-connection';
 try{
  const {binding,file}=await prepareDemoInvoice562(f.options);
  writeFileSync(file,JSON.stringify(binding),{mode:0o600,flag:'wx'});
  const {tenantId,instanceId,generation,subjectId}=binding,port=65534;
  const connection=connectionOptions565({origin:'http://127.0.0.1:'+port},null);
  Object.assign(connection.summary,{authMethod:'NONE_LOCAL',secretReference:null});
  connection.productGrant.allowedPurposes=['purpose:ui-view-proposal'];
  const assignment={schemaVersion:'pansphaira.workspace-model/local-route-assignment/v1',tenantId,instanceId,generation,subjectId,purpose:'purpose:ui-view-proposal',expiresAtMs:Date.now()+120000,port,summary:connection.summary,pricing:null,productGrant:null};
  const bytes=JSON.stringify(assignment),manifest=join(f.root,'workspace-model-route-owner-v1.json');
  writeFileSync(manifest,bytes,{mode:0o600,flag:'wx'});
  const digest=createHash('sha256').update(bytes).digest('hex');
  f.options.modelRouteDigest=digest;
  const scope={tenantId,instanceId,generation,subjectId,manifestDigest:digest,connection};
  f.options.viewTaskOwner=()=>scope;
  await f.restart();
  const headers=subjectId=>{const {cookieHeader:cookie}=f.sessions.issueOwnerSession({subjectId,role:'reader',expiresAtMs:Date.now()+60000});return {origin:f.tls.origin,cookie,'x-pan565-session':'session:'+createHash('sha256').update(cookie).digest('hex')};};
  const own=headers(subjectId),other=headers('reader:other');
  const html=await f.request('/t/tenant-a/workspace',own);
  assert.equal(html.status,200);assert.match(html.body,/data-owner-agent-runs="true"/);
  const read=await f.request(base,own),model=JSON.parse(read.body);assert.equal(read.status,200,model.error);
  assert.deepEqual(model.connections,[connection.summary]);assert.equal(model.selectedConnectionId,null);
  assert.equal(model.readyForInference,false);assert.equal(model.consent,'NOT_GRANTED');
  assert.equal((await f.request(base,other)).status,403);
  const start=await f.request(base+'/select',own,'POST',{schemaVersion:'pansphaira.workspace-model-connection/select/v1',expectedRevision:0,connectionId:connection.summary.connectionId});
  assert.equal(start.status,200);assert.equal(JSON.parse((await f.request(base,own)).body).inferenceOffer,null);
  unlinkSync(manifest);assert.equal((await f.request(base,own)).status,403);
  writeFileSync(manifest,bytes,{mode:0o600,flag:'wx'});
  for(const delta of [{subjectId:'reader:other'},{tenantId:'tenant-b'},{instanceId:'other'},{generation:generation+1},{manifestDigest:'0'.repeat(64)},
   {connection:{...connection,productGrant:null}},{connection:{...connection,productGrant:{...connection.productGrant,allowedPurposes:['purpose:ui-connection-probe']}}},
   {connection:{...connection,target:{...connection.target,origin:'http://127.0.0.1:65533'}}},
   {connection:{...connection,summary:{...connection.summary,model:'model:different'}}}]){
   f.options.viewTaskOwner=()=>({...scope,...delta});await assert.rejects(f.restart(),/BROWSER_BOOTSTRAP_MODEL_ROUTE_DENIED/);
  }
  f.options.viewTaskOwner=scope;
  await assert.rejects(f.restart(),/BROWSER_BOOTSTRAP_MODEL_ROUTE_DENIED/);
  f.options.viewTaskOwner=()=>scope;delete f.options.modelRouteDigest;
  await assert.rejects(f.restart(),/BROWSER_BOOTSTRAP_MODEL_ROUTE_DENIED/);
  f.options.modelRouteDigest=digest;unlinkSync(file);
  await assert.rejects(f.restart(),/BROWSER_BOOTSTRAP_MODEL_ROUTE_DENIED/);
 }finally{await f.close();}
});
test('565 owner registers an externally supplied scoped route without authorizing use',async()=>{
 const {writeFileSync,unlinkSync}=await import('node:fs');const {createHash}=await import('node:crypto');
 const {connectionOptions565}=await import('../pan565/native-fixture.mjs');const sha=b=>createHash('sha256').update(b).digest('hex');
 const f=await bootstrapFixture562(),base='/t/tenant-a/workspace/model-connection',subjectId=f.options.subjectId;
 const headers=(subject,s=f.sessions)=>{const {cookieHeader:cookie}=s.issueOwnerSession({subjectId:subject,role:'reader',expiresAtMs:Date.now()+60000});return {origin:f.tls.origin,cookie,'x-pan565-session':'session:'+sha(cookie)};};
 try{
  const {summary}=connectionOptions565({origin:'unused'},null,{grant:false});Object.assign(summary,{authMethod:'NONE_LOCAL',secretReference:null});
  const {tenantId,instanceId,generation}=f.options.identity;
  const record={schemaVersion:'pansphaira.workspace-model/local-route-assignment/v1',tenantId,instanceId,generation,subjectId,purpose:'purpose:ui-view-proposal',expiresAtMs:Date.now()+60000,port:65534,summary,pricing:null,productGrant:null};
  const file=join(f.root,'workspace-model-route-owner-v1.json'),bytes=JSON.stringify(record);writeFileSync(file,bytes,{mode:0o600});
  const get=async h=>JSON.parse((await f.request(base,h)).body),select=h=>f.request(base+'/select',h,'POST',{schemaVersion:'pansphaira.workspace-model-connection/select/v1',expectedRevision:0,connectionId:summary.connectionId});
  assert.deepEqual((await get(headers(subjectId))).connections,[]);
  f.options.modelRouteDigest='0'.repeat(64);await assert.rejects(f.restart(),/BROWSER_BOOTSTRAP_MODEL_ROUTE_DENIED/);
  for(const delta of [{tenantId:'tenant-b'},{subjectId:'reader:other'},{generation:generation+1},{purpose:'purpose:pan574-composition-feedback'},{expiresAtMs:1},{port:22},{origin:'http://invalid.example'}]){
   const bad=JSON.stringify({...record,...delta});writeFileSync(file,bad);f.options.modelRouteDigest=sha(bad);
   await assert.rejects(f.restart(),/BROWSER_BOOTSTRAP_MODEL_ROUTE_DENIED|MODEL_CONNECTION_INPUT_DENIED/);
  }
  // Valid shape, bounded price, current expiry and matching hash are still not authority.
  const granted=JSON.stringify({...record,summary:{...summary,evidenceClass:'OWNER_BOUND_NOT_QUALIFIED',provider:'provider:local-owner-test'},pricing:{currency:'EUR',revision:1,inputMicrosPerMillionTokens:0,outputMicrosPerMillionTokens:0},productGrant:{...connectionOptions565({origin:'unused'},null).productGrant,expiresAtMs:record.expiresAtMs,allowedPurposes:[record.purpose]}});
  writeFileSync(file,granted);f.options.modelRouteDigest=sha(granted);
  await assert.rejects(f.restart(),/BROWSER_BOOTSTRAP_MODEL_ROUTE_DENIED/);
  const unpriced=JSON.stringify({...record,productGrant:JSON.parse(granted).productGrant});
  writeFileSync(file,unpriced);f.options.modelRouteDigest=sha(unpriced);
  await assert.rejects(f.restart(),/BROWSER_BOOTSTRAP_MODEL_ROUTE_DENIED/);
  writeFileSync(file,bytes);
  f.options.modelRouteDigest=sha(bytes);await f.restart();const own=headers(subjectId),other=headers('reader:other');
  assert.deepEqual((await get(own)).connections.map(x=>x.connectionId),[summary.connectionId]);assert.equal((await select(own)).status,200);
  const saved=await get(own);assert.equal(saved.selectedConnectionId,summary.connectionId);assert.equal(saved.inferenceOffer,null);assert.equal(saved.consent,'NOT_GRANTED');assert.equal(saved.readyForInference,false);assert.ok(Object.values(saved.checks).every(c=>c.state==='NOT_RUN'));
  const stale=await select(own);assert.equal(stale.status,409);assert.match(stale.body,/MODEL_CONNECTION_REVISION_CONFLICT/);
  for(const phase of Object.keys(saved.checks)){
   const denied=await f.request(base+'/probe',own,'POST',{schemaVersion:'pansphaira.workspace-model-connection/probe/v1',expectedRevision:saved.revision,identityDigest:saved.identityDigest,phase});
   assert.equal(denied.status,400);assert.match(denied.body,/MODEL_CONNECTION_INPUT_DENIED/);
  }
  assert.deepEqual(await get(own),saved);
  for(const [h,status,code] of [[other,403,'MODEL_CONNECTION_SCOPE_DENIED'],[headers(subjectId,f.tls.gateway.sessionAdapter('tenant-b')),401,'HOSTED_SESSION_DENIED']]){
   for(const r of [await f.request(base,h),await select(h)]){assert.equal(r.status,status);assert.ok(r.body.includes(code));assert.ok(!r.body.includes(summary.connectionId));}
  }
  await f.restart();assert.equal((await get(headers(subjectId))).selectedConnectionId,summary.connectionId);
  unlinkSync(file);assert.equal((await f.request(base,headers(subjectId))).status,403);
 }finally{await f.close();}
});
test('knowledge manifest rejects the previous edition, other tenant, wider scope and unsafe file before listen',async()=>{
 const {createProtectedBrowserBootstrapV1}=await import('../../src/pan562/native-browser-bootstrap.mjs');const {nativeFixture527}=await import('../pan527/helpers.mjs');
 const {mkdirSync,writeFileSync,chmodSync,unlinkSync,symlinkSync}=await import('node:fs');const tls=await nativeFixture527();try{
  const root=join(tls.root,'knowledge-map-test');mkdirSync(root,{mode:0o700});const identity=tls.tenants[0].identity;
  const start=()=>createProtectedBrowserBootstrapV1({optIn:true,origin:tls.origin,tls:tls.options.tls,identity,root,subjectId:'owner:local-demo',proofTtlMs:60000,sessionTtlMs:60000});
  const config=join(root,'workspace-knowledge-owner-v1.json'),map={schemaVersion:'pansphaira.workspace-knowledge/local-curated-read/v1',tenantId:identity.tenantId,instanceId:identity.instanceId,generation:identity.generation,editionId:'edition:margin-knowledge-2026-09-21',readScope:'knowledge:margin-worked-example'};
  const write=v=>writeFileSync(config,JSON.stringify(v),{mode:0o600});for(const mismatch of [{editionId:'edition:margin-knowledge-2026-09-20'},{tenantId:'other'},{instanceId:'other'},{generation:identity.generation+1},{readScope:'knowledge:policy-exception'},{readScope:['knowledge:margin-worked-example','knowledge:missing-system-context']}]){write({...map,...mismatch});assert.throws(start,/BROWSER_BOOTSTRAP_KNOWLEDGE_OWNER_DENIED/);}
  write({...map,path:'/arbitrary'});assert.throws(start,/BROWSER_BOOTSTRAP_OWNER_DENIED/);write(map);chmodSync(config,0o644);assert.throws(start,/HOSTED_AUTH_UNAVAILABLE/);unlinkSync(config);symlinkSync('absent',config);assert.throws(start,/BROWSER_BOOTSTRAP_KNOWLEDGE_OWNER_DENIED/);
 }finally{await tls.close();}
});
test('stock attachment refuses a foreign owner, unsafe manifest and mismatched native binding before listen',async()=>{
 const {createProtectedBrowserBootstrapV1}=await import('../../src/pan562/native-browser-bootstrap.mjs');
 const {nativeFixture527}=await import('../pan527/helpers.mjs');const {mkdirSync,writeFileSync,chmodSync,unlinkSync,symlinkSync}=await import('node:fs');const {execFileSync}=await import('node:child_process');
 const tls=await nativeFixture527();try{
  await new Promise(resolve=>tls.gateway.server.close(resolve));
  const root=join(tls.root,'stock-map-test');mkdirSync(root,{mode:0o700});const identity=tls.tenants[0].identity;
  const options={optIn:true,origin:tls.origin,tls:tls.options.tls,identity,root,subjectId:'owner:local-demo',proofTtlMs:60000,sessionTtlMs:60000};
  const config=join(root,'workspace-stock-owner-v1.json'),map={schemaVersion:'pansphaira.workspace-stock/local-common-trade-read/v1',instanceId:identity.instanceId,generation:identity.generation,tenantId:identity.tenantId,bindingDigest:'0'.repeat(64)};
  const write=v=>writeFileSync(config,JSON.stringify(v),{mode:0o600});const start=()=>createProtectedBrowserBootstrapV1(options);
  for(const field of ['tenantId','instanceId','generation']){write({...map,[field]:'other'});assert.throws(start,/BROWSER_BOOTSTRAP_STOCK_OWNER_DENIED/);}
  write({...map,root:'/not-a-source-selector'});assert.throws(start,/BROWSER_BOOTSTRAP_OWNER_DENIED/);
  write(map);chmodSync(config,0o644);assert.throws(start,/HOSTED_AUTH_UNAVAILABLE/);unlinkSync(config);symlinkSync('absent',config);assert.throws(start,/BROWSER_BOOTSTRAP_STOCK_OWNER_DENIED/);unlinkSync(config);
  const source=join(root,'pan472-owned-v1');execFileSync(process.execPath,['scripts/run-pan515-trade-state.mjs','prepare','--root',source,'--owner','LOCAL_SYNTHETIC_OWNER','--case','COMMON-TRADE-01'],{stdio:'pipe'});
  write(map);assert.throws(start,/ANALYSIS_NATIVE_BINDING_DENIED/);
  unlinkSync(config);const app=start();try{await app.listen();}finally{await app.close();}
 }finally{await tls.close();}
});
test('A1 actual certificate-verifying existing ingress exposes bounded bootstrap but no public grant issuer',async()=>{
 const f=await bootstrapFixture562();try{const grant=f.app.issueFirst(),home=await f.request(entry);assert.equal(home.status,200);assert.equal(home.tlsAuthorized,true);assert.equal(home.headers['referrer-policy'],'no-referrer');assert.match(home.headers['content-security-policy'],/script-src 'self'/);assert.equal(home.body.includes(grant.proof),false);
  const state=await f.request(entry+'/status');assert.equal(state.status,200);assert.equal(JSON.parse(state.body).state,'PROOF_PENDING');assert.equal(state.body.includes(grant.proof),false);assert.equal(state.body.includes('proofDigest'),false);
  assert.equal((await f.request(entry+'/issue',{origin:f.tls.origin},'POST',{})).status,404);
  assert.equal((await f.request(entry+'?proof='+grant.proof)).status,404);
  const script=await f.request(entry+'/app.js');assert.equal(script.status,200);assert.equal(Buffer.byteLength(script.body)<=131072,true);
 }finally{await f.close();}
});
test('A1 real native claim enforces origin/schema/instance, atomically binds session, denies replay and retains restart',async()=>{
 const f=await bootstrapFixture562();try{const grant=f.app.issueFirst(),body=claimBody562(f,grant);
  for(const [headers,value,status]of[[{},body,403],[{origin:'https://foreign.test'},body,403],[{origin:f.tls.origin},{...body,role:'reviewer'},400],[{origin:f.tls.origin},{...body,instanceId:'foreign-instance'},403]])assert.equal((await f.request(entry+'/claim',headers,'POST',value)).status,status);
  assert.equal(f.app.read().state,'PROOF_PENDING');
  const result=await f.request(entry+'/claim',{origin:f.tls.origin},'POST',body);assert.equal(result.status,200);assert.equal(JSON.parse(result.body).outcome,'SESSION_BOUND');assert.equal(result.body.includes(grant.proof),false);assert.match(result.headers['set-cookie'][0],/HttpOnly; SameSite=Strict/);
  const cookie=result.headers['set-cookie'][0].split(';')[0];assert.equal((await f.request('/t/tenant-a/workspace',{cookie})).status,200);
  assert.equal((await f.request(entry+'/claim',{origin:f.tls.origin},'POST',body)).status,409);
  await f.restart();assert.equal(f.app.read().state,'INITIALIZED');assert.throws(()=>f.app.issueFirst(),/HOSTED_BOOTSTRAP_ALREADY_INITIALIZED/);
  const read=await f.request(entry+'/status',{cookie});assert.equal(JSON.parse(read.body).sessionState,'CURRENT');
  assert.equal(Object.keys(JSON.parse(readFileSync(join(f.app.stateRoot,'sessions.json'),'utf8')).payload.sessions).length,1);
 }finally{await f.close();}
});
test('A1 actual expired session redirects only fixed current namespace and separately issued resume logs in',async()=>{
 const f=await bootstrapFixture562({sessionTtlMs:1000});try{const grant=f.app.issueFirst(),first=await f.request(entry+'/claim',{origin:f.tls.origin},'POST',claimBody562(f,grant));const cookie=first.headers['set-cookie'][0].split(';')[0];
  await new Promise(resolve=>setTimeout(resolve,1100));const missing=await f.request('/t/tenant-a/workspace',{cookie,accept:'text/html'});assert.equal(missing.status,303);assert.equal(missing.headers.location,entry);assert.equal(JSON.parse((await f.request(entry+'/status',{cookie})).body).sessionState,'NOT_AUTHENTICATED');
  const resume=f.app.issueResume(),reply=await f.request(entry+'/resume',{origin:f.tls.origin},'POST',claimBody562(f,resume,'RESUME'));assert.equal(reply.status,200);assert.equal(JSON.parse(reply.body).purpose,'RESUME');assert.equal(f.app.read().state,'INITIALIZED');assert.equal((await f.request(entry+'/resume',{origin:f.tls.origin},'POST',claimBody562(f,resume,'RESUME'))).status,409);
 }finally{await f.close();}
});
