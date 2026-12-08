import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {assetUrl,selectRelease,selectPlatform,validateManifest,platforms,bindDownloads} from '../site/download.js';
const make=(tag='v2.0.0-rc.4',prerelease=true)=>({tag_name:tag,prerelease,draft:false,body:'<!-- kexu-validation:{"windowsHostApplicationE2E":true} -->',published_at:'2026-12-05T00:00:00Z',assets:['Kexu-2.0-RC4-Windows-x64-Setup.exe','Kexu-2.0-RC4-macOS-AppleSilicon.dmg','release-manifest.json','SHA256SUMS','macOS-acceptance.json','Windows-acceptance.json'].map(name=>({name,size:10000001,state:'uploaded',browser_download_url:assetUrl(tag,name)}))});
test('selects both platforms from a complete release',()=>{const r=selectRelease([make()]);assert.equal(r.files.length,2);assert.equal(r.version,'2.0 RC4');assert.equal(r.validation.windowsHostApplicationE2E,true)});
test('rejects drafts and missing uploads',()=>{for (const draft of [true,false]) {const r=make();r.draft=draft;if(!draft)r.assets.pop();assert.equal(selectRelease([r]),null)}});
test('rejects a partly uploaded installer',()=>{const r=make();r.assets[0].state='new';assert.equal(selectRelease([r]),null)});
test('prefers stable to preview',()=>assert.equal(selectRelease([make(),make('v1.9.0',false)]).tag,'v1.9.0'));
test('rejects asset URLs from a different repository',()=>{const r=make();r.assets[0].browser_download_url='https://example.com/setup.exe';assert.equal(selectRelease([r]),null)});
test('rejects different platform versions',()=>{const r=make();r.assets[0].name=r.assets[0].name.replace('RC4','RC3');r.assets[0].browser_download_url=assetUrl(r.tag_name,r.assets[0].name);assert.equal(selectRelease([r]),null)});
test('keeps a previous complete release when a new one is partial',()=>{const partial=make('v2.0.0-rc.5');partial.assets.pop();assert.equal(selectRelease([partial,make()]).tag,'v2.0.0-rc.4')});
test('does not claim Windows acceptance when marker is missing',()=>{const r=make();r.body='Preview';assert.notEqual(selectRelease([r]).validation.windowsHostApplicationE2E,true)});
test('does not promote a release with a confirmed Windows startup failure',()=>{const r=make();r.body='<!-- kexu-validation:{"windowsStartupKnownFailure":true} -->';assert.equal(selectRelease([r]),null)});
test('offers the labelled Mac download when the browser conceals CPU architecture',()=>{
  assert.equal(selectPlatform({platform:'MacIntel'}),'macos-arm64');
  assert.equal(selectPlatform({userAgent:'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 Safari/605.1.15'}),'macos-arm64');
  assert.equal(selectPlatform({platform:'macOS',architecture:'arm'}),'macos-arm64');
});
test('explicit Intel Mac architecture does not receive an incompatible direct download',()=>{
  assert.equal(selectPlatform({platform:'macOS',architecture:'x86',bitness:'64'}),null);
});
test('Windows browsers without client hints still get a direct x64 download',()=>{
  assert.equal(selectPlatform({platform:'Win32'}),'windows-x64');
  assert.equal(selectPlatform({userAgent:'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Firefox/130'}),'windows-x64');
  assert.equal(selectPlatform({platform:'Windows',architecture:'x86',bitness:'32'}),null);
});
test('phones, iPad desktop mode, Linux and unknown devices use the inline platform chooser',()=>{
  for (const hints of [{platform:'MacIntel',maxTouchPoints:5},{platform:'MacIntel',userAgent:'Mozilla/5.0 (iPad) Mobile Safari'}, {platform:'macOS',mobile:true}, {platform:'Linux',userAgent:'Android'}, {platform:'Linux x86_64'}, {}]) assert.equal(selectPlatform(hints),null);
});
test('Windows ARM is not advertised as a native x64 build',()=>{assert.equal(selectPlatform({platform:'Windows',architecture:'arm',bitness:'64'}),null);assert.equal(selectPlatform({platform:'Win32',userAgent:'Windows NT 10.0; Win64; x64'}),'windows-x64')});
test('checked-in fallback has valid hashes and exact release URLs',async()=>{const manifest=JSON.parse(await readFile(new URL('../site/release-fallback.json',import.meta.url)));assert.ok(validateManifest(manifest));manifest.files[0].sha256='bad';assert.equal(validateManifest(manifest),false)});

