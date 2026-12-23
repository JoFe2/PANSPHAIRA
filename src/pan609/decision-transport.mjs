// PAN #609: optional, default-off ROUTER-DECISION transport.
// Separate versioned decision protocol beside the generative chat/tool
// protocols of #565/#575. It is NOT carried in optionalFields: the decision
// input is a closed, versioned envelope (DECISION_REQUEST_SCHEMA_V1) and the
// provider answer must be a closed DECISION_RESPONSE_SCHEMA_V1 envelope.
// Admission reuses the EXISTING ModelAccessBroker policy guard
// (guardModelRequestV1: route/tenant/purpose/budget) before any dispatch.
// Secret custody, egress pinning and the persistent cost ledger stay with
// the #565/#529 owner; this module accepts only a host-bound provider
// callback and never opens a socket, reads a credential, retries, or falls
// back to another provider. A delivered transport is not activation:
// mode defaults to OFF, SHADOW never authorizes execution, and even an
// ACTIVE readback keeps executionAuthorized:false -- RULES admission,
// decided elsewhere, remains authoritative.
import {createHash} from 'node:crypto';
import {canonicalJson} from '../../dist/packages/contracts/src/canonical-json.js';
import {guardModelRequestV1} from '../../dist/packages/contracts/src/model-access-broker.js';

export const DECISION_REQUEST_SCHEMA_V1='pansphaira.router-decision/request/v1';
export const DECISION_RESPONSE_SCHEMA_V1='pansphaira.router-decision/response/v1';
export const DECISION_PROFILE_SCHEMA_V1='pansphaira.router-decision/profile/v1';
export const DECISION_QUALIFICATION_SCHEMA_V1='pansphaira.router-decision/qualification/v1';
export const DECISION_CONSENT_SCHEMA_V1='pansphaira.router-decision/consent/v1';
export const DECISION_PURPOSE_V1='purpose:router-decision';
export const DECISION_WORKLOAD_V1='workload:router-decision';
export const DECISION_USER_V1='user:router-decision';
export const DECISION_RETENTION_V1='retention:session-only';

const fail=(c='DECISION_DENIED')=>{throw Error(c);};
const hash=v=>createHash('sha256').update(Buffer.isBuffer(v)?v:typeof v==='string'?v:canonicalJson(v)).digest('hex');
const isHex64=v=>typeof v==='string'&&/^[a-f0-9]{64}$/.test(v);
const isId=(v,prefix)=>typeof v==='string'&&new RegExp(`^${prefix}:[a-z0-9][a-z0-9._-]{2,63}$`).test(v);
const exact=(v,keys)=>v!==null&&typeof v==='object'&&!Array.isArray(v)&&canonicalJson(Object.keys(v).sort())===canonicalJson([...keys].sort());
const bounded=(v,min,max)=>Number.isSafeInteger(v)&&v>=min&&v<=max;
function freeze(v){if(v&&typeof v==='object'){for(const c of Object.values(v))freeze(c);Object.freeze(v);}return v;}
function dataOnly(v,depth=0){
  if(depth>12)fail('DECISION_INPUT_DENIED');
  if(v===null||typeof v==='string'||typeof v==='boolean')return true;
  if(typeof v==='number')return Number.isFinite(v)&&!Object.is(v,-0);
  if(Array.isArray(v))return v.length<=32&&v.every(x=>dataOnly(x,depth+1));
  if(v&&typeof v==='object'&&Object.getPrototypeOf(v)===Object.prototype){
    const ds=Object.getOwnPropertyDescriptors(v);
    return Reflect.ownKeys(ds).every(k=>typeof k==='string'&&'value'in ds[k]&&!ds[k].get&&!ds[k].set&&dataOnly(ds[k].value,depth+1));
  }
  return false;
}
function bytesOf(v){
  if(typeof v==='string')return Buffer.from(v,'utf8');
  if(Buffer.isBuffer(v))return v;
  if(v instanceof Uint8Array)return Buffer.from(v);
  fail('DECISION_INPUT_DENIED');
}
// Floating aliases are never qualified: every separator-delimited token
// that starts with a floating word is floating (latest2, auto1, stable2,
// nightly2, mainline, latestx, foo-latest2). Checking only the whole
// suffix, or exact token equality, misses token-internal prefixes.
const FLOATING_WORDS=['latest','float','floating','default','stable','main','dev','nightly','rolling','auto'];
function isFloatingModelSuffix(suffix){
  const s=String(suffix).toLowerCase();
  return s.split(/[._-]/).some(t=>FLOATING_WORDS.some(w=>t.startsWith(w)));
}

