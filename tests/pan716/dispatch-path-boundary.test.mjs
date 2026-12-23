import test from 'node:test';import assert from 'node:assert/strict';import {join}from'node:path';
import {nativeViewFixture546}from'../pan546/native-fixture.mjs';
import {createNativeWorkspaceUiTaskProjectionV2,nativeWorkspaceUiTaskOwnerConnectionV2}from'../../src/pan548/native-ui-task-projection-v2.mjs';
import {createNativeSurfaceProjectionReaderV2}from'../../src/pan546/native-surface-projection-v2.mjs';
import {createNativeWorkspaceSurfacesV2}from'../../src/pan597/native-surfaces-v2.mjs';
import {createNativeWorkspaceInvocationsV1,workspaceInvocationPolicyRefV1}from'../../src/pan548/native-model-free-invocations-v1.mjs';
import {executeNativeWorkspaceInvocationV1}from'../../src/pan548/native-invocation-executor-v1.mjs';
import {nativeWorkspaceInvocationExecutorConnectionV1}from'../../src/pan548/native-model-free-invocations-v1.mjs';
import {protectedWorkspaceSetupStatusV1}from'../../src/pan527/origin-session-adapter.mjs';
const reg={schemaVersion:'pansphaira.workspace-surface/register/v2',previousSurfaceId:null,previousProof:null,localGeneration:1,pinned:false,dirty:false};
// PAN716 M1: one named dispatch path only -- PAN548 model-free invocation owner
// (tenant-a, synthetic:erv-reviewer/reviewer) -> PAN597 document-display target
// surface. Synthetic local fixture only; no network, no real credentials.
async function fixture(){
 const f=await nativeViewFixture546(),headers=f.issue(),source=f.tab(headers),target=f.tab(headers),root=join(f.root,'native-ui-task-projection-v2');
 source.context=f.context.claim(source.headers,{schemaVersion:'pansphaira.workspace-context/claim/v1',tabId:source.context.binding.tabId,moduleId:'pan.erv',viewId:'pan.erv.view',primaryObjectId:source.context.primaryObject.objectId,selection:{elementId:'pan.erv.module-card',rowId:'native-review'},expected:{...source.context.revisions,epoch:source.context.binding.epoch}}).context;
 const tasks=createNativeWorkspaceUiTaskProjectionV2({sessions:f.sessions,root}),reader=createNativeSurfaceProjectionReaderV2({sessions:f.sessions,nativeReader:f.reader,analysisReader:null,readMonitor:()=>protectedWorkspaceSetupStatusV1(f.tls.gateway,{tenantId:'tenant-a',origin:f.tls.origin,identityDigest:f.sessions.binding.identityDigest})});
 const surfaces=createNativeWorkspaceSurfacesV2({sessions:f.sessions,contextSelection:f.context,tasks,reader});
 function register(t){t.surface=surfaces.register(t.headers,reg);t.headers={...t.headers,'x-pan597-surface':t.surface.surfaceId,'x-pan597-proof':t.surface.surfaceProof};return t;}
 register(source);register(target);
 const owner=createNativeWorkspaceInvocationsV1({sessions:f.sessions,contextSelection:f.context,tasks,viewOwner:f.view,surfaces}),n=nativeWorkspaceUiTaskOwnerConnectionV2(tasks,f.sessions.binding);
 function request(){return {schemaVersion:'pansphaira.workspace-invocation/resolve/v1',input:{schemaVersion:'pansphaira.workspace-invocation/final-text/v1',inputKind:'TYPED_FINAL_TEXT',final:true,text:'Zeige das ausgewählte Dokument rechts'},context:f.verification(source),selectedCardId:null,targetSurfaceId:target.surface.surfaceId};}
 function selection(r){const set=r.set,member=set.candidates.find(c=>c.candidateId===set.selectedCandidateId);return {schemaVersion:'pansphaira.workspace-invocation/admit/v1',setId:set.setId,requestDigest:set.requestDigest,setDigest:set.setDigest,candidateId:member.candidateId,argumentDigest:member.argumentDigest,policyRef:set.policyRef};}
 function execution(a){return {schemaVersion:'pansphaira.workspace-invocation/execute/v1',invocationId:a.invocationId,admissionToken:a.admissionToken,requestDigest:a.requestDigest,setDigest:a.setDigest,candidateId:a.candidateId,argumentDigest:a.argumentDigest,policyRef:a.policyRef};}
 return {f,source,target,tasks,surfaces,owner,n,request,selection,execution,count(){return n.db.prepare('SELECT count(*) n FROM workspace_ui_tasks_v2').get().n;},async close(){owner.close();surfaces.close();tasks.close();await f.close();}};
}
test('716 M1-1/M1-2 allowed owner dispatch to named target, independent readback, credentials actually used',async()=>{
 const x=await fixture();try{
  // Credentials actually used on this path: session cookie + CSRF + session
  // digest header, plus the per-surface proof header. None is caller-declared.
  for(const h of [x.source.headers,x.target.headers]){assert.ok(h.cookie);assert.ok(h['x-pan527-csrf']);assert.ok(h['x-pan548-session']);assert.ok(h['x-pan597-surface']);assert.match(h['x-pan597-proof'],/^[a-f0-9]{64}$/);}
  const r=x.owner.resolve(x.source.headers,x.request());assert.equal(r.outcome,'RESOLVED');
  const member=r.set.candidates.find(c=>c.candidateId===r.set.selectedCandidateId);
  assert.equal(member.capability,'pan.workspace.document.display/v2');
  assert.equal(member.policyRef,workspaceInvocationPolicyRefV1);
  assert.equal(member.targetRef.surfaceId,x.target.surface.surfaceId);
  assert.equal(member.objectRef.objectId,x.source.context.primaryObject.objectId);
  assert.equal(member.scope.binding.role,'reviewer');
  assert.equal(member.constraints.noSend,true);assert.equal(member.constraints.personalSave,false);
  const a=x.owner.admit(x.source.headers,x.selection(r));
  const result=x.owner.execute(x.source.headers,x.execution(a));
  assert.equal(result.result.phase,'DOCUMENT_ACCEPTED');
  assert.equal(result.result.delivery.status,'ACCEPTED');
  assert.equal(result.task.state,'COMPLETED');
  // Independent readback through the separate read owner, not the execute return.
  const read=x.owner.read(x.source.headers,{schemaVersion:'pansphaira.workspace-invocation/read/v1',invocationId:a.invocationId});
  assert.equal(read.independentRead,true);assert.equal(read.invocationId,a.invocationId);
  assert.equal(read.task.state,'COMPLETED');assert.equal(read.task.result.phase,'DOCUMENT_ACCEPTED');
  const obs=x.owner.observe(x.source.headers,{schemaVersion:'pansphaira.workspace-action-observation/observe/v1',invocationId:a.invocationId});
  assert.equal(obs.phase,'RESULT_CONFIRMED');assert.equal(obs.executionAuthorityGranted,false);assert.equal(obs.physicalPixelSightCertified,false);
  assert.equal(obs.actor.role,'reviewer');assert.equal(obs.capability,'pan.workspace.document.display/v2');
  assert.equal(obs.semanticTarget.surfaceId,x.target.surface.surfaceId);
  // Target-side independent readback: only the target actor can load it.
  x.surfaces.events(x.target.headers,{schemaVersion:'pansphaira.workspace-surface/events/v2',cursor:0});
  const load=x.surfaces.load(x.target.headers,{schemaVersion:'pansphaira.workspace-surface/load/v2',commandId:result.result.delivery.originalCommand.commandId});
  assert.equal(load.projection.objectId,x.source.context.primaryObject.objectId);
  // Two durable rows by design: the PAN548 invocation task plus the PAN597
  // display-child task created by the executor's target call.
  assert.equal(x.count(),2);
  // Self-confirmation / replay creates no second effect.
  assert.throws(()=>x.owner.execute(x.source.headers,x.execution(a)),/ATTEMPT_ALREADY_REQUIRES_READBACK/);
  assert.equal(x.count(),2);
 }finally{await x.close();}
});
test('716 M1-2 unauthorized direct target calls and forged admission are denied at the same target',async()=>{
 const x=await fixture();try{
  const r=x.owner.resolve(x.source.headers,x.request()),member=r.set.candidates.find(c=>c.candidateId===r.set.selectedCandidateId),args=JSON.parse(member.argumentBytes);
  // Direct PAN597 accept by the TARGET actor: source surface != actor surface.
  assert.throws(()=>x.surfaces.accept(x.target.headers,args),/SURFACE_TARGET_DENIED/);
  // Direct accept by a foreign principal: unregistered tab has no surface
  // identity at all; after registering its OWN surface it still cannot use
  // the source actor's candidate bytes.
  const foreign=x.f.tab(x.f.issue('synthetic:foreign-reader','reader'));
  assert.throws(()=>x.surfaces.accept(foreign.headers,args),/SURFACE_ID_DENIED/);
  const fsurf=x.surfaces.register(foreign.headers,reg);
  foreign.headers={...foreign.headers,'x-pan597-surface':fsurf.surfaceId,'x-pan597-proof':fsurf.surfaceProof};
  assert.throws(()=>x.surfaces.accept(foreign.headers,args),/SURFACE_TARGET_DENIED/);
  // Direct accept by the source actor claiming itself as target.
  assert.throws(()=>x.surfaces.accept(x.source.headers,{...args,targetSurfaceId:x.source.surface.surfaceId}),/SURFACE_TARGET_DENIED/);
  // Source actor with a forged surface proof.
  assert.throws(()=>x.surfaces.accept({...x.source.headers,'x-pan597-proof':'0'.repeat(64)},args),/PROOF_DENIED/);
  // Executor path without a real admission token (self-asserted approval).
  const forged={schemaVersion:'pansphaira.workspace-invocation/execute/v1',invocationId:r.set.invocationId,admissionToken:'0'.repeat(64),requestDigest:r.set.requestDigest,setDigest:r.setDigest,candidateId:member.candidateId,argumentDigest:member.argumentDigest,policyRef:r.set.policyRef};
  assert.throws(()=>executeNativeWorkspaceInvocationV1(x.owner,x.source.headers,forged),/ADMISSION_REQUIRED/);
  assert.equal(x.count(),0,'no direct or forged call created a task or delivery');
 }finally{await x.close();}
});
test('716 M1-2 source actor cannot bypass admission with resolve-issued bytes; begin custody opens gate',async()=>{
 const x=await fixture();try{
  const r=x.owner.resolve(x.source.headers,x.request()),member=r.set.candidates.find(c=>c.candidateId===r.set.selectedCandidateId),args=JSON.parse(member.argumentBytes);
  // The exact feedback hole: original resolve bytes, valid source credentials, no admit/execute.
  assert.throws(()=>x.surfaces.accept(x.source.headers,args),/SURFACE_ADMISSION_GATE_DENIED/);
  assert.equal(x.count(),0);
  // Admission alone is not dispatch custody either.
  const a=x.owner.admit(x.source.headers,x.selection(r));
  assert.throws(()=>x.surfaces.accept(x.source.headers,args),/SURFACE_ADMISSION_GATE_DENIED/);
  assert.equal(x.count(),0);
  // Only PAN548 begin() (ACCEPTED invocation row with exactly these bytes) opens the gate.
  const conn=nativeWorkspaceInvocationExecutorConnectionV1(x.owner),effect=conn.begin(x.source.headers,x.execution(a));
  const delivery=x.surfaces.accept(x.source.headers,args);
  assert.equal(delivery.status,'ACCEPTED');
  conn.failed(effect);
  assert.equal(x.count(),2);
 }finally{await x.close();}
});
test('716 M1-2 derived commands reusing a gated binding cannot bypass admission (commandId/expiresAtMs mutation)',async()=>{
 const x=await fixture();try{
  const r=x.owner.resolve(x.source.headers,x.request()),member=r.set.candidates.find(c=>c.candidateId===r.set.selectedCandidateId),args=JSON.parse(member.argumentBytes);
  // Feedback counterexamples: only commandId changed, only expiresAtMs
  // refreshed, and both changed. Same binding tuple, no admit/begin/execute.
  assert.throws(()=>x.surfaces.accept(x.source.headers,{...args,commandId:'display:'+'a'.repeat(32)}),/SURFACE_ADMISSION_GATE_DENIED/);
  assert.throws(()=>x.surfaces.accept(x.source.headers,{...args,expiresAtMs:Date.now()+10000}),/SURFACE_ADMISSION_GATE_DENIED/);
  assert.throws(()=>x.surfaces.accept(x.source.headers,{...args,commandId:'display:'+'b'.repeat(32),expiresAtMs:Date.now()+10000}),/SURFACE_ADMISSION_GATE_DENIED/);
  assert.equal(x.count(),0);
  // Admission alone does not open the gate for derived bytes either.
  x.owner.admit(x.source.headers,x.selection(r));
  assert.throws(()=>x.surfaces.accept(x.source.headers,{...args,commandId:'display:'+'a'.repeat(32)}),/SURFACE_ADMISSION_GATE_DENIED/);
  assert.equal(x.count(),0);
 }finally{await x.close();}
});
test('716 M1-2 privacy revocation before dispatch denies the admitted invocation at the same target',async()=>{
 const x=await fixture();try{
  const r=x.owner.resolve(x.source.headers,x.request()),a=x.owner.admit(x.source.headers,x.selection(r));
  x.n.contextJournal.revoke(x.source.headers);
  assert.throws(()=>x.owner.execute(x.source.headers,x.execution(a)),/CONTEXT_PRIVACY_REVOKED|CONTEXT_|DEADLINE_OR_SCOPE_DENIED/);
  assert.equal(x.count(),0);
  assert.equal(x.n.db.prepare('SELECT count(*) n FROM workspace_ui_context_outbox_v1 WHERE task_id=? AND kind=?').get(a.invocationId,'TARGET_ATTEMPTED').n,0);
 }finally{await x.close();}
});
test('716 M1-2 target-surface revocation before dispatch denies the admitted invocation',async()=>{
 const x=await fixture();try{
  const r=x.owner.resolve(x.source.headers,x.request()),a=x.owner.admit(x.source.headers,x.selection(r));
  x.surfaces.revoke(x.target.headers,{schemaVersion:'pansphaira.workspace-surface/revoke/v2'});
  assert.throws(()=>x.owner.execute(x.source.headers,x.execution(a)),/SURFACE_RECONNECT_REQUIRED|TARGET_SCOPE_STALE|CONTEXT_/);
  assert.equal(x.count(),0);
 }finally{await x.close();}
});
