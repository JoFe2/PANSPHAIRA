// Default-off attachment. Existing management owner, detached Owner approval and
// generation fence are supplied by the isolated operator, never by browser JSON.
import {PolicyLifecycleManager} from '../../demo/management/policy-lifecycle.mjs';
import {AdminAiPoc} from '../../demo/runtime/admin-ai-poc.mjs';
import {createInternalStaticPolicyEvaluator,TRUSTED_POLICY_CONTEXT_SCHEMA} from '../../demo/runtime/policy-evaluator.mjs';
import {randomBytes} from 'node:crypto';

import{isProtectedSessionAdapterV1}from'../pan527/origin-session-adapter.mjs';
import {readFileSync,existsSync,writeFileSync,openSync,closeSync,fsyncSync}from'node:fs';
import {resolve,sep,join,dirname}from'node:path';
import {canonicalJson,DemoMutationGate,sha256}from'../../demo/runtime/enforcement-gate.mjs';
import {validateAuthoritativeApprovalSnapshot}from'../../demo/runtime/authoritative-approval-snapshot.mjs';
import {isOwnedSyntheticBusinessOperationV1}from'../pan442/bound-task-handle.mjs';
import {originalOfferSource} from '../pan704/local-offer-line-v1.mjs';
const attachments=new WeakMap();
const json=p=>JSON.parse(readFileSync(p,'utf8'));
export const isContactRuleAttachment=(port,root)=>attachments.get(port)===resolve(root);
export function attachSyntheticContactRule({manager,activePolicy,productRoot,readApproval,beforeDispatch}){
 if(!(manager instanceof PolicyLifecycleManager)||dirname(manager.recordPath)!==resolve(productRoot)||typeof readApproval!=='function')throw Error('CONTACT_OWNER_REQUIRED');
 const active=manager.readContactRule();if(sha256(activePolicy.policyBytes)!==activePolicy.policySourceDigest)throw Error('CONTACT_POLICY_BYTES_DENIED');
 const bytes=JSON.parse(activePolicy.policyBytes.toString('utf8')),generation=active.generation,digest=activePolicy.policySourceDigest;
 const binding={tenant:active.scope.tenant,policyId:bytes.policyId,policyGeneration:generation,policySourceDigest:digest};manager.assertUseBinding(binding);
 const apiToken=randomBytes(32).toString('hex'),origin='http://127.0.0.1:7780',target=join(productRoot,'synthetic-contact-target.json');
 const pending=new Map(), profileGeneration='isolated-contact-rule-v1';
 const receiptPathFor=key=>join(productRoot,'contact-use-'+sha256(key)+'.json');
 const resultPathFor=key=>join(productRoot,'contact-confirmed-'+sha256(key)+'.json');
 const intentPathFor=v=>join(productRoot,`contact-intent-g${v.generation}-r${v.ruleVersion}-n${v.uses.length+1}.json`);
 function openUse(key,view){const receiptPath=receiptPathFor(key);if(existsSync(receiptPath)||existsSync(resultPathFor(key))||existsSync(intentPathFor(view)))throw Error('CONTACT_PRIOR_ATTEMPT_NO_RETRY');
 const gate=new DemoMutationGate({apiToken,controlToken:randomBytes(32).toString('hex'),expectedOrigin:origin,receiptPath,adminAiPolicyDigest:digest,assertPolicyUse:b=>manager.assertUseBinding(b),authorityContext:{profileId:'SAFE_GUIDED',profileGeneration,policyGeneration:generation},provider:{
  async mutate(action,signal){const hold=pending.get(action.replayKey);if(!hold)throw Error('CONTACT_DISPATCH_DENIED');return manager.policyFence.withWriter(()=>{
   signal.throwIfAborted();hold.check();manager.assertUseBinding(binding);manager.recordContactDispatch(hold.digest,action);
   // Recheck after the durable consumption, including time spent flushing. The
   // OS writer lock remains held until this exact local CREATE_IF_ABSENT ends.
   signal.throwIfAborted();hold.check();const current=manager.readContactRule();if(current.state!=='ACTIVE'||current.generation!==generation||current.uses.at(-1)?.replayKey!==action.replayKey)throw Error('CONTACT_DISPATCH_DENIED');
   signal.throwIfAborted();if(manager.now()>=current.expiresAtMs)throw Error('CONTACT_EXPIRED');
   // No await or external call between the persisted last check and this isolated effect.
   const contact={id:'synthetic-contact-1',...action.payload.body};try{writeFileSync(target,JSON.stringify(contact),{mode:0o600,flag:'wx',flush:true});}catch(e){if(e.code!=='EEXIST')throw e;}if(canonicalJson(json(target))!==canonicalJson(contact))throw Error('CONTACT_TARGET_UNKNOWN');return {id:contact.id};});},
  async readback(){return json(target);}
 }});
 const evaluator=createInternalStaticPolicyEvaluator({policy:bytes,policySourceDigest:digest});
 const poc=new AdminAiPoc({policy:bytes,policyDigest:digest,policyEvaluator:{evaluate(input,context){const s=active.scope;if(input.actor!==s.actor||input.tenant!==s.tenant||input.capability!==s.capability||input.operation!==s.operation||input.resource!=='CustomerContact'||input.materiality!=='LOW_SYNTHETIC'||input.adapter.adapterId!=='espocrm-contact'||input.adapter.adapterVersion!==s.adapterVersion)throw Error('CONTACT_CAPABILITY_DENIED');return evaluator.evaluate(input,context);}},trustedPolicyContext:{schemaVersion:TRUSTED_POLICY_CONTEXT_SCHEMA,profileId:'SAFE_GUIDED',profileGeneration,policyId:binding.policyId,policyGeneration:generation,policySourceDigest:digest,policySemanticDigest:evaluator.policySemanticDigest},signAuthority:f=>gate.agentAuthority(f)});
 return {gate,poc};}
 function readEffect(key){try{return json(resultPathFor(key));}catch(e){if(e.code==='ENOENT'||e instanceof SyntaxError)return undefined;throw e;}}
 function persistOutcome(path,outcome){writeFileSync(path,JSON.stringify(outcome),{flag:'wx',mode:0o600,flush:true});const fd=openSync(productRoot,'r');try{fsyncSync(fd);}finally{closeSync(fd);}}
 function targetMatches(expectedDigest){let contact;try{contact=json(target);}catch(error){
  // Only unavailable target evidence is UNKNOWN; rule, receipt and approval checks stay strict.
  if(error instanceof SyntaxError||error.syscall==='open'||error.syscall==='read')return false;throw error;
 }return sha256(canonicalJson(contact))===expectedDigest;}
 function disclose(u,state){const effect=readEffect(u.replayKey),{receiptDigest,...core}=effect?.receipt??{},verified=typeof receiptDigest==='string'&&sha256(canonicalJson(core))===receiptDigest&&effect.receipt.replayKey===u.replayKey&&effect.receipt.policyDigest===digest&&effect.receipt.actionDigest===u.actionDigest&&effect.receipt.policyGeneration===state.generation&&targetMatches(effect.receipt.readbackDigest);return {...u,status:verified?'VERIFIED':'UNKNOWN',receiptDigest:verified?effect.receipt.receiptDigest:null};}
 const port=Object.freeze({async command(input,check){check();if(input.operation==='HISTORY'){
   const past=manager.readContactHistory(input.generation);const uses=past.uses.map(u=>{const effect=readEffect(u.replayKey),{receiptDigest,...core}=effect?.receipt??{};
    const verified=typeof receiptDigest==='string'&&sha256(canonicalJson(core))===receiptDigest&&core.replayKey===u.replayKey&&core.actionDigest===u.actionDigest&&core.policyGeneration===past.generation&&core.policyDigest===past.policyDigest&&sha256(canonicalJson(effect.readback))===core.readbackDigest;
    return {...u,status:verified?'VERIFIED':'UNKNOWN',receiptDigest:verified?receiptDigest:null};});check();return {schemaVersion:'pan.contact-rule/history/v1',generation:past.generation,uses};
  }manager.assertUseBinding(binding);const v=manager.readContactRule();if(input.operation!=='READ'){
  if(input.expectedDigest!==v.digest)throw Error('CONTACT_DECISION_STALE');
  if(input.operation==='USE'){if(v.state!=='ACTIVE'||v.uses.length>=v.scope.maxUses||v.uses.some(u=>disclose(u,v).status!=='VERIFIED'))throw Error('CONTACT_DISPATCH_DENIED');const replayKey='admin-ai:poc:contact-rule:'+v.digest;if(pending.has(replayKey))throw Error('CONTACT_USE_PENDING');const {gate,poc}=manager.policyFence.withWriter(()=>{
    check();manager.assertUseBinding(binding);const latest=manager.readContactRule();if(latest.digest!==v.digest||latest.state!=='ACTIVE')throw Error('CONTACT_DECISION_STALE');
    const opened=openUse(replayKey,latest);writeFileSync(intentPathFor(latest),JSON.stringify({generation,ruleVersion:v.ruleVersion,replayKey,digest:v.digest}),{flag:'wx',mode:0o600,flush:true});const fd=openSync(productRoot,'r');try{fsyncSync(fd);}finally{closeSync(fd);}return opened;
   }),d=poc.decide({schemaVersion:'chimpmaera.demo/admin-ai-request/v1',actor:v.scope.actor,requestKind:'SYNTHETIC_ESPOCRM_CONTACT_CREATE',replayKey}).decision;if(d.outcome!=='AUTO_GRANT'||!d.authority)throw Error('CONTACT_NOT_PERMITTED');pending.set(replayKey,{digest:v.digest,check});try{
    if(beforeDispatch)await beforeDispatch();
    check();manager.assertUseBinding(binding);const latest=manager.readContactRule();
    if(latest.generation!==generation)throw Error('CONTACT_DISPATCH_DENIED');
    if(latest.state==='REVOKED'){
     // This attempt has never entered the gate. Never infer denial from a provider error.
     persistOutcome(join(productRoot,'contact-denied-'+sha256(replayKey)+'.json'),{outcome:'DENIED_BEFORE_DISPATCH',reason:'CONTACT_REVOKED',replayKey,generation,ruleVersion:v.ruleVersion,revokedRuleVersion:latest.ruleVersion,revokedDigest:latest.digest});
     throw Error('CONTACT_DISPATCH_DENIED');
    }
    if(latest.digest!==v.digest)throw Error('CONTACT_DISPATCH_DENIED');
    const result=await gate.execute({headers:{authorization:'Bearer '+apiToken,host:'127.0.0.1:7780',origin,'x-cm-csrf':'chimpmaera-local-v1'}},{action:d.action,actionDigest:d.actionDigest,authority:d.authority});const saved=json(receiptPathFor(replayKey)).effects[replayKey];if(!saved||saved.receipt.receiptDigest!==result.receipt.receiptDigest)throw Error('CONTACT_RECEIPT_UNKNOWN');manager.policyFence.withWriter(()=>persistOutcome(resultPathFor(replayKey),saved));}finally{pending.delete(replayKey);}}
  else{const challenge=manager.contactApprovalChallenge(input.operation,v.digest);const proof=readApproval(challenge);check();manager.decideContactRule(input.operation,v.digest,proof);}}
  check();const state=manager.readContactRule(),uses=state.uses.map(u=>disclose(u,state));const unresolvedIntent=existsSync(intentPathFor(state));return {...state,uses,unresolvedIntent};}});attachments.set(port,resolve(productRoot));return port;
}

