import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {createDecisionProfileV1,qualifyDecisionProfileV1,createDecisionTransportV1,mapDecisionRequestV1,validateDecisionResponseV1,DECISION_PURPOSE_V1,DECISION_REQUEST_SCHEMA_V1,DECISION_RESPONSE_SCHEMA_V1,DECISION_PROFILE_SCHEMA_V1,DECISION_QUALIFICATION_SCHEMA_V1,DECISION_CONSENT_SCHEMA_V1} from '../../src/pan609/decision-transport.mjs';

import {canonicalJson} from '../../dist/packages/contracts/src/canonical-json.js';
const sha=v=>createHash('sha256').update(v).digest('hex');
const now=Date.now();
const profile=createDecisionProfileV1({schemaVersion:DECISION_PROFILE_SCHEMA_V1,profileId:'profile:router-decision-synthetic-v1',provider:'provider:synthetic-decision',model:'model:synthetic-decision-v1',protocol:'OPENAI_CHAT_COMPLETIONS',weightDigest:sha('weights-v1'),runtimeDigest:sha('runtime-v1'),parserDigest:sha('parser-v1'),adapterDigest:sha('adapter-v1'),calibrationRef:'calibration:synthetic-v1'});
const qualification=qualifyDecisionProfileV1(profile,{schemaVersion:DECISION_QUALIFICATION_SCHEMA_V1,outcome:'PASS',identityDigest:profile.profileDigest,probeDigest:sha('probe-v1'),evaluatedAtMs:now-1000,expiresAtMs:now+3600000});
const policy={schemaVersion:'chimpmaera.model/model-access-policy/v1',routes:[{routeId:'route:decision-synthetic',provider:profile.provider,model:profile.model,protocol:profile.protocol,credentialHandle:'credential-handle:synthetic',allowedTenants:['tenant:synthetic-zoo'],allowedPurposes:[DECISION_PURPOSE_V1],optionalFields:[],attachmentMediaTypes:[]}],workloadIdentities:['workload:router-decision'],userIdentities:['user:router-decision'],maxBudget:{maxInputBytes:65536,maxOutputBytes:65536,maxTokens:4096,maxCostMicros:100000,maxRequests:32,timeoutMs:30000}};
const makeTransport=(over={})=>createDecisionTransportV1({profile,qualification,brokerPolicy:policy,mode:'SHADOW',maxQueue:4,maxOutputBytes:8192,maxCostMicros:1000,maxDecisionTtlMs:30000,deadlineMs:2000,...over});
const request=(over={})=>({schemaVersion:DECISION_REQUEST_SCHEMA_V1,requestId:'request:decision-0001',candidateSetId:'candidateset:decision-0001',epoch:1,source:{ownerId:'owner:fixture-609',fixtureId:'fixture:synthetic-609',dataDigest:sha('fixture-bytes'),label:'SYNTHETIC'},audience:{ownerId:'owner:fixture-609',bytes:'synthetic audience bytes'},constraints:{'candidate:aaa':{limit:1},'candidate:bbb':{limit:2}},inputBudget:{maxInputBytes:8192,maxTokens:256,maxCalls:1},candidates:[{candidateId:'candidate:aaa'},{candidateId:'candidate:bbb'}],...over});
const consent=(over={})=>({schemaVersion:DECISION_CONSENT_SCHEMA_V1,fixtureOwnerId:'owner:fixture-609',scope:'ROUTER_DECISION',target:{provider:profile.provider,model:profile.model,routeId:'route:decision-synthetic'},retention:'retention:session-only',epoch:1,expiresAtMs:now+3600000,revoked:false,dataDigest:sha('fixture-bytes'),purposes:[DECISION_PURPOSE_V1],...over});
const call=(transport,req,over={})=>transport.decide(req,{consent:consent(),provider:goodProvider(),routeId:'route:decision-synthetic',tenant:'tenant:synthetic-zoo',operationId:'operation:pan609-0001',signal:new AbortController().signal,...over});
let calls=0;
function goodProvider(mutate){
  return async(input,signal)=>{
    calls++;await new Promise(r=>setTimeout(r,1));
    if(signal.aborted)throw Error('aborted');
    const raw={schemaVersion:DECISION_RESPONSE_SCHEMA_V1,requestId:input.requestId,candidateSetId:input.candidateSetId,epoch:input.epoch,identity:{provider:profile.provider,model:profile.model,weightDigest:profile.weightDigest,runtimeDigest:profile.runtimeDigest,parserDigest:profile.parserDigest,calibrationRef:qualification.calibrationRef,adapterDigest:profile.adapterDigest},decision:{candidateId:input.candidates[0].candidateId,probability:0.42,confidence:null},expiresAtMs:Date.now()+10000};
    return mutate?mutate(raw):raw;
  };
}