// Exact profile identity, without digest. This is the single source of
// truth for profile form: every entry point that accepts a caller-supplied
// profile (create, qualify, transport construction, response validation)
// must enforce it, not merely recompute profileDigest. A digest is
// self-computable, so digest agreement alone proves nothing about form,
// protocol, hex formats, calibrationRef format or floating aliases.
function isValidProfileIdentity(v){
  if(!exact(v,['schemaVersion','profileId','provider','model','protocol','weightDigest','runtimeDigest','parserDigest','adapterDigest','calibrationRef']))return false;
  return v.schemaVersion===DECISION_PROFILE_SCHEMA_V1&&isId(v.profileId,'profile')&&isId(v.provider,'provider')&&isId(v.model,'model')
    &&['OPENAI_CHAT_COMPLETIONS','OPENAI_RESPONSES','ANTHROPIC_MESSAGES'].includes(v.protocol)
    &&isHex64(v.weightDigest)&&isHex64(v.runtimeDigest)&&isHex64(v.parserDigest)&&isHex64(v.adapterDigest)
    &&typeof v.calibrationRef==='string'&&/^calibration:[a-z0-9][a-z0-9._-]{2,63}$/.test(v.calibrationRef)
    &&!isFloatingModelSuffix(v.model.slice('model:'.length));
}
// Full profile check including the digest over the exact identity fields.
function checkProfileV1(profile){
  if(!profile||typeof profile!=='object'||Array.isArray(profile)||!isHex64(profile.profileDigest)
    ||!exact(profile,['schemaVersion','profileId','provider','model','protocol','weightDigest','runtimeDigest','parserDigest','adapterDigest','calibrationRef','profileDigest']))return false;
  const {profileDigest,...identity}=profile;
  return isValidProfileIdentity(identity)&&hash(identity)===profileDigest;
}

export function createDecisionProfileV1(value){
  if(!isValidProfileIdentity(value))fail('DECISION_PROFILE_DENIED');
  return freeze({...value,profileDigest:hash(value)});
}

// Re-verify a qualification at the moment of use: exact shape, digest
// recomputed over every bound field (identity, probe, window, calibration),
// identity bound to this profile, and (when required) still unexpired.
// A caller-supplied qualificationDigest, calibrationRef or PASS flag alone
// is never trusted. Returns a frozen snapshot, or null when invalid.
function checkQualificationV1(q,profile,nowMs,requireUnexpired){
  if(!checkProfileV1(profile))return null;
  if(!exact(q,['schemaVersion','outcome','identityDigest','probeDigest','evaluatedAtMs','expiresAtMs','calibrationRef','qualificationDigest'])
    ||q.schemaVersion!==DECISION_QUALIFICATION_SCHEMA_V1||q.outcome!=='PASS'||q.identityDigest!==profile.profileDigest
    ||!isHex64(q.probeDigest)||!isHex64(q.qualificationDigest)||q.calibrationRef!==profile.calibrationRef
    ||!bounded(q.evaluatedAtMs,1,Number.MAX_SAFE_INTEGER)||!bounded(q.expiresAtMs,1,Number.MAX_SAFE_INTEGER)
    ||q.expiresAtMs<=q.evaluatedAtMs||(requireUnexpired&&q.expiresAtMs<=nowMs))return null;
  const {qualificationDigest,...bound}=q;
  if(hash(bound)!==qualificationDigest)return null;
  return freeze({...bound,qualificationDigest});
}

