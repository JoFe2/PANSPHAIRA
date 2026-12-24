// Historical-source test input only, not a hybrid deployment or product authority.
import assert from 'node:assert/strict';
import {after} from 'node:test';
import {mkdirSync,mkdtempSync,readFileSync,writeFileSync,rmSync,symlinkSync,copyFileSync,realpathSync,existsSync,readdirSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join,dirname,resolve} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {DatabaseSync} from 'node:sqlite';
import {financeFixture} from '../pan519/native-fixture.mjs';
import {createProtectedSessionAdapterV1} from '../../src/pan527/origin-session-adapter.mjs';
import {shapeIdentity527} from '../pan527/helpers.mjs';
import catalog from '../../src/pan542/source-compatibility-catalog-v1.json' with {type:'json'};
const repo=fileURLToPath(new URL('../../',import.meta.url));let cached=null,temporary=null,predecessorCached=null,predecessorTemporary=null,releasedV2Cached=null,releasedV2Temporary=null,v3GitCached=null,v3GitTemporary=null;
const hash=p=>createHash('sha256').update(readFileSync(p)).digest('hex');
export function legacySourceInput(){
  if(cached)return cached;
  if(process.env.PAN542_LEGACY_SOURCE_INPUT){
    cached=realpathSync(process.env.PAN542_LEGACY_SOURCE_INPUT);
    assert.equal(execFileSync('git',['rev-parse','HEAD'],{cwd:cached,encoding:'utf8'}).trim(),catalog.originalPrimary.commit);
    assert.equal(execFileSync('git',['rev-parse','HEAD^{tree}'],{cwd:cached,encoding:'utf8'}).trim(),catalog.originalPrimary.tree);
    assert.equal(execFileSync('git',['status','--porcelain'],{cwd:cached,encoding:'utf8'}),'');
  }else{
    // CI has the exact primary history. No network, invented source, package
    // installation or application-level source override is used by this test.
    assert.equal(execFileSync('git',['rev-parse',catalog.originalPrimary.commit+'^{tree}'],{cwd:repo,encoding:'utf8'}).trim(),catalog.originalPrimary.tree);
    temporary=mkdtempSync(join(tmpdir(),'pan542-primary-legacy-input-'));cached=temporary;
    const archive=execFileSync('git',['archive','--format=tar',catalog.originalPrimary.commit],{cwd:repo,maxBuffer:256*1024*1024});
    execFileSync('tar',['-x','-C',cached],{input:archive,maxBuffer:1024*1024});
    symlinkSync(join(repo,'node_modules'),join(cached,'node_modules'),'dir');
    execFileSync(process.execPath,[join(repo,'node_modules/typescript/bin/tsc'),'-p',join(cached,'tsconfig.json')],{cwd:cached,maxBuffer:4*1024*1024});
  }
  for(const row of catalog.originalSourceIdentity)assert.equal(hash(join(cached,row.path)),row.sha256,'GENUINE_LEGACY_SOURCE_INPUT_REQUIRED:'+row.path);
  return cached;
}
after(()=>{if(temporary)rmSync(temporary,{recursive:true,force:true});if(predecessorTemporary)rmSync(predecessorTemporary,{recursive:true,force:true});if(releasedV2Temporary)rmSync(releasedV2Temporary,{recursive:true,force:true});if(v3GitTemporary)rmSync(v3GitTemporary,{recursive:true,force:true});});