test('AC01/AC03 profile is exact-pinned; floating alias and mapper oversize/owner drift denied',()=>{
  const profileArgs=(model)=>({schemaVersion:DECISION_PROFILE_SCHEMA_V1,profileId:'profile:router-decision-synthetic-v1',provider:profile.provider,model,protocol:'OPENAI_CHAT_COMPLETIONS',weightDigest:sha('weights-v1'),runtimeDigest:sha('runtime-v1'),parserDigest:sha('parser-v1'),adapterDigest:sha('adapter-v1'),calibrationRef:'calibration:synthetic-v1'});
  // Bare aliases (no separator) and separated variants are all floating,
  // including token-internal prefixes (foo-latest2, foo-mainline, ...):
  // a floating word need not be the whole suffix or a whole token.
  for(const alias of ['latest','stable','main','default','dev','float','floating','nightly','rolling','auto','latest-v1','stable.1','main_2','latest2','auto1','stable2','mainline','foo-latest','pre-auto','foo-latest2','foo-auto1','foo-stable2','foo-nightly2','foo-mainline','foo-latestx','foo-dev1','foo-rollingx','foo-float2','foo-default1','x-latest','pre-latest']) {
    assert.throws(()=>createDecisionProfileV1(profileArgs('model:'+alias)),/DECISION_PROFILE_DENIED/,'model:'+alias);
  }
  // Pinned, versioned names without a floating token stay qualifiable.
  for(const pinned of ['synthetic-decision-v1','decision-v1-2026','pinned-2026.01','v2-20260101','router.2.1']) {
    assert.equal(createDecisionProfileV1(profileArgs('model:'+pinned)).model,'model:'+pinned);
  }
  const mapped=mapDecisionRequestV1(request());
  assert.equal(mapped.decisionInput.candidates[0].candidateId,'candidate:aaa');
  assert.match(mapped.decisionInput.audience.bytesDigest,/^[a-f0-9]{64}$/);
  assert.throws(()=>mapDecisionRequestV1(request({inputBudget:{maxInputBytes:64,maxTokens:256,maxCalls:1}})),/DECISION_INPUT_OVERSIZE/);
  assert.throws(()=>mapDecisionRequestV1(request({audience:{ownerId:'owner:other',bytes:'x'}})),/DECISION_REQUEST_DENIED/);
  assert.throws(()=>mapDecisionRequestV1(request({constraints:{'candidate:aaa':{limit:1}}})),/DECISION_REQUEST_DENIED/);
  assert.throws(()=>mapDecisionRequestV1({...request(),optionalFields:{temperature:0}}),/DECISION_REQUEST_DENIED/);
});

test('AC06 default-off and qualification binding',async()=>{
  // Default-off is reachable: omit mode and qualification entirely.
  const defaulted=createDecisionTransportV1({profile,brokerPolicy:policy,maxQueue:4,maxOutputBytes:8192,maxCostMicros:1000,maxDecisionTtlMs:30000,deadlineMs:2000});
  assert.equal(defaulted.mode,'OFF');
  calls=0;const rd=await defaulted.decide(request(),{consent:consent(),provider:goodProvider(),routeId:'route:decision-synthetic',tenant:'tenant:synthetic-zoo',operationId:'operation:pan609-0000',signal:new AbortController().signal});
  assert.equal(rd.outcome,'OFF');assert.equal(calls,0);
  // Unknown config keys stay denied even with mode omitted.
  assert.throws(()=>createDecisionTransportV1({profile,brokerPolicy:policy,maxQueue:4,maxOutputBytes:8192,maxCostMicros:1000,maxDecisionTtlMs:30000,deadlineMs:2000,extra:1}),/DECISION_CONFIG_DENIED/);
  const off=createDecisionTransportV1({profile,qualification:null,brokerPolicy:policy,mode:'OFF',maxQueue:4,maxOutputBytes:8192,maxCostMicros:1000,maxDecisionTtlMs:30000,deadlineMs:2000});
  calls=0;const r=await off.decide(request(),{consent:consent(),provider:goodProvider(),routeId:'route:decision-synthetic',tenant:'tenant:synthetic-zoo',operationId:'operation:pan609-0002',signal:new AbortController().signal});
  assert.equal(r.outcome,'OFF');assert.equal(calls,0);
  assert.throws(()=>makeTransport({mode:'ACTIVE',qualification:null}),/DECISION_QUALIFICATION_DENIED/);
  // A qualification whose calibrationRef drifts from the profile is not accepted for non-OFF.
  assert.throws(()=>makeTransport({qualification:{...qualification,calibrationRef:'calibration:other'}}),/DECISION_QUALIFICATION_DENIED/);
  assert.throws(()=>qualifyDecisionProfileV1(profile,{schemaVersion:DECISION_QUALIFICATION_SCHEMA_V1,outcome:'PASS',identityDigest:sha('other'),probeDigest:sha('p'),evaluatedAtMs:now-1,expiresAtMs:now+1000}),/DECISION_QUALIFICATION_DENIED/);
  assert.equal(qualification.calibrationRef,profile.calibrationRef);
});

