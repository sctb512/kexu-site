export const repository = 'sctb512/kexu';
const releaseBase = `https://github.com/${repository}/releases`;
const tagPattern = /^v\d+\.\d+\.\d+(?:-[\w.]+)?$/;
export const platforms = [
  {id:'macos-universal',suffix:'macOS-Universal.dmg',label:'Mac 通用版',detail:'Intel 与 M 系列 · macOS 12+'},
  {id:'macos-arm64',suffix:'macOS-AppleSilicon.dmg',label:'Mac · M 系列',detail:'M 系列芯片 · macOS 12+'},
  {id:'macos-x64',suffix:'macOS-Intel.dmg',label:'Mac · Intel',detail:'Intel 处理器 · macOS 12+'},
  {id:'windows-x64',suffix:'Windows-x64-Setup.exe',label:'Windows · x64',detail:'Intel / AMD · Windows 10+'},
  {id:'windows-arm64',suffix:'Windows-arm64-Setup.exe',label:'Windows · ARM64',detail:'Windows 11 ARM · 随包 x64 排课引擎'},
];
const core = ['macos-arm64','windows-x64'];
export function assetUrl(tag, filename) { return `${releaseBase}/download/${tag}/${encodeURIComponent(filename)}`; }
function fileMatches(file) {
  const spec=platforms.find(p=>p.id===file.platform);
  return spec && /^Kexu-[A-Za-z0-9.-]+-/.test(file.file) && file.file.endsWith('-'+spec.suffix);
}
export function validateManifest(manifest) {
  if (manifest?.validation?.windowsStartupKnownFailure) return false;
  if (![1,2].includes(manifest?.schemaVersion) || manifest.repository!==repository || !tagPattern.test(manifest.tag) || !Array.isArray(manifest.files)) return false;
  const required=manifest.schemaVersion===2?platforms.map(p=>p.id):core;
  if (manifest.files.length!==required.length || new Set(manifest.files.map(f=>f.platform)).size!==required.length || !required.every(id=>manifest.files.some(f=>f.platform===id))) return false;
  if (manifest.schemaVersion===2 && (!Array.isArray(manifest.requiredPlatforms) || new Set(manifest.requiredPlatforms).size!==required.length || !required.every(id=>manifest.requiredPlatforms.includes(id)))) return false;
  const versions=manifest.files.map(f=>{const spec=platforms.find(p=>p.id===f.platform);return spec?f.file?.slice(5,-(spec.suffix.length+1)):null;});
  if (new Set(versions).size!==1) return false;
  return manifest.files.every(file=>fileMatches(file) && file.url===assetUrl(manifest.tag,file.file) && Number.isSafeInteger(file.bytes) && file.bytes>1_000_000 && /^[a-f0-9]{64}$/.test(file.sha256));
}
function completeRelease(release) {
  if (!release || release.draft || !tagPattern.test(release.tag_name) || !Array.isArray(release.assets)) return null;
  const assets=release.assets.filter(a=>a.state==='uploaded' && a.size>0 && a.browser_download_url===assetUrl(release.tag_name,a.name));
  const expanded=assets.some(a=>platforms.some(p=>a.name===p.id+'-acceptance.json') || platforms.filter(p=>!core.includes(p.id)).some(p=>a.name.endsWith('-'+p.suffix)));
  const required=expanded?platforms:platforms.filter(p=>core.includes(p.id));
  const proofs=expanded?required.map(p=>p.id+'-acceptance.json'):['macOS-acceptance.json','Windows-acceptance.json'];
  if (!['release-manifest.json','SHA256SUMS',...proofs].every(name=>assets.some(a=>a.name===name))) return null;
  const files=required.map(p=>{
    const asset=assets.find(a=>a.name.startsWith('Kexu-') && a.name.endsWith('-'+p.suffix) && a.size>1_000_000);
    return asset && {platform:p.id,file:asset.name,url:asset.browser_download_url,bytes:asset.size};
  });
  if (files.some(f=>!f)) return null;
  const versions=files.map(f=>f.file.slice(5,-(platforms.find(p=>p.id===f.platform).suffix.length+1)));
  if (new Set(versions).size!==1) return null;
  let validation={};try {validation=JSON.parse(release.body?.match(/<!-- kexu-validation:(.*?) -->/)?.[1]??'{}');}catch{}
  if (validation.windowsStartupKnownFailure) return null;
  return {schemaVersion:expanded?2:1,repository,tag:release.tag_name,version:versions[0].replace('-RC',' RC'),prerelease:release.prerelease||release.tag_name.includes('-'),validation,files};
}
export function selectRelease(releases) {
  if (!Array.isArray(releases)) return null;
  const candidates=[...releases].sort((a,b)=>(Date.parse(b.published_at)||0)-(Date.parse(a.published_at)||0)).map(completeRelease).filter(Boolean);
  return candidates.find(r=>!r.prerelease)??candidates[0]??null;
}
// This selects an available package; a masked MacIntel UA is not a CPU diagnosis.
export function selectPlatform({platform='',architecture='',bitness='',userAgent='',mobile=false,maxTouchPoints=0}={}, available=core) {
  const has=id=>available.includes(id);
  if (mobile || /Android|iPhone|iPad|iPod|Mobile|Windows Phone/i.test(userAgent) || (/mac/i.test(platform)&&maxTouchPoints>1)) return null;
  if (/mac/i.test(platform)||/Macintosh|Mac OS X/i.test(userAgent)) {
    if (/^(arm|arm64|aarch64)$/i.test(architecture)) return has('macos-arm64')?'macos-arm64':has('macos-universal')?'macos-universal':null;
    if (/^(x86|x64|amd64)$/i.test(architecture)) return has('macos-x64')?'macos-x64':has('macos-universal')?'macos-universal':null;
    return has('macos-universal')?'macos-universal':!architecture&&has('macos-arm64')?'macos-arm64':null;
  }
  if (/win/i.test(platform)||/Windows NT/i.test(userAgent)) {
    if (bitness==='32') return null;
    if (/arm|aarch/i.test(architecture+' '+userAgent)) return has('windows-arm64')?'windows-arm64':null;
    return (!architecture||/^(x86|x64|amd64)$/i.test(architecture))&&has('windows-x64')?'windows-x64':null;
  }
  return null;
}
export function bindDownloads(document,navigator) {
  const smart=document.querySelector('#smart-download');
  const options=document.querySelector('#download-options');
  const data=navigator.userAgentData;
  let hints={platform:data?.platform||navigator.platform,userAgent:navigator.userAgent,mobile:data?.mobile,maxTouchPoints:navigator.maxTouchPoints};
  function configure() {
    const available=[...options.querySelectorAll('[data-platform]')].map(a=>a.dataset.platform);
    const selected=selectPlatform(hints,available);
    const link=selected?options.querySelector(`[data-platform="${selected}"]`):null;
    if (link) {
      smart.dataset.platform=selected;smart.href=link.href;
      smart.download=new URL(link.href).pathname.split('/').pop();
      const spec=platforms.find(p=>p.id===selected);
      document.querySelector('#download-platform').textContent=link.dataset.detail||spec.detail;
    } else {
      delete smart.dataset.platform;smart.removeAttribute('download');smart.href='#download-options';
      document.querySelector('#download-platform').textContent='选择适合电脑的安装包';
    }
  }
  configure();
  smart.addEventListener('click',event=>{
    if (smart.dataset.platform || event.defaultPrevented || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();options.scrollIntoView({block:'start'});options.querySelector('a')?.focus({preventScroll:true});
  });
  if (data?.getHighEntropyValues) Promise.resolve().then(()=>data.getHighEntropyValues(['architecture','bitness'])).then(values=>{hints={...hints,...values};configure();}).catch(()=>{});
  return info=>{
    const available=platforms.filter(p=>info.files.some(f=>f.platform===p.id));
    const list=options.querySelector('.platform-grid');
    list.replaceChildren(...available.map(spec=>{
      const file=info.files.find(f=>f.platform===spec.id);
      const a=document.createElement('a');a.dataset.platform=spec.id;a.href=file.url;a.download=file.file;
      a.dataset.detail=spec.detail.replace('macOS 12+',info.schemaVersion===1?'macOS 14+':(file.minimumOS||'macOS 12')+'+');
      a.title=`${info.version} · ${(file.bytes/1024/1024).toFixed(1)} MB`;
      const title=document.createElement('span');title.textContent=spec.label;
      const note=document.createElement('small');note.textContent=a.dataset.detail;
      a.append(title,note);return a;
    }));
    const minimum=document.querySelector('#mac-minimum');if(minimum)minimum.textContent=info.schemaVersion===1?'macOS 14':info.files.find(f=>f.platform==='macos-arm64')?.minimumOS||'macOS 12';
    document.querySelector('#release-status').textContent=`${info.version} · ${info.prerelease?'预览版':'正式版'}`;
    document.querySelector('#release-link').href=`${releaseBase}/tag/${info.tag}`;
    document.querySelector('#checksum-link').href=assetUrl(info.tag,'SHA256SUMS');
    configure();
  };
}
async function initialize() {
  const update=bindDownloads(document,navigator);
  try {const r=await fetch('release-fallback.json',{signal:AbortSignal.timeout(4000)});if(r.ok){const info=await r.json();if(validateManifest(info)) update(info);}}catch{}
  try {const r=await fetch(`https://api.github.com/repos/${repository}/releases?per_page=20`,{credentials:'omit',signal:AbortSignal.timeout(6000)});if(r.ok){const info=selectRelease(await r.json());if(info)update(info);}}catch{}
}
if (typeof document!=='undefined') initialize();
