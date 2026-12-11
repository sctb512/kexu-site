"""Validate the static page and embed verified, JavaScript-independent download links."""
from pathlib import Path
import argparse, hashlib, html, json, re, shutil, subprocess
from html.parser import HTMLParser
from urllib.parse import quote, urlparse

root = Path(__file__).resolve().parents[1]
parser = argparse.ArgumentParser(); parser.add_argument('--out', default='dist'); parser.add_argument('--refresh', action='store_true')
args = parser.parse_args(); source = root / 'site'; output = (root / args.out).resolve()
if output == root or output == source or root not in output.parents: raise SystemExit('Output must be a separate directory inside the website repository')
if output.exists(): shutil.rmtree(output)
shutil.copytree(source,output)
if args.refresh: subprocess.run(['node',str(root/'tools/refresh.mjs'),str(output/'release-fallback.json')],check=True)
fallback = json.loads((output/'release-fallback.json').read_text(encoding='utf-8'))
files = {f['platform']: f for f in fallback['files']}
required={'windows-x64','macos-arm64'} if fallback.get('schemaVersion')==1 else {'macos-arm64','macos-x64','macos-universal','windows-x64','windows-arm64'}
if set(files)!=required or len(files)!=len(fallback['files']):raise ValueError('Incomplete release fallback')
if fallback.get('schemaVersion') not in (1,2):raise ValueError('Unknown release schema')
tag = fallback['tag']; base = f'https://github.com/sctb512/kexu/releases/download/{tag}/'
for file in files.values():
    if file['url'] != base + quote(file['file'],safe='') or file['bytes'] <= 1_000_000 or not re.fullmatch('[a-f0-9]{64}',file['sha256']): raise ValueError('Invalid fallback asset')
page = (output/'index.html').read_text(encoding='utf-8')
if fallback.get('validation',{}).get('windowsStartupKnownFailure'):raise ValueError('Known-bad release cannot be used as a fallback')
labels={
 'macos-universal':('Mac 通用版','Intel 与 M 系列 · macOS 12+'),
 'macos-arm64':('Mac · M 系列','M 系列芯片 · macOS 12+'),
 'macos-x64':('Mac · Intel','Intel 处理器 · macOS 12+'),
 'windows-x64':('Windows · x64','Intel / AMD · Windows 10+'),
 'windows-arm64':('Windows · ARM64','Windows 11 ARM · 随包 x64 排课引擎'),
}
for key in labels:
 if key.startswith('macos-') and key in files:
  label,detail=labels[key];labels[key]=(label,detail.replace('macOS 12+',('macOS 14' if fallback['schemaVersion']==1 else files[key].get('minimumOS','macOS 12'))+'+'))
options=''.join('<a data-platform="'+key+'" data-detail="'+html.escape(detail,quote=True)+'" href="'+html.escape(files[key]['url'],quote=True)+'" download><span>'+html.escape(label)+'</span><small>'+html.escape(detail)+'</small></a>' for key,(label,detail) in labels.items() if key in files)
page=page.replace('__PLATFORM_OPTIONS__',options)
values={'__MAC_MINIMUM__':'macOS 14' if fallback['schemaVersion']==1 else files['macos-arm64'].get('minimumOS','macOS 12'),'__VERSION__':fallback['version'],'__CHANNEL__':'预览版' if fallback.get('prerelease') else '正式版',
 '__RELEASE_URL__':f'https://github.com/sctb512/kexu/releases/tag/{tag}','__CHECKSUM_URL__':base+'SHA256SUMS'}
for key, value in values.items(): page = page.replace(key,html.escape(value,quote=True))
if re.search(r'__[A-Z_]+__',page): raise ValueError('Unresolved build placeholder')
# A refreshed HTML page must not accidentally run a cached script for an old DOM.
for name in ('site.css','download.js','demo.js'):
    file=output/name
    fingerprint=hashlib.sha256(file.read_bytes()).hexdigest()[:12]
    hashed=file.with_name(file.stem+'.'+fingerprint+file.suffix)
    file.rename(hashed)
    page=page.replace('"'+name+'"','"'+hashed.name+'"')
class Check(HTMLParser):
    def __init__(self): super().__init__(); self.ids=set(); self.anchors=[]
    def handle_starttag(self,tag,attrs):
        attrs=dict(attrs)
        if 'id' in attrs:
            if attrs['id'] in self.ids: raise ValueError('Duplicate ID')
            self.ids.add(attrs['id'])
        for field in ('href','src'):
            value=attrs.get(field,'')
            if value.startswith('#'): self.anchors.append(value[1:])
            elif value and not urlparse(value).scheme and value not in ('./',):
                path=(output/value).resolve()
                if output not in path.parents or not path.is_file(): raise ValueError('Missing local asset: '+value)
check=Check();check.feed(page)
if any(anchor not in check.ids for anchor in check.anchors): raise ValueError('Broken page anchor')
(output/'index.html').write_text(page,encoding='utf-8')
(output/'.nojekyll').touch()
print(f'Static site verified: {output}; {fallback["version"]}; both platforms available')