const allPlatforms=platforms.map(p=>p.id);
const five=()=>{const release=make('v2.0.0-rc.8');release.assets=['release-manifest.json','SHA256SUMS',...platforms.map(p=>p.id+'-acceptance.json'),...platforms.map(p=>'Kexu-2.0-RC8-'+p.suffix)].map(name=>({name,size:10000001,state:'uploaded',browser_download_url:assetUrl(release.tag_name,name)}));return release;};
test('five-platform release is selected only with all five installers and proofs',()=>{
  const release=five();assert.equal(selectRelease([release]).files.length,5);
  for(let i=0;i<release.assets.length;i++){const partial=structuredClone(release);partial.assets.splice(i,1);assert.equal(selectRelease([partial]),null);}
});
test('unknown Mac CPU gets Universal; known CPU gets the smaller native package',()=>{
  assert.equal(selectPlatform({platform:'MacIntel'},allPlatforms),'macos-universal');
  assert.equal(selectPlatform({platform:'macOS',architecture:'arm',bitness:'64'},allPlatforms),'macos-arm64');
  assert.equal(selectPlatform({platform:'macOS',architecture:'x86',bitness:'64'},allPlatforms),'macos-x64');
});
test('Windows ARM receives the ARM installer when available',()=>{
  assert.equal(selectPlatform({platform:'Windows',architecture:'arm',bitness:'64'},allPlatforms),'windows-arm64');
  assert.equal(selectPlatform({platform:'Win32',userAgent:'Windows NT 10.0; ARM64'},allPlatforms),'windows-arm64');
  assert.equal(selectPlatform({platform:'Windows',architecture:'x86',bitness:'64'},allPlatforms),'windows-x64');
});
test('expanded manifest rejects a missing architecture, duplicate and mismatched filename',()=>{
  const manifest={...selectRelease([five()]),requiredPlatforms:allPlatforms};manifest.files.forEach(f=>f.sha256='a'.repeat(64));
  assert.ok(validateManifest(manifest));
  for (const mutate of [m=>m.files.pop(),m=>m.requiredPlatforms.pop(),m=>m.files[0].platform=m.files[1].platform,m=>m.files[0].file='Kexu-2.0-RC8-Windows-x64-Setup.exe',m=>{m.files[0].file=m.files[0].file.replace('RC8','RC7');m.files[0].url=assetUrl(m.tag,m.files[0].file);}]){const changed=structuredClone(manifest);mutate(changed);assert.equal(validateManifest(changed),false);}
});
test('binds the embedded installer synchronously before any network lookup',()=>{
  const links=platforms.map(p=>({dataset:{platform:p.id},href:assetUrl('v2.0.0-rc.8','Kexu-2.0-RC8-'+p.suffix)}));
  const smart={dataset:{},removeAttribute(){},addEventListener(){}};const label={};
  const options={querySelectorAll:()=>links,querySelector:selector=>links.find(a=>selector.includes(a.dataset.platform))};
  const document={querySelector:selector=>selector==='#smart-download'?smart:selector==='#download-options'?options:label};
  bindDownloads(document,{platform:'MacIntel',userAgent:'Safari',maxTouchPoints:0});
  assert.equal(smart.dataset.platform,'macos-universal');assert.ok(smart.href.endsWith('macOS-Universal.dmg'));assert.match(label.textContent,/Intel/);
});
