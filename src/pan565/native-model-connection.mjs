// Original #565 minimal owner: existing session authority, personal-profile
// metadata attachment, ModelAccessBroker and native resource-budget ledger.
// No credential store, general controller, worker/provider config or fallback.
import {createHash,randomBytes} from 'node:crypto';
import {join} from 'node:path';
import {canonicalJson} from '../../dist/packages/contracts/src/canonical-json.js';
import {ModelAccessBrokerV1} from '../../dist/packages/contracts/src/model-access-broker.js';
import {modelConnectionClosedV1 as exact,modelConnectionArrayV1,validateModelConnectionSummaryV1,validateModelConnectionReadbackV1,validateModelConnectionLimitsV1,MODEL_CONNECTION_PHASES_V1} from '../../dist/packages/contracts/src/workspace-model-connection-v1.js';
import {isProtectedSessionAdapterV1,readProtectedOwnerSecretFileV1} from '../pan527/origin-session-adapter.mjs';
import {isBrowserProfileStoreV1} from '../pan543/profile-store.mjs';
import {createResourceBudgetStoreV1} from '../../demo/runtime/atomic-resource-budget.mjs';
import {bindModelConnectionTransportV1,MODEL_CONNECTION_COMPOSITION_PURPOSE_V1,MODEL_CONNECTION_PROPOSAL_PURPOSE_V1} from './connection-transport.mjs';
import {isCompletedBrokerToolFeedbackV1,runExistingBrokerToolFeedbackV1} from '../pan575/broker-tool-feedback.mjs';
import {createNativeCompositionFeedbackToolsV1} from '../pan575/native-composition-tools.mjs';
const feedbackModels=new WeakMap(),compositionModels=new WeakMap();
const owned=new WeakMap(),hash=v=>createHash('sha256').update(canonicalJson(v)).digest('hex'),fail=(c='MODEL_CONNECTION_INPUT_DENIED')=>{throw Error(c);};
export const MODEL_CONNECTION_TEST_TEXT_V1='Public synthetic connection qualification only; return a short text. No customer data, no tool execution and no authority.';
export const MODEL_CONNECTION_TEST_DATA_DIGEST_V1=hash(MODEL_CONNECTION_TEST_TEXT_V1);
// Original574 composition admission rides this SAME owner/consent/transport/
// ledger with its OWN purpose (connection-transport.mjs), operation namespace
// and exact code-owned original capability pair. The pair is closed: no
// client/model-selectable catalog, no copied brands, no UI/probe consent
// inheritance and no caller-generated completion or usage.
export {MODEL_CONNECTION_COMPOSITION_PURPOSE_V1};
// Original #567 B1: closed fourth purpose for tool-less proposal-only
// onboarding inference on this SAME owner/consent/transport/ledger.
export {MODEL_CONNECTION_PROPOSAL_PURPOSE_V1};
export const MODEL_CONNECTION_COMPOSITION_CAPABILITIES_V1=Object.freeze(['pan522.material.plan','erp.order.create']);
export const MODEL_CONNECTION_COMPOSITION_TEST_TEXT_V1='Public synthetic original574 composition admission only; use exactly the two declared native tools once each. No customer data, no ERP authority, no extra capability and no authority.';
export const MODEL_CONNECTION_COMPOSITION_TEST_DATA_DIGEST_V1=hash(MODEL_CONNECTION_COMPOSITION_TEST_TEXT_V1);
const emptyChecks=()=>Object.fromEntries(MODEL_CONNECTION_PHASES_V1.map(p=>[p,{state:'NOT_RUN',checkedAtMs:null,identityDigest:null,reason:'NOT_EXECUTED'}]));
const freeze=v=>{if(v&&typeof v==='object'){for(const c of Object.values(v))freeze(c);Object.freeze(v);}return v;};
export function createNativeModelConnectionV1(value){
 const scoped=Object.hasOwn(value??{},'invoiceTask');
 const o=exact(value,['sessions','profiles','root','connections',...(scoped?['invoiceTask']:[])]);
 if(!isProtectedSessionAdapterV1(o.sessions,o.sessions?.binding?.tenantId)||!isBrowserProfileStoreV1(o.profiles,o.root)||!Array.isArray(o.connections)||o.connections.length>8)fail('MODEL_CONNECTION_OWNER_DENIED');
 const {sessions,profiles,root}=o;
 const connections=modelConnectionArrayV1(o.connections,8);
 if(scoped&&connections.length)fail('MODEL_CONNECTION_OWNER_DENIED');
 const task=scoped?invoiceTaskRoute(sessions.binding,o.invoiceTask):null;
 const transports=(task?[task.connection]:connections).map(bindModelConnectionTransportV1),map=new Map(transports.map(t=>[t.summary.connectionId,t]));
 if(map.size!==transports.length)fail('MODEL_CONNECTION_OWNER_DENIED');
 const ledgers=new Map(),busy=new Set(),controllers=new Set();let closed=false;
 for(const t of transports)if(t.productGrant!==null){validateModelConnectionLimitsV1(t.productGrant.limits);if(t.productGrant.testDataDigest!==MODEL_CONNECTION_TEST_DATA_DIGEST_V1||!Number.isSafeInteger(t.productGrant.expiresAtMs)||t.productGrant.expiresAtMs<=Date.now())fail('MODEL_CONNECTION_PRODUCT_CONSENT_DENIED');}
 function attachScopedRoute(summary,subjectId,manifestDigest,stillAssigned){
  if(closed||reference||map.size||!summary.selectable)fail('MODEL_CONNECTION_OWNER_DENIED');
  // Selection metadata only: no target, transport, pricing, grant or dispatch methods.
  reference=Object.freeze({tenantId:sessions.binding.tenantId,subjectId,stillAssigned,summary,digest:hash({purpose:'local-route-selection',binding:sessions.binding,subjectId,manifestDigest})});
 }
 function principal(headers,mutation=false){
  if(closed)fail('MODEL_CONNECTION_OWNER_CLOSED');const p=sessions.authenticate(headers);
  if(task&&p.subjectId!==task.subjectId)fail('MODEL_CONNECTION_SCOPE_DENIED');
  if(task&&!task.stillAssigned()){
   // This owner has one invoice route and no other transports. Observed
   // withdrawal retires its outstanding offers and in-flight admissions,
   // even if the same assignment bytes reappear before a response arrives.
   feedbackTickets.clear();
   for(const controller of controllers)controller.abort();
   fail('MODEL_CONNECTION_SCOPE_DENIED');
  }
  if(reference?.stillAssigned&&(p.subjectId!==reference.subjectId||!reference.stillAssigned()))fail('MODEL_CONNECTION_SCOPE_DENIED');
  const pair=headers.cookie.split(';').map(v=>v.trim()).find(v=>v.startsWith('__Host-pan527-session='));
  const sessionId='session:'+createHash('sha256').update(pair).digest('hex');
  if(headers['x-pan565-session']!==sessionId||mutation&&headers.origin!==sessions.origin||headers.origin!==undefined&&headers.origin!==sessions.origin)fail('MODEL_CONNECTION_SCOPE_DENIED');
  return {p,sessionId,key:hash({tenantId:p.tenantId,subjectId:p.subjectId,instanceId:p.instanceId,generation:p.generation})};
 }
 const identity=t=>hash({summary:t.snapshot().summary,targetDigest:t.targetDigest,pricing:t.pricing});
 function current(a,t,row,headers,mutation=true){
  const b=principal(headers,mutation),latest=profiles.readModelConnection(b.p),snap=t.snapshot();
  if(b.sessionId!==a.sessionId||b.key!==a.key||latest.revision!==row.revision||latest.state?.connectionId!==t.summary.connectionId||latest.state.identityDigest!==identity(t)||latest.state.secretFingerprint!==snap.secretFingerprint||!snap.summary.selectable)fail('MODEL_CONNECTION_STALE_DENIED');return latest;
 }
 function checkFresh(c,d){return c.state==='PASS'&&c.identityDigest===d&&c.checkedAtMs!==null&&Date.now()-c.checkedAtMs<60000;}
 function ledger(a,t,d){const key=a.key+':'+d;if(!ledgers.has(key)){if(ledgers.size>=128)fail('MODEL_CONNECTION_CAPACITY_DENIED');ledgers.set(key,createResourceBudgetStoreV1({optIn:true,stateRoot:join(root,'native-model-budget-'+hash(key)),tenantId:'tenant:'+a.p.tenantId,bindingDigest:hash({schemaVersion:'pansphaira.model-connection-budget/v1',principalKey:a.key,identityDigest:d}),limits:{modelUnits:100000,runtimeUnits:3}}));}return ledgers.get(key);}
 // Consent is session-bound and tied to the exact current owner grant. Grant
 // changes do not change route/ledger identity and cannot reset prior usage.
 function grantFresh(a,t,g,d,purpose='purpose:ui-connection-probe'){const owner=t.productGrant;return !!g&&!!owner&&(owner.allowedPurposes??['purpose:ui-connection-probe']).includes(purpose)&&(g.purpose??'purpose:ui-connection-probe')===purpose&&g.identityDigest===d&&g.sessionId===a.sessionId&&g.ownerGrantDigest===hash(owner)&&g.expiresAtMs>Date.now()&&owner.expiresAtMs>Date.now()&&g.testDataDigest===owner.testDataDigest&&Object.keys(owner.limits).every(k=>Number.isSafeInteger(g.limits[k])&&g.limits[k]<=owner.limits[k]);}
 function capacity(a,t,d,limits){const owner=t.productGrant;if(!owner)return false;const snapshot=ledger(a,t,d).snapshot();return snapshot.model.committedUnits+limits.maxCostMicros<=owner.limits.maxCostMicros&&snapshot.runtime.committedUnits<owner.limits.maxRequests;}
 function authorizeInference(a,t,row,headers){current(a,t,row,headers);if(!grantFresh(a,t,row.state.grant,row.state.identityDigest)||!MODEL_CONNECTION_PHASES_V1.slice(0,3).every(p=>checkFresh(row.state.checks[p],row.state.identityDigest)))fail('MODEL_CONNECTION_CONSENT_EXPIRED');}
 // Reference-only metadata is never inserted into the transport map. Thus the
 // probe, consent, reconciliation and task paths cannot resolve it to an executor.
 let reference=null;
 function attachReference(value){
  const backed=Object.hasOwn(value??{},'connection'),r=exact(value,['tenantId','subjectId',backed?'connection':'summary']);
  if(closed||reference||map.size||r.tenantId!==sessions.binding.tenantId||typeof r.subjectId!=='string'||!r.subjectId)fail('MODEL_CONNECTION_OWNER_DENIED');
  // Keep only the existing file-backed snapshot capability, never its dispatch methods.
  const bound=backed?bindModelConnectionTransportV1(r.connection):null;
  const summary=bound?validateModelConnectionSummaryV1({...bound.summary,availability:{runtime:false,provider:false,auth:false,model:false,functions:false}}):validateModelConnectionSummaryV1(r.summary);
  if(summary.evidenceClass!=='SYNTHETIC_ONLY'||summary.provider!=='provider:synthetic-model'||summary.model!=='model:synthetic-v1'||!summary.selectable||Object.values(summary.availability).some(Boolean)||(bound?bound.productGrant!==null||summary.authMethod!=='EXISTING_SECRET_REFERENCE':summary.authMethod!=='NONE_LOCAL'))fail('MODEL_CONNECTION_OWNER_DENIED');
  reference=Object.freeze({tenantId:r.tenantId,subjectId:r.subjectId,summary,snapshot:bound?.snapshot,digest:hash({purpose:'reference-only',binding:sessions.binding,subjectId:r.subjectId,summary})});
 }
 function referenceFor(a){return reference&&reference.tenantId===a.p.tenantId&&reference.subjectId===a.p.subjectId?reference:null;}
 // A configuration revision can advance without changing the assigned reference.
 // Prove the immediately preceding reference-only identity from the same owner
 // binding and summary. A similar transport ID or an unrelated stored row is
 // not evidence of this transition. Never discard a grant or usage record.
 function previousReferenceRevision(ref,state){
  const {summary}=ref,revision=summary.identity.configurationRevision;
  if(ref.stillAssigned||!state||revision<2||state.connectionId!==summary.connectionId||state.grant!==null||state.lastOperation!==null||MODEL_CONNECTION_PHASES_V1.some(p=>state.checks[p].state!=='NOT_RUN'))return false;
  const prior={...summary,identity:{...summary.identity,configurationRevision:revision-1}};
  return state.identityDigest===hash({purpose:'reference-only',binding:sessions.binding,subjectId:ref.subjectId,summary:prior});
 }
 function projection(headers){
  const a=principal(headers),row=profiles.readModelConnection(a.p),t=map.get(row.state?.connectionId),d=t?identity(t):null,snap=t?.snapshot(),valid=!!t&&snap.summary.selectable&&row.state.identityDigest===d&&row.state.secretFingerprint===snap.secretFingerprint;
  const ref=referenceFor(a);
  if(ref){
   const snapshot=ref.snapshot?.(),selectable=snapshot?.summary.selectable??true,matches=row.state?.connectionId===ref.summary.connectionId&&row.state.identityDigest===ref.digest;
   const selected=matches&&selectable&&row.state.secretFingerprint===(snapshot?.secretFingerprint??null);
   if(matches||!row.state||previousReferenceRevision(ref,row.state))return freeze(validateModelConnectionReadbackV1({schemaVersion:'pansphaira.workspace-model-connection/readback/v1',binding:{tenantId:a.p.tenantId,subjectId:a.p.subjectId,instanceId:a.p.instanceId,generation:a.p.generation,sessionId:a.sessionId},revision:row.revision,persisted:row.persisted,connections:[{...ref.summary,selectable}],selectedConnectionId:selected?ref.summary.connectionId:null,identityDigest:selected?ref.digest:null,checks:emptyChecks(),reason:'REFERENCE_ONLY',consent:'NOT_GRANTED',consentExpiresAtMs:null,readyForInference:false,realModelAcceptance:false,inferenceOffer:null,unknownUsage:null}));
  }
  let checks=row.state?.checks??emptyChecks(),reason=row.state?'REFERENCE_SELECTED_NOT_INFERENCE':'NO_CONNECTION_SELECTED';
  if(!valid&&row.state){checks=Object.fromEntries(MODEL_CONNECTION_PHASES_V1.map(p=>[p,{...checks[p],state:checks[p].state==='UNKNOWN_USAGE'?'UNKNOWN_USAGE':checks[p].state==='NOT_RUN'?'NOT_RUN':'STALE',reason:checks[p].state==='UNKNOWN_USAGE'?'UNKNOWN_USAGE_RETAINED':'IDENTITY_OR_SECRET_CHANGED'}]));reason='IDENTITY_OR_SECRET_CHANGED';}
  else if(valid){checks=Object.fromEntries(MODEL_CONNECTION_PHASES_V1.map(p=>[p,{...checks[p],...(checks[p].state==='PASS'&&!checkFresh(checks[p],d)?{state:'STALE',reason:'CHECK_EXPIRED'}:{})}]));}
  const grant=row.state?.grant,fresh=valid&&grantFresh(a,t,grant,d),eligible=!task&&valid&&t.productGrant&&t.productGrant.expiresAtMs>Date.now()&&(t.pricing||t.summary.evidenceClass==='SYNTHETIC_ONLY'),offeredLimits=fresh?grant.limits:t?.productGrant?.limits,available=!!eligible&&capacity(a,t,d,offeredLimits);
  const held=row.state?.lastOperation?ledger(a,null,row.state.identityDigest).read(row.state.lastOperation):null;
  if(held&&held.state==='UNKNOWN_USAGE'){checks={...checks,INFERENCE:{state:'UNKNOWN_USAGE',checkedAtMs:checks.INFERENCE.checkedAtMs,identityDigest:row.state.identityDigest,reason:'UNKNOWN_USAGE_RETAINED'}};reason='UNKNOWN_USAGE_RETAINED';}
  // RUN103 additive closed disclosure: a retained full hold names its exact persisted
  // operation and whether the EXISTING owner reconciliation may settle it. reconcilable is
  // derived here, never trusted from a caller: it is true only for a currently identity- and
  // secret-valid SYNTHETIC_ONLY route — exactly reconcile()'s own precondition. The hold
  // itself stays authoritative and unchanged; this discloses, grants, settles and retries
  // nothing, and an unbound route (missing transport) minimizes to null instead of guessing.
  const unknownUsage=held?.state==='UNKNOWN_USAGE'&&t?{operationId:row.state.lastOperation,reconcilable:valid&&t.summary.evidenceClass==='SYNTHETIC_ONLY'}:null;
  if(eligible&&!available&&reason!=='UNKNOWN_USAGE_RETAINED')reason='BUDGET_EXHAUSTED';
  const ready=!!fresh&&available&&MODEL_CONNECTION_PHASES_V1.slice(0,3).every(p=>checkFresh(checks[p],d))&&checks.INFERENCE.state!=='UNKNOWN_USAGE'&&!row.state.lastOperation;
  const synthetic=t?.summary.evidenceClass==='SYNTHETIC_ONLY',inferenceOffer=available?{limits:offeredLimits,testDataDigest:t.productGrant.testDataDigest,expiresAtMs:t.productGrant.expiresAtMs,currency:synthetic?'NONE':t.pricing.currency,pricingClass:synthetic?'CODE_OWNED_SYNTHETIC_ZERO_PRICE':'OWNER_BOUND_FIXED_PRICE',priceRevision:synthetic?null:t.pricing.revision}:null;
  return freeze(validateModelConnectionReadbackV1({inferenceOffer,unknownUsage,schemaVersion:'pansphaira.workspace-model-connection/readback/v1',binding:{tenantId:a.p.tenantId,subjectId:a.p.subjectId,instanceId:a.p.instanceId,generation:a.p.generation,sessionId:a.sessionId},revision:row.revision,persisted:row.persisted,connections:transports.map(t=>t.snapshot().summary),selectedConnectionId:t?row.state.connectionId:null,identityDigest:d,checks,consent:!grant?'NOT_GRANTED':fresh?'BOUNDED_ONCE':'EXPIRED_OR_STALE',consentExpiresAtMs:grant?grant.expiresAtMs:null,readyForInference:ready,realModelAcceptance:false,reason}));
 }
 function write(a,t,row,state,headers){return profiles.writeModelConnection(a.p,row.revision,state,()=>{current(a,t,row,headers);return true;});}
 function select(headers,value){
  const c=exact(value,['schemaVersion','expectedRevision','connectionId']),a=principal(headers,true),row=profiles.readModelConnection(a.p),t=map.get(c.connectionId);
  const ref=referenceFor(a);
  if(ref&&c.connectionId===ref.summary.connectionId){
   if(c.schemaVersion!=='pansphaira.workspace-model-connection/select/v1'||c.expectedRevision!==row.revision||row.state&&row.state.identityDigest!==ref.digest&&!previousReferenceRevision(ref,row.state))fail('MODEL_CONNECTION_REVISION_CONFLICT');
   const snapshot=ref.snapshot?.();if(snapshot&&!snapshot.summary.selectable)fail('MODEL_CONNECTION_UNAVAILABLE');
   const fingerprint=snapshot?.secretFingerprint??null;
   profiles.writeModelConnection(a.p,row.revision,{connectionId:c.connectionId,identityDigest:ref.digest,secretFingerprint:fingerprint,checks:emptyChecks(),grant:null,lastOperation:null},()=>{const b=principal(headers,true);return b.sessionId===a.sessionId&&referenceFor(b)===ref&&(ref.snapshot?.().secretFingerprint??null)===fingerprint;});return projection(headers);
  }
  if(c.schemaVersion!=='pansphaira.workspace-model-connection/select/v1'||!Number.isSafeInteger(c.expectedRevision)||c.expectedRevision!==row.revision||!t)fail('MODEL_CONNECTION_REVISION_CONFLICT');
  const snap=t.snapshot(),d=identity(t);if(!snap.summary.selectable||Object.values(snap.summary.availability).some(v=>!v))fail('MODEL_CONNECTION_UNAVAILABLE');
  if(row.state?.lastOperation&&ledger(a,null,row.state.identityDigest).read(row.state.lastOperation)?.state==='UNKNOWN_USAGE')fail('MODEL_CONNECTION_UNKNOWN_USAGE_RETAINED');
  profiles.writeModelConnection(a.p,row.revision,{connectionId:t.summary.connectionId,identityDigest:d,secretFingerprint:snap.secretFingerprint,checks:emptyChecks(),grant:null,lastOperation:null},()=>{const b=principal(headers,true);return b.key===a.key&&b.sessionId===a.sessionId&&identity(t)===d&&t.secretFingerprint()===snap.secretFingerprint;});return projection(headers);
 }
 function consent(headers,value){
  const c=exact(value,['schemaVersion','expectedRevision','identityDigest','limits','testDataDigest','confirm']),a=principal(headers,true),row=profiles.readModelConnection(a.p),t=map.get(row.state?.connectionId);
  if(c.schemaVersion!=='pansphaira.workspace-model-connection/consent/v1'||c.confirm!==true||!t||c.expectedRevision!==row.revision||c.identityDigest!==row.state.identityDigest||c.testDataDigest!==MODEL_CONNECTION_TEST_DATA_DIGEST_V1)fail('MODEL_CONNECTION_CONSENT_DENIED');
  current(a,t,row,headers);const limits=validateModelConnectionLimitsV1(c.limits),g=t.productGrant;
  if(!g||!(g.allowedPurposes??['purpose:ui-connection-probe']).includes('purpose:ui-connection-probe')||g.expiresAtMs<=Date.now()||Object.keys(limits).some(k=>limits[k]>g.limits[k])||!t.pricing&&t.summary.evidenceClass!=='SYNTHETIC_ONLY'||row.state.lastOperation||!MODEL_CONNECTION_PHASES_V1.slice(0,3).every(p=>checkFresh(row.state.checks[p],row.state.identityDigest)))fail('MODEL_CONNECTION_PRODUCT_CONSENT_DENIED');
  if(!capacity(a,t,row.state.identityDigest,limits))fail('MODEL_CONNECTION_BUDGET_EXHAUSTED');
  write(a,t,row,{...row.state,grant:{identityDigest:c.identityDigest,sessionId:a.sessionId,ownerGrantDigest:hash(g),limits,expiresAtMs:Math.min(Date.now()+30000,g.expiresAtMs),consentId:'consent:'+randomBytes(24).toString('hex'),testDataDigest:c.testDataDigest}},headers);return projection(headers);
 }
 async function probe(headers,value){
  const c=exact(value,['schemaVersion','expectedRevision','identityDigest','phase']),a=principal(headers,true),row=profiles.readModelConnection(a.p),t=map.get(row.state?.connectionId);
  if(c.schemaVersion!=='pansphaira.workspace-model-connection/probe/v1'||!t||c.expectedRevision!==row.revision||c.identityDigest!==row.state.identityDigest||!MODEL_CONNECTION_PHASES_V1.includes(c.phase))fail('MODEL_CONNECTION_INPUT_DENIED');
  current(a,t,row,headers);if(busy.has(a.key))fail('MODEL_CONNECTION_BUSY');busy.add(a.key);
  try{
   if(c.phase==='INFERENCE')return await infer(a,t,row,headers);
   const previous=c.phase==='MODEL_AVAILABILITY'?'AUTHENTICATION':c.phase==='AUTHENTICATION'?'REACHABILITY':null;
   if(previous&&!checkFresh(row.state.checks[previous],row.state.identityDigest))fail('MODEL_CONNECTION_PHASE_ORDER_DENIED');
   const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),5000);controllers.add(controller);let state='FAILED',reason='TRANSPORT_NOT_CONFIRMED';
   try{const r=await t.exchange('GET','/v1/models',null,controller.signal,()=>current(a,t,row,headers),c.phase!=='REACHABILITY');
    if(c.phase==='REACHABILITY'){state=[200,401,403].includes(r.status)?'PASS':'FAILED';reason=state==='PASS'?'TARGET_REACHED_NOT_AUTH_OR_INFERENCE':'TARGET_UNAVAILABLE';}
    else if(c.phase==='AUTHENTICATION'){state=r.status===200?'PASS':'FAILED';reason=state==='PASS'?'AUTHENTICATION_CONFIRMED_NOT_INFERENCE':'AUTHENTICATION_FAILED';}
    else{state=r.status===200&&Array.isArray(r.data?.data)&&r.data.data.some(m=>m&&m.id===t.summary.model)?'PASS':'FAILED';reason=state==='PASS'?'MODEL_LISTED_NOT_INFERENCE':'MODEL_NOT_AVAILABLE';}
   }catch{reason=controller.signal.aborted?'PROBE_TIMEOUT':'TRANSPORT_NOT_CONFIRMED';}finally{clearTimeout(timer);controllers.delete(controller);}
   current(a,t,row,headers);const checks={...row.state.checks,[c.phase]:{state,checkedAtMs:Date.now(),identityDigest:row.state.identityDigest,reason}};
   const index=MODEL_CONNECTION_PHASES_V1.indexOf(c.phase);for(const p of MODEL_CONNECTION_PHASES_V1.slice(index+1))checks[p]={state:'NOT_RUN',checkedAtMs:null,identityDigest:null,reason:'PREREQUISITE_RECHECKED'};
   write(a,t,row,{...row.state,checks,grant:null},headers);return projection(headers);
  }finally{busy.delete(a.key);}
 }
 async function infer(a,t,row,headers){
  const state=row.state,g=state.grant,d=state.identityDigest;
  if(!projection(headers).readyForInference||!g)fail('MODEL_CONNECTION_PRODUCT_CONSENT_DENIED');
  const s=ledger(a,t,d);if(!capacity(a,t,d,g.limits))fail('MODEL_CONNECTION_BUDGET_EXHAUSTED');const operationId='operation:mc-'+randomBytes(20).toString('hex'),requestDigest=hash({identityDigest:d,grant:g,operationId});
  // One grant/operation, persisted BEFORE dispatch. A crash leaves no reusable
  // consent. Unknown holds remain in the existing SQLite ledger across reopen.
  write(a,t,row,{...state,lastOperation:operationId},headers);let active=profiles.readModelConnection(a.p);current(a,t,active,headers);
  s.reserve({operationId,requestDigest,modelUnits:g.limits.maxCostMicros,runtimeUnits:1});current(a,t,active,headers);
  const fence=s.markUnknownUsage(operationId);if(!fence.dispatchGranted)fail('MODEL_CONNECTION_UNKNOWN_USAGE_RETAINED');
  const lifetime=new AbortController();controllers.add(lifetime);let attempted=false,checked={state:'UNKNOWN_USAGE',checkedAtMs:Date.now(),identityDigest:d,reason:'UNKNOWN_USAGE_RETAINED'};
  try{
   const policy={schemaVersion:'chimpmaera.model/model-access-policy/v1',routes:[{routeId:t.summary.routeId,provider:t.summary.provider,model:t.summary.model,protocol:t.summary.protocol,credentialHandle:t.summary.secretReference??'credential-handle:local-no-auth',allowedTenants:['tenant:'+a.p.tenantId],allowedPurposes:['purpose:ui-connection-probe'],optionalFields:[],attachmentMediaTypes:[]}],workloadIdentities:['workload:ui-view-assistant'],userIdentities:['user:workspace-personal-view'],maxBudget:{maxInputBytes:g.limits.maxInputBytes,maxOutputBytes:g.limits.maxOutputBytes,maxTokens:g.limits.maxTokens,maxCostMicros:g.limits.maxCostMicros,maxRequests:1,timeoutMs:Math.max(1,Math.min(g.limits.maxTimeMs,g.expiresAtMs-Date.now()))}};
   const request={schemaVersion:'chimpmaera.model/model-request/v1',workloadIdentity:policy.workloadIdentities[0],userIdentity:policy.userIdentities[0],tenant:'tenant:'+a.p.tenantId,purpose:'purpose:ui-connection-probe',delegationDigest:requestDigest,operationId,correlationId:'correlation:'+operationId.slice(10),routeId:t.summary.routeId,provider:t.summary.provider,model:t.summary.model,protocol:t.summary.protocol,dataClassification:'PUBLIC',trustClass:'UNTRUSTED_AGENT_INPUT',text:MODEL_CONNECTION_TEST_TEXT_V1,attachments:[],tools:[],structuredOutput:null,optionalFields:{},budget:policy.maxBudget};
   const result=await new ModelAccessBrokerV1(policy).invoke(request,async(bound,signal)=>{authorizeInference(a,t,active,headers);attempted=true;return t.providerCall(bound,AbortSignal.any([signal,lifetime.signal]),()=>authorizeInference(a,t,active,headers),g.limits);});
   if(result.outcome==='ALLOW'){current(a,t,active,headers);checked={state:'PASS',checkedAtMs:Date.now(),identityDigest:d,reason:t.summary.evidenceClass==='SYNTHETIC_ONLY'?'SYNTHETIC_INFERENCE_FORMAT_ONLY':'BOUNDED_INFERENCE_OBSERVED_NOT_TOOL_LOOP'};const observed={operationId,identityDigest:d,check:checked,usage:result.response.usage,realModelAcceptance:false};
    s.settle(s.ownerCompletionEvidence({operationId,requestDigest,modelUnits:observed.usage.costMicros,runtimeUnits:1,evidenceDigest:hash(observed)}),observed,()=>{authorizeInference(a,t,active,headers);return true;});
   }else if(!attempted){const observed={operationId,identityDigest:d,noDispatchWitnessed:true};s.settle(s.ownerCompletionEvidence({operationId,requestDigest,modelUnits:0,runtimeUnits:0,evidenceDigest:hash(observed)}),observed,()=>{current(a,t,active,headers);return true;});checked={state:'FAILED',checkedAtMs:Date.now(),identityDigest:d,reason:'NO_DISPATCH'};}
  }catch{ /* No raw transport error, content, secret or invented zero usage. */ }finally{controllers.delete(lifetime);}
  current(a,t,active,headers);active=write(a,t,active,{...active.state,grant:null,checks:{...active.state.checks,INFERENCE:checked}},headers);return projection(headers);
 }
 // Owner-local explicit reconciliation can derive zero price only for this
 // code-owned SYNTHETIC_ONLY route. No caller amount/digest can settle a real
 // unknown bill; absent a qualified independent usage reader it stays held.
 function reconcile(headers,value){const c=exact(value,['operationId','identityDigest']),a=principal(headers,true),row=profiles.readModelConnection(a.p),t=map.get(row.state?.connectionId);if(!t||c.operationId!==row.state.lastOperation||c.identityDigest!==row.state.identityDigest)fail('MODEL_CONNECTION_RECONCILIATION_DENIED');current(a,t,row,headers);if(t.summary.evidenceClass!=='SYNTHETIC_ONLY')fail('MODEL_CONNECTION_USAGE_ORACLE_UNAVAILABLE');const s=ledger(a,t,c.identityDigest),held=s.read(c.operationId);if(!held||held.state!=='UNKNOWN_USAGE')fail('MODEL_CONNECTION_RECONCILIATION_DENIED');const observed={operationId:c.operationId,identityDigest:c.identityDigest,pricingClass:'CODE_OWNED_SYNTHETIC_ZERO_PRICE',realModelAcceptance:false};s.settle(s.ownerCompletionEvidence({operationId:c.operationId,requestDigest:held.request_digest,modelUnits:0,runtimeUnits:held.runtime_units,evidenceDigest:hash(observed)}),observed,()=>{current(a,t,row,headers);return true;});write(a,t,row,{...row.state,grant:null,checks:{...row.state.checks,INFERENCE:{state:'FAILED',checkedAtMs:Date.now(),identityDigest:c.identityDigest,reason:'SYNTHETIC_ZERO_PRICE_RECONCILED_NO_MODEL_PASS'}}},headers);return projection(headers);}
 // Native-only feedback admission reuses this owner, profile grant and COST
 // ledger. A probe consent, client model label or callback is never admitted.
 const feedbackTickets=new Map();
 function workspaceHeaders(headers){sessions.authenticate(headers);if(Object.hasOwn(headers,'x-pan565-session'))return headers;const pair=headers.cookie.split(';').map(v=>v.trim()).find(v=>v.startsWith('__Host-pan527-session='));return {...headers,'x-pan565-session':'session:'+createHash('sha256').update(pair).digest('hex')};}
 function feedbackCurrent(a,t,row,headers,offer){current(a,t,row,headers);const g=t.productGrant;if(!g?.allowedPurposes?.includes('purpose:ui-view-proposal')||hash(g)!==offer.ownerGrantDigest||identity(t)!==offer.identityDigest||offer.expiresAtMs<=Date.now()||!MODEL_CONNECTION_PHASES_V1.slice(0,3).every(p=>checkFresh(row.state.checks[p],offer.identityDigest)))fail('MODEL_CONNECTION_TASK_CONSENT_DENIED');}
 function prepareFeedback(headers,value){
  headers=workspaceHeaders(headers);const c=exact(value,['runId','payloadDigest','expiresAtMs']),a=principal(headers,true),row=profiles.readModelConnection(a.p),t=map.get(row.state?.connectionId),g=t?.productGrant;
  if(typeof c.runId!=='string'||!/^operation:ui-[a-f0-9]{48}$/.test(c.runId)||typeof c.payloadDigest!=='string'||!/^[a-f0-9]{64}$/.test(c.payloadDigest)||!Number.isSafeInteger(c.expiresAtMs)||c.expiresAtMs<=Date.now()||!t||!g?.allowedPurposes?.includes('purpose:ui-view-proposal')||g.expiresAtMs<=Date.now()||row.state.lastOperation||busy.has(a.key)||!t.pricing&&t.summary.evidenceClass!=='SYNTHETIC_ONLY')fail('MODEL_CONNECTION_TASK_CONSENT_DENIED');
  current(a,t,row,headers);if(!MODEL_CONNECTION_PHASES_V1.slice(0,3).every(p=>checkFresh(row.state.checks[p],row.state.identityDigest)))fail('MODEL_CONNECTION_TASK_PREREQUISITES_DENIED');
  const limits=validateModelConnectionLimitsV1(g.limits),budgetSnapshot=ledger(a,t,row.state.identityDigest).snapshot();if(limits.maxTurns<2||limits.maxTools<2||limits.maxRequests<2||budgetSnapshot.model.committedUnits+limits.maxCostMicros>g.limits.maxCostMicros||budgetSnapshot.runtime.committedUnits+limits.maxRequests>g.limits.maxRequests)fail('MODEL_CONNECTION_BUDGET_EXHAUSTED');
  const expiresAtMs=Math.min(Date.now()+30000,g.expiresAtMs,c.expiresAtMs),synthetic=t.summary.evidenceClass==='SYNTHETIC_ONLY';
  const base={schemaVersion:'pansphaira.workspace-model-feedback/offer/v1',purpose:'purpose:ui-view-proposal',payloadDigest:c.payloadDigest,identityDigest:row.state.identityDigest,ownerGrantDigest:hash(g),routeId:t.summary.routeId,provider:t.summary.provider,model:t.summary.model,evidenceClass:t.summary.evidenceClass,limits,currency:synthetic?'NONE':t.pricing.currency,pricingClass:synthetic?'CODE_OWNED_SYNTHETIC_ZERO_PRICE':'OWNER_BOUND_FIXED_PRICE',priceRevision:synthetic?null:t.pricing.revision,expiresAtMs},offer=freeze({...base,offerDigest:hash(base)});
  const policy=freeze({schemaVersion:'chimpmaera.model/model-access-policy/v1',routes:[{routeId:t.summary.routeId,provider:t.summary.provider,model:t.summary.model,protocol:t.summary.protocol,credentialHandle:t.summary.secretReference??'credential-handle:local-no-auth',allowedTenants:['tenant:'+a.p.tenantId],allowedPurposes:['purpose:ui-view-proposal'],optionalFields:[],attachmentMediaTypes:[]}],workloadIdentities:['workload:ui-view-assistant'],userIdentities:['user:workspace-personal-view'],maxBudget:{maxInputBytes:limits.maxInputBytes,maxOutputBytes:limits.maxOutputBytes,maxTokens:limits.maxTokens,maxCostMicros:limits.maxCostMicros,maxRequests:limits.maxRequests,timeoutMs:limits.maxTimeMs}});
  for(const[k,v]of feedbackTickets)if(v.offer.expiresAtMs<=Date.now())feedbackTickets.delete(k);if(feedbackTickets.size>=128)fail('MODEL_CONNECTION_CAPACITY_DENIED');const ticket=Object.freeze({});feedbackTickets.set(ticket,{a,t,row,c,offer,policy,used:false});
  if(!task)return {ticket,offer,policy};
  // Native closure only: never serialize the reader or trust a browser assertion.
  return {ticket,offer,policy,checkBeforeReserve(startHeaders){
   const pending=feedbackTickets.get(ticket);
   if(!pending||pending.used||busy.has(a.key))fail('MODEL_CONNECTION_TASK_CONSENT_DENIED');
   feedbackCurrent(a,t,row,workspaceHeaders(startHeaders),offer);
  }};
 }
 async function runFeedback(headers,ticket,confirmation,execute,verifyTask){
  headers=workspaceHeaders(headers);const r=feedbackTickets.get(ticket),c=exact(confirmation,['offerDigest','confirm']);if(!r||r.used||c.confirm!==true||c.offerDigest!==r.offer.offerDigest||typeof execute!=='function'||typeof verifyTask!=='function')fail('MODEL_CONNECTION_TASK_CONSENT_DENIED');const {a,t,row,offer,policy}=r;
  feedbackCurrent(a,t,row,headers,offer);if(verifyTask()!==true||busy.has(a.key))fail('MODEL_CONNECTION_TASK_CONSENT_DENIED');
  const s=ledger(a,t,offer.identityDigest),b=s.snapshot();if(b.model.committedUnits+offer.limits.maxCostMicros>t.productGrant.limits.maxCostMicros||b.runtime.committedUnits+offer.limits.maxRequests>t.productGrant.limits.maxRequests)fail('MODEL_CONNECTION_BUDGET_EXHAUSTED');
  r.used=true;busy.add(a.key);const lifetime=new AbortController();controllers.add(lifetime);let active=row,loop=null;
  const operationId=r.c.runId,requestDigest=hash({operationId,offer}),g={identityDigest:offer.identityDigest,sessionId:a.sessionId,ownerGrantDigest:offer.ownerGrantDigest,limits:offer.limits,expiresAtMs:offer.expiresAtMs,consentId:'consent:'+randomBytes(24).toString('hex'),testDataDigest:t.productGrant.testDataDigest,purpose:offer.purpose,payloadDigest:offer.payloadDigest};
  const authorize=()=>{feedbackCurrent(a,t,active,headers,offer);if(lifetime.signal.aborted||!grantFresh(a,t,active.state.grant,offer.identityDigest,offer.purpose)||active.state.grant.payloadDigest!==offer.payloadDigest||active.state.lastOperation!==operationId||verifyTask()!==true)fail('MODEL_CONNECTION_TASK_CONSENT_DENIED');return true;};
  try{
   active=write(a,t,row,{...row.state,grant:g,lastOperation:operationId},headers);
   s.reserve({operationId,requestDigest,modelUnits:offer.limits.maxCostMicros,runtimeUnits:offer.limits.maxRequests});authorize();const fence=s.markUnknownUsage(operationId);if(!fence.dispatchGranted)fail('MODEL_CONNECTION_UNKNOWN_USAGE_RETAINED');authorize();
   const providerCall=(bound,signal,remaining)=>{authorize();const limits=validateModelConnectionLimitsV1(remaining);if(Object.keys(limits).some(k=>limits[k]>offer.limits[k]))fail('MODEL_CONNECTION_LIMIT_DENIED');return t.providerToolStepCall(bound,AbortSignal.any([signal,lifetime.signal]),authorize,limits);};
   loop=await execute({policy,limits:offer.limits,providerCall,authorize,signal:lifetime.signal});authorize();
   if(isCompletedBrokerToolFeedbackV1(loop)&&loop.actualToolActions===2&&canonicalJson(loop.toolReadbacks.map(v=>v.toolName))===canonicalJson(['ui.view.read','ui.view.propose'])){
    const observed={operationId,identityDigest:offer.identityDigest,payloadDigest:offer.payloadDigest,purpose:offer.purpose,usage:loop.usage,actualRequests:loop.actualRequests,realModelAcceptance:false};s.settle(s.ownerCompletionEvidence({operationId,requestDigest,modelUnits:loop.usage.costMicros,runtimeUnits:loop.actualRequests,evidenceDigest:hash(observed)}),observed,authorize);
   }
  }finally{
   controllers.delete(lifetime);lifetime.abort();busy.delete(a.key);feedbackTickets.delete(ticket);
   if(!closed){try{current(a,t,active,headers);const held=s.read(operationId),ok=held?.state==='SETTLED';write(a,t,active,{...active.state,grant:null,checks:{...active.state.checks,INFERENCE:{state:ok?'PASS':'UNKNOWN_USAGE',checkedAtMs:Date.now(),identityDigest:offer.identityDigest,reason:ok?t.summary.evidenceClass==='SYNTHETIC_ONLY'?'SYNTHETIC_TOOL_FEEDBACK_ONLY':'OWNER_BOUND_TOOL_FEEDBACK_OBSERVED_NOT_MODEL_ACCEPTANCE':'UNKNOWN_USAGE_RETAINED'}}},headers);}catch{/* Stale/revoked owner cannot write. Existing UNKNOWN remains held. */}}
  }
  return loop;
 }
 // Original574 composition admission: same owner session/profile/expiry,
 // same reserve-before-dispatch and UNKNOWN mechanics, same per-principal
 // COST ledger and owner-derived settlement. The exact original pair and the
 // server-derived descriptor/payload binding below are code-owned; the caller
 // supplies only its run id and a bounded expiry. A probe/UI consent is
 // never inherited and the caller cannot forge completion or usage.
 const compositionTickets=new Map();
 function compositionCurrent(a,t,row,headers,offer){current(a,t,row,headers);const g=t.productGrant;if(!g?.allowedPurposes?.includes(MODEL_CONNECTION_COMPOSITION_PURPOSE_V1)||hash(g)!==offer.ownerGrantDigest||identity(t)!==offer.identityDigest||offer.expiresAtMs<=Date.now()||!MODEL_CONNECTION_PHASES_V1.slice(0,3).every(p=>checkFresh(row.state.checks[p],offer.identityDigest)))fail('MODEL_CONNECTION_TASK_CONSENT_DENIED');}
 function prepareCompositionFeedback(headers,value,comp){
  headers=workspaceHeaders(headers);const c=exact(value,['runId','expiresAtMs']),a=principal(headers,true),row=profiles.readModelConnection(a.p),t=map.get(row.state?.connectionId),g=t?.productGrant;
  if(typeof c.runId!=='string'||!/^operation:pan574-[a-f0-9]{48}$/.test(c.runId)||!Number.isSafeInteger(c.expiresAtMs)||c.expiresAtMs<=Date.now()||!t||!g?.allowedPurposes?.includes(MODEL_CONNECTION_COMPOSITION_PURPOSE_V1)||g.expiresAtMs<=Date.now()||row.state.lastOperation||busy.has(a.key)||!t.pricing&&t.summary.evidenceClass!=='SYNTHETIC_ONLY')fail('MODEL_CONNECTION_TASK_CONSENT_DENIED');
  current(a,t,row,headers);if(!MODEL_CONNECTION_PHASES_V1.slice(0,3).every(p=>checkFresh(row.state.checks[p],row.state.identityDigest)))fail('MODEL_CONNECTION_TASK_PREREQUISITES_DENIED');
  const limits=validateModelConnectionLimitsV1(g.limits),budgetSnapshot=ledger(a,t,row.state.identityDigest).snapshot();if(limits.maxTurns<2||limits.maxTools<2||limits.maxRequests<2||budgetSnapshot.model.committedUnits+limits.maxCostMicros>g.limits.maxCostMicros||budgetSnapshot.runtime.committedUnits+limits.maxRequests>g.limits.maxRequests)fail('MODEL_CONNECTION_BUDGET_EXHAUSTED');
  const expiresAtMs=Math.min(Date.now()+30000,g.expiresAtMs,c.expiresAtMs),synthetic=t.summary.evidenceClass==='SYNTHETIC_ONLY',descriptors=comp.tools.map(v=>v.descriptor);
  const base={schemaVersion:'pansphaira.workspace-model-composition-feedback/offer/v1',purpose:MODEL_CONNECTION_COMPOSITION_PURPOSE_V1,capabilities:MODEL_CONNECTION_COMPOSITION_CAPABILITIES_V1,descriptorDigest:hash(descriptors),payloadDigest:hash({purpose:MODEL_CONNECTION_COMPOSITION_PURPOSE_V1,capabilities:MODEL_CONNECTION_COMPOSITION_CAPABILITIES_V1,descriptors,bindings:comp.bindings}),identityDigest:row.state.identityDigest,ownerGrantDigest:hash(g),routeId:t.summary.routeId,provider:t.summary.provider,model:t.summary.model,evidenceClass:t.summary.evidenceClass,limits,currency:synthetic?'NONE':t.pricing.currency,pricingClass:synthetic?'CODE_OWNED_SYNTHETIC_ZERO_PRICE':'OWNER_BOUND_FIXED_PRICE',priceRevision:synthetic?null:t.pricing.revision,expiresAtMs},offer=freeze({...base,offerDigest:hash(base)});
  const policy=freeze({schemaVersion:'chimpmaera.model/model-access-policy/v1',routes:[{routeId:t.summary.routeId,provider:t.summary.provider,model:t.summary.model,protocol:t.summary.protocol,credentialHandle:t.summary.secretReference??'credential-handle:local-no-auth',allowedTenants:['tenant:'+a.p.tenantId],allowedPurposes:[MODEL_CONNECTION_COMPOSITION_PURPOSE_V1],optionalFields:[],attachmentMediaTypes:[]}],workloadIdentities:['workload:composition-feedback'],userIdentities:['user:workspace-personal-view'],maxBudget:{maxInputBytes:limits.maxInputBytes,maxOutputBytes:limits.maxOutputBytes,maxTokens:limits.maxTokens,maxCostMicros:limits.maxCostMicros,maxRequests:limits.maxRequests,timeoutMs:limits.maxTimeMs}});
  for(const[k,v]of compositionTickets)if(v.offer.expiresAtMs<=Date.now())compositionTickets.delete(k);if(compositionTickets.size>=128)fail('MODEL_CONNECTION_CAPACITY_DENIED');const ticket=Object.freeze({});compositionTickets.set(ticket,{a,t,row,c,offer,policy,used:false});return {ticket,offer,policy};
 }
 async function runCompositionFeedback(headers,ticket,confirmation,comp){
  headers=workspaceHeaders(headers);const cf=exact(confirmation,['offerDigest','confirm']);if(!cf||cf.confirm!==true)fail('MODEL_CONNECTION_TASK_CONSENT_DENIED');const r=compositionTickets.get(ticket);if(!r||r.used||cf.offerDigest!==r.offer.offerDigest)fail('MODEL_CONNECTION_TASK_CONSENT_DENIED');const {a,t,row,offer,policy}=r;
  compositionCurrent(a,t,row,headers,offer);if(busy.has(a.key))fail('MODEL_CONNECTION_TASK_CONSENT_DENIED');
  const s=ledger(a,t,offer.identityDigest),b=s.snapshot();if(b.model.committedUnits+offer.limits.maxCostMicros>t.productGrant.limits.maxCostMicros||b.runtime.committedUnits+offer.limits.maxRequests>t.productGrant.limits.maxRequests)fail('MODEL_CONNECTION_BUDGET_EXHAUSTED');
  r.used=true;busy.add(a.key);const lifetime=new AbortController();controllers.add(lifetime);let active=row,loop=null;
  const operationId=r.c.runId,requestDigest=hash({operationId,offer}),g={identityDigest:offer.identityDigest,sessionId:a.sessionId,ownerGrantDigest:offer.ownerGrantDigest,limits:offer.limits,expiresAtMs:offer.expiresAtMs,consentId:'consent:'+randomBytes(24).toString('hex'),testDataDigest:t.productGrant.testDataDigest,purpose:offer.purpose,payloadDigest:offer.payloadDigest};
  const authorize=()=>{compositionCurrent(a,t,active,headers,offer);if(lifetime.signal.aborted||!grantFresh(a,t,active.state.grant,offer.identityDigest,offer.purpose)||active.state.grant.payloadDigest!==offer.payloadDigest||active.state.lastOperation!==operationId)fail('MODEL_CONNECTION_TASK_CONSENT_DENIED');return true;};
  try{
   // Whole-run reservation is persisted BEFORE dispatch; a crash or unconfirmed
   // completion leaves the full hold in the existing ledger, never zero usage.
   active=write(a,t,row,{...row.state,grant:g,lastOperation:operationId},headers);
   s.reserve({operationId,requestDigest,modelUnits:offer.limits.maxCostMicros,runtimeUnits:offer.limits.maxRequests});authorize();const fence=s.markUnknownUsage(operationId);if(!fence.dispatchGranted)fail('MODEL_CONNECTION_UNKNOWN_USAGE_RETAINED');authorize();
   const providerCall=(bound,signal,remaining)=>{authorize();const limits=validateModelConnectionLimitsV1(remaining);if(Object.keys(limits).some(k=>limits[k]>offer.limits[k]))fail('MODEL_CONNECTION_LIMIT_DENIED');return t.providerToolStepCall(bound,AbortSignal.any([signal,lifetime.signal]),authorize,limits);};
   // Per-run closed wrapper over the SAME code-owned pair: the actual native
   // execution order must equal the exact declared pair, enforced BEFORE the
   // first wrong tool effect via the existing loop denial semantics. Shared
   // descriptors/state are never mutated; the closure is per-run only.
   let executed=0;const orderedTools=comp.tools.map(v=>Object.freeze({descriptor:v.descriptor,validate:v.validate,invoke:(input,signal)=>{const step=MODEL_CONNECTION_COMPOSITION_CAPABILITIES_V1[executed];executed++;if(step!==v.descriptor.name)fail('LOOP_TOOL_DENIED');return v.invoke(input,signal);}}));
   const request={schemaVersion:'chimpmaera.model/model-request/v1',workloadIdentity:'workload:composition-feedback',userIdentity:'user:workspace-personal-view',tenant:'tenant:'+a.p.tenantId,purpose:offer.purpose,delegationDigest:requestDigest,operationId,correlationId:'correlation:'+operationId.slice(10),routeId:t.summary.routeId,provider:t.summary.provider,model:t.summary.model,protocol:t.summary.protocol,dataClassification:'PUBLIC',trustClass:'UNTRUSTED_AGENT_INPUT',text:MODEL_CONNECTION_COMPOSITION_TEST_TEXT_V1,attachments:[],tools:comp.tools.map(v=>v.descriptor),structuredOutput:null,optionalFields:{},budget:policy.maxBudget};
   loop=await runExistingBrokerToolFeedbackV1({broker:new ModelAccessBrokerV1(policy),request,providerCall,tools:orderedTools,limits:offer.limits,signal:lifetime.signal,authorize});
   const admitted=isCompletedBrokerToolFeedbackV1(loop)&&loop.actualToolActions===2&&canonicalJson(loop.toolReadbacks.map(v=>v.toolName))===canonicalJson(MODEL_CONNECTION_COMPOSITION_CAPABILITIES_V1);
   if(admitted){
    const observed={operationId,identityDigest:offer.identityDigest,payloadDigest:offer.payloadDigest,purpose:offer.purpose,usage:loop.usage,actualRequests:loop.actualRequests,realModelAcceptance:false};s.settle(s.ownerCompletionEvidence({operationId,requestDigest,modelUnits:loop.usage.costMicros,runtimeUnits:loop.actualRequests,evidenceDigest:hash(observed)}),observed,authorize);
   }else if(isCompletedBrokerToolFeedbackV1(loop)){
    // Owner boundary: a genuine shared-loop RESULT_READY that did not consume
    // the exact original pair (e.g. a valid fresh final after only the first
    // declared tool) is NOT an admitted composition completion. It must never
    // escape with the completed brand; the owner answers with the existing
    // closed denial readback, the whole-run hold stays UNKNOWN_USAGE in the
    // ledger, partial work is neither settled nor rebranded, no model retry.
    loop=freeze({schemaVersion:'pansphaira.broker-tool-feedback/readback/v1',outcome:'DENIED',exitCode:2,endReason:'LOOP_FRESH_INFORMATION_DENIED',realModelAcceptance:false,usageState:'UNKNOWN_USAGE_RETAINED',actualToolActions:loop.actualToolActions,actualRequests:loop.actualRequests,toolReadbacks:[],text:null,usage:loop.usage,elapsedMs:loop.elapsedMs});
   }
  }finally{
   controllers.delete(lifetime);lifetime.abort();busy.delete(a.key);compositionTickets.delete(ticket);
   if(!closed){try{current(a,t,active,headers);const held=s.read(operationId),ok=held?.state==='SETTLED';write(a,t,active,{...active.state,grant:null,checks:{...active.state.checks,INFERENCE:{state:ok?'PASS':'UNKNOWN_USAGE',checkedAtMs:Date.now(),identityDigest:offer.identityDigest,reason:ok?t.summary.evidenceClass==='SYNTHETIC_ONLY'?'SYNTHETIC_COMPOSITION_FEEDBACK_ONLY':'OWNER_BOUND_COMPOSITION_FEEDBACK_OBSERVED_NOT_MODEL_ACCEPTANCE':'UNKNOWN_USAGE_RETAINED'}}},headers);}catch{/* Stale/revoked owner cannot write. Existing UNKNOWN remains held. */}}
  }
  return loop;
 }
 // Original #567 B1 proposal-only admission: single tool-less bounded call on
