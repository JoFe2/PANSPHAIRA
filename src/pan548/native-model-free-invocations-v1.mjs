// Invocation/admission belongs to PAN548. No model, routing-training authority,
// second task ledger, policy engine, source registry, mail or profile-save grant.
import {createHash,randomBytes,timingSafeEqual} from 'node:crypto';
import {canonicalJson} from '../../dist/packages/contracts/src/canonical-json.js';
import {isNativeWorkspaceContextSelectionV1} from './native-context-selection.mjs';
import {nativeWorkspaceUiTaskOwnerConnectionV2,createNativeWorkspaceUiTaskReadbackV2,uiTaskClosedV2,uiTaskDigestV2} from './native-ui-task-projection-v2.mjs';
import {isInvoiceOnlyViewOwnerV1,isNativeWorkspaceViewOwnerV1,nativeWorkspaceViewContextProofConnectionV1} from '../pan546/native-view-owner.mjs';
import {nativeWorkspaceSurfaceInvocationConnectionV1} from '../pan597/native-surfaces-v2.mjs';
import {modelFreeUiBudgetBindingV1,modelFreeUiBudgetOperationV1,modelFreeUiTaskReservationV1,readModelFreeUiTaskBudgetV1} from './native-ui-task-budget-v1.mjs';
import {nativeUiContextTaskCoreV1} from './native-context-journal-v1.mjs';
import {parseModelFreeFinalTextV1} from './model-free-final-text-v1.mjs';
import {executeNativeWorkspaceInvocationV1} from './native-invocation-executor-v1.mjs';
import {createRouterArgsSpecialistV1} from './router-args-specialist-v1.mjs';
const routerArgsSpecialistV1=createRouterArgsSpecialistV1();
const owned=new WeakMap();
const constraints=Object.freeze({localOnly:true,noSend:true,personalSave:false,sharedPublish:false});
const capabilities=Object.freeze(['pan.workspace.view.preview/v1','pan.workspace.document.display/v2']);
const purpose='REVERSIBLE_UI_PRESENTATION';
// Bootstrap this immutable descriptor without calling a not-yet-initialized
// owner-module const through the existing origin/context/task import cycle.
export const workspaceInvocationPolicyRefV1='pansphaira.workspace-invocation/policy/v1:'+createHash('sha256').update(canonicalJson({capabilities,constraints,purpose})).digest('hex');
const noEffects=Object.freeze({model:'NOT_RUN',businessEffectProduced:false,personalViewPersistenceProduced:false,executionAuthorityGranted:false});
const freeze=value=>{if(value&&typeof value==='object'){for(const v of Object.values(value))freeze(v);Object.freeze(value);}return value;};
const copy=value=>JSON.parse(canonicalJson(value));
const token=()=>randomBytes(32).toString('hex');
const same=(a,b)=>typeof a==='string'&&typeof b==='string'&&a.length===b.length&&timingSafeEqual(Buffer.from(a),Buffer.from(b));
const resolutionKeys=['schemaVersion','input','context','selectedCardId','targetSurfaceId'];
const selectKeys=['schemaVersion','setId','requestDigest','setDigest','candidateId','argumentDigest','policyRef'];
const executeKeys=['schemaVersion','invocationId','admissionToken','requestDigest','setDigest','candidateId','argumentDigest','policyRef'];
const observeKeys=['schemaVersion','invocationId'];
const controlKeys=['schemaVersion','expectedControlRevision'];
export function createNativeWorkspaceInvocationsV1(options){
 const {sessions,contextSelection,tasks,viewOwner,surfaces}=uiTaskClosedV2(options,['sessions','contextSelection','tasks','viewOwner','surfaces'],'INVOCATION_OWNER_DENIED');
 if(!isNativeWorkspaceContextSelectionV1(contextSelection,sessions?.binding)||!isNativeWorkspaceViewOwnerV1(viewOwner,sessions?.binding,contextSelection))throw Error('INVOCATION_OWNER_DENIED');
 const t=nativeWorkspaceUiTaskOwnerConnectionV2(tasks,sessions.binding),surface=nativeWorkspaceSurfaceInvocationConnectionV1(surfaces,sessions.binding,contextSelection),sets=new Map(),admissions=new Map();let closed=false;
 // Restart may read old markers, but never reconstitutes an executable lease.
 t.transaction(()=>{if(t.db.prepare('SELECT boot_epoch FROM workspace_ui_task_settings_v2 WHERE id=1').get()?.boot_epoch!==t.bootEpoch)throw Error('UI_TASK_OWNER_REPLACED');t.db.prepare("UPDATE workspace_ui_tasks_v2 SET state='OUTCOME_UNCONFIRMED',revision=revision+1 WHERE command_id LIKE 'invocation:%' AND state='ACCEPTED'").run();});
 const independentReader=createNativeWorkspaceUiTaskReadbackV2({sessions,root:t.root});
 // Owner-only attempt identity store: a copied or caller-forged effect handle never
 // carries UNKNOWN authority; the WeakMap entry is the dispatch receipt itself.
 const begun=new WeakMap(),dispatched=new WeakMap();
 function leading(headers){if(closed)throw Error('INVOCATION_OWNER_CLOSED');return t.principal(headers);}
 function issuedSet(headers,id){const a=leading(headers),s=sets.get(id);if(!s||s.principalDigest!==a.digest)throw Error('INVOCATION_SET_SCOPE_DENIED');if(Date.now()>=s.core.expiresAtMs)throw Error('INVOCATION_SET_EXPIRED');return s;}
 function validateSelection(s,c){
  if(c.requestDigest!==s.core.requestDigest||c.setDigest!==s.setDigest||c.policyRef!==workspaceInvocationPolicyRefV1)throw Error('INVOCATION_SET_POLICY_OR_DIGEST_DENIED');
  const member=s.core.candidates.find(x=>x.candidateId===c.candidateId);
  if(!member||c.argumentDigest!==member.argumentDigest||s.core.outcome!=='RESOLVED'||s.core.selectedCandidateId!==member.candidateId)throw Error('INVOCATION_SELECTION_DENIED');
  if(!capabilities.includes(member.capability)||member.purpose!==purpose||canonicalJson(member.constraints)!==canonicalJson(constraints)||member.policyRef!==workspaceInvocationPolicyRefV1)throw Error('INVOCATION_CAPABILITY_DENIED');
  return member;
 }
 function revalidate(headers,s,member){
  const a=leading(headers);if(a.digest!==s.principalDigest||Date.now()>=s.core.expiresAtMs||Date.now()>=member.expiresAtMs)throw Error('INVOCATION_DEADLINE_OR_SCOPE_DENIED');
  const context=contextSelection.verify(headers,s.request.context),snapshot=surface.snapshot(headers);
  if(canonicalJson(context)!==canonicalJson(s.context)||canonicalJson(snapshot.binding)!==canonicalJson(s.binding)||canonicalJson(snapshot.source)!==canonicalJson(s.source))throw Error('INVOCATION_CONTEXT_SCOPE_STALE');
  if(member.capability===capabilities[0]){
   const before=viewOwner.read(headers,s.request.context);if(before.revision!==member.revisions.viewRevision||before.viewDigest!==member.revisions.viewDigest||before.view.instances.find(x=>x.instanceId===member.objectRef.instanceId)?.size!==member.objectRef.beforeSize)throw Error('INVOCATION_VIEW_REVISION_STALE');
  }else{
   const peer=snapshot.targets.find(x=>x.surface.surfaceId===member.targetRef.surfaceId);
   if(!peer||canonicalJson(peer)!==canonicalJson(member.targetRef.peer))throw Error('INVOCATION_TARGET_SCOPE_STALE');
   surface.validateDisplay(headers,JSON.parse(member.argumentBytes));
  }
  leading(headers);contextSelection.verify(headers,s.request.context);if(Date.now()>=member.expiresAtMs)throw Error('INVOCATION_DEADLINE_OR_SCOPE_DENIED');return true;
 }
 // ACT-01 #696 read-only observation of ACTUAL owner facts. One closed DTO
 // input; never dispatches, grants or infers model plan lineage; observation
 // itself accepts no caller authority, selector or success fields.
 function finishObservation(headers,invocationId){
  // The durable effect is already committed here; a failed read authorization
  // or retired epoch may not convert it into an executor error or a retry.
  try{return observationFor(headers,invocationId);}
  catch(error){if(error.message==='CONTEXT_PRIVACY_REVOKED'||error.message==='INVOCATION_OBSERVATION_PRIVACY_RETIRED')
   return freeze({schemaVersion:'pansphaira.workspace-action-observation/v1',runId:modelFreeUiBudgetOperationV1(invocationId),taskId:invocationId,stepId:'step:'+invocationId.slice(11),attempt:1,taskRevision:null,phase:'PRIVACY_RETIRED',privacyRetired:true,resultPhase:null,proof:null,rendered:false,personalViewPersistenceProduced:false,physicalPixelSightCertified:false,model:'NOT_RUN',modelPlanLineage:'NOT_INFERRED',executionAuthorityGranted:false,...noEffects});throw error;}
 }
 function observationFor(headers,invocationId){
  const a=leading(headers),row=t.readRow(invocationId),admission=row?null:admissions.get(invocationId);
  let s=admission?admission.s:undefined,member=admission?admission.member:null;
  if(!admission&&row){nativeUiContextTaskCoreV1(row);const original=JSON.parse(row.original_command);s=original.set;member=original.candidate;}
  else if(s===undefined)s=[...sets.values()].find(x=>x.core.invocationId===invocationId&&x.principalDigest===a.digest)??null;
  const core=s?.core??s,setDigest=core?.setDigest??s?.setDigest??null;
  if(core)member??=core.candidates.find(x=>x.candidateId===core.selectedCandidateId)??null;
  if(!core||!member||(!row&&Date.now()>=core.expiresAtMs))throw Error('INVOCATION_OBSERVATION_UNBOUND');
  if((row?row.principal_digest:s.principalDigest)!==a.digest)throw Error('INVOCATION_OBSERVATION_SCOPE_DENIED');
  // Origin-bound privacy: live observation ends with the INTENT/request privacy
  // epoch it was issued under; a retired epoch never adopts a newer current one.
  let originEpoch,currentEpoch;
  try{originEpoch=row?t.contextJournal.originPrivacyEpoch(headers,invocationId):s.privacyEpoch;currentEpoch=t.contextJournal.scope(a).privacy_epoch;}
  catch(error){if(error.message!=='CONTEXT_PRIVACY_REVOKED')throw error;currentEpoch=null;}
  if(currentEpoch===null||originEpoch!==currentEpoch)return freeze({schemaVersion:'pansphaira.workspace-action-observation/v1',
   runId:modelFreeUiBudgetOperationV1(invocationId),taskId:invocationId,stepId:'step:'+invocationId.slice(11),attempt:row?1:0,taskRevision:row?.revision??null,
   phase:'PRIVACY_RETIRED',privacyRetired:true,resultPhase:null,proof:null,rendered:false,personalViewPersistenceProduced:false,physicalPixelSightCertified:false,
   model:'NOT_RUN',modelPlanLineage:'NOT_INFERRED',executionAuthorityGranted:false,...noEffects});
  const state=row?.state??null;
  const proof=row&&(state==='COMPLETED'||state==='OUTCOME_UNCONFIRMED')?t.contextJournal.bestProof(headers,invocationId):null;
  // Truth boundary (699 P2): DISPATCHED is attested ONLY by the owner's own
  // durable TARGET_ATTEMPTED journal fact, never by a bare ACCEPTED row —
  // connection.begin alone reserves the attempt but has not dispatched.
  const attempted=!!row&&t.contextJournal.targetAttempted(headers,invocationId);
  const phase=!row?(admission?'ADMITTED':'PROPOSED'):state==='ACCEPTED'?(attempted?'DISPATCHED':'ADMITTED'):state==='COMPLETED'&&proof?'RESULT_CONFIRMED':'UNKNOWN';
  // Attempt attestation follows the same evidence: a genuine TARGET_ATTEMPTED
  // fact or a settled outcome row, never a bare reservation.
  const attempt=!row?0:attempted||state==='COMPLETED'||state==='OUTCOME_UNCONFIRMED'?1:0;
  const result=row?.result_json===null||row===undefined?null:JSON.parse(row.result_json);
  const semanticTarget=member.capability===capabilities[0]
   ?freeze({kind:'MODULE_CARD_INSTANCE',moduleId:member.objectRef.moduleId,viewId:member.objectRef.viewId,objectId:member.objectRef.objectId,instanceId:member.objectRef.instanceId})
   :freeze({kind:'REGISTERED_SURFACE_DOCUMENT',objectId:member.objectRef.objectId,surfaceId:member.targetRef.surfaceId});
  return freeze({schemaVersion:'pansphaira.workspace-action-observation/v1',
   runId:modelFreeUiBudgetOperationV1(invocationId),taskId:invocationId,stepId:'step:'+invocationId.slice(11),attempt,taskRevision:row?row.revision:null,
   actor:{tenantId:a.p.tenantId,subjectId:a.p.subjectId,role:a.p.role},
   capability:member.capability,operationSchemaVersion:JSON.parse(member.argumentBytes).schemaVersion,
   objectRef:member.objectRef,expectedRevision:member.capability===capabilities[0]?member.revisions.viewRevision:member.documentRef?.dataRevision??null,expectedRevisions:copy(member.revisions),
   argumentDigest:member.argumentDigest,candidateId:member.candidateId,semanticTarget,
   causal:{setId:core.setId,setDigest},
   idempotency:{operationId:modelFreeUiBudgetOperationV1(invocationId),taskRequestDigest:row?row.request_digest:s.core.requestDigest},
   phase,resultPhase:phase==='RESULT_CONFIRMED'?result?.phase??null:null,
   proof:proof?freeze({proofRef:proof.proofId,issuerKind:proof.kind,argumentDigest:proof.argumentDigest}):null,
   rendered:proof?.kind==='PAN597_DOCUMENT_RENDERED',personalViewPersistenceProduced:result?.personalProfileSaved===true,physicalPixelSightCertified:false,
   expiresAtMs:member.expiresAtMs,constraints:{...member.constraints},
   model:'NOT_RUN',modelPlanLineage:'NOT_INFERRED',executionAuthorityGranted:false,
   // ACT-03 #698: pause/resume are real owner-bound control states on the
   // invocation owner (pause()/resume()/control()). cancel and the offer-line
   // adapter stay honestly unavailable; pause never claims to cancel, roll back
   // or undispatch an already-attempted effect.
   capabilityAvailability:freeze({pause:'AVAILABLE_OWNER_BOUND',resume:'AVAILABLE_OWNER_BOUND',cancel:'UNAVAILABLE',offerLineAdapter:'NOT_IMPLEMENTED'})});
 }
 function candidate(base,args){const argumentBytes=canonicalJson(args),argumentDigest=uiTaskDigestV2(args);const unsigned={schemaVersion:'pansphaira.workspace-invocation/candidate/v1',...base,argumentBytes,argumentDigest,policyRef:workspaceInvocationPolicyRefV1,purpose,constraints};return freeze({...unsigned,candidateId:'candidate:'+uiTaskDigestV2(unsigned)});}
 function controlRequest(kind,headers,value){
  const c=uiTaskClosedV2(value,controlKeys,'INVOCATION_CONTROL_INPUT_DENIED');
  if(c.schemaVersion!=='pansphaira.workspace-invocation/'+kind+'/v1'||!Number.isSafeInteger(c.expectedControlRevision)||c.expectedControlRevision<0)throw Error('INVOCATION_CONTROL_INPUT_DENIED');
  leading(headers);
  return kind==='pause'?t.contextJournal.pause(headers,c.expectedControlRevision):t.contextJournal.resume(headers,c.expectedControlRevision);
 }
 const owner=Object.freeze({
  resolve(headers,value){
   const raw=uiTaskClosedV2(value,resolutionKeys,'INVOCATION_REQUEST_DENIED');
   if(raw.schemaVersion!=='pansphaira.workspace-invocation/resolve/v1'||raw.selectedCardId!==null&&typeof raw.selectedCardId!=='string'||raw.targetSurfaceId!==null&&typeof raw.targetSurfaceId!=='string')throw Error('INVOCATION_REQUEST_DENIED');
   // Close nested data BEFORE canonical serialization: a direct caller may
   // supply accessors/toJSON or fabricated argument objects, unlike JSON HTTP.
   const parsed=parseModelFreeFinalTextV1(raw.input),input=uiTaskClosedV2(raw.input,['schemaVersion','inputKind','final','text'],'INVOCATION_FINAL_TEXT_DENIED');
   const verification=raw.context===null?null:uiTaskClosedV2(raw.context,['schemaVersion','tabId','contextHandle'],'INVOCATION_CONTEXT_INPUT_DENIED');
   if(verification&&Object.values(verification).some(v=>typeof v!=='string'))throw Error('INVOCATION_CONTEXT_INPUT_DENIED');
   const request=copy({...raw,input,context:verification}),a=leading(headers);
   if(parsed.outcome!=='RESOLVE')return freeze({schemaVersion:'pansphaira.workspace-invocation/resolution/v1',outcome:parsed.outcome,reason:parsed.reason,set:null,...noEffects});
   // In the regular launcher only PAN597's separate confirmation sends a document.
   if(isInvoiceOnlyViewOwnerV1(viewOwner)&&parsed.intent==='DISPLAY_SELECTED_DOCUMENT')return freeze({schemaVersion:'pansphaira.workspace-invocation/resolution/v1',outcome:'NONE',reason:'SEPARATE_SURFACE_CONFIRMATION_REQUIRED',set:null,...noEffects});
   if(request.context===null)return freeze({schemaVersion:'pansphaira.workspace-invocation/resolution/v1',outcome:'CLARIFY',reason:'NATIVE_CONTEXT_REQUIRED',set:null,...noEffects});
   const context=contextSelection.verify(headers,request.context),snapshot=surface.snapshot(headers),expiresAtMs=Math.min(context.lease.expiresAtMs,snapshot.binding.expiresAtMs,Date.now()+60000),invocationId='invocation:'+randomBytes(16).toString('hex'),setId='set:'+randomBytes(16).toString('hex');
   const candidates=[],scope=freeze({binding:copy(snapshot.binding),source:copy(snapshot.source),contextHandle:context.contextHandle});
   if(parsed.intent==='PREVIEW_CARD_SMALLER'&&context.moduleId==='pan.erv'&&context.primaryObject){
    const before=viewOwner.read(headers,request.context),sizes=['compact','regular','large'];
    for(const card of before.view.instances){const n=sizes.indexOf(card.size);if(!card.visible||n<1)continue;
     const args={schemaVersion:'pansphaira.workspace-module-view/preview/v1',context:request.context,delta:{schemaVersion:'pansphaira.workspace-module-view/delta/v1',operations:[{kind:'RESIZE',instanceId:card.instanceId,size:sizes[n-1]}]}};
     candidates.push(candidate({invocationId,capability:capabilities[0],objectRef:{moduleId:context.moduleId,viewId:context.viewId,objectId:context.primaryObject.objectId,instanceId:card.instanceId,beforeSize:card.size},documentRef:null,targetRef:{kind:'CURRENT_PERSONAL_VIEW',surfaceId:snapshot.source.surfaceId},revisions:{native:context.revisions,viewRevision:before.revision,viewDigest:before.viewDigest},scope,expiresAtMs},args));
    }
   }else if(parsed.intent==='DISPLAY_SELECTED_DOCUMENT'&&context.moduleId==='pan.erv'&&context.primaryObject){
    for(const doc of snapshot.catalog.filter(x=>x.kind==='DOCUMENT'&&x.objectId===context.primaryObject.objectId))for(const peer of snapshot.targets){
     const target=peer.surface,deadline=Math.min(expiresAtMs,peer.binding.expiresAtMs),source=snapshot.source;
     const args={schemaVersion:'pansphaira.workspace-surface/display-command/v2',commandId:'display:'+invocationId.slice('invocation:'.length),sourceSurfaceId:source.surfaceId,sourceConnectionEpoch:source.connectionEpoch,sourceContextEpoch:source.contextEpoch,sourceRevisionDigest:source.revisionDigest,targetSurfaceId:target.surfaceId,targetConnectionEpoch:target.connectionEpoch,targetContextEpoch:target.contextEpoch,targetRevisionDigest:target.revisionDigest,targetLocalGeneration:target.localGeneration,routeId:doc.routeId,objectId:doc.objectId,expectedRevision:doc.dataRevision,expiresAtMs:deadline};
     surface.validateDisplay(headers,args);
     surface.gateDisplayCandidate(headers,canonicalJson(args));
     candidates.push(candidate({invocationId,capability:capabilities[1],objectRef:{objectId:context.primaryObject.objectId},documentRef:doc,targetRef:{kind:'REGISTERED_BROWSER_SURFACE',surfaceId:target.surfaceId,peer:copy(peer)},revisions:{native:context.revisions,documentRevision:doc.dataRevision,target:peer.binding.revisions},scope,expiresAtMs:deadline},args));
    }
   }
   const selected=candidates.filter(c=>parsed.intent==='PREVIEW_CARD_SMALLER'?request.selectedCardId!==null&&context.selection?.elementId==='pan.erv.module-card'&&context.selection.rowId===request.selectedCardId&&c.objectRef.instanceId===request.selectedCardId:request.targetSurfaceId!==null&&c.targetRef.surfaceId===request.targetSurfaceId);
   const missing=parsed.intent==='PREVIEW_CARD_SMALLER'?request.selectedCardId===null:request.targetSurfaceId===null;
   const outcome=selected.length===1?'RESOLVED':candidates.length===0&&!missing?'NONE':'CLARIFY';
   const core=freeze({schemaVersion:'pansphaira.workspace-invocation/candidate-set/v1',setId,invocationId,requestDigest:uiTaskDigestV2(request),policyRef:workspaceInvocationPolicyRefV1,expiresAtMs,outcome,selectedCandidateId:selected.length===1?selected[0].candidateId:null,candidates});
   for(const [id,s]of sets)if(Date.now()>=s.core.expiresAtMs){sets.delete(id);admissions.delete(s.core.invocationId);}
   if(sets.size>=128)throw Error('INVOCATION_SET_CAPACITY_DENIED');
   const setDigest=uiTaskDigestV2(core);sets.set(setId,{core,setDigest,privacyEpoch:t.contextJournal.scope(a).privacy_epoch,request,principalDigest:a.digest,context:copy(context),binding:copy(snapshot.binding),source:copy(snapshot.source)});
   return freeze({schemaVersion:'pansphaira.workspace-invocation/resolution/v1',outcome,reason:selected.length===1?'ONE_COMPLETE_SELECTED_CANDIDATE':missing?'SELECTION_REQUIRED':outcome==='NONE'?'NO_ELIGIBLE_EFFECT':'SELECTION_NOT_UNAMBIGUOUS',set:{...core,setDigest},...noEffects});
  },
  // PAN #611: free-value gate in front of the existing owners. The lease /
  // revision envelope is taken ONLY from a freshly verified context
  // selection; this owner has no admitted generative adapter, so the
  // specialist stays disabled here (adapter:null, resolver never binds) and
  // only known complete candidates can yield a preview, otherwise
  // CLARIFY/MAIN. Never grants send/draft/builder authority.
  routerArgumentPreview(headers,value){
   const c=uiTaskClosedV2(value,['schemaVersion','context','field','knownCompleteCandidates','measuredNeed','specialistEnabled','maxAdapterCalls','maxEffortUnits','usedEffortUnits'],'ROUTER_ARGUMENT_PREVIEW_DENIED');
   if(c.schemaVersion!=='pansphaira.workspace-invocation/router-argument-preview/v1'||typeof c.specialistEnabled!=='boolean'||!Number.isSafeInteger(c.maxAdapterCalls)||!Number.isSafeInteger(c.maxEffortUnits)||!Number.isSafeInteger(c.usedEffortUnits))throw Error('ROUTER_ARGUMENT_PREVIEW_DENIED');
   leading(headers);
   const verified=contextSelection.verify(headers,c.context);
   const sourceRevision=Number.isSafeInteger(verified.primaryObject?.revision)?verified.primaryObject.revision:Number.isSafeInteger(verified.revisions?.domainRevision)?verified.revisions.domainRevision:verified.revisions?.hostRevision;
   if(!Number.isSafeInteger(sourceRevision)||sourceRevision<1||!Number.isSafeInteger(verified.revisions?.hostRevision)||!Number.isSafeInteger(verified.lease?.expiresAtMs))throw Error('ROUTER_ARGUMENT_PREVIEW_DENIED');
   return routerArgsSpecialistV1.resolve({schemaVersion:'pansphaira.router-args/request/v1',requestId:'router-args:'+randomBytes(16).toString('hex'),context:{leaseId:verified.binding.sessionId,expiresAtMs:verified.lease.expiresAtMs,contextRevision:verified.revisions.hostRevision,sourceRevision,maxAdapterCalls:c.maxAdapterCalls,maxEffortUnits:c.maxEffortUnits,usedEffortUnits:c.usedEffortUnits},field:c.field,knownCompleteCandidates:c.knownCompleteCandidates,measuredNeed:c.measuredNeed,specialistEnabled:false,adapter:null,resolver:()=>null,nowMs:Date.now()});
  },
  admit(headers,value){
   const c=uiTaskClosedV2(value,selectKeys,'INVOCATION_ADMISSION_INPUT_DENIED');if(c.schemaVersion!=='pansphaira.workspace-invocation/admit/v1')throw Error('INVOCATION_ADMISSION_INPUT_DENIED');
   const s=issuedSet(headers,c.setId),member=validateSelection(s,c);revalidate(headers,s,member);
   if(admissions.has(s.core.invocationId)||t.readRow(s.core.invocationId))throw Error('INVOCATION_ALREADY_ADMITTED_OR_ATTEMPTED');
   const admissionToken=token();admissions.set(s.core.invocationId,{s,member,tokenDigest:uiTaskDigestV2(admissionToken)});
   return freeze({schemaVersion:'pansphaira.workspace-invocation/admission/v1',invocationId:s.core.invocationId,admissionToken,requestDigest:c.requestDigest,setDigest:c.setDigest,candidateId:c.candidateId,argumentDigest:c.argumentDigest,policyRef:c.policyRef,capability:member.capability,expiresAtMs:member.expiresAtMs,constraints,...noEffects});
  },
  execute(headers,value){return executeNativeWorkspaceInvocationV1(owner,headers,value);},
  // ACT-03 #698 owner-bound cooperative pause/resume/control. Versioned, narrowly
  // authorized request objects on the existing authenticated owner surface; the
  // state machine and dispatch fence live in the owner's own SQLite/transaction
  // domain. Denials never depend on pointer position, response timing or history.
  pause(headers,value){return controlRequest('pause',headers,value);},
  resume(headers,value){return controlRequest('resume',headers,value);},
  control(headers,value){const c=uiTaskClosedV2(value,['schemaVersion'],'INVOCATION_CONTROL_INPUT_DENIED');if(c.schemaVersion!=='pansphaira.workspace-invocation/control-read/v1')throw Error('INVOCATION_CONTROL_INPUT_DENIED');leading(headers);return t.contextJournal.controlRead(headers);},
  observe(headers,value){const c=uiTaskClosedV2(value,observeKeys,'INVOCATION_OBSERVATION_INPUT_DENIED');if(c.schemaVersion!=='pansphaira.workspace-action-observation/observe/v1'||typeof c.invocationId!=='string'||!/^invocation:[a-f0-9]{32}$/.test(c.invocationId))throw Error('INVOCATION_OBSERVATION_INPUT_DENIED');leading(headers);return observationFor(headers,c.invocationId);},
  read(headers,value){const c=uiTaskClosedV2(value,['schemaVersion','invocationId'],'INVOCATION_READ_INPUT_DENIED');if(c.schemaVersion==='pansphaira.workspace-action-observation/observe/v1'){if(typeof c.invocationId!=='string'||!/^invocation:[a-f0-9]{32}$/.test(c.invocationId))throw Error('INVOCATION_READ_INPUT_DENIED');leading(headers);return observationFor(headers,c.invocationId);}if(c.schemaVersion!=='pansphaira.workspace-invocation/read/v1')throw Error('INVOCATION_READ_INPUT_DENIED');leading(headers);const custody=independentReader.read(headers,{schemaVersion:'pansphaira.workspace-ui-task/observe/v1',commandId:c.invocationId,expectedWriterEpoch:t.bootEpoch});return freeze({schemaVersion:'pansphaira.workspace-invocation/readback/v1',invocationId:c.invocationId,task:custody.task,custody,independentRead:true,...noEffects});},
  close(){closed=true;independentReader.close();sets.clear();admissions.clear();owned.delete(owner);},
 });
 const connection=Object.freeze({sessions,contextSelection,viewOwner,surfaces,tasks,
  // Snapshot-relative proof verification, not a live view or execution grant.
  readDocumentProofBindingV1(headers,value){
   const code='INVOCATION_DOCUMENT_PROOF_BINDING_INPUT_DENIED',c=uiTaskClosedV2(value,['schemaVersion','invocationId','proofRef'],code);
   if(c.schemaVersion!=='pansphaira.workspace-invocation/native-document-proof-binding/v1'||typeof c.invocationId!=='string'||!/^invocation:[a-f0-9]{32}$/.test(c.invocationId)||
      typeof c.proofRef!=='string'||!/^context-proof:[a-f0-9]{64}$/.test(c.proofRef))throw Error(code);
   if(t.db.isTransaction)throw Error('INVOCATION_DOCUMENT_PROOF_BINDING_SNAPSHOT_DENIED');
   t.db.exec('BEGIN DEFERRED');
   try{
    const a=leading(headers),row=t.readRow(c.invocationId);
    if(!row||row.principal_digest!==a.digest)throw Error('INVOCATION_CHILD_BINDING_SCOPE_DENIED');
    const core=nativeUiContextTaskCoreV1(row),original=JSON.parse(row.original_command);
    if(core.capability!==capabilities[1]||row.state!=='COMPLETED')throw Error('INVOCATION_CHILD_BINDING_UNAVAILABLE');
    const {candidate:member,set}=original;
    if(canonicalJson(original)!==row.original_command||!set||!Array.isArray(set.candidates))throw Error('INVOCATION_CHILD_BINDING_MEMBER_DENIED');
    const {setDigest,...unsigned}=set,selected=set.candidates.filter(x=>x?.candidateId===set.selectedCandidateId);
    if(set.invocationId!==c.invocationId||set.outcome!=='RESOLVED'||setDigest!==uiTaskDigestV2(unsigned)||
       member?.invocationId!==c.invocationId||selected.length!==1||canonicalJson(selected[0])!==canonicalJson(member))throw Error('INVOCATION_CHILD_BINDING_MEMBER_DENIED');
    const child={schemaVersion:'pansphaira.workspace-invocation/native-child-binding-readback/v1',invocationId:c.invocationId,invocationRequestDigest:row.request_digest,
     ...surface.readInvocationDisplayChild(headers,tasks,core.argumentBytes,core.argumentDigest)};
    const proof=t.contextJournal.resolveProofInCurrentPrivacySnapshot(headers,c.invocationId,c.proofRef);
    const {sourceSurfaceId,targetSurfaceId,sourceConnectionEpoch,targetConnectionEpoch,targetLocalGeneration,routeId,objectId,expectedRevision}=child.command;
    const scope={sourceSurfaceId,targetSurfaceId,sourceConnectionEpoch,targetConnectionEpoch,targetLocalGeneration};
    const resourceRefs={objectRef:{objectId},documentRef:{routeId,objectId,dataRevision:expectedRevision},target:{kind:'REGISTERED_BROWSER_SURFACE',surfaceId:targetSurfaceId}};
    const rendered=child.deliveryStatus==='RENDERED',kind=rendered?'PAN597_DOCUMENT_RENDERED':'PAN597_DOCUMENT_ACCEPTED';
    const evidence={issuer:'PAN597_NATIVE_SURFACE_OWNER',...(rendered?child.renderReceipt:{surfaceId:targetSurfaceId,connectionEpoch:targetConnectionEpoch,
     localGeneration:targetLocalGeneration,objectId,dataRevision:expectedRevision,resultRevision:null,deliveryAccepted:true,clientReportedDomCommit:false,physicalPixelSightCertified:false})};
    if(proof.taskId!==child.childCommandId||proof.argumentDigest!==child.childRequestDigest||proof.originalRequestDigest!==child.childRequestDigest||proof.kind!==kind||
       canonicalJson(proof.scope)!==canonicalJson(scope)||canonicalJson(proof.resourceRefs)!==canonicalJson(resourceRefs)||canonicalJson(proof.evidence)!==canonicalJson(evidence))
     throw Error('INVOCATION_DOCUMENT_PROOF_BINDING_MISMATCH');
    return freeze({schemaVersion:'pansphaira.workspace-invocation/native-document-proof-binding-readback/v1',invocationId:c.invocationId,invocationRevision:row.revision,child,proof,
     executionAuthorityGranted:false,physicalPixelSightCertified:false});
   }finally{t.db.exec('ROLLBACK');}
  },
  begin(headers,value){
   const c=uiTaskClosedV2(value,executeKeys,'INVOCATION_EXECUTOR_INPUT_DENIED');if(c.schemaVersion!=='pansphaira.workspace-invocation/execute/v1')throw Error('INVOCATION_EXECUTOR_INPUT_DENIED');
   const a=leading(headers);if(typeof c.invocationId!=='string'||!/^invocation:[a-f0-9]{32}$/.test(c.invocationId)||typeof c.admissionToken!=='string'||!/^[a-f0-9]{64}$/.test(c.admissionToken))throw Error('INVOCATION_ADMISSION_REQUIRED');const admission=admissions.get(c.invocationId);if(!admission||!same(uiTaskDigestV2(c.admissionToken),admission.tokenDigest))throw Error('INVOCATION_ADMISSION_REQUIRED');
   const {s,member}=admission;validateSelection(s,c);revalidate(headers,s,member);
   if(t.readRow(c.invocationId))throw Error('INVOCATION_ATTEMPT_ALREADY_REQUIRES_READBACK');
   const original={schemaVersion:'pansphaira.workspace-invocation/effect-command/v2',invocationId:c.invocationId,request:s.request,set:{...s.core,setDigest:s.setDigest},candidate:member,budgetBinding:modelFreeUiBudgetBindingV1(c.invocationId,t.bootEpoch)};
   t.transaction(()=>{revalidate(headers,s,member);t.contextJournal.guardDispatch(headers);if(t.readRow(c.invocationId))throw Error('INVOCATION_ATTEMPT_ALREADY_REQUIRES_READBACK');if(t.db.prepare('SELECT count(*) n FROM workspace_ui_tasks_v2').get().n>=128)throw Error('INVOCATION_TASK_CAPACITY_DENIED');const requestDigest=uiTaskDigestV2(original),binding=modelFreeUiTaskReservationV1({command_id:c.invocationId,original_command:canonicalJson(original),request_digest:requestDigest,principal_digest:a.digest}),{writerEpoch,...reservation}=binding;const reserved=t.budgetConnection.reserveInsideOwnerTransactionV2(reservation);if(reserved.replayed||!t.budgetConnection.markUnknownInsideOwnerTransactionV2(binding.operationId).dispatchGranted)throw Error('INVOCATION_BUDGET_ALREADY_REQUIRES_READBACK');t.db.prepare("INSERT INTO workspace_ui_tasks_v2 VALUES(?,?,?,?,'ACCEPTED',1,NULL)").run(c.invocationId,requestDigest,canonicalJson(original),a.digest);t.contextJournal.accepted(headers,c.invocationId);});
   // The owner-issued handle identity is bound privately AFTER commit: a copied or
   // caller-forged object never carries begin/dispatch/UNKNOWN authority, and an
   // aborted begin transaction leaves no handle behind.
   const effect={s,member,invocationId:c.invocationId};begun.set(effect,Object.freeze({invocationId:c.invocationId,principalDigest:a.digest}));return effect;
  },
  revalidate(headers,effect){return revalidate(headers,effect.s,effect.member);},
  // Owner-side record of the REAL dispatcher boundary: called by the executor after
  // begin/revalidate and immediately before the allowed target call, never by an
  // untrusted caller and never inferred later during projection or replay.
  dispatch(headers,effect){
   const a=leading(headers);
   const handle=begun.get(effect);
   // Private minted identity governs: a mutable public field may never retarget
   // the append onto another genuinely minted ACCEPTED task of this actor.
   if(!handle||handle.invocationId!==effect.invocationId)throw Error('INVOCATION_HANDLE_UNBOUND');
   t.transaction(()=>{
    revalidate(headers,effect.s,effect.member);
    t.contextJournal.guardDispatch(headers);
    const row=t.readRow(handle.invocationId);
    if(!row||row.state!=='ACCEPTED'||row.principal_digest!==a.digest)throw Error('INVOCATION_DISPATCH_CUSTODY_DENIED');
    t.contextJournal.dispatchAttempted(headers,handle.invocationId);
   });
   // The dispatch receipt exists only after the append committed: an aborted journalling
   // transaction leaves zero durable TARGET_ATTEMPTED, zero receipt and zero target call.
   dispatched.set(effect,Object.freeze({principalDigest:handle.principalDigest,privacyEpoch:t.contextJournal.originPrivacyEpoch(headers,handle.invocationId),taskRevision:t.readRow(handle.invocationId).revision}));
   return effect;
  },
  finish(headers,effect,result){
   leading(headers);const handle=begun.get(effect);if(!handle||handle.invocationId!==effect.invocationId)throw Error('INVOCATION_HANDLE_UNBOUND');
   const row=t.readRow(handle.invocationId),binding=modelFreeUiTaskReservationV1(row);
   const commit=()=>{leading(headers);const fresh=t.readRow(handle.invocationId);if(fresh.state!=='ACCEPTED'||fresh.principal_digest!==t.principal(headers).digest)throw Error('INVOCATION_FINISH_CUSTODY_DENIED');let proof=null;
    if(effect.member.capability===capabilities[0]){const evidence=nativeWorkspaceViewContextProofConnectionV1(viewOwner,sessions.binding,contextSelection).verifyPreview(headers,effect.member.argumentBytes,result.preview);proof=t.contextJournal.issueTargetProof(headers,handle.invocationId,'PAN546_PREVIEW_VALIDATED',evidence);t.contextJournal.record(headers,handle.invocationId,'PROPOSAL_VALIDATED',proof.proofId);}
    else proof=t.contextJournal.bestProof(headers,JSON.parse(effect.member.argumentBytes).commandId);
    if(!proof)throw Error('INVOCATION_CONTEXT_NATIVE_TARGET_PROOF_REQUIRED');
    t.db.prepare("UPDATE workspace_ui_tasks_v2 SET state='COMPLETED',revision=revision+1,result_json=? WHERE command_id=? AND state='ACCEPTED'").run(canonicalJson(result),handle.invocationId);t.contextJournal.record(headers,handle.invocationId,'INTENT_COMPLETED',proof.proofId);return true;
   };
   if(binding){const receipt=t.ledger.ownerCompletionEvidence({operationId:binding.operationId,requestDigest:binding.requestDigest,modelUnits:0,runtimeUnits:1,evidenceDigest:uiTaskDigestV2(result)});t.ledger.settle(receipt,result,commit);}else t.transaction(commit);
   return freeze({schemaVersion:'pansphaira.workspace-invocation/effect-readback/v1',invocationId:handle.invocationId,capability:effect.member.capability,expiresAtMs:effect.member.expiresAtMs,result,task:tasks.read(headers,handle.invocationId),observation:finishObservation(headers,handle.invocationId),...noEffects});
  },
  failed(effect){
   // A begun attempt always transitions to outcome-unconfirmed (existing CAS), but
   // the factual UNKNOWN event is journalled only for an actually dispatched owner
   // attempt, atomically with that transition and under the intent's origin epoch —
   // so a later privacy revocation or session retirement cannot erase it, while a
   // durable completion is never overwritten and a duplicate call cannot duplicate.
   const handle=begun.get(effect),dispatch=dispatched.get(effect);
   if(!handle)throw Error('INVOCATION_HANDLE_UNBOUND');
   // A legitimately minted handle whose mutable public id was reassigned keeps
   // its ORIGINAL identity: a dispatched attempt must still persist its factual
   // UNKNOWN on the original task before the retarget itself is rejected.
   const retargeted=handle.invocationId!==effect.invocationId;
   if(retargeted&&!dispatch)throw Error('INVOCATION_HANDLE_UNBOUND');
   t.transaction(()=>{
    if(t.db.prepare('SELECT boot_epoch FROM workspace_ui_task_settings_v2 WHERE id=1').get()?.boot_epoch!==t.bootEpoch)throw Error('UI_TASK_OWNER_REPLACED');
    const prior=t.readRow(handle.invocationId);if(!prior||prior.principal_digest!==handle.principalDigest)throw Error('INVOCATION_FINISH_CUSTODY_DENIED');
    t.db.prepare("UPDATE workspace_ui_tasks_v2 SET state='OUTCOME_UNCONFIRMED',revision=revision+1 WHERE command_id=? AND state='ACCEPTED'").run(handle.invocationId);
    const row=t.readRow(handle.invocationId);
    if(dispatch&&row.state==='OUTCOME_UNCONFIRMED'&&row.principal_digest===dispatch.principalDigest)t.contextJournal.ownerOutcomeUnknown({principalDigest:dispatch.principalDigest,privacyEpoch:dispatch.privacyEpoch,row});
   });
   if(retargeted)throw Error('INVOCATION_HANDLE_UNBOUND');
  },
  // Native owner-only recovery; not an HTTP operation, retry, cancel or resume.
  // A persisted, same-principal PAN597 target proof is mandatory; preview-only
  // in-memory outcomes without such a proof remain UNKNOWN with their hold.
  reconcileUnknown(headers,value){
   const c=uiTaskClosedV2(value,['schemaVersion','invocationId','expectedRevision','expectedWriterEpoch'],'INVOCATION_RECONCILE_INPUT_DENIED');
   if(c.schemaVersion!=='pansphaira.workspace-invocation/reconcile-native/v1'||c.expectedWriterEpoch!==t.bootEpoch||!Number.isSafeInteger(c.expectedRevision)||c.expectedRevision<1)throw Error('INVOCATION_RECONCILE_SCOPE_DENIED');
   const a=leading(headers),row=t.readRow(c.invocationId);if(!row||row.principal_digest!==a.digest||row.state!=='OUTCOME_UNCONFIRMED'||row.revision!==c.expectedRevision)throw Error('INVOCATION_RECONCILE_SCOPE_DENIED');
   const original=JSON.parse(row.original_command),binding=modelFreeUiTaskReservationV1(row);readModelFreeUiTaskBudgetV1(t.db,row,t.bootEpoch);
   if(!binding||original.candidate.capability!=='pan.workspace.document.display/v2')throw Error('INVOCATION_NATIVE_RECONCILIATION_UNAVAILABLE');
   const proof=t.contextJournal.bestProof(headers,c.invocationId);if(!proof||!['PAN597_DOCUMENT_ACCEPTED','PAN597_DOCUMENT_RENDERED'].includes(proof.kind))throw Error('INVOCATION_NATIVE_RECONCILIATION_UNAVAILABLE');
   const command=JSON.parse(original.candidate.argumentBytes),result={phase:'DOCUMENT_ACCEPTED',clientRendered:false,personalProfileSaved:false,restored:false,reconciliation:{historicalNativeTargetAccepted:true,proofRef:proof.proofId,commandId:command.commandId,targetRedispatched:false,currentTargetRenderedClaim:false}};
   const receipt=t.ledger.ownerCompletionEvidence({operationId:binding.operationId,requestDigest:binding.requestDigest,modelUnits:0,runtimeUnits:1,evidenceDigest:uiTaskDigestV2(result)});
   t.ledger.settle(receipt,result,()=>{const actor=leading(headers),fresh=t.readRow(c.invocationId);if(actor.digest!==a.digest||fresh.principal_digest!==a.digest||fresh.state!=='OUTCOME_UNCONFIRMED'||fresh.revision!==c.expectedRevision||t.contextJournal.bestProof(headers,c.invocationId)?.proofId!==proof.proofId)throw Error('INVOCATION_RECONCILE_SCOPE_DENIED');t.db.prepare("UPDATE workspace_ui_tasks_v2 SET state='COMPLETED',revision=revision+1,result_json=? WHERE command_id=? AND state='OUTCOME_UNCONFIRMED' AND revision=?").run(canonicalJson(result),c.invocationId,c.expectedRevision);t.contextJournal.record(headers,c.invocationId,'INTENT_COMPLETED',proof.proofId);return true;});
   return owner.read(headers,{schemaVersion:'pansphaira.workspace-invocation/read/v1',invocationId:c.invocationId});
  },
 });
 owned.set(owner,{binding:sessions.binding,contextSelection,connection});return owner;
}
export const isNativeWorkspaceInvocationsV1=(owner,binding,contextSelection)=>owned.has(owner)&&canonicalJson(owned.get(owner).binding)===canonicalJson(binding)&&owned.get(owner).contextSelection===contextSelection;
export function nativeWorkspaceInvocationExecutorConnectionV1(owner){const entry=owned.get(owner);if(!entry)throw Error('INVOCATION_EXECUTOR_OWNER_DENIED');return entry.connection;}
