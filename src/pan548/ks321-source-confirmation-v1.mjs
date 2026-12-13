// Trusted local pair wiring only. Never return the invitation closure or session witness to a browser.
import {confirmKs321SourceInvitationV1,receiptInvitationId} from './ks321-receiver-owner-v1.mjs';
const owners=new WeakMap();
const channels=new WeakMap();
export function sourceChannelV1(deps){
 const {sessions,projection,contextSelection}=deps;let offer;
 const channel=Object.freeze({get:()=>offer,stage:(ownerSequence,eventId,invitation)=>{offer=sourceConfirmationV1({...deps,ownerSequence,eventId},invitation);}});
 channels.set(channel,{sessions,projection,contextSelection});return channel;
}
export function isSourceChannel(channel,sessions,projection,contextSelection){
 const o=channels.get(channel);return o!==undefined&&o.sessions===sessions&&o.projection===projection&&o.contextSelection===contextSelection;
}
export function isSourceOffer(offer,sessions,projection,contextSelection){
 const o=owners.get(offer);return o!==undefined&&o.sessions===sessions&&o.projection===projection&&o.contextSelection===contextSelection;
}
import {openNativeKs321PreviewV2} from './native-context-projection-v2.mjs';
export function sourceConfirmationV1(selection,invitedSession){
  const options=Object.freeze({...selection});let used=false;
  async function describe(headers){
    if(used)throw Error('KS321_INVITATION_ENDED');
    options.sessions.authorizeMutation(headers);
    const inbox=await openNativeKs321PreviewV2({optIn:true,projection:options.projection,reader:options.reader,ownerSequence:options.ownerSequence});
    const value=inbox.metrics(headers);
    if(used||value.eventId!==options.eventId)throw Error('KS321_RECEIPT_DENIED');
    return {invitationId:receiptInvitationId(invitedSession),eventId:value.eventId};
  }
  async function confirm(headers,body){
    if(!body||Object.keys(body).length!==2||body.invitationId!==receiptInvitationId(invitedSession)||body.eventId!==options.eventId)throw Error('KS321_SELECTION_DENIED');
    await describe(headers);if(used)throw Error('KS321_INVITATION_ENDED');used=true;
    await confirmKs321SourceInvitationV1(invitedSession,options,headers);
    return {status:'CONFIRMED',eventId:options.eventId};
  }
  const offer=Object.freeze({describe,confirm});owners.set(offer,options);return offer;
}