test('AC04/AC06 shadow positive probe: bound decision, no execution authority',async()=>{
  calls=0;const r=await call(makeTransport(),request());
  assert.equal(r.outcome,'SHADOW');assert.equal(r.decision.candidateId,'candidate:aaa');assert.equal(r.decision.probability,0.42);
  assert.equal(r.executionAuthorized,false);assert.equal(r.rulesAdmissionRequired,true);assert.equal(r.realProviderAcceptance,false);assert.equal(calls,1);
});

test('AC04 validateDecisionResponseV1: exact calibrationRef required, undefined/wrong denied',()=>{
  const raw={schemaVersion:DECISION_RESPONSE_SCHEMA_V1,requestId:'request:decision-0001',candidateSetId:'candidateset:decision-0001',epoch:1,identity:{provider:profile.provider,model:profile.model,weightDigest:profile.weightDigest,runtimeDigest:profile.runtimeDigest,parserDigest:profile.parserDigest,calibrationRef:profile.calibrationRef,adapterDigest:profile.adapterDigest},decision:{candidateId:'candidate:aaa',probability:0.42,confidence:null},expiresAtMs:Date.now()+10000};
  const expected={profile,qualification,requestId:raw.requestId,candidateSetId:raw.candidateSetId,epoch:1,candidateIds:['candidate:aaa','candidate:bbb'],nowMs:Date.now(),maxTtlMs:30000};
  assert.equal(validateDecisionResponseV1(raw,expected).candidateId,'candidate:aaa');
  assert.throws(()=>validateDecisionResponseV1({...raw,identity:{...raw.identity,calibrationRef:undefined}},expected),/DECISION_RESPONSE_DENIED/);
  assert.throws(()=>validateDecisionResponseV1({...raw,identity:{...raw.identity,calibrationRef:'calibration:caller-claimed'}},expected),/DECISION_RESPONSE_DENIED/);
  assert.throws(()=>validateDecisionResponseV1(raw,{...expected,qualification:{...qualification,calibrationRef:'calibration:other'}}),/DECISION_RESPONSE_DENIED/);
  assert.throws(()=>validateDecisionResponseV1(raw,{...expected,qualification:null}),/DECISION_RESPONSE_DENIED/);
});

test('AC02 consent is owner-bound, not a SYNTHETIC label; revoked/mismatched consent exports zero provider bytes',async()=>{
  for(const bad of [consent({revoked:true}),consent({fixtureOwnerId:'owner:attacker'}),consent({dataDigest:sha('other')}),consent({target:{provider:profile.provider,model:profile.model,routeId:'route:other'}}),null]){
    calls=0;const r=await call(makeTransport(),request(),{consent:bad});assert.equal(r.outcome,'DENIED',JSON.stringify(bad));assert.equal(calls,0);
  }
  // Second check (immediately before dispatch) revokes.
  calls=0;let first=true;
  const r=await call(makeTransport(),request(),{recheckConsent:async()=>{first=!first;return first?consent():consent({revoked:true});}});
  assert.equal(r.outcome,'DENIED');assert.equal(calls,0);
});

