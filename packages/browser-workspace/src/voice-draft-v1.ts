// An operation owns its stream, stop timer and captured editor/context. No task API here.
export function mountVoiceDraftV1(host:HTMLElement,input:HTMLTextAreaElement,signal:AbortSignal,
 current:()=>boolean,call:(body:Record<string,unknown>,admitted:()=>boolean)=>Promise<unknown>){
 const group=document.createElement('fieldset'),label=document.createElement('label'),consent=document.createElement('input'),start=document.createElement('button'),stop=document.createElement('button'),note=document.createElement('output');
 consent.type='checkbox';label.append(consent,'Diese Aufnahme lokal transkribieren');start.type=stop.type='button';start.textContent='Aufnahme starten';stop.textContent='Aufnahme beenden';group.append(label,start,stop,note);host.append(group);
 let epoch=0,active=false,finish:(()=>void)|null=null,stream:MediaStream|null=null,ctx:AudioContext|null=null,timer:ReturnType<typeof setTimeout>|undefined;
 function release(){clearTimeout(timer);const end=finish;finish=null;end?.();stream?.getTracks().forEach(t=>t.stop());stream=null;if(ctx){void ctx.close().catch(()=>{});ctx=null;}}
 function render(){start.disabled=active||!current()||!consent.checked;stop.hidden=!finish;}
 function reset(){epoch++;active=false;release();consent.checked=false;note.textContent='';render();}
 consent.onchange=()=>{if(!consent.checked)reset();else render();};stop.onclick=()=>{
  if(!navigator.onLine){reset();note.textContent='Aufnahme offline beendet. Entwurf unverändert.';consent.focus();return;}
  finish?.();
 };
 input.addEventListener('input',reset,{signal});signal.addEventListener('abort',reset,{once:true});window.addEventListener('pagehide',reset,{signal});
 start.onclick=async()=>{if(active||!consent.checked||!current())return;const n=++epoch,original=input.value,live=()=>n===epoch&&!signal.aborted&&current()&&consent.checked&&input.value===original;
  active=true;render();let message='Aufnahme verworfen. Entwurf unverändert.';
  try{const {id}=await call({action:'begin'},live) as {id:string};if(!live()||typeof id!=='string')return;
   message="Mikrofon nicht verfügbar";const capture=await navigator.mediaDevices.getUserMedia({audio:{channelCount:1,echoCancellation:false,noiseSuppression:false,autoGainControl:false},video:false});if(!live()){capture.getTracks().forEach(t=>t.stop());return;}stream=capture;
   message="Aufnahmeformat nicht verfügbar";const ac=ctx=new AudioContext(),source=ac.createMediaStreamSource(capture),node=ac.createScriptProcessor(2048,1,1),mute=ac.createGain();mute.gain.value=0;
   const chunks:Float32Array[]=[];let total=0;const done=new Promise<void>(resolve=>{finish=resolve;});node.onaudioprocess=e=>{if(!live()||total+e.inputBuffer.length>ac.sampleRate*9){finish?.();return;}const frame=e.inputBuffer.getChannelData(0).slice();chunks.push(frame);total+=frame.length;};source.connect(node);node.connect(mute);mute.connect(ac.destination);await ac.resume();if(!live())return;note.textContent='Aufnahme läuft.';render();timer=setTimeout(()=>finish?.(),9000);await done;node.onaudioprocess=null;source.disconnect();node.disconnect();mute.disconnect();if(!live())return;const rate=ac.sampleRate;release();render();if(!total)throw Error('EMPTY_AUDIO');note.textContent='Wird lokal transkribiert …';
   const offline=new OfflineAudioContext(1,Math.ceil(total*16000/rate),16000),buffer=offline.createBuffer(1,total,rate);let offset=0;for(const chunk of chunks){buffer.getChannelData(0).set(chunk,offset);offset+=chunk.length;}const player=offline.createBufferSource();player.buffer=buffer;player.connect(offline.destination);player.start();const audio=await offline.startRendering();if(!live()||audio.length>160000)return;
   const samples=audio.getChannelData(0),bytes=new DataView(new ArrayBuffer(samples.length*2));for(let i=0;i<samples.length;i++)bytes.setInt16(i*2,Math.round(Math.max(-1,Math.min(1,samples[i]!))*32767),true);
   let raw='';for(const b of new Uint8Array(bytes.buffer))raw+=String.fromCharCode(b);
   const {transcript}=await call({action:'transcribe',id,samples:btoa(raw)},live) as {transcript:string};if(!live()||typeof transcript!=='string'||!transcript.trim()||(input.maxLength>=0&&transcript.length>input.maxLength))return;
   const check=await call({action:'return',id},live) as {current:boolean};if(!live()||check.current!==true)return;
   reset();input.value=transcript;input.dispatchEvent(new Event('input',{bubbles:true}));note.textContent='Entwurf zum Prüfen und Bearbeiten. Nichts ausgeführt.';
  }catch(e){if(e instanceof DOMException)message+=' ('+e.name+'). Entwurf unverändert.';}finally{if(n===epoch){reset();note.textContent=message;}}
 };reset();return reset;
}
