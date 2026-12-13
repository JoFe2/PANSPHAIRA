import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fixture} from './native-fixture.mjs';
import * as pan from '../../src/pan548/native-context-projection-v2.mjs';

test('original tab confirms one imported receipt for one current H02 session',async t=>{
 const x=await fixture(pan.createNativeWorkspaceContextProjectionV1), root=mkdtempSync(join(tmpdir(),'ks321-bind-'));
 try {
  const r=x.preview(),ownerSequence=x.snapshot().events.find(e=>e.taskId===r.invocationId&&e.kind==='INTENT_COMPLETED').seq;
  const options={optIn:true,projection:x.projection,reader:x.f.reader,ownerSequence};
  const source=x.tab.headers,inbox=await pan.openNativeKs321PreviewV2(options);
  inbox.import(source);const eventId=inbox.read(source).eventId;
  const {createKs321ReceiverOwnerV1}=await import('../../src/pan548/ks321-receiver-owner-v1.mjs');
  const origin='https://127.0.0.1:4443',routeBinding={schemaVersion:'pansphaira.hosted-origin-session/protected-route-binding/v1',componentId:'kaleidosphere-bi-control',entrypointPath:'services/bi-control/src/server.mjs',sourceCommit:'67c611c6b523d8d8ee329a65f8a00a589de81e1e',sourceTree:'a'.repeat(40),entrypointSha256:'8b4e3bed4aec797dd4d556148c48530736fe991fa25cfaae1412c8b97319eda1',runtime:{name:'node',version:process.version.slice(1)},instanceId:'ks293-control-shape',tenantId:'tenant-a',generation:1};
  const owner=createKs321ReceiverOwnerV1({optIn:true,origin,routeBinding,stateRoot:root});
  t.mock.timers.enable({apis:['Date'],now:Date.now()});
  const issue=ttl=>{const s=owner.sessions.issueOwnerSession({subjectId:'synthetic-network-reader',role:'reader',expiresAtMs:Date.now()+ttl});return {origin,cookie:s.cookieHeader,'x-pan527-csrf':s.csrf};};
  const a=issue(300000),b=issue(1000),w=owner.sessions.attestReceiverSession(a),wb=owner.sessions.attestReceiverSession(b);
  const claim=()=>owner.prepare(a,w),claimB=()=>owner.prepare(b,wb);
  assert.deepEqual(owner.sessions.authenticate(a),owner.sessions.authenticate(b));
  const o={...options,sessions:x.f.sessions,contextSelection:x.f.context,eventId};
  assert.throws(()=>owner.prepare(b,w),/RECEIVER_SESSION_DENIED/);
  await assert.rejects(owner.bind({...o,eventId:eventId.slice(0,-1)+(eventId.endsWith('0')?'1':'0')},source,claim()),/RECEIPT_DENIED/);
  await assert.rejects(owner.bind(o,x.f.tab(source).headers,claim()));
  await assert.rejects(owner.bind(o,x.f.tab(x.f.issue()).headers,claim()));
  await assert.rejects(owner.bind(o,{...source,'x-pan527-csrf':''},claim()),/CSRF_DENIED/);
  const one=claim(),handle=await owner.bind(o,source,one),short=await owner.bind(o,source,claimB());
  await assert.rejects(owner.bind(o,source,one),/CLAIM_DENIED/);
  assert.deepEqual(handle.read(a),inbox.read(source));
  assert.deepEqual(handle.metrics(a),inbox.metrics(source));
  assert.throws(()=>handle.read(b),/RECEIVER_SESSION_DENIED/);
  assert.throws(()=>handle.metrics(b),/RECEIVER_SESSION_DENIED/);
  assert.equal(short.metrics(b).eventId,eventId);t.mock.timers.tick(1000);
  assert.throws(()=>short.metrics(b),/SESSION_DENIED/);
  assert.equal(handle.metrics(a).eventId,eventId);
  x.projection.revoke(source,{schemaVersion:'pansphaira.workspace-context-projection/privacy-revoke/v1'});
  assert.throws(()=>handle.metrics(a),/REVOKED/);
  assert.throws(()=>handle.read(a),/REVOKED/);
  t.mock.timers.tick(180000);
  assert.deepEqual(owner.sessions.verifyReceiverSession(a,w),owner.sessions.authenticate(a));
  assert.throws(()=>handle.read(a),/SESSION_DENIED/);
 } finally {rmSync(root,{recursive:true,force:true});await x.close();}
});

test('Foreign confirmation closures and forged offers are never admitted to receive request headers',async()=>{
 const {isSourceChannel,isSourceOffer}=await import('../../src/pan548/ks321-source-confirmation-v1.mjs');let called=false;const foreign=()=>{called=true;};
 for(const val of [foreign,{get:foreign,describe:foreign,confirm:foreign}]){assert.equal(isSourceChannel(val,{},{},{}),false);assert.equal(isSourceOffer(val,{},{},{}),false);}assert.equal(called,false);
});