// Genuine complete immutable V1 release for V1 history tests and the explicit V2
// predecessor stage. Never splice a current adapter/backend into that source.
export function predecessorSourceInput(){
  if(predecessorCached)return predecessorCached;
  const policy=JSON.parse(readFileSync(new URL('../../src/pan542/source-compatibility-catalog-v2.json',import.meta.url),'utf8'));
  if(process.env.PAN542_PREDECESSOR_SOURCE_INPUT){
    predecessorCached=realpathSync(process.env.PAN542_PREDECESSOR_SOURCE_INPUT);
    assert.equal(execFileSync('git',['rev-parse','HEAD'],{cwd:predecessorCached,encoding:'utf8'}).trim(),policy.predecessorPrimary.commit);
    assert.equal(execFileSync('git',['rev-parse','HEAD^{tree}'],{cwd:predecessorCached,encoding:'utf8'}).trim(),policy.predecessorPrimary.tree);
    assert.equal(execFileSync('git',['status','--porcelain'],{cwd:predecessorCached,encoding:'utf8'}),'');
  }else{
    assert.equal(execFileSync('git',['rev-parse',policy.predecessorPrimary.commit+'^{tree}'],{cwd:repo,encoding:'utf8'}).trim(),policy.predecessorPrimary.tree);
    predecessorTemporary=mkdtempSync(join(tmpdir(),'pan542-v1-predecessor-input-'));predecessorCached=predecessorTemporary;
    const archive=execFileSync('git',['archive','--format=tar',policy.predecessorPrimary.commit],{cwd:repo,maxBuffer:256*1024*1024});
    execFileSync('tar',['-x','-C',predecessorCached],{input:archive,maxBuffer:1024*1024});
    // Preserve the literal primary Git identity for the unchanged nested V1 fixture.
    // Only Git metadata is attached; archive payload and source catalog stay exact.
    const common=execFileSync('git',['rev-parse','--git-common-dir'],{cwd:repo,encoding:'utf8'}).trim();
    execFileSync('git',['init','--quiet',predecessorCached],{cwd:repo,maxBuffer:1024*1024});
    writeFileSync(join(predecessorCached,'.git/objects/info/alternates'),resolve(repo,common,'objects')+'\n',{mode:0o600});
    writeFileSync(join(predecessorCached,'.git/HEAD'),policy.predecessorPrimary.commit+'\n',{mode:0o600});
    writeFileSync(join(predecessorCached,'.git/info/exclude'),'/node_modules\n',{mode:0o600});
    execFileSync('git',['read-tree',policy.predecessorPrimary.commit],{cwd:predecessorCached,maxBuffer:1024*1024});
    symlinkSync(join(repo,'node_modules'),join(predecessorCached,'node_modules'),'dir');
    execFileSync(process.execPath,[join(repo,'node_modules/typescript/bin/tsc'),'-p',join(predecessorCached,'tsconfig.json')],{cwd:predecessorCached,maxBuffer:4*1024*1024});
  }
  for(const row of policy.predecessorSourceIdentity)assert.equal(hash(join(predecessorCached,row.path)),row.sha256,'GENUINE_V1_PREDECESSOR_SOURCE_INPUT_REQUIRED:'+row.path);
  return predecessorCached;
}