// this SAME owner session/profile/expiry, same reserve-before-dispatch and
// UNKNOWN_USAGE retention, same per-principal COST ledger and owner-derived
// settlement. The caller supplies only its run id, bounded expiry and the
// server-built closed context text; the closed proposal validation is code-
// owned plumbing (contracts agent-configuration-proposal-v1) passed per run —
// a copied label, policy or callback cannot reproduce this brand. A genuine
// dispatch always settles with the OBSERVED usage even when the returned text
// fails closed-proposal format: no invented zero cost, no automatic retry, no
// provider change; the caller retains the same draft for manual continuation.
const proposalTickets=new Map();
function proposalCurrent(a,t,row,headers,offer){current(a,t,row,headers);const g=t.productGrant;if(!g?.allowedPurposes?.includes(MODEL_CONNECTION_PROPOSAL_PURPOSE_V1)||hash(g)!==offer.ownerGrantDigest||identity(t)!==offer.identityDigest||offer.expiresAtMs<=Date.now()||!MODEL_CONNECTION_PHASES_V1.slice(0,3).every(p=>checkFresh(row.state.checks[p],offer.identityDigest)))fail('MODEL_CONNECTION_TASK_CONSENT_DENIED');}
function prepareProposal(headers,value,proposal){
 headers=workspaceHeaders(headers);const c=exact(value,['runId','expiresAtMs']),a=principal(headers,true),row=profiles.readModelConnection(a.p),t=map.get(row.state?.connectionId),g=t?.productGrant;
 if(typeof c.runId!=='string'||!/^operation:pan567-[a-f0-9]{48}$/.test(c.runId)||!Number.isSafeInteger(c.expiresAtMs)||c.expiresAtMs<=Date.now()||!t||!g?.allowedPurposes?.includes(MODEL_CONNECTION_PROPOSAL_PURPOSE_V1)||g.expiresAtMs<=Date.now()||row.state.lastOperation||busy.has(a.key)||!t.pricing&&t.summary.evidenceClass!=='SYNTHETIC_ONLY'
   ||!proposal||typeof proposal.contextText!=='string'||!proposal.contextText.length||Buffer.byteLength(proposal.contextText,'utf8')>20000
   ||typeof proposal.contextDigest!=='string'||!/^[a-f0-9]{64}$/.test(proposal.contextDigest)||hash(proposal.contextText)!==proposal.contextDigest)fail('MODEL_CONNECTION_TASK_CONSENT_DENIED');
 current(a,t,row,headers);if(!MODEL_CONNECTION_PHASES_V1.slice(0,3).every(p=>checkFresh(row.state.checks[p],row.state.identityDigest)))fail('MODEL_CONNECTION_TASK_PREREQUISITES_DENIED');
 const limits=validateModelConnectionLimitsV1(g.limits),budgetSnapshot=ledger(a,t,row.state.identityDigest).snapshot();if(limits.maxRequests<1||budgetSnapshot.model.committedUnits+limits.maxCostMicros>g.limits.maxCostMicros||budgetSnapshot.runtime.committedUnits+1>g.limits.maxRequests)fail('MODEL_CONNECTION_BUDGET_EXHAUSTED');
 if(Buffer.byteLength(proposal.contextText,'utf8')>limits.maxInputBytes)fail('MODEL_CONNECTION_INPUT_DENIED');
 const expiresAtMs=Math.min(Date.now()+30000,g.expiresAtMs,c.expiresAtMs),synthetic=t.summary.evidenceClass==='SYNTHETIC_ONLY';
 const base={schemaVersion:'pansphaira.workspace-model-proposal/offer/v1',purpose:MODEL_CONNECTION_PROPOSAL_PURPOSE_V1,contextDigest:proposal.contextDigest,identityDigest:row.state.identityDigest,ownerGrantDigest:hash(g),routeId:t.summary.routeId,provider:t.summary.provider,model:t.summary.model,evidenceClass:t.summary.evidenceClass,limits,currency:synthetic?'NONE':t.pricing.currency,pricingClass:synthetic?'CODE_OWNED_SYNTHETIC_ZERO_PRICE':'OWNER_BOUND_FIXED_PRICE',priceRevision:synthetic?null:t.pricing.revision,expiresAtMs},offer=freeze({...base,offerDigest:hash(base)});
 const policy=freeze({schemaVersion:'chimpmaera.model/model-access-policy/v1',routes:[{routeId:t.summary.routeId,provider:t.summary.provider,model:t.summary.model,protocol:t.summary.protocol,credentialHandle:t.summary.secretReference??'credential-handle:local-no-auth',allowedTenants:['tenant:'+a.p.tenantId],allowedPurposes:[MODEL_CONNECTION_PROPOSAL_PURPOSE_V1],optionalFields:[],attachmentMediaTypes:[]}],workloadIdentities:['workload:configuration-onboarding'],userIdentities:['user:workspace-personal-view'],maxBudget:{maxInputBytes:limits.maxInputBytes,maxOutputBytes:limits.maxOutputBytes,maxTokens:limits.maxTokens,maxCostMicros:limits.maxCostMicros,maxRequests:1,timeoutMs:limits.maxTimeMs}});
 for(const[k,v]of proposalTickets)if(v.offer.expiresAtMs<=Date.now())proposalTickets.delete(k);if(proposalTickets.size>=128)fail('MODEL_CONNECTION_CAPACITY_DENIED');const ticket=Object.freeze({});proposalTickets.set(ticket,{a,t,row,c,offer,policy,used:false});return {ticket,offer};
}
async function runProposal(headers,ticket,confirmation,proposal){
 headers=workspaceHeaders(headers);const cf=exact(confirmation,['offerDigest','confirm']);if(!cf||cf.confirm!==true)fail('MODEL_CONNECTION_TASK_CONSENT_DENIED');const r=proposalTickets.get(ticket);if(!r||r.used||cf.offerDigest!==r.offer.offerDigest||!proposal||typeof proposal.validate!=='function'||typeof proposal.contextText!=='string'||proposal.contextDigest!==r.offer.contextDigest||hash(proposal.contextText)!==r.offer.contextDigest)fail('MODEL_CONNECTION_TASK_CONSENT_DENIED');const {a,t,row,offer,policy}=r;
 proposalCurrent(a,t,row,headers,offer);if(busy.has(a.key))fail('MODEL_CONNECTION_TASK_CONSENT_DENIED');
 const s=ledger(a,t,offer.identityDigest),b=s.snapshot();if(b.model.committedUnits+offer.limits.maxCostMicros>t.productGrant.limits.maxCostMicros||b.runtime.committedUnits+1>t.productGrant.limits.maxRequests)fail('MODEL_CONNECTION_BUDGET_EXHAUSTED');
 r.used=true;busy.add(a.key);const lifetime=new AbortController();controllers.add(lifetime);let active=row,result=null,attempted=false;
 const operationId=r.c.runId,requestDigest=hash({operationId,offer}),g={identityDigest:offer.identityDigest,sessionId:a.sessionId,ownerGrantDigest:offer.ownerGrantDigest,limits:offer.limits,expiresAtMs:offer.expiresAtMs,consentId:'consent:'+randomBytes(24).toString('hex'),testDataDigest:t.productGrant.testDataDigest,purpose:offer.purpose,payloadDigest:offer.contextDigest};
 const authorize=()=>{proposalCurrent(a,t,active,headers,offer);if(lifetime.signal.aborted||!grantFresh(a,t,active.state.grant,offer.identityDigest,offer.purpose)||active.state.grant.payloadDigest!==offer.contextDigest||active.state.lastOperation!==operationId)fail('MODEL_CONNECTION_TASK_CONSENT_DENIED');return true;};
 try{
  // Whole-run reservation persisted BEFORE dispatch; a crash leaves the full
  // hold UNKNOWN in the existing ledger, never zero usage, never a re-usable
  // consent, never a model retry.
  active=write(a,t,row,{...row.state,grant:g,lastOperation:operationId},headers);
  s.reserve({operationId,requestDigest,modelUnits:offer.limits.maxCostMicros,runtimeUnits:1});authorize();const fence=s.markUnknownUsage(operationId);if(!fence.dispatchGranted)fail('MODEL_CONNECTION_UNKNOWN_USAGE_RETAINED');authorize();
  const request={schemaVersion:'chimpmaera.model/model-request/v1',workloadIdentity:'workload:configuration-onboarding',userIdentity:'user:workspace-personal-view',tenant:'tenant:'+a.p.tenantId,purpose:offer.purpose,delegationDigest:requestDigest,operationId,correlationId:'correlation:'+operationId.slice(10),routeId:t.summary.routeId,provider:t.summary.provider,model:t.summary.model,protocol:t.summary.protocol,dataClassification:'PUBLIC',trustClass:'UNTRUSTED_AGENT_INPUT',text:proposal.contextText,attachments:[],tools:[],structuredOutput:null,optionalFields:{},budget:policy.maxBudget};
  const invoked=await new ModelAccessBrokerV1(policy).invoke(request,async(bound,signal)=>{authorize();attempted=true;return t.providerCall(bound,AbortSignal.any([signal,lifetime.signal]),()=>authorize(),offer.limits);});
  if(invoked.outcome==='ALLOW'){
   const usage=invoked.response.usage,observed={operationId,identityDigest:offer.identityDigest,contextDigest:offer.contextDigest,purpose:offer.purpose,usage,actualRequests:1,realModelAcceptance:false};
   s.settle(s.ownerCompletionEvidence({operationId,requestDigest,modelUnits:usage.costMicros,runtimeUnits:1,evidenceDigest:hash(observed)}),observed,authorize);
   const validated=proposal.validate(invoked.response.text);
   result=validated.outcome==='VALID'?{outcome:'PROPOSED',proposal:validated.proposal}:{outcome:'INVALID_FORMAT',reason:validated.code};
  }else if(!attempted){const observed={operationId,identityDigest:offer.identityDigest,noDispatchWitnessed:true};s.settle(s.ownerCompletionEvidence({operationId,requestDigest,modelUnits:0,runtimeUnits:0,evidenceDigest:hash(observed)}),observed,()=>{current(a,t,active,headers);return true;});result={outcome:'MODEL_ERROR',reason:'BROKER_DENIAL_NO_DISPATCH'};}
  else result={outcome:'MODEL_ERROR',reason:'PROVIDER_DISPATCH_UNCONFIRMED'};
 }catch{ /* No raw transport error, content, secret or invented zero usage. */ }finally{
  controllers.delete(lifetime);lifetime.abort();busy.delete(a.key);proposalTickets.delete(ticket);
  // The ledger is the only usage truth: a real reserved hold stays UNKNOWN,
  // a settled run reports OBSERVED usage, and a pre-dispatch denial before
  // ANY reservation reports a closed FAILED check — never an invented
  // UNKNOWN load, never a zero-cost "settled" claim, never a retry.
  const heldFinal=s.read(operationId);
  if(!closed){try{current(a,t,active,headers);const held=heldFinal,ok=held?.state==='SETTLED',preDispatch=!held&&result===null;write(a,t,active,{...active.state,grant:null,lastOperation:ok||preDispatch?null:active.state.lastOperation,checks:{...active.state.checks,INFERENCE:{state:ok?'PASS':preDispatch?'FAILED':'UNKNOWN_USAGE',checkedAtMs:Date.now(),identityDigest:offer.identityDigest,reason:ok?t.summary.evidenceClass==='SYNTHETIC_ONLY'?'SYNTHETIC_PROPOSAL_FORMAT_ONLY':'OWNER_BOUND_PROPOSAL_OBSERVED_NOT_MODEL_ACCEPTANCE':preDispatch?'PROPOSAL_PRE_DISPATCH_DENIED':'UNKNOWN_USAGE_RETAINED'}}},headers);}catch{/* Stale/revoked owner cannot write. Existing UNKNOWN remains held. */}}
  if(!result&&!heldFinal)result={outcome:'MODEL_ERROR',reason:'PROPOSAL_PRE_DISPATCH_DENIED'};
 }
 if(!result)result={outcome:'MODEL_ERROR',reason:'MODEL_UNAVAILABLE_NO_RETRY'};
 return {...result,usageState:s.read(operationId)?.state==='SETTLED'?'SETTLED':s.read(operationId)?'UNKNOWN_USAGE_RETAINED':'NO_USAGE_RESERVED',identity:{identityDigest:offer.identityDigest,provider:offer.provider,model:offer.model,routeId:offer.routeId,evidenceClass:offer.evidenceClass}};
}
const owner=Object.freeze({read:projection,select,probe,consent,reconcile,close(){if(closed)return;closed=true;feedbackTickets.clear();compositionTickets.clear();proposalTickets.clear();for(const c of controllers)c.abort();controllers.clear();for(const l of ledgers.values())l.close();ledgers.clear();owned.delete(owner);}});owned.set(owner,{binding:sessions.binding,profiles,attachScopedRoute,attachReference,prepareFeedback,runFeedback,prepareCompositionFeedback,runCompositionFeedback,prepareProposal,runProposal,proposalSession(headers){const a=principal(headers);return Object.freeze({principal:a.p,sessionId:a.sessionId});}});return owner;
}
export function attachSyntheticModelReferenceV1(owner,reference){const native=owned.get(owner);if(!native)fail('MODEL_CONNECTION_OWNER_DENIED');native.attachReference(reference);}
function readLocalAssignment(identity,root,subjectId,digest){
 const deny=()=>{throw Error('BROWSER_BOOTSTRAP_MODEL_ROUTE_DENIED');};
 if(typeof digest!=='string'||!/^[a-f0-9]{64}$/.test(digest))deny();
 const file=join(root,'workspace-model-route-owner-v1.json');
 const read=()=>{const b=readProtectedOwnerSecretFileV1(file);if(b.length>16384||createHash('sha256').update(b).digest('hex')!==digest)deny();return b;};
 let m;try{m=JSON.parse(read());}catch{deny();}
 exact(m,['schemaVersion','tenantId','instanceId','generation','subjectId','purpose','expiresAtMs','port','summary','pricing','productGrant']);
 if(m.schemaVersion!=='pansphaira.workspace-model/local-route-assignment/v1'||m.tenantId!==identity.tenantId||m.instanceId!==identity.instanceId||m.generation!==identity.generation||m.subjectId!==subjectId||m.purpose!=='purpose:ui-view-proposal'||!Number.isSafeInteger(m.expiresAtMs)||m.expiresAtMs<=Date.now()||!Number.isInteger(m.port)||m.port<1024||m.port>65535||m.summary?.authMethod!=='NONE_LOCAL'||m.summary.secretReference!==null)deny();
 // The caller pins bytes, not authority. Reject rather than discard a supplied grant.
 if(m.productGrant!==null||m.pricing!==null)deny();
 const metadata=validateModelConnectionSummaryV1(m.summary);
 return {metadata,port:m.port,stillAssigned:()=>{try{read();return Date.now()<m.expiresAtMs;}catch{return false;}}};
}
// An in-process owner supplies its own scope, target and task-only grant. Never
// derive authority from the selection manifest, the browser or a probe consent.
function invoiceTaskRoute(identity,value){
 const {root,subjectId,digest,readOwner}=exact(value,['root','subjectId','digest','readOwner']);
 const deny=()=>fail('BROWSER_BOOTSTRAP_MODEL_ROUTE_DENIED');
 if(typeof readOwner!=='function'||subjectId!=='owner:local-demo')deny();
 const route=readLocalAssignment(identity,root,subjectId,digest);
 const owner=exact(readOwner(),['tenantId','instanceId','generation','subjectId','manifestDigest','connection']);
 if(owner.tenantId!==identity.tenantId||owner.instanceId!==identity.instanceId||owner.generation!==identity.generation||owner.subjectId!==subjectId||owner.manifestDigest!==digest)deny();
 const connection=structuredClone(owner.connection),grant=connection?.productGrant;
 if(!grant||grant.allowedPurposes?.length!==1||grant.allowedPurposes[0]!=='purpose:ui-view-proposal'||
    !route.metadata.selectable||canonicalJson(connection.summary)!==canonicalJson(route.metadata)||
    connection.target?.localOnly!==true||connection.target.origin!=='http://127.0.0.1:'+route.port||
    (route.metadata.evidenceClass==='SYNTHETIC_ONLY'?connection.pricing!==null:!connection.pricing))deny();
 const pin=hash(owner);
 return {subjectId,connection,stillAssigned(){try{return route.stillAssigned()&&hash(readOwner())===pin;}catch{return false;}}};
}
export function attachOwnerScopedRouteV1(owner,root,subjectId,digest){
 const native=owned.get(owner);if(!native)fail('MODEL_CONNECTION_OWNER_DENIED');
 const {metadata,stillAssigned}=readLocalAssignment(native.binding,root,subjectId,digest);
 const summary=validateModelConnectionSummaryV1({...metadata,availability:{runtime:false,provider:false,auth:false,model:false,functions:false}});
 native.attachScopedRoute(summary,subjectId,digest,stillAssigned);
}
export const isNativeModelConnectionV1=(owner,binding)=>owned.has(owner)&&canonicalJson(owned.get(owner).binding)===canonicalJson(binding);
// These opaque native capabilities are code-owner plumbing, not HTTP fields.
// policy/provider labels copied from this object cannot reproduce its brand.
export function createNativeWorkspaceFeedbackModelV1(owner,binding){if(!isNativeModelConnectionV1(owner,binding))fail('AGENT_NATIVE_MODEL_OWNER_DENIED');const model=Object.freeze({mode:'OWNER_BOUND_PROVIDER',policy:null,providerCall:()=>fail('MODEL_CONNECTION_TASK_ADMISSION_REQUIRED')});feedbackModels.set(model,{owner,binding});return model;}
export const isNativeWorkspaceFeedbackModelV1=(model,binding)=>feedbackModels.has(model)&&isNativeModelConnectionV1(feedbackModels.get(model).owner,binding)&&canonicalJson(feedbackModels.get(model).binding)===canonicalJson(binding);
export function prepareNativeWorkspaceFeedbackV1(model,headers,value){const x=feedbackModels.get(model);if(!x||!isNativeModelConnectionV1(x.owner,x.binding))fail('AGENT_NATIVE_MODEL_OWNER_DENIED');return owned.get(x.owner).prepareFeedback(headers,value);}
export function runNativeWorkspaceFeedbackV1(model,headers,ticket,confirmation,execute,verifyTask){const x=feedbackModels.get(model);if(!x||!isNativeModelConnectionV1(x.owner,x.binding))fail('AGENT_NATIVE_MODEL_OWNER_DENIED');return owned.get(x.owner).runFeedback(headers,ticket,confirmation,execute,verifyTask);}
// The composition model capability owns the actual native574 tool pair; a
// copied label, policy or callback cannot reproduce this brand, and the
// consumer cannot substitute its own catalog: descriptors are revalidated
// against the exact original pair at construction and at settlement.
export function createNativeCompositionFeedbackModelV1(owner,binding){
 if(!isNativeModelConnectionV1(owner,binding))fail('AGENT_NATIVE_MODEL_OWNER_DENIED');
 const comp=createNativeCompositionFeedbackToolsV1();
 if(canonicalJson(comp.tools.map(v=>v.descriptor.name))!==canonicalJson(MODEL_CONNECTION_COMPOSITION_CAPABILITIES_V1)||canonicalJson(comp.bindings.map(v=>v.capabilityId))!==canonicalJson(MODEL_CONNECTION_COMPOSITION_CAPABILITIES_V1))fail('AGENT_NATIVE_COMPOSITION_CAPABILITY_DENIED');
 const model=Object.freeze({mode:'OWNER_BOUND_PROVIDER_COMPOSITION',policy:null,providerCall:()=>fail('MODEL_CONNECTION_TASK_ADMISSION_REQUIRED')});
 compositionModels.set(model,{owner,binding,comp});return model;
}
export const isNativeCompositionFeedbackModelV1=(model,binding)=>compositionModels.has(model)&&isNativeModelConnectionV1(compositionModels.get(model).owner,binding)&&canonicalJson(compositionModels.get(model).binding)===canonicalJson(binding);
export function prepareNativeCompositionFeedbackV1(model,headers,value){const x=compositionModels.get(model);if(!x||!isNativeCompositionFeedbackModelV1(model,x.binding))fail('AGENT_NATIVE_MODEL_OWNER_DENIED');return owned.get(x.owner).prepareCompositionFeedback(headers,value,x.comp);}
export async function runNativeCompositionFeedbackV1(model,headers,ticket,confirmation){const x=compositionModels.get(model);if(!x||!isNativeCompositionFeedbackModelV1(model,x.binding))fail('AGENT_NATIVE_MODEL_OWNER_DENIED');return await owned.get(x.owner).runCompositionFeedback(headers,ticket,confirmation,x.comp);}
// Original #567 B1 proposal-only model capability: an opaque brand over the
// SAME connection owner; copied labels, policies or callbacks cannot reproduce
// it and the consumer cannot substitute its own context or validator brand.
const proposalModels=new WeakMap();
export function createNativeConfigurationProposalModelV1(owner,binding){if(!isNativeModelConnectionV1(owner,binding))fail('AGENT_NATIVE_MODEL_OWNER_DENIED');const model=Object.freeze({mode:'OWNER_BOUND_PROVIDER_PROPOSAL',policy:null,providerCall:()=>fail('MODEL_CONNECTION_TASK_ADMISSION_REQUIRED')});proposalModels.set(model,{owner,binding});return model;}
export const isNativeConfigurationProposalModelV1=(model,binding)=>proposalModels.has(model)&&isNativeModelConnectionV1(proposalModels.get(model).owner,binding)&&canonicalJson(proposalModels.get(model).binding)===canonicalJson(binding);
export function prepareNativeConfigurationProposalV1(model,headers,value,proposal){const x=proposalModels.get(model);if(!x||!isNativeConfigurationProposalModelV1(model,x.binding))fail('AGENT_NATIVE_MODEL_OWNER_DENIED');return owned.get(x.owner).prepareProposal(headers,value,proposal);}
export async function runNativeConfigurationProposalV1(model,headers,ticket,confirmation,proposal){const x=proposalModels.get(model);if(!x||!isNativeConfigurationProposalModelV1(model,x.binding))fail('AGENT_NATIVE_MODEL_OWNER_DENIED');return await owned.get(x.owner).runProposal(headers,ticket,confirmation,proposal);}
// Original #567 B1 session binding: the code-authenticated exact originating
// native565 session behind these headers — the SAME session store, origin,
// lifetime and revocation checks the proposal transport itself enforces.
// A copied label, an absent or a mismatched session claim, a foreign session,
// an expired or logged-out session and a closed owner all fail; the returned
// session identity is derived in code from the authenticated cookie, never
// trusted from a request header alone.
export function authenticateNativeConfigurationProposalSessionV1(model,headers){const x=proposalModels.get(model);if(!x||!isNativeConfigurationProposalModelV1(model,x.binding))fail('AGENT_NATIVE_MODEL_OWNER_DENIED');return owned.get(x.owner).proposalSession(headers);}
