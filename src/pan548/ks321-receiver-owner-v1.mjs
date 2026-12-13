import {randomUUID} from 'node:crypto';
// Local composition only. The H02 host uses this owner's genuine sessions for
// its requests. No method accepts an injected verifier, source callback or DTO.
import {isProxy} from 'node:util/types';
import {createProtectedRouteSessionAdapterV1,isProtectedSessionAdapterV1} from '../pan527/origin-session-adapter.mjs';
import {isNativeWorkspaceContextProjectionV1,openNativeKs321PreviewV2} from './native-context-projection-v2.mjs';
import {uiTaskClosedV2} from './native-ui-task-projection-v2.mjs';

// Called after native authentication has rejected duplicate/invalid cookies,
// accessor headers and authority overrides. Keep only the relevant audience.
function localHeaders(headers,cookieName,keys){
 const cookie=headers.cookie.split(';').map(x=>x.trim()).find(x=>x.startsWith(cookieName+'='));
 return Object.freeze({cookie,...Object.fromEntries(keys.map(k=>[k,headers[k]]))});
}
function receipt(result,eventId){
 if(result.eventId!==eventId)throw Error('KS321_RECEIPT_DENIED');
 return result;
}
function boundRead(inbox,source,eventId,receiver,witness){
 function use(op,headers){
  receiver.verifyReceiverSession(headers,witness);
  // Reopens the existing inbox under the PAN owner transaction, verifies its
  // bytes and re-reads the live original tab/context and exact signed proof.
  const result=receipt(inbox[op](source),eventId);
  receiver.verifyReceiverSession(headers,witness);
  return result;
 }
 return Object.freeze({read:headers=>use('read',headers),metrics:headers=>use('metrics',headers)});
}
const invitations=new WeakMap();
const labels=new WeakMap();
export function receiptInvitationId(invitation){const get=labels.get(invitation);if(!get)throw Error('KS321_INVITATION_DENIED');return get();}
export async function confirmKs321SourceInvitationV1(invitation,options,headers){
 const confirm=invitations.get(invitation);if(!confirm)throw Error('KS321_INVITATION_DENIED');
 return confirm(options,headers);
}
export function createKs321ReceiverOwnerV1(options){
 const sessions=createProtectedRouteSessionAdapterV1(options),claims=new WeakMap();
 function prepare(headers,witness){
  sessions.verifyReceiverSession(headers,witness);
  const claim=Object.freeze(Object.create(null));
  claims.set(claim,{headers:localHeaders(headers,'__Host-ks293-session',['origin','x-pan527-csrf']),witness});
  return claim;
 }
 async function bind(options,sourceHeaders,claim){
  const peer=claims.get(claim);if(!peer)throw Error('KS321_CLAIM_DENIED');
  claims.delete(claim);
  const {optIn,projection,reader,ownerSequence,eventId,sessions:sourceSessions,contextSelection}=uiTaskClosedV2(options,
   ['optIn','projection','reader','ownerSequence','eventId','sessions','contextSelection'],'KS321_CONFIG_DENIED');
  if(optIn!==true||!isProtectedSessionAdapterV1(sourceSessions,sessions.binding.tenantId)||
     !isNativeWorkspaceContextProjectionV1(projection,sourceSessions.binding,contextSelection))throw Error('KS321_CONFIG_DENIED');
  if(typeof eventId!=='string'||!/^pan697:[1-9][0-9]*:[a-f0-9]{64}$/.test(eventId))throw Error('KS321_RECEIPT_DENIED');
  if(isProxy(sourceHeaders))throw Error('KS321_SOURCE_HEADERS_DENIED');
  sourceSessions.authorizeMutation(sourceHeaders); // explicit source-side confirmation only
  const source=localHeaders(sourceHeaders,'__Host-pan527-session',['origin','x-pan548-session','x-pan548-tab-id','x-pan548-tab']);
  sessions.verifyReceiverSession(peer.headers,peer.witness);
  const inbox=await openNativeKs321PreviewV2({optIn,projection,reader,ownerSequence});
  receipt(inbox.metrics(source),eventId); // existing-only; never imports a missing receipt
  sessions.verifyReceiverSession(peer.headers,peer.witness);
  return boundRead(inbox,source,eventId,sessions,peer.witness);
 }
 let slot;
 function invite(issued){
  const witness=sessions.attestReceiverSession({origin:options.origin,cookie:issued.cookieHeader,'x-pan527-csrf':issued.csrf});
  const current=slot={witness,id:randomUUID()};const invitation=Object.freeze(Object.create(null));
  labels.set(invitation,()=>{if(slot!==current||!current.claim)throw Error('KS321_RECEIVER_NOT_READY');return current.id;});
  invitations.set(invitation,async(selection,source)=>{
   if(slot!==current||!current.claim)throw Error('KS321_RECEIVER_NOT_READY');
   const claim=current.claim;delete current.claim;current.binding=true;
   try{const handle=await bind(selection,source,claim);if(slot!==current)throw Error('KS321_RECEIVER_RETIRED');current.handle=handle;}
   finally{current.binding=false;}
  });return invitation;
 }
 function readInvited(headers){
  if(!slot)throw Error('KS321_READ_DENIED');sessions.verifyReceiverSession(headers,slot.witness);
  if(slot.handle)return {status:200,value:slot.handle.metrics(headers)};
  if(!slot.claim&&!slot.binding)slot.claim=prepare(headers,slot.witness);
  return {status:202,value:{status:'AWAITING_SOURCE_CONFIRMATION',invitationId:slot.id}};
 }
 return Object.freeze({sessions,prepare,bind,invite,readInvited});
}
