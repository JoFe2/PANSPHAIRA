import {randomUUID} from 'node:crypto';
import {VoiceLocalPttV1,VOICE_STT_REQUEST_SCHEMA_V1} from '../../dist/packages/contracts/src/voice-local-ptt.js';
const deny=()=>{throw Error('VOICE_CAPTURE_DENIED');};
// Only the embedding owner supplies policy; no HTTP config, grant, TTS or turn route.
export function createVoiceCaptureV1({config,authorize},sessions,selection){
 if(config?.enabled!==true||config.retention!=='EPHEMERAL'||typeof authorize!=='function')deny();
 const voice=new VoiceLocalPttV1(Object.freeze({...config})),tickets=new Map();let processing=false;
 return async function capture(headers,body,attached){
  const verify=()=>{attached();const principal=sessions.authenticate(headers),c=selection.verify(headers,body.context);
   if(c.moduleId!=='pan.erv'||!c.primaryObject||authorize(principal,c)!==true)deny();return c;};
  const c=verify(),now=Date.now();for(const [id,t] of tickets)if(now>=t.until)tickets.delete(id);
  if(body.action==='begin'&&Object.keys(body).length===2){if(tickets.size>=64)deny();const id=randomUUID();tickets.set(id,{context:c,until:Math.min(c.lease.expiresAtMs,now+70000),phase:'issued'});return {id};}
  const t=tickets.get(body.id);if(!t||t.context!==c)deny();
  if(body.action==='return'&&t.phase==='ready'&&Object.keys(body).length===3){tickets.delete(body.id);return {current:true};}
  if(body.action!=='transcribe'||t.phase!=='issued'||processing||Object.keys(body).length!==4||typeof body.samples!=='string'||body.samples.length>426668)deny();
  t.phase='processing';processing=true;
  try{const pcm=Buffer.from(body.samples,'base64');if(!pcm.length||pcm.length%2||pcm.length>320000||pcm.toString('base64')!==body.samples)deny();
   const wav=Buffer.alloc(44+pcm.length);wav.write('RIFF');wav.writeUInt32LE(wav.length-8,4);wav.write('WAVEfmt ',8);wav.writeUInt32LE(16,16);wav.writeUInt16LE(1,20);wav.writeUInt16LE(1,22);wav.writeUInt32LE(16000,24);wav.writeUInt32LE(32000,28);wav.writeUInt16LE(2,32);wav.writeUInt16LE(16,34);wav.write('data',36);wav.writeUInt32LE(pcm.length,40);pcm.copy(wav,44);
   const {result}=await voice.transcribe({schemaVersion:VOICE_STT_REQUEST_SCHEMA_V1,sessionId:c.binding.sessionId,turnId:body.id,correlationId:body.id,language:'de',codec:'wav',audioBytes:wav.length,durationMs:Math.ceil(pcm.length/32)},wav);
   if(verify()!==c||Date.now()>=t.until)deny();t.phase='ready';return {transcript:result.transcript};
  }catch(e){tickets.delete(body.id);throw e;}finally{processing=false;}
 };
}