// Genuine complete immutable V2 release (the declared v3 predecessor) for the
// historical V2 assertions and the explicit V3 predecessor stage. Never splice a
// current backend/adapter into that source; the pins below are the parent-verified
// exact released V2 identity declared by the code-owned v3 catalog.
export function releasedV2SourceInput(){
  if(releasedV2Cached)return releasedV2Cached;
  const policy=JSON.parse(readFileSync(new URL('../../src/pan542/source-compatibility-catalog-v3.json',import.meta.url),'utf8'));
  if(process.env.PAN542_RELEASED_V2_SOURCE_INPUT){
    releasedV2Cached=realpathSync(process.env.PAN542_RELEASED_V2_SOURCE_INPUT);
    assert.equal(execFileSync('git',['rev-parse','HEAD'],{cwd:releasedV2Cached,encoding:'utf8'}).trim(),policy.predecessorPrimary.commit);
    assert.equal(execFileSync('git',['rev-parse','HEAD^{tree}'],{cwd:releasedV2Cached,encoding:'utf8'}).trim(),policy.predecessorPrimary.tree);
    assert.equal(execFileSync('git',['status','--porcelain'],{cwd:releasedV2Cached,encoding:'utf8'}),'');
  }else{
    assert.equal(execFileSync('git',['rev-parse',policy.predecessorPrimary.commit+'^{tree}'],{cwd:repo,encoding:'utf8'}).trim(),policy.predecessorPrimary.tree);
    releasedV2Temporary=mkdtempSync(join(tmpdir(),'pan542-v2-predecessor-input-'));releasedV2Cached=releasedV2Temporary;
    const archive=execFileSync('git',['archive','--format=tar',policy.predecessorPrimary.commit],{cwd:repo,maxBuffer:256*1024*1024});
    execFileSync('tar',['-x','-C',releasedV2Cached],{input:archive,maxBuffer:1024*1024});
    // Preserve the literal primary Git identity for the unchanged nested V1/V2 fixtures.
    // Only Git metadata is attached; archive payload and source catalogs stay exact.
    const common=execFileSync('git',['rev-parse','--git-common-dir'],{cwd:repo,encoding:'utf8'}).trim();
    execFileSync('git',['init','--quiet',releasedV2Cached],{cwd:repo,maxBuffer:1024*1024});
    writeFileSync(join(releasedV2Cached,'.git/objects/info/alternates'),resolve(repo,common,'objects')+'\n',{mode:0o600});
    writeFileSync(join(releasedV2Cached,'.git/HEAD'),policy.predecessorPrimary.commit+'\n',{mode:0o600});
    writeFileSync(join(releasedV2Cached,'.git/info/exclude'),'/node_modules\n',{mode:0o600});
    execFileSync('git',['read-tree',policy.predecessorPrimary.commit],{cwd:releasedV2Cached,maxBuffer:1024*1024});
    symlinkSync(join(repo,'node_modules'),join(releasedV2Cached,'node_modules'),'dir');
    execFileSync(process.execPath,[join(repo,'node_modules/typescript/bin/tsc'),'-p',join(releasedV2Cached,'tsconfig.json')],{cwd:releasedV2Cached,maxBuffer:4*1024*1024});
  }
  for(const row of policy.predecessorSourceIdentity)assert.equal(hash(join(releasedV2Cached,row.path)),row.sha256,'GENUINE_V2_PREDECESSOR_SOURCE_INPUT_REQUIRED:'+row.path);
  return releasedV2Cached;
}

// Complete verified Git V3 closure; no published V3 release is claimed.
export function v3GitSourceInput(){
  if(v3GitCached)return v3GitCached;
  const policy=JSON.parse(readFileSync(new URL('../../src/pan542/source-compatibility-catalog-v4.json',import.meta.url),'utf8'));
  assert.equal(policy.predecessorPrimary.provenance,'GIT_ONLY_NOT_RELEASE');
  assert.equal('releaseId' in policy.predecessorPrimary,false);
  if(process.env.PAN542_V3_GIT_SOURCE_INPUT){
    v3GitCached=realpathSync(process.env.PAN542_V3_GIT_SOURCE_INPUT);
    assert.equal(execFileSync('git',['rev-parse','HEAD'],{cwd:v3GitCached,encoding:'utf8'}).trim(),policy.predecessorPrimary.commit);
    assert.equal(execFileSync('git',['rev-parse','HEAD^{tree}'],{cwd:v3GitCached,encoding:'utf8'}).trim(),policy.predecessorPrimary.tree);
    assert.equal(execFileSync('git',['status','--porcelain'],{cwd:v3GitCached,encoding:'utf8'}),'');
  }else{
    assert.equal(execFileSync('git',['rev-parse',policy.predecessorPrimary.commit+'^{tree}'],{cwd:repo,encoding:'utf8'}).trim(),policy.predecessorPrimary.tree);
    v3GitTemporary=mkdtempSync(join(tmpdir(),'pan542-v3-git-only-input-'));v3GitCached=v3GitTemporary;
    const archive=execFileSync('git',['archive','--format=tar',policy.predecessorPrimary.commit],{cwd:repo,maxBuffer:256*1024*1024});
    execFileSync('tar',['-x','-C',v3GitCached],{input:archive,maxBuffer:1024*1024});
    // Preserve the literal primary Git identity for the unchanged nested historical fixtures.
    // Only Git metadata is attached; archive payload and source catalogs stay exact.
    const common=execFileSync('git',['rev-parse','--git-common-dir'],{cwd:repo,encoding:'utf8'}).trim();
    execFileSync('git',['init','--quiet',v3GitCached],{cwd:repo,maxBuffer:1024*1024});
    writeFileSync(join(v3GitCached,'.git/objects/info/alternates'),resolve(repo,common,'objects')+'\n',{mode:0o600});
    writeFileSync(join(v3GitCached,'.git/HEAD'),policy.predecessorPrimary.commit+'\n',{mode:0o600});
    writeFileSync(join(v3GitCached,'.git/info/exclude'),'/node_modules\n',{mode:0o600});
    execFileSync('git',['read-tree',policy.predecessorPrimary.commit],{cwd:v3GitCached,maxBuffer:1024*1024});
    symlinkSync(join(repo,'node_modules'),join(v3GitCached,'node_modules'),'dir');
    execFileSync(process.execPath,[join(repo,'node_modules/typescript/bin/tsc'),'-p',join(v3GitCached,'tsconfig.json')],{cwd:v3GitCached,maxBuffer:4*1024*1024});
  }
  for(const row of policy.predecessorSourceIdentity)assert.equal(hash(join(v3GitCached,row.path)),row.sha256,'GENUINE_COMPLETE_V3_GIT_SOURCE_INPUT_REQUIRED:'+row.path);
  return v3GitCached;
}