test('AC04 untrusted answers: wrong set, calibration, weight, candidate and probability formats denied',async()=>{
  const cases=[
    raw=>({...raw,candidateSetId:'candidateset:other'}),
    raw=>({...raw,identity:{...raw.identity,calibrationRef:'calibration:caller-claimed'}}),
    raw=>({...raw,identity:{...raw.identity,weightDigest:sha('new-weights')}}),
    raw=>({...raw,decision:{...raw.decision,candidateId:'candidate:unknown'}}),
    raw=>({...raw,decision:{candidateId:'candidate:aaa',probability:1.5,confidence:null}}),
    raw=>({...raw,decision:{candidateId:'candidate:aaa',probability:0.9,confidence:0.99}}),
    raw=>({...raw,decision:{candidateId:'candidate:aaa',probability:null,confidence:1.0},identity:{...raw.identity,calibrationRef:'calibration:caller-claimed'}}),
  ];
  for(const m of cases){calls=0;const r=await call(makeTransport(),request(),{provider:goodProvider(m)});assert.equal(r.outcome,'DENIED',JSON.stringify(m));assert.equal(calls,1);}
  // High confidence alone never authorizes execution even in ACTIVE.
  const active=await call(makeTransport({mode:'ACTIVE'}),request(),{provider:goodProvider(raw=>({...raw,decision:{candidateId:'candidate:aaa',probability:null,confidence:1.0}}))});
  assert.equal(active.outcome,'ADMITTED');assert.equal(active.executionAuthorized,false);
});

test('AC02 retention is bound to transport expectation and purposes are exactly the decision purpose',async()=>{
  for(const bad of [consent({retention:'retention:permanent'}),consent({purposes:[DECISION_PURPOSE_V1,'purpose:training']}),consent({purposes:[]}),consent({purposes:[DECISION_PURPOSE_V1,DECISION_PURPOSE_V1]})]){
    calls=0;const r=await call(makeTransport(),request(),{consent:bad});assert.equal(r.outcome,'DENIED',JSON.stringify(bad));assert.equal(calls,0);
  }
  // A transport configured for another retention accepts only that exact one.
  const custom=makeTransport({retention:'retention:decision-24h'});
  calls=0;const ok=await call(custom,request(),{consent:consent({retention:'retention:decision-24h'})});assert.equal(ok.outcome,'SHADOW');assert.equal(calls,1);
  calls=0;const mismatch=await call(custom,request(),{consent:consent()});assert.equal(mismatch.outcome,'DENIED');assert.equal(calls,0);
  // Malformed configured retention is rejected at construction.
  assert.throws(()=>makeTransport({retention:'permanent'}),/DECISION_CONFIG_DENIED/);
});

test('AC04 inactive score field must be strictly null; non-null non-number denied, not coerced',()=>{
  const base={schemaVersion:DECISION_RESPONSE_SCHEMA_V1,requestId:'request:decision-0001',candidateSetId:'candidateset:decision-0001',epoch:1,identity:{provider:profile.provider,model:profile.model,weightDigest:profile.weightDigest,runtimeDigest:profile.runtimeDigest,parserDigest:profile.parserDigest,calibrationRef:profile.calibrationRef,adapterDigest:profile.adapterDigest},expiresAtMs:Date.now()+10000};
  const expected={profile,qualification,requestId:base.requestId,candidateSetId:base.candidateSetId,epoch:1,candidateIds:['candidate:aaa','candidate:bbb'],nowMs:Date.now(),maxTtlMs:30000};
  // Reviewer reproductions plus symmetric / other-type variants.
  const bad=[
    {candidateId:'candidate:aaa',probability:0.42,confidence:'high'},
    {candidateId:'candidate:aaa',probability:0.42,confidence:true},
    {candidateId:'candidate:aaa',probability:'0.42',confidence:0.5},
    {candidateId:'candidate:aaa',probability:0.42,confidence:0},
    {candidateId:'candidate:aaa',probability:null,confidence:'0.5'},
    {candidateId:'candidate:aaa',probability:undefined,confidence:0.5},
    {candidateId:'candidate:aaa',probability:0.42,confidence:{}},
    {candidateId:'candidate:aaa',probability:NaN,confidence:null},
    {candidateId:'candidate:aaa',probability:null,confidence:Infinity},
  ];
  for(const decision of bad) assert.throws(()=>validateDecisionResponseV1({...base,decision},expected),/DECISION_RESPONSE_DENIED/,JSON.stringify(decision));
  // Valid forms still pass and keep exactly one score.
  assert.deepEqual(validateDecisionResponseV1({...base,decision:{candidateId:'candidate:aaa',probability:0.42,confidence:null}},expected).probability,0.42);
  assert.deepEqual(validateDecisionResponseV1({...base,decision:{candidateId:'candidate:aaa',probability:null,confidence:0.5}},expected).confidence,0.5);
  // Transport level: malformed inactive field is DENIED after one call.
  return (async()=>{
    const r=await call(makeTransport(),request(),{provider:goodProvider(raw=>({...raw,decision:{candidateId:'candidate:aaa',probability:0.42,confidence:'high'}}))});
    assert.equal(r.outcome,'DENIED');assert.equal(r.decision,null);
  })();
});

