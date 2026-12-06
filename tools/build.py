"""Validate the static page and embed verified, JavaScript-independent download links."""
from pathlib import Path
import argparse, html, json, re, shutil, subprocess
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
if set(files) != {'windows-x64','macos-arm64'}: raise ValueError('Incomplete release fallback')
tag = fallback['tag']; base = f'https://github.com/sctb512/kexu/releases/download/{tag}/'
for file in files.values():
    if file['url'] != base + quote(file['file'],safe='') or file['bytes'] <= 1_000_000 or not re.fullmatch('[a-f0-9]{64}',file['sha256']): raise ValueError('Invalid fallback asset')
page = (output/'index.html').read_text(encoding='utf-8')
known_failure=fallback.get('validation',{}).get('windowsStartupKnownFailure') is True
values = {'__VERSION__':fallback['version'], '__CHANNEL__':'预览版本' if fallback.get('prerelease') else '正式版本', '__MAC_URL__':files['macos-arm64']['url'], '__WIN_URL__':f'https://github.com/sctb512/kexu/releases/tag/{tag}' if known_failure else files['windows-x64']['url'], '__WIN_LABEL__':'修复进展' if known_failure else '下载 .exe', '__WIN_ARROW__':'↗' if known_failure else '↓',
    '__RELEASE_URL__':f'https://github.com/sctb512/kexu/releases/tag/{tag}', '__CHECKSUM_URL__':base+'SHA256SUMS',
    '__VALIDATION__':'RC4 已确认存在 Windows 启动问题，请暂勿安装，等待 RC5 修复版本。' if known_failure else '两平台自动流程验收结果与校验值随版本提供。' if fallback.get('validation',{}).get('windowsHostApplicationE2E') else 'Windows 图形功能仍待原生 Windows 主机验收；目前已验证安装与随包服务。'}
for key, value in values.items(): page = page.replace(key,html.escape(value,quote=True))
if re.search(r'__[A-Z_]+__',page): raise ValueError('Unresolved build placeholder')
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
