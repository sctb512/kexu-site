export const repository = 'sctb512/kexu';
const releaseBase = `https://github.com/${repository}/releases`;
const proofs = ['release-manifest.json', 'SHA256SUMS', 'macOS-acceptance.json', 'Windows-acceptance.json'];
const tagPattern = /^v\d+\.\d+\.\d+(?:-[\w.]+)?$/;
export function assetUrl(tag, filename) {
  return `${releaseBase}/download/${tag}/${encodeURIComponent(filename)}`;
}
export function validateManifest(manifest) {
  if (manifest?.schemaVersion !== 1 || manifest.repository !== repository || !tagPattern.test(manifest.tag) || !Array.isArray(manifest.files) || manifest.files.length !== 2) return false;
  if (new Set(manifest.files.map(file => file.platform)).size !== 2) return false;
  return ['windows-x64','macos-arm64'].every(platform => manifest.files.some(file =>
    file.platform === platform && file.url === assetUrl(manifest.tag,file.file) && Number.isSafeInteger(file.bytes) && file.bytes > 1_000_000 && /^[a-f0-9]{64}$/.test(file.sha256) &&
    (platform === 'windows-x64' ? /^Kexu-.+-Windows-x64-Setup\.exe$/ : /^Kexu-.+-macOS-AppleSilicon\.dmg$/).test(file.file)));
}
function completeRelease(release) {
  if (!release || release.draft || !tagPattern.test(release.tag_name) || !Array.isArray(release.assets)) return null;
  const assets = release.assets.filter(asset => asset.state === 'uploaded' && asset.size > 0 && asset.browser_download_url === assetUrl(release.tag_name, asset.name));
  if (!proofs.every(name => assets.some(asset => asset.name === name))) return null;
  const windows = assets.find(asset => /^Kexu-(.+)-Windows-x64-Setup\.exe$/.test(asset.name) && asset.size > 1_000_000);
  const mac = assets.find(asset => /^Kexu-(.+)-macOS-AppleSilicon\.dmg$/.test(asset.name) && asset.size > 1_000_000);
  if (!windows || !mac || windows.name.replace(/-Windows-x64-Setup\.exe$/, '') !== mac.name.replace(/-macOS-AppleSilicon\.dmg$/, '')) return null;
  let validation = {};
  try { validation = JSON.parse(release.body?.match(/<!-- kexu-validation:(.*?) -->/)?.[1] ?? '{}'); } catch {}
  if (validation.windowsStartupKnownFailure) return null;
  return {schemaVersion: 1, repository, tag: release.tag_name, version: windows.name.slice(5).replace(/-Windows-x64-Setup\.exe$/, '').replace('-RC',' RC'),
    prerelease: release.prerelease || release.tag_name.includes('-'), validation,
    files: [{platform:'windows-x64',file:windows.name,url:windows.browser_download_url,bytes:windows.size},
            {platform:'macos-arm64',file:mac.name,url:mac.browser_download_url,bytes:mac.size}]};
}
export function selectRelease(releases) {
  if (!Array.isArray(releases)) return null;
  const candidates = [...releases].sort((a,b) => (Date.parse(b.published_at)||0) - (Date.parse(a.published_at)||0)).map(completeRelease).filter(Boolean);
  return candidates.find(release => !release.prerelease) ?? candidates[0] ?? null;
}
// Choose an available download, not a claim that the browser reveals the CPU.
// Apple Silicon browsers can also report MacIntel and "Intel Mac OS X".
export function selectPlatform({platform = '', architecture = '', bitness = '', userAgent = '', mobile = false, maxTouchPoints = 0} = {}) {
  if (mobile || /Android|iPhone|iPad|iPod|Mobile|Windows Phone/i.test(userAgent) || (/mac/i.test(platform) && maxTouchPoints > 1)) return null;
  const mac = /mac/i.test(platform) || /Macintosh|Mac OS X/i.test(userAgent);
  const windows = /win/i.test(platform) || /Windows NT/i.test(userAgent);
  if (mac && (!architecture || /^(arm|arm64|aarch64)$/i.test(architecture))) return 'macos-arm64';
  if (windows && !/arm|aarch/i.test(architecture + ' ' + userAgent) && bitness !== '32' && (!architecture || /^(x86|x64|amd64)$/i.test(architecture))) return 'windows-x64';
  return null;
}
function configureSmartDownload(hints) {
  const smart = document.querySelector('#smart-download');
  const platform = selectPlatform(hints);
  if (platform) {
    smart.dataset.platform = platform;
    const source = document.querySelector(`.download-row [data-platform="${platform}"]`);
    // A known-bad release must remain an explicit choice, never a direct download.
    smart.href = source.href;
    if (/\.(dmg|exe)$/i.test(new URL(source.href).pathname)) smart.download = new URL(source.href).pathname.split('/').pop();
    else smart.removeAttribute('download');
    document.querySelector('#download-platform').textContent = platform === 'macos-arm64'
      ? 'macOS · 适用于 M 系列芯片' : 'Windows · 适用于 64 位 x64';
  } else {
    delete smart.dataset.platform;
    smart.href = '#download-options';
    smart.removeAttribute('download');
    document.querySelector('#download-platform').textContent = '选择需要的 macOS 或 Windows 安装包';
  }
}
function updatePage(info) {
  const knownFailure=info.validation?.windowsStartupKnownFailure===true;
  for (const anchor of document.querySelectorAll('[data-platform]')) {
    const file = info.files.find(item => item.platform === anchor.dataset.platform);
    if (file) {
      anchor.href = knownFailure && file.platform==='windows-x64' ? `${releaseBase}/tag/${info.tag}` : file.url;
      if (knownFailure && file.platform==='windows-x64') anchor.removeAttribute('download');
      else anchor.download = file.file;
      anchor.title = `${info.version} · ${(file.bytes / 1024 / 1024).toFixed(1)} MB`;
      if (anchor.classList.contains('download-button') && file.platform==='windows-x64') {
        const arrow=document.createElement('span'); arrow.setAttribute('aria-hidden','true'); arrow.textContent=knownFailure?'↗':'↓';
        anchor.replaceChildren(knownFailure?'修复进展':'下载 .exe',arrow);
      }
    }
  }
  document.querySelector('#release-status').textContent = `${info.version} · ${info.prerelease ? '预览版本' : '正式版本'}`;
  document.querySelector('#release-link').href = `${releaseBase}/tag/${info.tag}`;
  document.querySelector('#checksum-link').href = assetUrl(info.tag,'SHA256SUMS');
  document.querySelector('#validation-note').textContent = knownFailure ? 'RC4 已确认存在 Windows 启动问题，请暂勿安装，等待 RC5 修复版本。' : info.validation?.windowsHostApplicationE2E === true
    ? '两平台自动流程验收结果与校验值随版本提供。'
    : 'Windows 图形功能仍待原生 Windows 主机验收；目前已验证安装与随包服务。';
  const smart = document.querySelector('#smart-download');
  if (smart.dataset.platform) smart.href = knownFailure && smart.dataset.platform==='windows-x64' ? `${releaseBase}/tag/${info.tag}` : info.files.find(item => item.platform === smart.dataset.platform)?.url ?? '#download-options';
}
async function initialize() {
  const data = navigator.userAgentData;
  let hints = {platform: data?.platform || navigator.platform, userAgent: navigator.userAgent, mobile: data?.mobile, maxTouchPoints: navigator.maxTouchPoints};
  // Bind the verified, embedded URL immediately, before either network request.
  configureSmartDownload(hints);
  const smart = document.querySelector('#smart-download');
  smart.addEventListener('click', event => {
    if (smart.dataset.platform) return; // Native link navigation starts the download.
    event.preventDefault();
    const options = document.querySelector('#download-options');
    options.open = true;
    options.querySelector('a').focus({preventScroll:true});
  });
  // Client hints refine compatibility when available; never block download on them.
  if (data?.getHighEntropyValues) {
    Promise.resolve().then(() => data.getHighEntropyValues(['architecture','bitness'])).then(values => {
      hints = {...hints,...values};
      configureSmartDownload(hints);
    }).catch(() => {});
  }
  try {
    const response = await fetch('release-fallback.json', {signal:AbortSignal.timeout(4000)});
    if (response.ok) { const manifest = await response.json(); if (validateManifest(manifest)) updatePage(manifest); }
  } catch {}
  try {
    const response = await fetch(`https://api.github.com/repos/${repository}/releases?per_page=20`, {credentials:'omit',signal:AbortSignal.timeout(6000)});
    if (!response.ok) return;
    const release = selectRelease(await response.json());
    if (release) updatePage(release);
  } catch { /* Fixed, verified links remain usable when GitHub API is unavailable. */ }
}
if (typeof document !== 'undefined') initialize();
