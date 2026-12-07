import{isProtectedSessionAdapterV1}from'../pan527/origin-session-adapter.mjs';
import {readFileSync,existsSync}from'node:fs';
import {resolve,sep}from'node:path';
import {canonicalJson}from'../../demo/runtime/enforcement-gate.mjs';
import {validateAuthoritativeApprovalSnapshot}from'../../demo/runtime/authoritative-approval-snapshot.mjs';
import {isOwnedSyntheticBusinessOperationV1}from'../pan442/bound-task-handle.mjs';
import {originalOfferSource} from '../pan704/local-offer-line-v1.mjs';
const owned=new WeakMap();
export function isNativeWorkspaceAdministrationApprovalSourceV1(value,binding){const row=owned.get(value);return !!row&&row.binding.tenantId===binding.tenantId&&row.binding.identityDigest===binding.identityDigest;}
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
