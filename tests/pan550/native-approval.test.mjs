import test from'node:test';import assert from'node:assert/strict';import {createHash}from'node:crypto';import {readFileSync,existsSync,mkdirSync}from'node:fs';import {join}from'node:path';import {nativeFixture527,shapeIdentity527,request527}from'../pan527/helpers.mjs';import {createOptionalHttpsProductIngressV1,protectedGuidedOwnerContextV1}from'../../src/pan527/origin-session-adapter.mjs';import {createOwnedSyntheticBusinessOperation}from'../../src/pan442/bound-task-handle.mjs';import {createAuthoritativeApprovalSnapshot}from'../../demo/runtime/authoritative-approval-snapshot.mjs';import {createNativeWorkspaceAdministrationApprovalSourceV1}from'../../src/pan550/native-approval-source.mjs';import {financeFixture}from'../pan519/native-fixture.mjs';import {createNativeErvReadAdapterV1}from'../../src/pan541/native-erv-read-adapter.mjs';import {enableWorkspaceBrowserV1}from'../../src/pan541/workspace-browser.mjs';import {browserFixture550}from'./browser-fixture.mjs';
async function native({role='reviewer',subjectId=null,effectMode='PASS',clock=null}={}){const f=await browserFixture550({approval:true,role,subjectId,effectMode,clock});const headers={cookie:f.issued.cookieHeader,origin:f.tls.origin,'x-pan527-csrf':f.issued.csrf,'x-pan548-session':'session:'+createHash('sha256').update(f.issued.cookieHeader).digest('hex')};const base='/t/'+f.tenantId+'/workspace',boot=await request527(f.tls,base+'/context-selection/tab',headers,'POST',{});assert.equal(boot.status,200,boot.body);const b=JSON.parse(boot.body);Object.assign(headers,{'x-pan548-tab':b.tabProof,'x-pan548-tab-id':b.snapshot.context.binding.tabId});const c=b.snapshot.context,claimed=await request527(f.tls,base+'/context-selection',headers,'POST',{schemaVersion:'pansphaira.workspace-context/claim/v1',tabId:c.binding.tabId,moduleId:'pan.setup',viewId:'pan.setup.administration.view',primaryObjectId:null,selection:null,expected:{...c.revisions,epoch:c.binding.epoch}});assert.equal(claimed.status,200,claimed.body);let current=JSON.parse(claimed.body).context;
 function body(operation='READ',expectedProposalDigest=null){return{schemaVersion:'pansphaira.workspace-administration/approval-request/v1',operation,expectedProposalDigest,confirmation:{READ:null,PREPARE:null,APPROVE:'CONFIRM_PROPOSAL_ONLY',EXECUTE:'CONFIRM_SIGNED_EXECUTION',RECONCILE:'CONFIRM_READ_ONLY_RECONCILIATION'}[operation],context:{schemaVersion:'pansphaira.workspace-context/verify/v1',tabId:current.binding.tabId,contextHandle:current.contextHandle}};}
 return{...f,headers,base,body,call:(value)=>request527(f.tls,base+'/administration/approval',headers,'POST',value),async retire(){const r=await request527(f.tls,base+'/context-selection/retire',headers,'POST',body().context);assert.equal(r.status,200,r.body);}};}