const owned=new WeakMap();
export function isNativeWorkspaceAdministrationApprovalSourceV1(value,binding){const row=owned.get(value);return !!row&&row.binding.tenantId===binding.tenantId&&row.binding.identityDigest===binding.identityDigest;}
export function createContactAdministrationSource({sessions,productRoot,port,existing=null}){
 const binding=sessions.binding;if(!isProtectedSessionAdapterV1(sessions,'panskys-zoo-demo')||binding.tenantId!=='panskys-zoo-demo'||!isContactRuleAttachment(port,productRoot)||(existing!==null&&!isNativeWorkspaceAdministrationApprovalSourceV1(existing,binding)))throw Error('CONTACT_OWNER_REQUIRED');
 let closed=false;const deny=()=>{throw Error('CONTACT_ONLY');},source=Object.freeze({contactAvailable:true,contactOnly:existing===null,offerOnly:existing?.offerOnly===true,call:existing?.call??deny,history:existing?.history??deny,offer:existing?.offer??deny,contact(principal,request,check){const guard=()=>{check();if(closed||principal.role!=='reviewer'||principal.subjectId!=='owner:local-demo'||principal.tenantId!==binding.tenantId||principal.instanceId!==binding.instanceId||principal.generation!==binding.generation)throw Error('CONTACT_OWNER_REQUIRED');};guard();return port.command(request,guard);},close(){closed=true;existing?.close();owned.delete(source);}});owned.set(source,{binding});return source;
}
// Protected adapter over the EXISTING synthetic Order seam; no replacement
// policy engine, approval ledger, signed-authority issuer or mutation gate.
export function createNativeWorkspaceAdministrationApprovalSourceV1({sessions,runtime,productRoot,offerOnly=false,checkSources=null}){
 if(!isProtectedSessionAdapterV1(sessions,sessions?.binding?.tenantId)||sessions.binding.tenantId!=='panskys-zoo-demo'||!isOwnedSyntheticBusinessOperationV1(runtime)||typeof productRoot!=='string'||!resolve(runtime.dir).startsWith(resolve(productRoot)+sep))throw Error('ADMIN_APPROVAL_OWNER_DENIED');
 let closed=false;const replayKey='admin-ai:poc:order:pan550:'+sessions.binding.identityDigest.slice(0,40);
 const decision=runtime.poc.decide({schemaVersion:'chimpmaera.demo/admin-ai-request/v1',actor:'agent:admin-ai-poc',requestKind:'SYNTHETIC_DOLIBARR_ORDER_CREATE',replayKey}).decision;
 if(decision.outcome!=='OWNER_ESCALATION'||decision.authority!==null||decision.action.scope.tenant!==sessions.binding.tenantId)throw Error('ADMIN_APPROVAL_OWNER_DENIED');
 function durable(){for(const[path,state]of[[runtime.workbench.receiptPath,runtime.workbench.state],[runtime.gate.receiptPath,runtime.gate.state]])if(existsSync(path)&&canonicalJson(JSON.parse(readFileSync(path,'utf8')))!==canonicalJson(state))throw Error('ADMIN_APPROVAL_PERSISTENCE_STALE');}
 function scope(principal){const b=sessions.binding;if(closed)throw Error('ADMIN_ATTACHMENT_RETIRED');if(!principal||principal.role!=='reviewer'||principal.subjectId!=='owner:local-demo'||principal.tenantId!==b.tenantId||principal.instanceId!==b.instanceId||principal.generation!==b.generation)throw Error('ADMIN_APPROVAL_ROLE_DENIED');}
 async function read(principal,check){scope(principal);check();durable();const proposal=runtime.workbench.state.proposals[decision.decisionDigest]??null,record=runtime.workbench.state.decisions[decision.decisionDigest]??null,snapshot=validateAuthoritativeApprovalSnapshot(await runtime.gate.provider.readAuthoritativeSnapshot(decision.action),decision.action);check();scope(principal);durable();const reservation=runtime.gate.state.reservations[replayKey]??null,effect=runtime.gate.state.effects[replayKey]??null;const authority=record?.authority??null;
  let phase='EMPTY';if(proposal)phase='PENDING';if(record)phase=record.receipt.ownerDecision==='REJECT'?'REJECTED':'APPROVED';if(authority&&authority.expiresAtMs<=runtime.gate.now())phase='EXPIRED';if(reservation&&['EXECUTING','AMBIGUOUS'].includes(reservation.status))phase='OUTCOME_UNKNOWN';if(effect&&reservation?.status==='APPLIED'){const actual=snapshot.matches[0],stored=effect.readback;if(snapshot.matches.length!==1||!stored||actual.id!==Number(stored.id)||actual.customerReference!==stored.ref_client||actual.customerId!==Number(stored.socid)||actual.orderDateEpoch!==Number(stored.date))throw Error('ADMIN_APPROVAL_PERSISTENCE_STALE');phase='PERSISTED';}
  return {schemaVersion:'pansphaira.workspace-administration/approval-readback/v1',phase,...(runtime.offerDraftEnabled?{localOfferDraftAvailable:true}:{}),proposal:proposal?{proposalDigest:proposal.proposalDigest,decisionDigest:proposal.decisionDigest,businessDiff:proposal.businessDiff,businessDiffDigest:proposal.businessDiffDigest,snapshotDigest:proposal.snapshotDigest}:null,decision:record?{proposalDigest:record.receipt.proposalDigest,decisionDigest:record.receipt.decisionDigest,ownerDecision:record.receipt.ownerDecision,receiptDigest:record.receipt.receiptDigest}:null,authority:authority?{kind:authority.kind,expiresAtMs:authority.expiresAtMs}:null,effect:{state:reservation?.status??'NONE',persisted:phase==='PERSISTED',matches:snapshot.matches,snapshotDigest:snapshot.snapshotDigest},activationAuthorized:false,realModelInference:false};
 }
 // List only events already recorded by the deciding owner in this workspace. Receipts
 // from other scopes/legacy decisions cannot become history entries by being read.
 async function history(principal,input,check){scope(principal);return runtime.withCurrentOwnerGuard(check,async()=>{check();scope(principal);durable();
  const {decisions,proposals}=runtime.workbench.state,entries=[];let legacyUnbound=false;
  for(const [key,record] of Object.entries(decisions)){const event=record.historyEvent,proposal=proposals[key];
   if(!event){if(key===decision.decisionDigest)legacyUnbound=true;continue;}
   if(event.scopeDigest!==sessions.binding.identityDigest||proposal.action.scope.tenant!==principal.tenantId||record.receipt.ownerActor!==principal.subjectId)continue;
   if(input.operation==='RECEIPT'&&input.entryId!==event.entryId)continue;
   if(!existsSync(runtime.workbench.receiptPath)||event.decisionDigest!==key||event.receiptDigest!==record.receipt.receiptDigest)throw Error('ADMIN_APPROVAL_PERSISTENCE_STALE');
   const {entryId,ownerDecision,decidedAtMs}=event;
   entries.push(input.operation==='LIST_DECISIONS'?{entryId,ownerDecision,decidedAtMs}:{entryId,ownerDecision,decidedAtMs,receiptDigest:event.receiptDigest,proposalDigest:record.receipt.proposalDigest,actionDigest:record.receipt.actionDigest});
  }
  if(input.operation==='RECEIPT'&&entries.length!==1)throw Error('ADMIN_APPROVAL_SOURCE_STALE');
  check();return {schemaVersion:'pansphaira.workspace-administration/decision-history/v2',entries,...(input.operation==='LIST_DECISIONS'?{legacyUnbound}:{})};});}
 function requireOfferCheckpoint(ctl,p){const steps=ctl.steps(p);if(steps.length!==2||steps[0].kind!=='INTENT_ACCEPTED'||steps[1].kind!=='INTENT_COMPLETED'||steps[0].taskId!==steps[1].taskId||steps[0].seq>=steps[1].seq)throw Error('ADMIN_APPROVAL_SOURCE_STALE');}
 async function offer(principal,input,check,ctl=null){scope(principal);if(offerOnly&&!ctl)throw Error('LOCAL_OFFER_CONTROL_UNAVAILABLE');if(!runtime.offerDraftEnabled)throw Error('ADMIN_APPROVAL_NOT_ATTACHED');let required=[];const current=()=>{check();if(checkSources&&required.length)checkSources(required);};return runtime.withCurrentOwnerGuard(current,async()=>{scope(principal);check();durable();const d=runtime.offerProposal(sessions.binding.identityDigest),key=d.decisionDigest;let p=runtime.workbench.state.proposals[key];
  const sourceKind=input.operation==='REQUEST_SOURCE'?'request':input.operation==='CATALOG_SOURCE'?'catalog':null;
  const line=(p?.action??d.action).payload.body;if(input.operation!=='REJECT'){required=sourceKind?[line[sourceKind].ref]:[line.request.ref,line.catalog.ref];current();}
  if(sourceKind){if(!p||input.expectedProposalDigest!==p.proposalDigest)throw Error('ADMIN_APPROVAL_SOURCE_STALE');}
  else if(['PAUSE','RESUME','HISTORY','OFFER_STEP'].includes(input.operation)){
   if(!ctl||!p||runtime.workbench.state.decisions[key]||p.proposalDigest!==input.expectedProposalDigest)throw Error('ADMIN_APPROVAL_SOURCE_STALE');
   if(['HISTORY','OFFER_STEP'].includes(input.operation)&&ctl.read().state!=='PAUSED')throw Error('INVOCATION_NOT_PAUSED');
   if(input.operation==='OFFER_STEP'){const step=ctl.steps(p).find(e=>e.seq===input.ownerSeq&&e.eventDigest===input.eventDigest);if(!step)throw Error('ADMIN_APPROVAL_SOURCE_STALE');// Only the completed preparation references the policy decision, not a human approval.
    // Never use the freshly evaluated d.reasonCodes (or the workbench cache) as historical evidence.
    let recordedReason=null;
    if(step.kind==='INTENT_COMPLETED'&&existsSync(runtime.workbench.receiptPath)){
     const stored=JSON.parse(readFileSync(runtime.workbench.receiptPath,'utf8')).proposals?.[key];
     if(!stored||canonicalJson(stored)!==canonicalJson(p))throw Error('ADMIN_APPROVAL_PERSISTENCE_STALE');
     if(stored.proposalDigest===step.proposalDigest&&stored.decisionDigest===key&&stored.outcome==='OWNER_ESCALATION'&&stored.reasonCodes?.length===1&&stored.reasonCodes[0]==='LOCAL_OFFER_REQUIRES_OWNER')recordedReason={code:stored.reasonCodes[0],decisionDigest:stored.decisionDigest};
    }
    check();return {schemaVersion:'pansphaira.local-offer/recorded-step/v1',step,recordedReason};}
   if(input.operation==='HISTORY')return {schemaVersion:'pansphaira.workspace-administration/local-offer/v1',phase:'HISTORY',steps:ctl.steps(p),proposalDigest:p.proposalDigest,line:p.businessDiff.after,control:ctl.read()};
   if(input.operation==='PAUSE'){const state=ctl.pause(input.controlRevision);if(state.state==='PAUSE_REQUESTED')ctl.pause(state.controlRevision);}
   else ctl.resume(input.controlRevision);
  }else if(input.operation==='CURRENT'){if(!ctl||!p||input.expectedProposalDigest!==p.proposalDigest||runtime.workbench.state.decisions[key])throw Error('ADMIN_APPROVAL_SOURCE_STALE');}
  else if(input.operation==='PREPARE'){if(runtime.workbench.state.decisions[key])throw Error('ADMIN_APPROVAL_SOURCE_STALE');p=await runtime.workbench.register(d,ctl?ctl.prepared:null);if(ctl)requireOfferCheckpoint(ctl,p);}
  else if(input.operation!=='READ'){if(!p||input.expectedProposalDigest!==p.proposalDigest)throw Error('ADMIN_APPROVAL_SOURCE_STALE');const rejected=input.operation==='REJECT';if(!rejected&&ctl){requireOfferCheckpoint(ctl,p);const c=ctl.read();if(c.state!=='RUNNING'||c.controlRevision!==input.controlRevision)throw Error('INVOCATION_PAUSED_OR_STALE');}await runtime.workbench.decide({decisionDigest:key,ownerDecision:rejected?'REJECT':'APPROVE',ownerActor:principal.subjectId,historyScope:sessions.binding.identityDigest});if(!rejected){check();await runtime.executeApproved(key);}}
  check();const row=runtime.readOffer(d.action),decision=runtime.workbench.state.decisions[key]?.receipt,effect=runtime.gate.state.effects[d.replayKey];const verified=row&&effect&&decision?.ownerDecision==='APPROVE'&&effect.receipt.ownerDecisionReceiptDigest===decision.receiptDigest&&effect.actionDigest===p?.actionDigest&&canonicalJson(effect.readback)===canonicalJson(row);
  if(sourceKind){const source=verified&&existsSync(runtime.workbench.receiptPath)&&existsSync(runtime.gate.receiptPath)?originalOfferSource(sourceKind,row.line):null;if(!source)throw Error('ADMIN_APPROVAL_SOURCE_STALE');check();return {schemaVersion:'pansphaira.workspace-administration/local-offer-source/v1',kind:sourceKind,position:row.id,proposalDigest:p.proposalDigest,binding:row.line[sourceKind],source};}
  return {schemaVersion:'pansphaira.workspace-administration/local-offer/v1',...(ctl?{control:ctl.read()}:{}),phase:verified?'PERSISTED':row||decision?.ownerDecision==='APPROVE'?'UNKNOWN':decision?'REJECTED':p?'PENDING':'EMPTY',proposalDigest:p?.proposalDigest??null,line:verified?row.line:(!row&&p&&!decision?p.businessDiff.after:null)};
 },ctl?.dispatch);}
 const source=Object.freeze({offerOnly,history,offer,async call(principal,input,check){scope(principal);if(offerOnly)throw Error('ADMIN_ORDER_NOT_ATTACHED');return runtime.withCurrentOwnerGuard(check,async()=>{check();durable();const proposal=runtime.workbench.state.proposals[decision.decisionDigest]??null;if(input.operation==='READ')return read(principal,check);if(input.operation==='PREPARE'){if(proposal)throw Error('ADMIN_APPROVAL_SOURCE_STALE');await runtime.workbench.register(decision);}else{if(!proposal||input.expectedProposalDigest!==proposal.proposalDigest)throw Error('ADMIN_APPROVAL_SOURCE_STALE');if(input.operation==='APPROVE')await runtime.workbench.decide({decisionDigest:proposal.decisionDigest,ownerDecision:'APPROVE',ownerActor:principal.subjectId,historyScope:sessions.binding.identityDigest});else if(input.operation==='REJECT')await runtime.workbench.decide({decisionDigest:proposal.decisionDigest,ownerDecision:'REJECT',ownerActor:principal.subjectId,historyScope:sessions.binding.identityDigest});else if(input.operation==='EXECUTE'){const reservation=runtime.gate.state.reservations[replayKey];if(reservation)throw Error('ADMIN_APPROVAL_NO_RETRY');await runtime.executeApproved(proposal.decisionDigest);}else if(input.operation==='RECONCILE'){const reservation=runtime.gate.state.reservations[replayKey];if(reservation?.status!=='AMBIGUOUS')throw Error('ADMIN_APPROVAL_RECOVERY_DENIED');await runtime.executeApproved(proposal.decisionDigest);}else throw Error('ADMIN_SCHEMA_DENIED');}check();return read(principal,check);});},close(){closed=true;owned.delete(source);}});owned.set(source,{binding:sessions.binding});return source;
}
