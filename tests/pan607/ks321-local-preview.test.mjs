import test from 'node:test';
import assert from 'node:assert/strict';
import {fixture} from './native-fixture.mjs';
import * as pan from '../../src/pan548/native-context-projection-v1.mjs';

test('one actual own preview → owner-bound local inbox → reopen, with live authority throughout',async()=>{
 const x=await fixture(),other=await fixture();
 try {
  const r=x.preview(), seq=x.snapshot().events.find(e=>e.taskId===r.invocationId&&e.kind==='INTENT_COMPLETED').seq;
  assert.equal(typeof pan.openNativeKs321PreviewV1,'function','missing local KS321 recipient admission');
  const args={projection:x.projection,reader:x.f.reader,ownerSequence:seq,optIn:true};
  const before=x.snapshot().events.map(e=>e.eventDigest);
  await assert.rejects(pan.openNativeKs321PreviewV1({projection:x.projection,reader:x.f.reader,ownerSequence:seq}));
  await assert.rejects(pan.openNativeKs321PreviewV1({...args,optIn:false}));
  await assert.rejects(pan.openNativeKs321PreviewV1({...args,reader:other.f.reader}));
  const open=()=>pan.openNativeKs321PreviewV1(args),a=await open(),h=x.tab.headers;
  assert.throws(()=>a.read(h));
  assert.equal(a.import(h).status,'IMPORTED');
  const b=await open(); const e=b.read(h);
  assert.equal(e.payload.action.taskId,r.invocationId);assert.equal(e.payload.phase,'RESULT_CONFIRMED');assert.equal(e.payload.result.proofRef,r.observation.proof.proofRef);
  assert.equal(e.correlationId,r.observation.runId);assert.equal(e.payload.readbackRef,r.invocationId);assert.equal(e.payload.result.proofKind,'PAN546_PREVIEW_VALIDATED');
  assert.deepEqual(b.import(h),{status:'DUPLICATE',count:1});assert.deepEqual(b.read(h),e);
  assert.deepEqual(x.snapshot().events.map(e=>e.eventDigest),before,'read/import did not redispatch');
  const native=x.projection.previewProducer(h,{schemaVersion:'pansphaira.workspace-context-projection/preview-producer-request/v1',ownerSeq:seq}).fact;
  assert.equal(e.eventId,`pan697:${seq}:${native.eventDigest}`);assert.equal(e.payload.source.sourceTimeMs,native.appendClock.sourceTimeMs);
  assert.deepEqual([e.payload.processFacts,e.payload.grantFacts,e.payload.humanFacts],Array(3).fill('NOT_OBSERVED'));
  for(const forbidden of ['admissionToken','Mach die Karte kleiner','AP-PAN516','sourceBootEpoch','argumentDigest','invoiceAmount','cookie'])assert.ok(!JSON.stringify(e).includes(forbidden));
  await assert.rejects(pan.openNativeKs321PreviewV1({...args,reader:other.f.reader}));
  for(const op of ['import','read']){assert.throws(()=>b[op]({}));assert.throws(()=>b[op](other.tab.headers));assert.throws(()=>b[op](x.f.issue('synthetic:another-reader','reader')));}
  x.preview();const second=x.snapshot().events.at(-1).seq;const c=await pan.openNativeKs321PreviewV1({...args,ownerSequence:second});
  assert.throws(()=>c.import(h));assert.throws(()=>c.read(h));assert.deepEqual(b.read(h),e);
  assert.deepEqual(x.snapshot().constraints,{localOnly:true,noSend:true,personalSave:false,sharedPublish:false});
  x.projection.revoke(h,{schemaVersion:'pansphaira.workspace-context-projection/privacy-revoke/v1'});
  for(const handle of [b,await open()])for(const op of ['import','read'])assert.throws(()=>handle[op](h),/REVOKED/);
 }finally{await other.close();await x.close();}
});

test('v2 native preview: imported/reopened/duplicate single proof metrics, no redispatch, revoke',async()=>{
 const pan2=await import('../../src/pan548/native-context-projection-v2.mjs');
 const x=await fixture(pan2.createNativeWorkspaceContextProjectionV1),projection=x.projection;
 try {
  const r=x.preview(), snapshot=x.snapshot(), ownerSequence=snapshot.events.find(e=>e.taskId===r.invocationId&&e.kind==='INTENT_COMPLETED').seq;
  const args={optIn:true,projection,reader:x.f.reader,ownerSequence};
  const open=()=>pan2.openNativeKs321PreviewV2(args),h=x.tab.headers;
  const a=await open(); assert.throws(()=>a.metrics(h));
  assert.deepEqual(a.import(h),{status:'IMPORTED',count:1});
  const b=await open(),e=b.read(h); assert.equal(e.payload.action.taskId,r.invocationId);
  assert.deepEqual(b.import(h),{status:'DUPLICATE',count:1});
  const expected={schemaVersion:'ks321.single-preview-metrics/v2',eventId:e.eventId,confirmedResults:1,unknownOutcomes:0,duration:{status:'UNKNOWN',value:null,unit:'MILLISECOND',reason:'START_NOT_RECORDED'}};
  assert.deepEqual(b.metrics(h),expected);assert.deepEqual((await open()).metrics(h),expected);
  assert.throws(()=>b.metrics({}));assert.deepEqual(x.snapshot().events,snapshot.events);
  const other=await pan2.openNativeKs321PreviewV2({...args,ownerSequence:ownerSequence+1});
  assert.throws(()=>other.metrics(h));assert.deepEqual(b.metrics(h),expected);
  assert.throws(()=>b.metrics(x.f.issue('synthetic:another-reader','reader')));
  assert.deepEqual(x.snapshot().events,snapshot.events);
  console.log('v2 native source',e.eventId,'IMPORTED → reopen → DUPLICATE count=1 →',JSON.stringify(expected));
  x.projection.revoke(h,{schemaVersion:'pansphaira.workspace-context-projection/privacy-revoke/v1'});
  for(const handle of [b,await open()])assert.throws(()=>handle.metrics(h),/REVOKED/);
 } finally {await x.close();}
});
