import {assessVoiceTranscriptV1,gateVoiceAudioStartV1,VOICE_AUDIO_CONSENT_SCHEMA_V1,VOICE_AUDIO_TRANSPORT_SCHEMA_V1} from '../../contracts/src/voice-audio-v1.js';
import {createVoiceLocalStopForStreamV1,type VoiceLocalStopV1} from './voice-audio-gate-v1.js';
// An operation owns its stream, stop timer and captured editor/context. No task API here.
export function mountVoiceDraftV1(host:HTMLElement,input:HTMLTextAreaElement,signal:AbortSignal,
 current:()=>boolean,call:(body:Record<string,unknown>,admitted:()=>boolean)=>Promise<unknown>,voiceBinding?:()=>{profileId:string;targetId:string;sessionId:string}|null){
 const group=document.createElement('fieldset'),label=document.createElement('label'),consent=document.createElement('input'),start=document.createElement('button'),stop=document.createElement('button'),note=document.createElement('output');
 consent.type='checkbox';label.append(consent,'Diese Aufnahme lokal transkribieren');start.type=stop.type='button';start.textContent='Aufnahme starten';stop.textContent='Aufnahme beenden';group.append(label,start,stop,note);host.append(group);
 let epoch=0,active=false,finish:(()=>void)|null=null,stream:MediaStream|null=null,ctx:AudioContext|null=null,timer:ReturnType<typeof setTimeout>|undefined,stopper:VoiceLocalStopV1|null=null,userStopped=false;const mountedAtMs=Date.now();
 function release(){clearTimeout(timer);const end=finish;finish=null;if(stopper){stopper.stopLocal();stopper=null;stream=null;ctx=null;}else{stream?.getTracks().forEach(t=>t.stop());stream=null;if(ctx){void ctx.close().catch(()=>{});ctx=null;}}end?.();}
 function render(){start.disabled=active||!current()||!consent.checked;stop.hidden=!finish;}
 function reset(){epoch++;userStopped=false;active=false;release();consent.checked=false;note.textContent='';render();}
 consent.onchange=()=>{if(!consent.checked)reset();else render();};stop.onclick=()=>{
 // Local stop first, unconditionally: own tracks/player are stopped even
 // offline, with unknown output or a full worker. No server cancel here.
 // userStopped invalidates live() before the async flow can resume, and
 // stopper.stopLocal() bumps its epoch + discards the capture buffer, so
 // the stopped recording is never rendered/transcribed below.
 userStopped=true;
 if(stopper)stopper.stopLocal();
 if(!navigator.onLine){reset();note.textContent='Aufnahme offline beendet. Entwurf unverändert.';consent.focus();return;}
 finish?.();
 };
 input.addEventListener('input',reset,{signal});signal.addEventListener('abort',reset,{once:true});window.addEventListener('pagehide',reset,{signal});
 start.onclick=async()=>{if(active||!consent.checked||!current())return;const n=++epoch,original=input.value,live=()=>n===epoch&&!userStopped&&!signal.aborted&&current()&&consent.checked&&input.value===original;userStopped=false;
  // Consent gate before any server begin or microphone access: explicit
  // checkbox, current context binding, ephemeral retention, 9s budget.
  // Without a real voice binding no start is admitted at all.
  const binding=voiceBinding?.();if(!binding)return;const nowMs=Date.now(),turnId=`turn:${n}:${nowMs}`;
  try{gateVoiceAudioStartV1({request:{schemaVersion:VOICE_AUDIO_TRANSPORT_SCHEMA_V1,mode:'PTT',sessionId:binding.sessionId,turnId,purpose:'MICROPHONE'},consent:{schemaVersion:VOICE_AUDIO_CONSENT_SCHEMA_V1,profileId:binding.profileId,targetId:binding.targetId,purpose:'MICROPHONE',retention:'EPHEMERAL',diagnostics:false,budgetMs:9000,grantedAtMs:nowMs,expiresAtMs:nowMs+9000},nowMs,restartedAtMs:mountedAtMs,expected:{profileId:binding.profileId,targetId:binding.targetId,purpose:'MICROPHONE',budgetMs:9000}});}catch{return;}
  active=true;render();let message='Aufnahme verworfen. Entwurf unverändert.';
  try{const {id}=await call({action:'begin'},live) as {id:string};if(!live()||typeof id!=='string')return;
   message="Mikrofon nicht verfügbar";const capture=await navigator.mediaDevices.getUserMedia({audio:{channelCount:1,echoCancellation:false,noiseSuppression:false,autoGainControl:false},video:false});if(!live()){capture.getTracks().forEach(t=>t.stop());return;}stream=capture;
   message="Aufnahmeformat nicht verfügbar";const ac=ctx=new AudioContext(),source=ac.createMediaStreamSource(capture),node=ac.createScriptProcessor(2048,1,1),mute=ac.createGain();mute.gain.value=0;
   const chunks:Float32Array[]=[];let total=0;stopper=createVoiceLocalStopForStreamV1(capture,ac,()=>{if(userStopped){chunks.length=0;total=0;}});const captureStopEpoch=stopper.epoch;
   const done=new Promise<void>(resolve=>{finish=resolve;});node.onaudioprocess=e=>{if(!live()||!stopper?.acceptFrame(captureStopEpoch)||total+e.inputBuffer.length>ac.sampleRate*9){finish?.();return;}const frame=e.inputBuffer.getChannelData(0).slice();chunks.push(frame);total+=frame.length;};source.connect(node);node.connect(mute);mute.connect(ac.destination);await ac.resume();if(!live())return;note.textContent='Aufnahme läuft.';render();timer=setTimeout(()=>finish?.(),9000);await done;node.onaudioprocess=null;source.disconnect();node.disconnect();mute.disconnect();if(!live()||stopper?.epoch!==captureStopEpoch){chunks.length=0;total=0;return;}const rate=ac.sampleRate;release();render();if(!total)throw Error('EMPTY_AUDIO');note.textContent='Wird lokal transkribiert …';
   const offline=new OfflineAudioContext(1,Math.ceil(total*16000/rate),16000),buffer=offline.createBuffer(1,total,rate);let offset=0;for(const chunk of chunks){buffer.getChannelData(0).set(chunk,offset);offset+=chunk.length;}const player=offline.createBufferSource();player.buffer=buffer;player.connect(offline.destination);player.start();const audio=await offline.startRendering();if(!live()||audio.length>160000)return;
   const samples=audio.getChannelData(0),bytes=new DataView(new ArrayBuffer(samples.length*2));for(let i=0;i<samples.length;i++)bytes.setInt16(i*2,Math.round(Math.max(-1,Math.min(1,samples[i]!))*32767),true);
   let raw='';for(const b of new Uint8Array(bytes.buffer))raw+=String.fromCharCode(b);
   const {transcript}=await call({action:'transcribe',id,samples:btoa(raw)},live) as {transcript:string};if(!live()||typeof transcript!=='string'||!transcript.trim()||(input.maxLength>=0&&transcript.length>input.maxLength))return;
   const check=await call({action:'return',id},live) as {current:boolean};if(!live()||check.current!==true)return;
   // Transcript gate (AC05) before the draft is touched: the native STT
   // result is a single FINAL transcript (no PARTIAL/CORRECTED stream),
   // so assessVoiceTranscriptV1 is run with phase FINAL and no
   // confirmation/#546 binding. A negated, invalid or non-final result
   // is rejected here and never reaches the input. A non-negated FINAL
   // may only fill this authority-free, editable draft — it is not
   // stored and produces no business effect; promoting it to an intent
   // still requires assessVoiceTranscriptV1 with a digest-bound
   // confirmation and a real #546 binding (never done on this path).
   const assessed=assessVoiceTranscriptV1({turnId,phase:'FINAL',text:transcript},null);const blocked=!assessed.allowed&&['VOICE_TRANSCRIPT_NEGATED','VOICE_TRANSCRIPT_INVALID','VOICE_TRANSCRIPT_NOT_FINAL'].includes(assessed.reason);if(!live()||blocked){if(!assessed.allowed&&assessed.reason==='VOICE_TRANSCRIPT_NEGATED')message='Negiertes Transkript verworfen. Entwurf unverändert.';return;}
   reset();input.value=transcript;input.dispatchEvent(new Event('input',{bubbles:true}));note.textContent='Entwurf zum Prüfen und Bearbeiten. Nichts ausgeführt.';
  }catch(e){if(e instanceof DOMException)message+=' ('+e.name+'). Entwurf unverändert.';}finally{if(n===epoch){reset();note.textContent=message;}}
 };reset();return reset;
}
