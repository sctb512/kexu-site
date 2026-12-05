import {readFile,writeFile} from 'node:fs/promises';
import {selectRelease,validateManifest} from '../site/download.js';
const path = process.argv[2];
try {
  const response = await fetch('https://api.github.com/repos/sctb512/kexu/releases?per_page=20',{headers:{'User-Agent':'kexu-site-build'},signal:AbortSignal.timeout(10000)});
  if (!response.ok) throw new Error(`Release API ${response.status}`);
  const release = selectRelease(await response.json());
  if (!release) throw new Error('No complete public release');
  const metadata = await fetch(`https://github.com/sctb512/kexu/releases/download/${release.tag}/release-manifest.json`,{signal:AbortSignal.timeout(10000)});
  if (!metadata.ok) throw new Error(`Release manifest ${metadata.status}`);
  const manifest = await metadata.json();
  if (!validateManifest(manifest) || manifest.tag !== release.tag || manifest.files.some(file => !release.files.some(asset=>asset.file===file.file && asset.bytes===file.bytes))) throw new Error('Manifest does not match published assets');
  await writeFile(path,JSON.stringify(manifest,null,2)+'\n');
  console.log(`Verified release fallback refreshed: ${manifest.tag}`);
} catch(error) {
  const fallback=JSON.parse(await readFile(path,'utf8'));
  if (!validateManifest(fallback)) throw error;
  console.warn(`Keeping verified fallback ${fallback.tag}: ${error.message}`);
}