// QUALIFY binds a caller-supplied, host-observed probe result to the exact
// profile identity. It mints no provider acceptance and no execution right;
// a probe digest for a different profile identity does not qualify this one.
export function qualifyDecisionProfileV1(profile,probe){
  // Enforce exact profile form + floating/protocol/hex/calibration checks
  // here, not only in createDecisionProfileV1: a hand-built profile with a
  // self-computed profileDigest must not be qualifiable.
  if(!checkProfileV1(profile))fail('DECISION_QUALIFICATION_DENIED');
  const {profileDigest,...identity}=profile;
  if(!exact(probe,['schemaVersion','outcome','identityDigest','probeDigest','evaluatedAtMs','expiresAtMs'])
    ||probe.schemaVersion!==DECISION_QUALIFICATION_SCHEMA_V1||probe.outcome!=='PASS'||probe.identityDigest!==profileDigest||!isHex64(probe.probeDigest)
    ||!bounded(probe.evaluatedAtMs,1,Number.MAX_SAFE_INTEGER)||!bounded(probe.expiresAtMs,1,Number.MAX_SAFE_INTEGER)||probe.expiresAtMs<=probe.evaluatedAtMs)fail('DECISION_QUALIFICATION_DENIED');
  // Bind the qualification to the profile's exact calibrationRef: a caller
  // claim or a bare probe cannot substitute a different calibration.
  const bound={...probe,calibrationRef:identity.calibrationRef};
  return freeze({...bound,qualificationDigest:hash(bound)});
}

export function checkDecisionConsentV1(consent,expected){
  // expected: {source:{ownerId,dataDigest}, target:{provider,model,routeId}, epoch, nowMs, retention?}
  // Retention is bound to an expectation, never merely format-checked: the
  // transport supplies its configured retention (default
  // DECISION_RETENTION_V1); a consent for any other retention is denied.
  // Purposes must be exactly the decision purpose -- no extra purpose
  // (e.g. training) may ride along via an `includes` check.
  if(!exact(consent,['schemaVersion','fixtureOwnerId','scope','target','retention','epoch','expiresAtMs','revoked','dataDigest','purposes'])
    ||consent.schemaVersion!==DECISION_CONSENT_SCHEMA_V1||!expected)return {ok:false,reason:'CONSENT_SHAPE_DENIED'};
  const {source,target,epoch,nowMs}=expected;
  const expectedRetention=typeof expected.retention==='string'&&expected.retention?expected.retention:DECISION_RETENTION_V1;
  if(consent.revoked!==false||consent.fixtureOwnerId!==source?.ownerId||consent.dataDigest!==source?.dataDigest
    ||!exact(consent.target,['provider','model','routeId'])||consent.target.provider!==target?.provider||consent.target.model!==target?.model||consent.target.routeId!==target?.routeId
    ||consent.scope!=='ROUTER_DECISION'||consent.epoch!==epoch||!isHex64(consent.dataDigest)
    ||consent.retention!==expectedRetention
    ||!Array.isArray(consent.purposes)||consent.purposes.length!==1||consent.purposes[0]!==DECISION_PURPOSE_V1
    ||!bounded(consent.expiresAtMs,1,Number.MAX_SAFE_INTEGER)||consent.expiresAtMs<=nowMs)return {ok:false,reason:'CONSENT_DENIED'};
  return {ok:true,reason:null};
}

