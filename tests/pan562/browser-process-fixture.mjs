import {mkdirSync,mkdtempSync,writeFileSync,readFileSync,rmSync} from 'node:fs';
import {tmpdir}from'node:os';import{join}from'node:path';import{fork,execFileSync}from'node:child_process';
import {nativeFixture527}from'../pan527/helpers.mjs';
import {createSocket} from 'node:dgram';
import {randomInt} from 'node:crypto';
// Both FIRST and RESUME must bind TCP themselves. Keep their fixture origin
// outside Linux's automatic TCP allocation range. A loopback UDP lease on the
// same number excludes other cooperating browser fixtures without proxying TLS.
async function leaseBrowserOrigin(){
 const [low,high]=readFileSync('/proc/sys/net/ipv4/ip_local_port_range','utf8').trim().split(/\s+/).map(Number);
 const floor=Math.max(16000,Number(readFileSync('/proc/sys/net/ipv4/ip_unprivileged_port_start','utf8').trim()));
 if(!Number.isInteger(low)||!Number.isInteger(high)||low<1||high<low||high>65535||!Number.isInteger(floor))throw Error('BOOTSTRAP_RESTART_PORT_POLICY_INVALID');
 const ranges=[[floor,Math.min(low-1,65000)],[Math.max(floor,high+1),65000]].filter(([a,b])=>a<=b);
 const count=ranges.reduce((n,[a,b])=>n+b-a+1,0);if(!count)throw Error('BOOTSTRAP_RESTART_PORT_POOL_EMPTY');
 const start=randomInt(count);
 for(let i=0;i<Math.min(count,32);i++){
  let slot=(start+i)%count,port;for(const [a,b] of ranges){if(slot<=b-a){port=a+slot;break;}slot-=b-a+1;}
  const socket=createSocket('udp4');try{await new Promise((ok,no)=>{socket.once('error',no);socket.bind(port,'127.0.0.1',ok);});return {port,close:()=>new Promise(ok=>socket.close(ok))};}
  catch(e){socket.close();if(e.code!=='EADDRINUSE')throw e;}
 }
 throw Error('BOOTSTRAP_RESTART_PORT_POOL_BUSY');
}
export async function processBrowserFixture562({proofTtlMs=60000,sessionTtlMs=1800000,prepareInstance,tenantId='tenant-a',syntheticModelReference=false,modelRouteDigest}={}){
 if(!process.env.PAN527_BROWSER_MODULE||!process.env.PAN527_CERTUTIL||!process.env.PAN562_BROWSER_EVIDENCE)throw Error('ACTUAL_OWNED_BOOTSTRAP_BROWSER_REQUIRED_NO_SKIP');
 const tls=await nativeFixture527();let child,browser,context,lease;const root=join(tls.root,'fresh-process-bootstrap'),sourceRoot=new URL('../../',import.meta.url),identityPath=join(root,'runtime-identity.json');let identity;const grants=[],errors=[],requests=[],stdout=[],stderr=[],exits=[];
 async function start(resume=false){
  const args=['--opt-in-existing-owner','--root',root,'--origin',tls.origin,'--identity-file',identityPath,'--tls-key',tls.options.tls.keyPath,'--tls-cert',tls.options.tls.certPath,'--proof-ttl-ms',String(proofTtlMs),'--session-ttl-ms',String(sessionTtlMs),...(resume?['--resume-grant']:[])];
  if(syntheticModelReference)args.push('--synthetic-model-reference');
  if(modelRouteDigest)args.push('--model-route-digest',modelRouteDigest());
  child=fork(new URL('../../scripts/bootstrap-browser-first-owner-v1.mjs',import.meta.url),args,{execArgv:[],stdio:['ignore','pipe','pipe','ipc'],env:{...process.env,NODE_TEST_CONTEXT:''}});
  let diagnosticTail='';
  child.stdout.on('data',data=>stdout.push(data.toString()));child.stderr.on('data',data=>{stderr.push(data.toString());diagnosticTail=(diagnosticTail+data.toString().slice(-512)).slice(-1024);});child.on('exit',(code,signal)=>exits.push({code,signal}));
  await new Promise((resolve,reject)=>{const timer=setTimeout(()=>reject(Error('ACTUAL_BOOTSTRAP_PROCESS_READY_TIMEOUT')),10000);child.on('message',message=>{if(message.operation==='PRIVATE_OWNER_GRANT')grants.push(message);if(message.operation==='READY'){clearTimeout(timer);if(message.readback.runtimeObserved.nodeVersion!==process.versions.node)reject(Error('ACTUAL_BOOTSTRAP_RUNTIME_MISMATCH'));else resolve();}});child.once('error',reject);child.once('close',(code,signal)=>{
   // close, unlike exit, follows stdio drain. No raw stderr, IPC, roots or URL in TAP.
   clearTimeout(timer);const m=/^BOOTSTRAP_DIAG (ARGUMENTS|IDENTITY|SOURCE|COMPOSE|LISTEN|OWNER_READ|GRANT) (EADDRINUSE|EADDRNOTAVAIL|EACCES|ENOENT|EMFILE|ENFILE|ENOSPC|BOOTSTRAP_SUPPORTED_RUNTIME_DENIED|BOOTSTRAP_SOURCE_BINDING_DENIED|BROWSER_BOOTSTRAP_ROOT_DENIED|HOSTED_BOOTSTRAP_OWNER_DENIED|UNCLASSIFIED)$/m.exec(diagnosticTail);
   reject(Error(`ACTUAL_BOOTSTRAP_PROCESS_EXIT_BEFORE_READY mode=${resume?'RESUME':'FIRST'} phase=${m?.[1]??'UNKNOWN'} reason=${m?.[2]??'UNCLASSIFIED'} exit=${Number.isInteger(code)?code:'NONE'} signal=${signal===null?'NONE':['SIGTERM','SIGKILL','SIGABRT','SIGSEGV'].includes(signal)?signal:'OTHER'}`));
  });});
 }
 function running(c){return c&&c.exitCode===null&&c.signalCode===null;}
 async function stop(){const c=child;if(!running(c))return;let timer,finish;const exited=new Promise(ok=>{finish=ok;c.once('exit',finish);});try{if(c.connected)c.send({operation:'STOP'},()=>{});await Promise.race([exited,new Promise((_,no)=>timer=setTimeout(()=>no(Error('ACTUAL_BOOTSTRAP_PROCESS_STOP_TIMEOUT')),5000))]);}finally{clearTimeout(timer);c.off('exit',finish);}}
 async function cleanup(){
  const errors=[];for(const resource of [context,browser])try{await resource?.close();}catch(e){errors.push(e);}
  try{await stop();}catch(e){errors.push(e);if(running(child)){const c=child;const exited=new Promise(ok=>c.once('exit',ok));c.kill('SIGKILL');await exited;}}
  try{await lease?.close();}finally{await tls.close();}if(errors.length)throw new AggregateError(errors,'BOOTSTRAP_FIXTURE_CLEANUP');
 }
 try{
  const releasedGatewayPort=tls.port;await new Promise(resolve=>tls.gateway.server.close(resolve));mkdirSync(root,{mode:0o700});
  identity={...tls.tenants[0].identity,tenantId,sourceCommit:execFileSync('git',['rev-parse','HEAD'],{cwd:sourceRoot,encoding:'utf8'}).trim(),sourceTree:execFileSync('git',['rev-parse','HEAD^{tree}'],{cwd:sourceRoot,encoding:'utf8'}).trim()};writeFileSync(identityPath,JSON.stringify(identity)+'\n',{mode:0o600,flag:'wx'});
  lease=await leaseBrowserOrigin();tls.port=lease.port;tls.origin='https://127.0.0.1:'+lease.port;tls.options.origin=tls.origin;
  if(prepareInstance)await prepareInstance({root,identity,releasedGatewayPort});
  await start();const home=join(root,'isolated-browser-home'),nss=join(home,'.pki/nssdb');mkdirSync(nss,{recursive:true,mode:0o700});
  execFileSync(process.env.PAN527_CERTUTIL,['-N','--empty-password','-d','sql:'+nss],{stdio:'ignore'});execFileSync(process.env.PAN527_CERTUTIL,['-A','-d','sql:'+nss,'-n','PAN562 isolated bootstrap CA','-t','CT,C,C','-i',tls.options.tls.certPath],{stdio:'ignore'});
  const{chromium}=await import(process.env.PAN527_BROWSER_MODULE);browser=await chromium.launch({headless:true,env:{...process.env,HOME:home},args:['--no-proxy-server','--disable-background-networking']});
  async function newContext(viewport={width:1440,height:960}){const c=await browser.newContext({ignoreHTTPSErrors:false,viewport});await c.route('**/*',route=>new URL(route.request().url()).origin===tls.origin?route.continue():route.abort());return c;}
  context=await newContext();const page=await context.newPage();page.setDefaultTimeout(8000);page.setDefaultNavigationTimeout(10000);page.on('pageerror',error=>errors.push(error.message));page.on('request',request=>{const url=new URL(request.url());if(url.pathname.startsWith('/t/'+tenantId+'/')){let data=null;try{data=request.postDataJSON();}catch{}requests.push({path:url.pathname,query:url.search,method:request.method(),purpose:data?.purpose??null,proofLength:typeof data?.proof==='string'?data.proof.length:null,operation:data?.operation??null});}});
  return{tls,root,identity,identityPath,browser,context,page,grants,errors,requests,stdout,stderr,exits,newContext,
   async newSeparateProfile(viewport){return chromium.launchPersistentContext(mkdtempSync(join(root,'profile-')),{headless:true,viewport,ignoreHTTPSErrors:false,env:{...process.env,HOME:home},args:['--no-proxy-server','--disable-background-networking']});},
   async resumeForSeparateProfile(){return new Promise((resolve,reject)=>{
    const done=m=>{if(m.operation!=='PRIVATE_OWNER_GRANT'&&m.operation!=='DENIED')return;clearTimeout(timer);child.off('message',done);if(m.purpose==='RESUME')resolve(m.grant);else reject(Error('SEPARATE_RESUME_NOT_GRANTED'));};
    const timer=setTimeout(()=>{child.off('message',done);reject(Error('SEPARATE_RESUME_TIMEOUT'));},5000);child.on('message',done);child.send({operation:'ISSUE_RESUME'});
   });},async restart(){await stop();await start(true);},async stop(){await stop();},close:cleanup};
 }catch(error){try{await cleanup();}catch(cleanupError){throw new AggregateError([error,cleanupError],'BOOTSTRAP_FIXTURE_SETUP_AND_CLEANUP');}throw error;}
}
export async function capture562(page,name,metadata={}){
 const path=join(process.env.PAN562_BROWSER_EVIDENCE,name+'.png');
 const dimensions=await page.evaluate(()=>({viewport:{width:innerWidth,height:innerHeight},documentWidth:document.documentElement.scrollWidth,zoom:getComputedStyle(document.documentElement).zoom,controls:[...document.querySelectorAll('button,input,select,textarea,a')].filter(e=>e.getClientRects().length&&!e.classList.contains('skip-link')).map(e=>{const r=e.getBoundingClientRect();return{label:e.textContent,left:r.left,right:r.right,width:r.width,height:r.height};})}));
 writeFileSync(path+'.dimensions.json',JSON.stringify(dimensions,null,2)+'\n');
 if(dimensions.documentWidth>dimensions.viewport.width||dimensions.controls.some(c=>c.width<=0||c.height<=0||c.left<0||c.right>dimensions.viewport.width))throw Error('BOOTSTRAP_RENDER_CONTROL_CLIPPING');
 await page.screenshot({path,fullPage:false});const result={name,path,dimensions,metadata,syntheticOnly:true,proofInputMaskedOrCleared:true,wholeViewportNotCrop:true,functionalPassNotDesignApproval:true};writeFileSync(path+'.json',JSON.stringify(result,null,2)+'\n');return result;
}