test('AC04 probability/confidence -0 is denied',async()=>{
  for(const decision of [{candidateId:'candidate:aaa',probability:-0,confidence:null},{candidateId:'candidate:aaa',probability:null,confidence:-0}]){
    const r=await call(makeTransport(),request(),{provider:goodProvider(raw=>({...raw,decision}))});
    assert.equal(r.outcome,'DENIED',JSON.stringify(decision));
  }
});
test('AC04/AC06 qualification digest, binding and expiry are re-verified at construction, dispatch and response validation',async()=>{
  // Wrong / missing qualificationDigest is not accepted for non-OFF modes.
  assert.throws(()=>makeTransport({qualification:{...qualification,qualificationDigest:sha('wrong')}}),/DECISION_QUALIFICATION_DENIED/);
  const {qualificationDigest:_dropped,...noDigest}=qualification;
  assert.throws(()=>makeTransport({qualification:noDigest}),/DECISION_QUALIFICATION_DENIED/);
  // Tampering any bound field without recomputing the digest fails.
  assert.throws(()=>makeTransport({qualification:{...qualification,probeDigest:sha('other-probe')}}),/DECISION_QUALIFICATION_DENIED/);
  assert.throws(()=>makeTransport({qualification:{...qualification,identityDigest:sha('other-identity')}}),/DECISION_QUALIFICATION_DENIED/);
  // Response validation re-verifies qualification instead of trusting PASS/calibrationRef.
  const raw={schemaVersion:DECISION_RESPONSE_SCHEMA_V1,requestId:'request:decision-0001',candidateSetId:'candidateset:decision-0001',epoch:1,identity:{provider:profile.provider,model:profile.model,weightDigest:profile.weightDigest,runtimeDigest:profile.runtimeDigest,parserDigest:profile.parserDigest,calibrationRef:profile.calibrationRef,adapterDigest:profile.adapterDigest},decision:{candidateId:'candidate:aaa',probability:0.42,confidence:null},expiresAtMs:Date.now()+10000};
  const expected={profile,requestId:raw.requestId,candidateSetId:raw.candidateSetId,epoch:1,candidateIds:['candidate:aaa','candidate:bbb'],nowMs:Date.now(),maxTtlMs:30000};
  assert.throws(()=>validateDecisionResponseV1(raw,{...expected,qualification:{...qualification,qualificationDigest:sha('wrong')}}),/DECISION_RESPONSE_DENIED/);
  assert.throws(()=>validateDecisionResponseV1(raw,{...expected,qualification:{...qualification,expiresAtMs:Date.now()-1}}),/DECISION_RESPONSE_DENIED/);
  assert.throws(()=>validateDecisionResponseV1(raw,{...expected,qualification:{...qualification,expiresAtMs:Date.now()-1},nowMs:Date.now()+1000}),/DECISION_RESPONSE_DENIED/);
  // Expiry after construction: decide() dispatches zero provider bytes.
  const shortLived=qualifyDecisionProfileV1(profile,{schemaVersion:DECISION_QUALIFICATION_SCHEMA_V1,outcome:'PASS',identityDigest:profile.profileDigest,probeDigest:sha('probe-short'),evaluatedAtMs:Date.now()-1000,expiresAtMs:Date.now()+200});
  const t=createDecisionTransportV1({profile,qualification:shortLived,brokerPolicy:policy,mode:'ACTIVE',maxQueue:4,maxOutputBytes:8192,maxCostMicros:1000,maxDecisionTtlMs:30000,deadlineMs:2000});
  await new Promise(r=>setTimeout(r,350));
  calls=0;const r=await call(t,request());assert.equal(r.outcome,'DENIED');assert.equal(r.reason,'DECISION_QUALIFICATION_DENIED');assert.equal(calls,0);
  // Caller-side mutation of the qualification object after construction cannot extend it (snapshot).
  const mutableQ={...qualification};const snap=makeTransport({qualification:mutableQ});
  mutableQ.expiresAtMs=Date.now()-1;mutableQ.qualificationDigest=sha('wrong');
  calls=0;const snapped=await call(snap,request());assert.equal(snapped.outcome,'SHADOW');assert.equal(calls,1);
});

