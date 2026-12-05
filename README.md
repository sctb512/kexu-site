# 课序 · 项目官网

[访问官网](https://sctb512.github.io/kexu-site/) · [应用仓库](https://github.com/sctb512/kexu) · [版本下载](https://github.com/sctb512/kexu/releases)

独立静态产品主页，介绍导入、排课、调课和持续更新同一份 Excel 的使用路径。界面示意使用可访问 HTML 表格，非软件截图；不上传学校数据、不要求登录、不嵌入统计追踪。站点无构建框架或前端依赖。

## 本地预览与验证

```sh
node --test tools/download.test.mjs
python3 tools/build.py
python3 -m http.server 4174 --bind 127.0.0.1 --directory dist
```

## 发布与下载联动

推送 main 自动校验并部署 GitHub Pages，PR 只执行校验。主页通过公共 Releases API 选择同时拥有 Windows 安装程序、macOS 镜像、发布清单、SHA-256 和两平台验收附件的完整版本。优先正式版，没有正式版时显示最新完整预览版。上传中的草稿或单平台版本不会替换下载入口。

浏览器不跨域读取二进制发布附件；从 GitHub API 的版本元数据识别完整版本，直接导航到附件下载 URL。应用发布脚本在 release body 写入可读验证状态，站点如实显示 Windows 原生功能是否待验收。

构建时 `python3 tools/build.py --refresh` 下载并校验最新完整发布清单，生成无需 JavaScript 也有效的固定版本下载链接。API 不可用时保留已验证的 `site/release-fallback.json`；正常浏览时继续动态发现后续版本，无需修改官网代码或配置跨仓库密钥。

网站只提供本次已交付的 macOS Apple Silicon 和 Windows x64；不把 Intel Mac、Windows ARM 原生安装包作为可用产品宣传。当前预览版签名、公证和平台验收边界见下载区与发布说明。