export function mapDecisionRequestV1(request){
  if(!exact(request,['schemaVersion','requestId','candidateSetId','epoch','source','audience','constraints','inputBudget','candidates']))fail('DECISION_REQUEST_DENIED');
  if(request.schemaVersion!==DECISION_REQUEST_SCHEMA_V1||!isId(request.requestId,'request')||!isId(request.candidateSetId,'candidateset')
    ||!bounded(request.epoch,1,Number.MAX_SAFE_INTEGER)||!exact(request.source,['ownerId','fixtureId','dataDigest','label'])
    ||!isId(request.source.ownerId,'owner')||!isId(request.source.fixtureId,'fixture')||!isHex64(request.source.dataDigest)
    ||typeof request.source.label!=='string'
    ||!exact(request.audience,['ownerId','bytes'])||!isId(request.audience.ownerId,'owner')||request.audience.ownerId!==request.source.ownerId
    ||!exact(request.inputBudget,['maxInputBytes','maxTokens','maxCalls'])||!bounded(request.inputBudget.maxInputBytes,64,262144)
    ||!bounded(request.inputBudget.maxTokens,1,4096)||request.inputBudget.maxCalls!==1
    ||!Array.isArray(request.candidates)||request.candidates.length<1||request.candidates.length>8)fail('DECISION_REQUEST_DENIED');
  const seen=new Set();
  for(const c of request.candidates){
    if(!exact(c,['candidateId'])||!isId(c.candidateId,'candidate')||seen.has(c.candidateId))fail('DECISION_REQUEST_DENIED');
    seen.add(c.candidateId);
  }
  if(!request.constraints||typeof request.constraints!=='object'||Array.isArray(request.constraints)||!dataOnly(request.constraints)
    ||canonicalJson(Object.keys(request.constraints).sort())!==canonicalJson([...seen].sort()))fail('DECISION_REQUEST_DENIED');
  const audienceBytes=bytesOf(request.audience.bytes);
  const decisionInput=freeze({
    schemaVersion:DECISION_REQUEST_SCHEMA_V1,requestId:request.requestId,candidateSetId:request.candidateSetId,epoch:request.epoch,
    source:{ownerId:request.source.ownerId,fixtureId:request.source.fixtureId,dataDigest:request.source.dataDigest},
    audience:{ownerId:request.audience.ownerId,bytesDigest:hash(audienceBytes)},
    candidates:request.candidates.map(c=>({candidateId:c.candidateId,constraintDigest:hash(request.constraints[c.candidateId])})),
    inputBudget:{...request.inputBudget},
  });
  const bytes=Buffer.byteLength(canonicalJson(decisionInput),'utf8');
  if(bytes>request.inputBudget.maxInputBytes)fail('DECISION_INPUT_OVERSIZE');
  return freeze({decisionInput,inputBytes:bytes,inputDigest:hash(decisionInput)});
}

export function validateDecisionResponseV1(raw,expected){
  // expected: {profile, qualification, requestId, candidateSetId, epoch, candidateIds, nowMs, maxTtlMs}
  const deny=()=>fail('DECISION_RESPONSE_DENIED');
  if(!exact(raw,['schemaVersion','requestId','candidateSetId','epoch','identity','decision','expiresAtMs']))deny();
  if(raw.schemaVersion!==DECISION_RESPONSE_SCHEMA_V1||raw.requestId!==expected.requestId||raw.candidateSetId!==expected.candidateSetId||raw.epoch!==expected.epoch
    ||!bounded(raw.expiresAtMs,1,Number.MAX_SAFE_INTEGER)||raw.expiresAtMs<=expected.nowMs||raw.expiresAtMs>expected.nowMs+expected.maxTtlMs)deny();
  if(!exact(raw.identity,['provider','model','weightDigest','runtimeDigest','parserDigest','calibrationRef','adapterDigest']))deny();
  const p=expected.profile,q=expected.qualification;
  if(!checkProfileV1(p))deny();
  // Qualification must be re-verified at response time, not merely present:
  // digest recomputed, bound to this profile, and unexpired at nowMs.
  const verifiedQ=checkQualificationV1(q,p,expected.nowMs,true);
  if(!verifiedQ)deny();
  if(raw.identity.provider!==p.provider||raw.identity.model!==p.model||raw.identity.weightDigest!==p.weightDigest
    ||raw.identity.runtimeDigest!==p.runtimeDigest||raw.identity.parserDigest!==p.parserDigest||raw.identity.adapterDigest!==p.adapterDigest
    ||raw.identity.calibrationRef!==p.calibrationRef)deny();
  if(!exact(raw.decision,['candidateId','probability','confidence']))deny();
  // Exactly one score field must be a number in [0,1]; the other must be
  // strictly null. A non-null non-number in the inactive field (string,
  // boolean, undefined, object, ...) is a format violation, not absence:
  // it must be denied, never silently coerced to null.
  const hasP=typeof raw.decision.probability==='number',hasC=typeof raw.decision.confidence==='number';
  const validScore=v=>Number.isFinite(v)&&!Object.is(v,-0)&&v>=0&&v<=1;
  if(!((hasP&&raw.decision.confidence===null&&validScore(raw.decision.probability))
    ||(hasC&&raw.decision.probability===null&&validScore(raw.decision.confidence)))
    ||!expected.candidateIds.includes(raw.decision.candidateId))deny();
  return freeze({candidateId:raw.decision.candidateId,probability:hasP?raw.decision.probability:null,confidence:hasC?raw.decision.confidence:null,expiresAtMs:raw.expiresAtMs,identity:freeze({...raw.identity})});
}

