// Trusted local pair wiring only. Never return the invitation closure or session witness to a browser.
import {confirmKs321SourceInvitationV1} from './ks321-receiver-owner-v1.mjs';
import {randomUUID} from 'node:crypto';
import {openNativeKs321PreviewV2} from './native-context-projection-v2.mjs';
export function sourceConfirmationV1(selection,invitedSession){
  const options=Object.freeze({...selection});const invitationId=randomUUID();let used=false;
  async function describe(headers){
    if(used)throw Error('KS321_INVITATION_ENDED');
    options.sessions.authorizeMutation(headers);
    const inbox=await openNativeKs321PreviewV2({optIn:true,projection:options.projection,reader:options.reader,ownerSequence:options.ownerSequence});
    const value=inbox.metrics(headers);
    if(used||value.eventId!==options.eventId)throw Error('KS321_RECEIPT_DENIED');
    return {invitationId,eventId:value.eventId};
  }
  async function confirm(headers,body){
    if(!body||Object.keys(body).length!==2||body.invitationId!==invitationId||body.eventId!==options.eventId)throw Error('KS321_SELECTION_DENIED');
    await describe(headers);if(used)throw Error('KS321_INVITATION_ENDED');used=true;
    await confirmKs321SourceInvitationV1(invitedSession,options,headers);
    return {status:'CONFIRMED',eventId:options.eventId};
  }
  return Object.freeze({describe,confirm});
}