test('703 contact rule checks signed scope, per-use budget and revocation after admission before local dispatch',async t=>{
 const {contactFixture}=await import('./browser-fixture.mjs'),{mkdtempSync,rmSync,writeFileSync}=await import('node:fs');
 async function lane(run,hold){const root=mkdtempSync(join(process.env.TMPDIR,'rec04-'));try{const fx=contactFixture(root,hold),cmd=(operation,digest=fx.manager.readContactRule().digest)=>fx.port.command({operation,expectedDigest:digest},()=>{});return await run(fx,cmd,root);}finally{rmSync(root,{recursive:true,force:true});}}
 async function child(fx,mode){
  const {spawn}=await import('node:child_process'),{once}=await import('node:events');
  const code=`import {PolicyGenerationFence} from './demo/runtime/policy-generation-fence.mjs';import {PolicyLifecycleManager} from './demo/management/policy-lifecycle.mjs';import {attachSyntheticContactRule} from './src/pan550/native-approval-source.mjs';import {join} from 'node:path';import {readFileSync,existsSync} from 'node:fs';
   let port,manager,go,mode,root,guardHeld=false;process.on('message',async m=>{try{if(m.init){const c=m.init;mode=m.mode;root=c.productRoot;const fence=new PolicyGenerationFence({activationPath:join(root,'fixture-activation.json'),ownerActivationToken:c.ownerActivationToken});manager=new PolicyLifecycleManager({recordPath:join(root,'fixture-lifecycle.json'),policyFence:fence,...c,trustStore:()=>c.trustStore});const active=fence.activePolicy();port=attachSyntheticContactRule({manager,productRoot:root,activePolicy:{...active,policyBytes:readFileSync('demo/manifests/authority/admin-ai-poc-policy-v1.json')},readApproval:()=>null,beforeDispatch:m.mode==='hold'?async()=>{process.send('admitted');await new Promise(r=>go=r);}:undefined});process.send('ready');}
    else if(m.release)go();else if(m.stop)process.exit(0);else if(m.freeze){process.send('freeze-requested');manager.policyFence.freezeDispatch('OPERATOR_ROLLBACK');process.send('frozen');}else if(m.exitHolding)manager.policyFence.withWriter(()=>process.exit(0));else {const result=await port.command({operation:'USE',expectedDigest:m.digest},()=>{if(mode==='critical'&&!guardHeld&&manager.policyFence.writerHeld&&manager.record?.entries.at(-1)?.contactRule?.uses.length===1){guardHeld=true;process.send('effect-boundary');const end=Date.now()+4000;while(!existsSync(join(root,'finish-critical'))&&Date.now()<end)Atomics.wait(new Int32Array(new SharedArrayBuffer(4)),0,0,5);if(!existsSync(join(root,'finish-critical')))throw Error('CONTROLLED_WAIT_TIMEOUT');}});process.send({uses:result.uses.length});}}
   catch(e){process.send({denied:e.message});}});`;
  const worker=spawn(process.execPath,['--input-type=module','-e',code],{stdio:['ignore','ignore','inherit','ipc']});const exit=once(worker,'exit');const receive=()=>Promise.race([once(worker,'message').then(x=>x[0]),exit.then(()=>{throw Error('WORKER_EXITED');})]);const ready=receive();worker.send({init:fx.workerConfig,mode});assert.equal(await ready,'ready');return {worker,receive,exit,async close(){if(worker.exitCode===null&&worker.signalCode===null)worker.kill();await exit;}};
 }
 await t.test('two processes requesting one version get one durable use; an exited lock holder does not strand next use',()=>lane(async(fx,cmd)=>{
  fx.sign('ENABLE');await cmd('ENABLE');const w=await child(fx,'normal');try{const d=fx.manager.readContactRule().digest,reply=w.receive();w.worker.send({digest:d});const local=await cmd('USE',d).then(()=>true,()=>false),remote=await reply;assert.equal(Number(local)+Number(remote.uses===1),1);assert.equal((await cmd('READ')).uses.length,1);w.worker.send({exitHolding:true});assert.equal((await w.exit)[0],0);const second=await cmd('USE');assert.deepEqual(second.uses.map(u=>u.status),['VERIFIED','VERIFIED']);}finally{await w.close();}
 }));
 await t.test('generation freeze in a second process cannot overtake the reserved local effect',()=>lane(async(fx,cmd,root)=>{
  fx.sign('ENABLE');await cmd('ENABLE');const writer=await child(fx,'critical'),operator=await child(fx,'normal');try{const held=writer.receive();writer.worker.send({digest:fx.manager.readContactRule().digest});assert.equal(await held,'effect-boundary');assert.equal(existsSync(join(root,'synthetic-contact-target.json')),false);
   const start=operator.receive();operator.worker.send({freeze:true});assert.equal(await start,'freeze-requested');const done=operator.receive();assert.equal(await Promise.race([done,new Promise(r=>setTimeout(()=>r('waiting'),100))]),'waiting');const finished=writer.receive();writeFileSync(join(root,'finish-critical'),'finish',{flag:'wx'});assert.equal(await done,'frozen');await finished;assert.equal(existsSync(join(root,'synthetic-contact-target.json')),true);const hist=await fx.port.command({operation:'HISTORY',generation:1},()=>{});assert.deepEqual(hist.uses.map(u=>u.status),['VERIFIED']);
  }finally{await writer.close();await operator.close();}
 }));
 await t.test('operator revokes while another process has an admitted contact request: no effect',()=>lane(async(fx,cmd,root)=>{
  fx.sign('ENABLE');await cmd('ENABLE');const w=await child(fx,'hold');try{const admitted=w.receive();w.worker.send({digest:fx.manager.readContactRule().digest});assert.equal(await admitted,'admitted');fx.sign('REVOKE');await cmd('REVOKE');const done=w.receive();w.worker.send({release:true});assert.match((await done).denied,/CONTACT_DISPATCH_DENIED/);assert.equal(existsSync(join(root,'synthetic-contact-target.json')),false);assert.equal(fx.manager.record.dispatch,'ACTIVE');}finally{await w.close();}
 }));
 await t.test('worker ends with durable intent before effect: reopened owner cannot retry',()=>lane(async(fx,cmd,root)=>{
  fx.sign('ENABLE');await cmd('ENABLE');const w=await child(fx,'hold');try{const admitted=w.receive();w.worker.send({digest:fx.manager.readContactRule().digest});assert.equal(await admitted,'admitted');w.worker.send({stop:true});await w.exit;const r=await fx.peer().command({operation:'READ'},()=>{});assert.equal(r.unresolvedIntent,true);await assert.rejects(cmd('USE'),/CONTACT_PRIOR_ATTEMPT_NO_RETRY/);assert.equal(existsSync(join(root,'synthetic-contact-target.json')),false);}finally{await w.close();}
 }));
 await t.test('two independently opened owners retain both separately confirmed action receipts',()=>lane(async(fx,cmd)=>{
  const second=fx.peer();fx.sign('ENABLE');await cmd('ENABLE');const first=(await cmd('USE')).uses[0];assert.equal(first.status,'VERIFIED');
  const next=await second.command({operation:'USE',expectedDigest:fx.manager.readContactRule().digest},()=>{});assert.deepEqual(next.uses.map(u=>u.status),['VERIFIED','VERIFIED']);assert.deepEqual(next.uses[0],first);assert.notEqual(first.actionDigest,next.uses[1].actionDigest);
  fx.sign('REVOKE');await cmd('REVOKE');const third=fx.peer();assert.deepEqual((await third.command({operation:'READ'},()=>{})).uses,next.uses);
 }));
 await t.test('missing owner proof, changed actor/tenant/capability, fourth use and stale readback fail closed',()=>lane(async(fx,cmd,root)=>{
  await assert.rejects(cmd('ENABLE'));fx.sign('ENABLE');await cmd('ENABLE');const v=fx.manager.readContactRule(),frozen=readFileSync(fx.manager.recordPath);
  for(const scope of [{actor:'agent:other'},{tenant:'other'},{entity:'Invoice'},{operation:'UPDATE'}]){assert.throws(()=>fx.manager.recordContactDispatch(v.digest,{actor:v.scope.actor,actionType:'PROVIDER_MUTATION',scope:{actor:v.scope.actor,tenant:v.scope.tenant,provider:'espocrm',entity:'Contact',operation:'CREATE_IF_ABSENT',...scope}}),/CONTACT_DISPATCH_DENIED/);}
  for(let i=0;i<3;i++){const view=await cmd('USE');assert.equal(view.uses.length,i+1);assert.equal(view.uses[i].status,'VERIFIED');}await assert.rejects(cmd('USE'),/CONTACT_DISPATCH_DENIED/);assert.equal(fx.manager.readContactRule().uses.length,3);fx.sign('REVOKE');await cmd('REVOKE');await assert.rejects(cmd('USE'),/CONTACT_DISPATCH_DENIED/);
  const stopped=readFileSync(fx.manager.recordPath);writeFileSync(fx.manager.recordPath,frozen);await assert.rejects(cmd('READ',null),/CONTACT_RECORD_ROLLBACK/);assert.throws(()=>fx.reopen().readContactRule(),/CONTACT_RECORD_ROLLBACK/);writeFileSync(fx.manager.recordPath,stopped);assert.equal(fx.manager.readContactRule().state,'REVOKED');
 }));
 await t.test('expiry at the final guard consumes the reserved slot but never creates a contact',()=>lane(async(fx,cmd,root)=>{
  fx.sign('ENABLE');await cmd('ENABLE');const v=fx.manager.readContactRule(),normal=fx.manager.now;
  try{await assert.rejects(fx.port.command({operation:'USE',expectedDigest:v.digest},()=>{if(fx.manager.policyFence.writerHeld&&fx.manager.record.entries[0].contactRule?.uses.length)fx.manager.now=()=>v.expiresAtMs;}),/CONTACT_EXPIRED|POLICY_LIFECYCLE_ARTIFACT_EXPIRED_DENIED|POLICY_LIFECYCLE_ARTIFACT_TIME_INVALID_DENIED/);}finally{fx.manager.now=normal;}
  assert.equal(existsSync(join(root,'synthetic-contact-target.json')),false);assert.deepEqual((await cmd('READ')).uses.map(u=>u.status),['UNKNOWN']);await assert.rejects(cmd('USE'),/CONTACT_DISPATCH_DENIED/);
 }));
 await t.test('uncertain provider result consumes one slot, blocks replay but not targeted revocation',()=>lane(async(fx,cmd,root)=>{
  fx.sign('ENABLE');await cmd('ENABLE');const {writeFileSync}=await import('node:fs');writeFileSync(join(root,'synthetic-contact-target.json'),'{}');await assert.rejects(cmd('USE'),/CONTACT_TARGET_UNKNOWN/);const r=await cmd('READ');assert.deepEqual(r.uses.map(u=>u.status),['UNKNOWN']);await assert.rejects(cmd('USE'),/CONTACT_DISPATCH_DENIED/);fx.sign('REVOKE');const stopped=await cmd('REVOKE');assert.equal(stopped.state,'REVOKED');assert.deepEqual(stopped.uses.map(u=>u.status),['UNKNOWN']);
 }));
 await t.test('truncated target after verified use keeps the rule readable and revocable without replay',()=>lane(async(fx,cmd,root)=>{
  fx.sign('ENABLE');await cmd('ENABLE');const verified=await cmd('USE');assert.equal(verified.uses[0].status,'VERIFIED');
  const target=join(root,'synthetic-contact-target.json');writeFileSync(target,'{');
  const unknownUses=[{...verified.uses[0],status:'UNKNOWN',receiptDigest:null}],read=await cmd('READ');assert.deepEqual(read,{...verified,uses:unknownUses});
  await assert.rejects(cmd('USE',read.digest),/CONTACT_DISPATCH_DENIED/);await assert.rejects(cmd('REVOKE',read.digest),/CONTACT_APPROVAL_DENIED/);assert.deepEqual(await cmd('READ'),read);
  fx.sign('REVOKE');const revoked=await cmd('REVOKE',read.digest);assert.equal(revoked.state,'REVOKED');assert.deepEqual(revoked.uses,unknownUses);
  const peer=fx.peer();assert.deepEqual(await peer.command({operation:'READ'},()=>{}),revoked);await assert.rejects(peer.command({operation:'USE',expectedDigest:revoked.digest},()=>{}),/CONTACT_DISPATCH_DENIED/);assert.equal(readFileSync(target,'utf8'),'{');
 }));
 let arrived,release;const at=new Promise(r=>arrived=r),barrier=new Promise(r=>release=r);
 await t.test('barrier-controlled revoke keeps generation active and prevents any contact write',()=>lane(async(fx,cmd,root)=>{
  fx.sign('ENABLE');const admitted=await cmd('ENABLE');const {DemoMutationGate,sha256}=await import('../../demo/runtime/enforcement-gate.mjs');
  const dispatch=t.mock.method(DemoMutationGate.prototype,'execute');const pending=cmd('USE');await at;let revoked;
  try{fx.sign('REVOKE');revoked=await cmd('REVOKE');}finally{release();}await assert.rejects(pending,/CONTACT_DISPATCH_DENIED/);
  assert.equal(dispatch.mock.callCount(),0,'no call to the mutation gate, hence no provider action');dispatch.mock.restore();
  const replayKey='admin-ai:poc:contact-rule:'+admitted.digest;const denied=JSON.parse(readFileSync(join(root,'contact-denied-'+sha256(replayKey)+'.json')));
  assert.deepEqual(denied,{outcome:'DENIED_BEFORE_DISPATCH',reason:'CONTACT_REVOKED',replayKey,generation:admitted.generation,ruleVersion:admitted.ruleVersion,revokedRuleVersion:revoked.ruleVersion,revokedDigest:revoked.digest});
  assert.equal(fx.manager.record.dispatch,'ACTIVE');assert.equal(fx.reopen().readContactRule().uses.length,0);assert.equal(existsSync(join(root,'synthetic-contact-target.json')),false);
 },async()=>{arrived();await barrier;}));
});
test('PUI09 native existing bounded proposal versus decision, signed owner approval, separate execution and true durable Order target readback',async()=>{const f=await native();try{let r=await f.call(f.body());assert.equal(r.status,200,r.body);assert.equal(JSON.parse(r.body).phase,'EMPTY');assert.equal(f.counts.mutations,0);r=await f.call(f.body('PREPARE'));assert.equal(r.status,200,r.body);const prepared=JSON.parse(r.body);assert.equal(prepared.phase,'PENDING');const p=prepared.proposal;assert.notEqual(p.proposalDigest,p.decisionDigest);assert.deepEqual(p.businessDiff.changes.map(x=>x.before),[null,null,null]);assert.deepEqual(p.businessDiff.changes.map(x=>x.after),['CM-ADMIN-AI-ESCALATION-001',7,1767225600]);assert.equal(prepared.decision,null);assert.equal(prepared.authority,null);assert.equal(f.counts.mutations,0);r=await f.call(f.body('APPROVE',p.proposalDigest));assert.equal(r.status,200,r.body);assert.equal(JSON.parse(r.body).phase,'APPROVED');assert.equal(f.counts.mutations,0,'Approve only issues one bounded signed lease, no effect');r=await f.call(f.body('EXECUTE',p.proposalDigest));assert.equal(r.status,200,r.body);const executed=JSON.parse(r.body);assert.equal(executed.phase,'PERSISTED');assert.equal(executed.effect.persisted,true);assert.equal(f.counts.mutations,1);const independent=await f.call(f.body());assert.equal(independent.status,200,independent.body);assert.deepEqual(JSON.parse(independent.body).effect.matches,[{id:42,customerReference:'CM-ADMIN-AI-ESCALATION-001',customerId:7,orderDateEpoch:1767225600}]);assert.deepEqual(JSON.parse(readFileSync(f.orderTarget,'utf8')),{id:42,date:1767225600,ref_client:'CM-ADMIN-AI-ESCALATION-001',socid:7});assert.notEqual((await f.call(f.body('EXECUTE',p.proposalDigest))).status,200);assert.equal(f.counts.mutations,1);}finally{await f.close();}});
test('PUI09 approval native denies caller decision instead of proposal fields, no role/wrong owner/cross tenant, retired context, expired signed lease and denied recovery without effects',async()=>{for(const options of[{role:'reader'},{subjectId:'caller-admin-label'}]){const f=await native(options);try{assert.equal((await f.call(f.body())).status,403);assert.notEqual((await f.call(f.body('PREPARE'))).status,200);assert.equal(f.counts.mutations,0);assert.equal(existsSync(f.orderTarget),false);}finally{await f.close();}}const clock={value:Date.now()},f=await native({clock});try{let r=await f.call(f.body('PREPARE'));assert.equal(r.status,200,r.body);const p=JSON.parse(r.body).proposal;for(const changed of[()=>({...f.body('APPROVE',p.proposalDigest),decisionDigest:p.decisionDigest}),()=>f.body('APPROVE',p.decisionDigest),()=>({...f.body('APPROVE',p.proposalDigest),role:'admin'})])assert.notEqual((await f.call(changed())).status,200);assert.equal((await request527(f.tls,'/t/tenant-b/workspace/administration/approval',f.headers,'POST',f.body())).status,401);assert.notEqual((await f.call(f.body('RECONCILE',p.proposalDigest))).status,200);r=await f.call(f.body('APPROVE',p.proposalDigest));assert.equal(r.status,200,r.body);clock.value+=31000;r=await f.call(f.body('EXECUTE',p.proposalDigest));assert.notEqual(r.status,200);assert.equal(f.counts.mutations,0);const saved=f.body();await f.retire();assert.equal((await f.call(saved)).status,409);assert.equal(existsSync(f.orderTarget),false);}finally{await f.close();}});
test('PUI09 real ambiguous effect retains reservation; independent read is UNKNOWN not retry, explicit same-lease gate reconciliation is read-only',async()=>{const f=await native({effectMode:'UNCONFIRMED'});try{let r=await f.call(f.body('PREPARE'));assert.equal(r.status,200,r.body);const p=JSON.parse(r.body).proposal;r=await f.call(f.body('APPROVE',p.proposalDigest));assert.equal(r.status,200,r.body);r=await f.call(f.body('EXECUTE',p.proposalDigest));assert.equal(r.status,503,r.body,'Lost actual mutation reply remains failed transport, never an effect-success response');assert.equal(f.counts.mutations,1);r=await f.call(f.body());assert.equal(r.status,200,r.body);assert.equal(JSON.parse(r.body).phase,'OUTCOME_UNKNOWN');assert.equal((await f.call(f.body('EXECUTE',p.proposalDigest))).status,409);r=await f.call(f.body());assert.equal(r.status,200,r.body);assert.equal(JSON.parse(r.body).effect.persisted,false);r=await f.call(f.body('RECONCILE',p.proposalDigest));assert.equal(r.status,200,r.body);assert.equal(JSON.parse(r.body).phase,'PERSISTED');assert.equal(f.counts.mutations,1);assert.equal(f.counts.reconciliations,1);}finally{await f.close();}});
// Node-only protected owner fixture over the SAME existing owned seams used by
// browserFixture550 (protected panskys-zoo-demo ingress + owned synthetic
// business operation + native550 approval adapter), without launching Chromium.
// The 550 browser guard in browser-fixture.mjs stays untouched.
async function ownedRejectFixture(){
 let tls=await nativeFixture527();const original=tls;await new Promise(r=>original.gateway.server.close(r));
 const tenantId='panskys-zoo-demo',spec={identity:shapeIdentity527(tenantId),stateRoot:join(tls.root,'approval-auth'),productRoot:join(tls.root,'approval-product')};
 mkdirSync(spec.stateRoot,{mode:0o700});mkdirSync(spec.productRoot,{mode:0o700});
 const tenants=[spec,tls.tenants[1]],options={...tls.options,tenants},gateway=createOptionalHttpsProductIngressV1(options);
 await new Promise((resolve,reject)=>{gateway.server.once('error',reject);gateway.server.listen(tls.port,'127.0.0.1',resolve);});
 tls={...tls,tenants,options,gateway,async close(){gateway.server.closeAllConnections();if(gateway.server.listening)await new Promise(r=>gateway.server.close(r));await original.close();}};
 let native,workspace,approvalRuntime,approvalSource,orderTarget;const counts={mutations:0,readbacks:0,snapshots:0,reconciliations:0};
 try{
  native=await financeFixture();
  const sessions=tls.gateway.sessionAdapter(tenantId),owned=protectedGuidedOwnerContextV1(tls.gateway,{optIn:true,tenantId,origin:tls.origin,identityDigest:sessions.binding.identityDigest});
  const root=join(owned.productRoot,'existing-local-order-seam','pan453-owned-v2');mkdirSync(root,{mode:0o700,recursive:true});
  orderTarget=join(root,'synthetic-order-target.json');
  const readTarget=()=>existsSync(orderTarget)?JSON.parse(readFileSync(orderTarget,'utf8')):null;
  const provider={async readAuthoritativeSnapshot(action){counts.snapshots++;const target=readTarget();return createAuthoritativeApprovalSnapshot(action,target?[target]:[]);},async mutate(){counts.mutations++;throw Error('REJECT_FIXTURE_UNEXPECTED_MUTATION');},async readback(){counts.readbacks++;return readTarget();},async reconcile(){counts.reconciliations++;return null;}};
  approvalRuntime=createOwnedSyntheticBusinessOperation({provider,now:()=>Date.now(),root,explicitOwnerApproval:true});
  approvalSource=createNativeWorkspaceAdministrationApprovalSourceV1({sessions,runtime:approvalRuntime,productRoot:owned.productRoot});
  workspace=enableWorkspaceBrowserV1({optIn:true,gateway:tls.gateway,tenantId,origin:tls.origin,nativeReader:createNativeErvReadAdapterV1({tenantId,root:native.root}),contextSelection:true,administration:true,administrationApproval:approvalSource});
 }catch(e){workspace?.close();approvalSource?.close();native?.close();await tls.close();throw e;}
 const sessions=tls.gateway.sessionAdapter(tenantId),base='/t/'+tenantId+'/workspace';
 function sessionHeaders({subjectId='owner:local-demo',role='reviewer'}={}){
  const issued=sessions.issueOwnerSession({subjectId,role,expiresAtMs:Date.now()+180000}),headers={cookie:issued.cookieHeader,origin:tls.origin,'x-pan527-csrf':issued.csrf,'x-pan548-session':'session:'+createHash('sha256').update(issued.cookieHeader).digest('hex')};
  return{issued,headers,boot:async()=>{const r=await request527(tls,base+'/context-selection/tab',headers,'POST',{});assert.equal(r.status,200,r.body);const b=JSON.parse(r.body);Object.assign(headers,{'x-pan548-tab':b.tabProof,'x-pan548-tab-id':b.snapshot.context.binding.tabId});return b.snapshot.context;}};
 }
 async function claim(ctx,headers){const r=await request527(tls,base+'/context-selection',headers,'POST',{schemaVersion:'pansphaira.workspace-context/claim/v1',tabId:ctx.binding.tabId,moduleId:'pan.setup',viewId:'pan.setup.administration.view',primaryObjectId:null,selection:null,expected:{...ctx.revisions,epoch:ctx.binding.epoch}});assert.equal(r.status,200,r.body);return JSON.parse(r.body).context;}
 function body(operation,expectedProposalDigest=null,confirmation=null,context){return{schemaVersion:'pansphaira.workspace-administration/approval-request/v1',operation,expectedProposalDigest,confirmation,context};}
 return{tls,counts,orderTarget,journalPath:join(approvalRuntime.dir,'approvals.json'),reopenedRuntime:provider2=>createOwnedSyntheticBusinessOperation({provider:provider2,now:()=>Date.now(),root:approvalRuntime.dir,explicitOwnerApproval:true}),body,claim,sessionHeaders,
  call:(headers,value,path=base+'/administration/approval')=>request527(tls,path,headers,'POST',value),
  retire:async headers=>request527(tls,base+'/context-selection/retire',headers,'POST',{schemaVersion:'pansphaira.workspace-context/verify/v1',tabId:'retire',contextHandle:'retire'}),
  async close(){workspace?.close();approvalSource?.close();native?.close();await tls.close();}};
}
const verifyOf=ctx=>({schemaVersion:'pansphaira.workspace-context/verify/v1',tabId:ctx.binding.tabId,contextHandle:ctx.contextHandle});