export function createDecisionTransportV1(config){
  // mode and qualification are optional: omitting mode defaults to OFF and
  // an OFF transport needs no qualification. Extra/unknown keys stay denied.
  const CONFIG_KEYS=['profile','qualification','brokerPolicy','mode','retention','maxQueue','maxOutputBytes','maxCostMicros','maxDecisionTtlMs','deadlineMs'];
  if(!config||typeof config!=='object'||Array.isArray(config)||Object.keys(config).some(k=>!CONFIG_KEYS.includes(k))
    ||!CONFIG_KEYS.filter(k=>!['mode','qualification','retention'].includes(k)).every(k=>k in config))fail('DECISION_CONFIG_DENIED');
  const {profile,brokerPolicy}=config;
  if(!checkProfileV1(profile))fail('DECISION_CONFIG_DENIED');
  if(!brokerPolicy||typeof brokerPolicy!=='object')fail('DECISION_CONFIG_DENIED');
  const mode=config.mode??'OFF';
  if(!['OFF','SHADOW','ACTIVE'].includes(mode))fail('DECISION_CONFIG_DENIED');
  if(config.retention!==undefined&&(typeof config.retention!=='string'||!/^retention:[a-z0-9-]{3,32}$/.test(config.retention)))fail('DECISION_CONFIG_DENIED');
  const retention=config.retention??DECISION_RETENTION_V1;
  if(!bounded(config.maxQueue,1,16)||!bounded(config.maxOutputBytes,64,262144)||!bounded(config.maxCostMicros,0,1000000000)
    ||!bounded(config.maxDecisionTtlMs,1000,300000)||!bounded(config.deadlineMs,1,30000))fail('DECISION_CONFIG_DENIED');
  // Snapshot a re-verified qualification; later caller-side mutation of the
  // passed object cannot extend it. Non-OFF modes require a currently valid
  // one; OFF may omit it, but a supplied one must still be digest-valid.
  let qualification;
  if(config.qualification!==undefined&&config.qualification!==null){
    qualification=checkQualificationV1(config.qualification,profile,Date.now(),mode!=='OFF');
    if(!qualification)fail('DECISION_QUALIFICATION_DENIED');
  }else if(mode!=='OFF')fail('DECISION_QUALIFICATION_DENIED');
  const queue=[];
  let inFlight=0,providerCalls=0;
  const readback=(outcome,reason,extra={})=>freeze({schemaVersion:'pansphaira.router-decision/readback/v1',outcome,reason,decision:null,usageState:outcome==='ADMITTED'||outcome==='SHADOW'?'OBSERVED':'NO_DISPATCH',providerCalls,executionAuthorized:false,rulesAdmissionRequired:true,realProviderAcceptance:false,identity:freeze({profileId:profile.profileId,provider:profile.provider,model:profile.model,weightDigest:profile.weightDigest,runtimeDigest:profile.runtimeDigest,parserDigest:profile.parserDigest,calibrationRef:profile.calibrationRef,adapterDigest:profile.adapterDigest,profileDigest:profile.profileDigest}),...extra});

  async function run(entry){
    const {request,consent,provider,recheckConsent,signal}=entry;
    // Re-verify qualification at dispatch time: expiry or tampering since
    // construction yields zero provider bytes.
    if(mode!=='OFF'&&!checkQualificationV1(qualification,profile,Date.now(),true))
      return readback('DENIED','DECISION_QUALIFICATION_DENIED',{requestId:request.requestId,candidateSetId:request.candidateSetId});
    // Second, purpose-bound consent check immediately before dispatch.
    // Re-evaluate from the (possibly re-read) consent; a SYNTHETIC label on
    // the caller request is never consulted as provenance.
    const currentConsent=recheckConsent?await recheckConsent():consent;
    const check=checkDecisionConsentV1(currentConsent,{source:request.source,target:{provider:profile.provider,model:profile.model,routeId:entry.routeId},epoch:request.epoch,nowMs:Date.now(),retention});
    if(!check.ok)return readback('DENIED',check.reason,{requestId:request.requestId,candidateSetId:request.candidateSetId});
    const guarded=guardModelRequestV1({
      schemaVersion:'chimpmaera.model/model-request/v1',workloadIdentity:DECISION_WORKLOAD_V1,userIdentity:DECISION_USER_V1,
      tenant:entry.tenant,purpose:DECISION_PURPOSE_V1,delegationDigest:entry.mapped.inputDigest,operationId:entry.operationId,
      correlationId:'correlation:'+entry.operationId.slice(10),routeId:entry.routeId,provider:profile.provider,model:profile.model,
      protocol:profile.protocol,dataClassification:'PUBLIC',trustClass:'UNTRUSTED_AGENT_INPUT',
      text:canonicalJson(entry.mapped.decisionInput),attachments:[],tools:[],
      structuredOutput:{name:'pansphaira-router-decision/v1',schema:{type:'object'},strict:true},optionalFields:{},
      budget:{maxInputBytes:request.inputBudget.maxInputBytes,maxOutputBytes:config.maxOutputBytes,maxTokens:request.inputBudget.maxTokens,maxCostMicros:config.maxCostMicros,maxRequests:1,timeoutMs:config.deadlineMs},
    },brokerPolicy);
    if(guarded.outcome!=='ALLOW')return readback('DENIED','BROKER_ADMISSION_'+guarded.outcome,{requestId:request.requestId,candidateSetId:request.candidateSetId});
    if(signal.aborted)return readback('DENIED','DECISION_CANCELLED',{requestId:request.requestId,candidateSetId:request.candidateSetId});
    providerCalls++;entry.dispatched=true;
    const controller=new AbortController();
    const onAbort=()=>controller.abort();
    signal.addEventListener('abort',onAbort,{once:true});
    const timer=setTimeout(()=>{entry.timedOut=true;controller.abort('DECISION_DEADLINE');},config.deadlineMs);
    let raw;
    try{
      raw=await new Promise((resolve,reject)=>{
        let done=false;const finish=(err,val)=>{if(done)return;done=true;err?reject(err):resolve(val);};
        controller.signal.addEventListener('abort',()=>finish(Error(controller.signal.reason==='DECISION_DEADLINE'?'DECISION_DEADLINE':'DECISION_CANCELLED')),{once:true});
        Promise.resolve(provider(entry.mapped.decisionInput,controller.signal)).then(v=>finish(null,v),e=>finish(e));
      });
    }catch(e){
      clearTimeout(timer);signal.removeEventListener('abort',onAbort);
      if(entry.timedOut)return readback('UNKNOWN','DECISION_TIMEOUT',{requestId:request.requestId,candidateSetId:request.candidateSetId,usageState:'UNKNOWN_USAGE_RETAINED'});
      if(signal.aborted)return readback('DENIED','DECISION_CANCELLED',{requestId:request.requestId,candidateSetId:request.candidateSetId,usageState:'UNKNOWN_USAGE_RETAINED'});
      const rawStatus=e?.status??e?.statusCode;
      const status=typeof rawStatus==='string'&&/^\d+$/.test(rawStatus)?Number(rawStatus):rawStatus;
      if([422,429].includes(status))return readback('DENIED','PROVIDER_'+status,{requestId:request.requestId,candidateSetId:request.candidateSetId,usageState:'UNKNOWN_USAGE_RETAINED'});
      return readback('UNKNOWN','DECISION_UNKNOWN',{requestId:request.requestId,candidateSetId:request.candidateSetId,usageState:'UNKNOWN_USAGE_RETAINED'});
    }
    clearTimeout(timer);signal.removeEventListener('abort',onAbort);
    // Late answers are inert: deadline or caller cancel already settled.
    if(signal.aborted||Date.now()-entry.startedAtMs>config.deadlineMs)return readback('UNKNOWN','DECISION_LATE_IGNORED',{requestId:request.requestId,candidateSetId:request.candidateSetId,usageState:'UNKNOWN_USAGE_RETAINED'});
    let decision;
    try{decision=validateDecisionResponseV1(raw,{profile,qualification,requestId:request.requestId,candidateSetId:request.candidateSetId,epoch:request.epoch,candidateIds:request.candidates.map(c=>c.candidateId),nowMs:Date.now(),maxTtlMs:config.maxDecisionTtlMs});}
    catch{return readback('DENIED','DECISION_RESPONSE_DENIED',{requestId:request.requestId,candidateSetId:request.candidateSetId,usageState:'UNKNOWN_USAGE_RETAINED'});}
    return readback(mode==='ACTIVE'?'ADMITTED':'SHADOW',mode==='ACTIVE'?'DECISION_ADMITTED_NOT_EXECUTED':'DECISION_SHADOW_ONLY',{requestId:request.requestId,candidateSetId:request.candidateSetId,decision});
  }
  function pump(){
    if(inFlight||!queue.length)return;
    const entry=queue.shift();inFlight++;
    entry.promise.then(()=>{inFlight--;pump();},()=>{inFlight--;pump();});
    (async()=>{
      try{entry.resolve(await run(entry));}catch{entry.resolve(readback('UNKNOWN','DECISION_UNKNOWN',{usageState:'UNKNOWN_USAGE_RETAINED'}));}
    })();
  }
  function decide(request,options){
    if(mode==='OFF')return Promise.resolve(readback('OFF','TRANSPORT_DISABLED',{requestId:request?.requestId??null,candidateSetId:request?.candidateSetId??null}));
    if(!exact(options??{},['consent','provider','routeId','tenant','operationId','recheckConsent','signal'])&&!exact(options??{},['consent','provider','routeId','tenant','operationId','signal']))fail('DECISION_CALL_DENIED');
    if(typeof options.provider!=='function'||typeof options.routeId!=='string'||typeof options.tenant!=='string'||typeof options.operationId!=='string'
      ||!(options.signal instanceof AbortSignal)||(options.recheckConsent!==undefined&&typeof options.recheckConsent!=='function'))fail('DECISION_CALL_DENIED');
    if(options.signal.aborted)return Promise.resolve(readback('DENIED','DECISION_CANCELLED'));
    let mapped;
    try{mapped=mapDecisionRequestV1(request);}catch(e){return Promise.resolve(readback('DENIED',e.message||'DECISION_INPUT_DENIED'));}
    // First consent check: before sampling/mapping dispatch, zero provider bytes.
    const first=checkDecisionConsentV1(options.consent,{source:request.source,target:{provider:profile.provider,model:profile.model,routeId:options.routeId},epoch:request.epoch,nowMs:Date.now(),retention});
    if(!first.ok)return Promise.resolve(readback('DENIED',first.reason,{requestId:request.requestId,candidateSetId:request.candidateSetId}));
    if(queue.length>=config.maxQueue)return Promise.resolve(readback('DENIED','DECISION_QUEUE_FULL',{requestId:request.requestId,candidateSetId:request.candidateSetId}));
    let resolve;const promise=new Promise(r=>{resolve=r;});
    const entry={request,consent:options.consent,provider:options.provider,recheckConsent:options.recheckConsent,signal:options.signal,routeId:options.routeId,tenant:options.tenant,operationId:options.operationId,mapped,startedAtMs:Date.now(),dispatched:false,timedOut:false,promise,resolve};
    // Per-entry cancel only removes this batch; queued siblings are untouched.
    options.signal.addEventListener('abort',()=>{
      const i=queue.indexOf(entry);if(i>=0){queue.splice(i,1);resolve(readback('DENIED','DECISION_CANCELLED',{requestId:request.requestId,candidateSetId:request.candidateSetId}));}
    },{once:true});
    queue.push(entry);pump();
    return promise;
  }
  return freeze({mode,profileDigest:profile.profileDigest,decide,queueStats:()=>freeze({queued:queue.length,inFlight,providerCalls})});
}