let v4GitCached=null,v4GitTemporary=null;
after(()=>{if(v4GitTemporary)rmSync(v4GitTemporary,{recursive:true,force:true});});
export function v4GitSourceInput(){
  if(v4GitCached)return v4GitCached;
  const policy=JSON.parse(readFileSync(new URL('../../src/pan542/source-compatibility-catalog-v5.json',import.meta.url),'utf8'));
  assert.equal(policy.predecessorPrimary.provenance,'GIT_ONLY_NOT_RELEASE');
  assert.equal('releaseId' in policy.predecessorPrimary,false);
  if(process.env.PAN542_V4_GIT_SOURCE_INPUT){
    v4GitCached=realpathSync(process.env.PAN542_V4_GIT_SOURCE_INPUT);
    assert.equal(execFileSync('git',['rev-parse','HEAD'],{cwd:v4GitCached,encoding:'utf8'}).trim(),policy.predecessorPrimary.commit);
    assert.equal(execFileSync('git',['rev-parse','HEAD^{tree}'],{cwd:v4GitCached,encoding:'utf8'}).trim(),policy.predecessorPrimary.tree);
    assert.equal(execFileSync('git',['status','--porcelain'],{cwd:v4GitCached,encoding:'utf8'}),'');
  }else{
    assert.equal(execFileSync('git',['rev-parse',policy.predecessorPrimary.commit+'^{tree}'],{cwd:repo,encoding:'utf8'}).trim(),policy.predecessorPrimary.tree);
    v4GitTemporary=mkdtempSync(join(tmpdir(),'pan542-v4-git-only-input-'));v4GitCached=v4GitTemporary;
    const archive=execFileSync('git',['archive','--format=tar',policy.predecessorPrimary.commit],{cwd:repo,maxBuffer:256*1024*1024});
    execFileSync('tar',['-x','-C',v4GitCached],{input:archive,maxBuffer:1024*1024});
    // Preserve the literal primary Git identity for the unchanged nested historical fixtures.
    // Only Git metadata is attached; archive payload and source catalogs stay exact.
    const common=execFileSync('git',['rev-parse','--git-common-dir'],{cwd:repo,encoding:'utf8'}).trim();
    execFileSync('git',['init','--quiet',v4GitCached],{cwd:repo,maxBuffer:1024*1024});
    writeFileSync(join(v4GitCached,'.git/objects/info/alternates'),resolve(repo,common,'objects')+'\n',{mode:0o600});
    writeFileSync(join(v4GitCached,'.git/HEAD'),policy.predecessorPrimary.commit+'\n',{mode:0o600});
    writeFileSync(join(v4GitCached,'.git/info/exclude'),'/node_modules\n',{mode:0o600});
    execFileSync('git',['read-tree',policy.predecessorPrimary.commit],{cwd:v4GitCached,maxBuffer:1024*1024});
    symlinkSync(join(repo,'node_modules'),join(v4GitCached,'node_modules'),'dir');
    execFileSync(process.execPath,[join(repo,'node_modules/typescript/bin/tsc'),'-p',join(v4GitCached,'tsconfig.json')],{cwd:v4GitCached,maxBuffer:4*1024*1024});
  }
  for(const row of policy.predecessorSourceIdentity)assert.equal(hash(join(v4GitCached,row.path)),row.sha256,'GENUINE_COMPLETE_V4_GIT_SOURCE_INPUT_REQUIRED:'+row.path);
  return v4GitCached;
}

