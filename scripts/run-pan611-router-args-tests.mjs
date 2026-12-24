import {spawnSync} from 'node:child_process';
const files=['tests/pan611/router-args-specialist.test.mjs'];
try{
 const args=process.argv.slice(2);
 if(args.length===1&&args[0]==='--list')process.stdout.write(JSON.stringify(files)+'\n');
 else{
  if(args.length||process.env.NODE_TEST_CONTEXT!==undefined)throw new Error('PAN611_TEST_ARGUMENT_DENIED');
  if(process.platform!=='linux'||process.arch!=='x64')throw new Error('PAN611_TEST_REQUIRES_SUPPORTED_LINUX_X86_64');
  if(!process.env.TMPDIR&&!process.env.RUNNER_TEMP)throw new Error('PAN611_OWNED_SCRATCH_REQUIRED');
  const run=spawnSync(process.execPath,['--test','--test-concurrency=1','--test-reporter=tap',...files],{stdio:'inherit'});
  if(run.error||run.signal||run.status===null)throw new Error('PAN611_TEST_PROCESS_INTERRUPTED');
  if(run.status!==0)process.exitCode=run.status;
 }
}catch(e){process.stderr.write((e instanceof Error?e.message:'PAN611_TEST_TOOLING_UNAVAILABLE')+'\n');process.exitCode=1;}