test('AC05 broker admission, 422/429 without retry, deadline UNKNOWN, queue-full and per-entry cancel',async()=>{
  calls=0;const denied=await call(makeTransport(),request(),{tenant:'tenant:other'});assert.equal(denied.outcome,'DENIED');assert.match(denied.reason,/BROKER_ADMISSION_/);assert.equal(calls,0);
  for(const status of [422,429]){let n=0;const r=await call(makeTransport(),request(),{provider:async()=>{n++;const e=new Error('status');e.status=status;throw e;}});assert.equal(r.outcome,'DENIED');assert.equal(n,1);}
  const slow=await call(makeTransport({deadlineMs:50}),request(),{provider:(input,signal)=>new Promise((_,reject)=>{signal.addEventListener('abort',()=>reject(new Error('abort')),{once:true});})});
  assert.equal(slow.outcome,'UNKNOWN');assert.equal(slow.usageState,'UNKNOWN_USAGE_RETAINED');
  // Queue: one in flight, one queued, third rejected; cancelling queued entry spares in-flight.
  const t=makeTransport({maxQueue:1,deadlineMs:2000});
  let release;const blocker=new Promise(r=>{release=r;});
  const first=t.decide(request(),{consent:consent(),provider:async input=>{await blocker;return goodProvider()(input,new AbortController().signal);},routeId:'route:decision-synthetic',tenant:'tenant:synthetic-zoo',operationId:'operation:pan609-0011',signal:new AbortController().signal});
  await new Promise(r=>setTimeout(r,10));
  const c2=new AbortController();
  const second=t.decide(request({requestId:'request:decision-0002'}),{consent:consent(),provider:goodProvider(),routeId:'route:decision-synthetic',tenant:'tenant:synthetic-zoo',operationId:'operation:pan609-0012',signal:c2.signal});
  const third=await t.decide(request({requestId:'request:decision-0003'}),{consent:consent(),provider:goodProvider(),routeId:'route:decision-synthetic',tenant:'tenant:synthetic-zoo',operationId:'operation:pan609-0013',signal:new AbortController().signal});
  assert.equal(third.outcome,'DENIED');assert.equal(third.reason,'DECISION_QUEUE_FULL');
  c2.abort();assert.equal((await second).reason,'DECISION_CANCELLED');
  release();assert.equal((await first).outcome,'SHADOW');
});

test('AC05 provider ignoring AbortSignal: deadline/cancel settle first, late valid answer is inert',async()=>{
  // Provider never listens to the signal and resolves validly after the
  // deadline: the transport must already have settled UNKNOWN/TIMEOUT,
  // not SHADOW with the late decision.
  const validLate=(input,delayMs)=>new Promise(resolve=>setTimeout(()=>resolve({
    schemaVersion:DECISION_RESPONSE_SCHEMA_V1,requestId:input.requestId,candidateSetId:input.candidateSetId,epoch:input.epoch,
    identity:{provider:profile.provider,model:profile.model,weightDigest:profile.weightDigest,runtimeDigest:profile.runtimeDigest,parserDigest:profile.parserDigest,calibrationRef:qualification.calibrationRef,adapterDigest:profile.adapterDigest},
    decision:{candidateId:input.candidates[0].candidateId,probability:0.42,confidence:null},expiresAtMs:Date.now()+10000,
  }),delayMs));
  const started=Date.now();
  const timedOut=await call(makeTransport({deadlineMs:50}),request(),{provider:(input)=>validLate(input,200)});
  assert.ok(Date.now()-started<200,'settled before late provider resolution');
  assert.equal(timedOut.outcome,'UNKNOWN');assert.equal(timedOut.reason,'DECISION_TIMEOUT');
  assert.equal(timedOut.decision,null);assert.equal(timedOut.usageState,'UNKNOWN_USAGE_RETAINED');
  // Caller cancel while a signal-ignoring provider is still pending:
  // the cancel wins, the later valid resolution changes nothing.
  const controller=new AbortController();
  const pending=call(makeTransport({deadlineMs:2000}),request(),{provider:(input)=>validLate(input,120),signal:controller.signal});
  setTimeout(()=>controller.abort(),10);
  const cancelled=await pending;
  assert.equal(cancelled.outcome,'DENIED');assert.equal(cancelled.reason,'DECISION_CANCELLED');
  assert.equal(cancelled.decision,null);
  await new Promise(r=>setTimeout(r,150)); // let the ignored provider resolve; no second effect
});