let v5GitCached=null,v5GitTemporary=null;
after(()=>{if(v5GitTemporary)rmSync(v5GitTemporary,{recursive:true,force:true});});
export function v5GitSourceInput(){
  if(v5GitCached)return v5GitCached;
  const policy=JSON.parse(readFileSync(new URL('../../src/pan542/source-compatibility-catalog-v6.json',import.meta.url),'utf8'));
  assert.equal(policy.predecessorPrimary.provenance,'GIT_ONLY_NOT_RELEASE');
  assert.equal('releaseId' in policy.predecessorPrimary,false);
  if(process.env.PAN542_V5_GIT_SOURCE_INPUT){
    v5GitCached=realpathSync(process.env.PAN542_V5_GIT_SOURCE_INPUT);
    assert.equal(execFileSync('git',['rev-parse','HEAD'],{cwd:v5GitCached,encoding:'utf8'}).trim(),policy.predecessorPrimary.commit);
    assert.equal(execFileSync('git',['rev-parse','HEAD^{tree}'],{cwd:v5GitCached,encoding:'utf8'}).trim(),policy.predecessorPrimary.tree);
    assert.equal(execFileSync('git',['status','--porcelain'],{cwd:v5GitCached,encoding:'utf8'}),'');
  }else{
    assert.equal(execFileSync('git',['rev-parse',policy.predecessorPrimary.commit+'^{tree}'],{cwd:repo,encoding:'utf8'}).trim(),policy.predecessorPrimary.tree);
    v5GitTemporary=mkdtempSync(join(tmpdir(),'pan542-v5-git-only-input-'));v5GitCached=v5GitTemporary;
    const archive=execFileSync('git',['archive','--format=tar',policy.predecessorPrimary.commit],{cwd:repo,maxBuffer:256*1024*1024});
    execFileSync('tar',['-x','-C',v5GitCached],{input:archive,maxBuffer:1024*1024});
    // Preserve the literal primary Git identity for the unchanged nested historical fixtures.
    // Only Git metadata is attached; archive payload and source catalogs stay exact.
    const common=execFileSync('git',['rev-parse','--git-common-dir'],{cwd:repo,encoding:'utf8'}).trim();
    execFileSync('git',['init','--quiet',v5GitCached],{cwd:repo,maxBuffer:1024*1024});
    writeFileSync(join(v5GitCached,'.git/objects/info/alternates'),resolve(repo,common,'objects')+'\n',{mode:0o600});
    writeFileSync(join(v5GitCached,'.git/HEAD'),policy.predecessorPrimary.commit+'\n',{mode:0o600});
    writeFileSync(join(v5GitCached,'.git/info/exclude'),'/node_modules\n',{mode:0o600});
    execFileSync('git',['read-tree',policy.predecessorPrimary.commit],{cwd:v5GitCached,maxBuffer:1024*1024});
    symlinkSync(join(repo,'node_modules'),join(v5GitCached,'node_modules'),'dir');
    execFileSync(process.execPath,[join(repo,'node_modules/typescript/bin/tsc'),'-p',join(v5GitCached,'tsconfig.json')],{cwd:v5GitCached,maxBuffer:4*1024*1024});
  }
  for(const row of policy.predecessorSourceIdentity)assert.equal(hash(join(v5GitCached,row.path)),row.sha256,'GENUINE_COMPLETE_V5_GIT_SOURCE_INPUT_REQUIRED:'+row.path);
  return v5GitCached;
}