test('PUI09-AC03/04 owned native PREPARE then closed REJECT of the exact server-owned proposal: durable REJECTED receipt, no authority, zero effects, reject is final',async()=>{
 const f=await ownedRejectFixture();
 try{
  const s=f.sessionHeaders(),context=await f.claim(await s.boot(),s.headers),verify=verifyOf(context);
  // Genuine positive fixture first: READ EMPTY, PREPARE PENDING.
  let r=await f.call(s.headers,f.body('READ',null,null,verify));assert.equal(r.status,200,r.body);assert.equal(JSON.parse(r.body).phase,'EMPTY');
  r=await f.call(s.headers,f.body('PREPARE',null,null,verify));assert.equal(r.status,200,r.body);
  const prepared=JSON.parse(r.body);assert.equal(prepared.phase,'PENDING');const p=prepared.proposal;assert.notEqual(p.proposalDigest,p.decisionDigest);
  assert.equal(prepared.decision,null);assert.equal(prepared.authority,null);assert.equal(f.counts.mutations,0);

  // Main behavioral assertion: native closed REJECT of the exact server-owned digest.
  r=await f.call(s.headers,f.body('REJECT',p.proposalDigest,'CONFIRM_OWNER_REJECT_NO_AUTHORITY',verify));assert.equal(r.status,200,r.body);
  const rejected=JSON.parse(r.body);assert.equal(rejected.phase,'REJECTED');
  assert.equal(rejected.decision.proposalDigest,p.proposalDigest);assert.equal(rejected.decision.decisionDigest,p.decisionDigest);
  assert.equal(rejected.decision.ownerDecision,'REJECT');assert.match(rejected.decision.receiptDigest,/^[a-f0-9]{64}$/);
  assert.equal(rejected.authority,null);assert.equal(rejected.effect.state,'NONE');assert.equal(rejected.effect.persisted,false);assert.deepEqual(rejected.effect.matches,[]);
  assert.equal(rejected.activationAuthorized,false);assert.equal(f.counts.mutations,0);assert.equal(f.counts.readbacks,0);assert.equal(f.counts.reconciliations,0);assert.equal(existsSync(f.orderTarget),false);
  assert.ok(f.counts.snapshots>0,'readback must use the real authoritative snapshot seam');

  // Durable existing-decision readback and fail-closed negatives after the genuine reject.
  r=await f.call(s.headers,f.body('READ',null,null,verify));assert.equal(r.status,200,r.body);assert.equal(JSON.parse(r.body).phase,'REJECTED');
  r=await f.call(s.headers,f.body('REJECT','sha256:'+'a'.repeat(58)+'0b','CONFIRM_OWNER_REJECT_NO_AUTHORITY',verify));assert.equal(r.status,400,r.body);assert.equal(JSON.parse(r.body).error,'ADMIN_SCHEMA_DENIED');
  r=await f.call(s.headers,f.body('REJECT',p.decisionDigest,'CONFIRM_OWNER_REJECT_NO_AUTHORITY',verify));assert.equal(r.status,409,r.body);assert.equal(JSON.parse(r.body).error,'ADMIN_APPROVAL_SOURCE_STALE');
  r=await f.call(s.headers,f.body('REJECT',p.proposalDigest,null,verify));assert.equal(r.status,400,r.body);assert.equal(JSON.parse(r.body).error,'ADMIN_SCHEMA_DENIED');
  r=await f.call(s.headers,f.body('REJECT',p.proposalDigest,'CONFIRM_PROPOSAL_ONLY',verify));assert.equal(r.status,400,r.body);assert.equal(JSON.parse(r.body).error,'ADMIN_SCHEMA_DENIED');
  {const extra={...f.body('REJECT',p.proposalDigest,'CONFIRM_OWNER_REJECT_NO_AUTHORITY',verify),payload:{ownerDecision:'APPROVE'}};r=await f.call(s.headers,extra);assert.equal(r.status,400,r.body);assert.equal(JSON.parse(r.body).error,'ADMIN_SCHEMA_DENIED');}
  {const wrongSubject=f.sessionHeaders({subjectId:'synthetic-existing-admin'});const wctx=await f.claim(await wrongSubject.boot(),wrongSubject.headers);r=await f.call(wrongSubject.headers,f.body('REJECT',p.proposalDigest,'CONFIRM_OWNER_REJECT_NO_AUTHORITY',verifyOf(wctx)));assert.equal(r.status,403,r.body);assert.equal(JSON.parse(r.body).error,'ADMIN_APPROVAL_ROLE_DENIED');}
  {const wrongRole=f.sessionHeaders({role:'reader'});const rctx2=await f.claim(await wrongRole.boot(),wrongRole.headers);r=await f.call(wrongRole.headers,f.body('READ',null,null,verifyOf(rctx2)));assert.equal(r.status,403,r.body);assert.equal(JSON.parse(r.body).error,'ADMIN_APPROVAL_ROLE_DENIED');}
  {const cross=f.sessionHeaders();await f.claim(await cross.boot(),cross.headers);r=await f.call(cross.headers,f.body('READ',null,null,verify),'/t/tenant-b/workspace/administration/approval');assert.equal(r.status,401,r.body);}

  // Reject is final: the existing duplicate-decision denial is preserved, not idempotent success.
  r=await f.call(s.headers,f.body('REJECT',p.proposalDigest,'CONFIRM_OWNER_REJECT_NO_AUTHORITY',verify));assert.equal(r.status,409,r.body);assert.equal(JSON.parse(r.body).error,'OWNER_DECISION_ALREADY_FINAL_DENIED');
  r=await f.call(s.headers,f.body('APPROVE',p.proposalDigest,'CONFIRM_PROPOSAL_ONLY',verify));assert.equal(r.status,409,r.body);assert.equal(JSON.parse(r.body).error,'OWNER_DECISION_ALREADY_FINAL_DENIED');
  r=await f.call(s.headers,f.body('EXECUTE',p.proposalDigest,'CONFIRM_SIGNED_EXECUTION',verify));assert.notEqual(r.status,200,r.body);
  r=await f.call(s.headers,f.body('RECONCILE',p.proposalDigest,'CONFIRM_READ_ONLY_RECONCILIATION',verify));assert.equal(r.status,409,r.body);assert.equal(JSON.parse(r.body).error,'ADMIN_APPROVAL_RECOVERY_DENIED');
  r=await f.call(s.headers,f.body('PREPARE',null,null,verify));assert.equal(r.status,409,r.body);assert.equal(JSON.parse(r.body).error,'ADMIN_APPROVAL_SOURCE_STALE');
  assert.equal(existsSync(f.orderTarget),false);assert.equal(f.counts.mutations,0);

  // Owner reopen over a fresh authenticated session/tab: still durable REJECTED, no fresh approval.
  const reopened=f.sessionHeaders(),rctx=await f.claim(await reopened.boot(),reopened.headers);
  r=await f.call(reopened.headers,f.body('READ',null,null,verifyOf(rctx)));assert.equal(r.status,200,r.body);
  const after=JSON.parse(r.body);assert.equal(after.phase,'REJECTED');assert.equal(after.decision.ownerDecision,'REJECT');assert.equal(after.authority,null);
  assert.equal(after.effect.state,'NONE');assert.equal(after.effect.persisted,false);

  // True owner reopen: reconstruct the existing owned runtime from the saved journal on disk.
  const reopenedRuntime=f.reopenedRuntime({readAuthoritativeSnapshot:()=>{throw Error('REOPEN_SNAPSHOT_UNEXPECTED');},mutate:()=>{throw Error('REOPEN_MUTATION_UNEXPECTED');},readback:()=>null,reconcile:()=>null});
  const record=reopenedRuntime.workbench.state.decisions[p.decisionDigest];
  assert.equal(record.receipt.ownerDecision,'REJECT');assert.equal(record.receipt.outcome,'OWNER_REJECTED_NO_AUTHORITY');assert.equal(record.authority,null);
  assert.equal(record.receipt.proposalDigest,p.proposalDigest);assert.equal(record.receipt.decisionDigest,p.decisionDigest);
  // The independent on-disk journal shows the same single REJECT receipt.
  const journal=JSON.parse(readFileSync(f.journalPath,'utf8'));assert.deepStrictEqual(journal.decisions[p.decisionDigest],record);assert.equal(Object.keys(journal.decisions).length,1);
  assert.equal(existsSync(f.orderTarget),false);assert.equal(f.counts.mutations,0);
 }finally{await f.close();}
});