test('AC03 hand-built profiles with self-computed digest: floating/extra-key/bad-form denied at qualify, transport and response validation',()=>{
  const base={schemaVersion:DECISION_PROFILE_SCHEMA_V1,profileId:'profile:router-decision-synthetic-v1',provider:'provider:synthetic-decision',model:'model:synthetic-decision-v1',protocol:'OPENAI_CHAT_COMPLETIONS',weightDigest:sha('weights-v1'),runtimeDigest:sha('runtime-v1'),parserDigest:sha('parser-v1'),adapterDigest:sha('adapter-v1'),calibrationRef:'calibration:synthetic-v1'};
  const handBuilt=over=>{const id={...base,...over};return {...id,profileDigest:createHash('sha256').update(canonicalJson(id)).digest('hex')};};
  const probeFor=p=>({schemaVersion:DECISION_QUALIFICATION_SCHEMA_V1,outcome:'PASS',identityDigest:p.profileDigest,probeDigest:sha('probe'),evaluatedAtMs:Date.now()-1000,expiresAtMs:Date.now()+3600000});
  const bad=[handBuilt({model:'model:latest'}),handBuilt({model:'model:foo-latest2'}),handBuilt({model:'model:stable'}),handBuilt({extraKey:'x'}),handBuilt({protocol:'UNKNOWN_PROTOCOL'}),handBuilt({weightDigest:'not-hex'}),handBuilt({calibrationRef:'calibration:Bad'}),handBuilt({profileId:'Profile:bad'}),{...handBuilt({}),profileDigest:sha('wrong')}];
  for(const p of bad){
    assert.throws(()=>qualifyDecisionProfileV1(p,probeFor(p)),/DECISION_QUALIFICATION_DENIED/,JSON.stringify(p.model)+' '+('extraKey' in p));
    assert.throws(()=>createDecisionTransportV1({profile:p,brokerPolicy:policy,mode:'OFF',maxQueue:4,maxOutputBytes:8192,maxCostMicros:1000,maxDecisionTtlMs:30000,deadlineMs:2000}),/DECISION_CONFIG_DENIED/);
    // Even with a matching (self-made) qualification, response validation rejects the profile form.
    const q=qualifyDecisionProfileV1(createDecisionProfileV1(base),probeFor(profile));
    const raw={schemaVersion:DECISION_RESPONSE_SCHEMA_V1,requestId:'request:decision-0001',candidateSetId:'candidateset:decision-0001',epoch:1,identity:{provider:p.provider,model:p.model,weightDigest:p.weightDigest,runtimeDigest:p.runtimeDigest,parserDigest:p.parserDigest,calibrationRef:p.calibrationRef,adapterDigest:p.adapterDigest},decision:{candidateId:'candidate:aaa',probability:0.42,confidence:null},expiresAtMs:Date.now()+10000};
    assert.throws(()=>validateDecisionResponseV1(raw,{profile:p,qualification:q,requestId:raw.requestId,candidateSetId:raw.candidateSetId,epoch:1,candidateIds:['candidate:aaa','candidate:bbb'],nowMs:Date.now(),maxTtlMs:30000}),/DECISION_RESPONSE_DENIED/);
  }
  // A digest-correct, exactly-pinned hand-built profile is not over-blocked.
  assert.equal(qualifyDecisionProfileV1(handBuilt({}),probeFor(handBuilt({}))).outcome,'PASS');
});

test('AC05 string provider status 422/429 classified as DENIED without retry',async()=>{
  for(const status of ['422','429']){let n=0;const r=await call(makeTransport(),request(),{provider:async()=>{n++;const e=new Error('status');e.status=status;throw e;}});assert.equal(r.outcome,'DENIED');assert.equal(r.reason,'PROVIDER_'+Number(status));assert.equal(n,1);}
});