export const compatibilityOrigin='https://pan542-compatibility.test:4443';
export function sessionOptions(stateRoot,overrides={}){return {optIn:true,origin:compatibilityOrigin,identity:shapeIdentity527('tenant-a'),stateRoot,...overrides};}
export async function compatibilityFixture({unbound=false,legacyOverride=null}={}){
  const f=await financeFixture();
  try{
    const authRoot=join(f.parent,'source-transition-auth');mkdirSync(authRoot,{mode:0o700});
    const sessions=createProtectedSessionAdapterV1(sessionOptions(authRoot));
    const legacy=await import(pathToFileURL(legacyOverride??join(legacySourceInput(),'src/pan542/native-human-backend.mjs')));
    if(!unbound)legacy.initializeNativeErvHumanBackendV1({root:f.root,owner:'LOCAL_SYNTHETIC_OWNER',sessionBinding:sessions.binding});
    return {...f,authRoot,sessions,legacy};
  }catch(e){f.close();throw e;}
}
export function originalRows(root){
  const db=new DatabaseSync(join(root,'target.sqlite'),{readOnly:true});
  try{return Object.fromEntries(db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' AND name!='pan542_source_compatibility_v1' ORDER BY name").all().map(({name})=>[name,JSON.parse(JSON.stringify(db.prepare('SELECT * FROM "'+name.replaceAll('"','""')+'" ORDER BY rowid').all()))]));}finally{db.close();}
}
export function sourceNegativeFixture(input,parent,{copyVoice=false}={}){
  // Exact-byte local copies/symlinks solely for isolated DENIAL tests. They are
  // never admitted as a deployment, source archive or preserved-data GREEN.
  const root=join(parent,'untrusted-source-negative');mkdirSync(root,{mode:0o700});
  const paths=[...catalog.originalSourceIdentity.map(r=>r.path),'src/pan542/source-compatibility-catalog-v1.json','src/pan542/source-compatibility-catalog-v2.json','src/pan542/source-compatibility-catalog-v3.json','src/pan542/source-compatibility-catalog-v4.json','src/pan542/source-compatibility-catalog-v5.json','src/pan542/source-compatibility-catalog-v6.json'];
  if(copyVoice)paths.push('src/pan548/native-voice-ptt.mjs');
  for(const path of paths){const src=join(input,path),dst=join(root,path);mkdirSync(dirname(dst),{recursive:true,mode:0o700});
    if(copyVoice&&['src/pan527/origin-session-adapter.mjs','src/pan548/native-voice-ptt.mjs'].includes(path))copyFileSync(src,dst);
    else if(path==='src/pan542/native-human-backend.mjs'||/source-compatibility-catalog-v[123456]\.json$/.test(path)){try{copyFileSync(src,dst);}catch(e){if(e.code!=='ENOENT')throw e;}}
    else symlinkSync(src,dst);
  }
  // Fill only absent dependencies with read-only-by-convention symlinks, so an
  // isolated copied adapter can resolve its real imports in target-drift tests.
  function dependencies(source,target){for(const e of readdirSync(source,{withFileTypes:true})){
    const src=join(source,e.name),dst=join(target,e.name);
    if(!existsSync(dst))symlinkSync(src,dst,e.isDirectory()?'dir':'file');
    else if(e.isDirectory())dependencies(src,dst);
  }}
  dependencies(join(input,'src'),join(root,'src'));
  dependencies(join(input,'dist'),join(root,'dist'));
  symlinkSync(join(input,'node_modules'),join(root,'node_modules'),'dir');
  return root;
}
