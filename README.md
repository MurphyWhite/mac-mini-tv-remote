# Mac mini 客厅遥控器

让接在电视上的 Mac mini 用日常 Chrome 播放 Netflix、哔哩哔哩和 YouTube。在同一家庭网络的手机浏览器里，可以发送视频分享链接，控制暂停、继续、前后跳转 10 秒和全屏。

Netflix 页面支持按片名搜索、选择用户、季和剧集，也能用方向键浏览首页推荐。电视出现跳过片头或下一集按钮时，手机可以点选。可用操作取决于 Netflix 当前的网页布局。

## 在 Mac 上运行

需要 Google Chrome、Node.js 22.12 或更高版本和 npm。在项目目录运行：

```sh
npm ci
(umask 077; test -s pair.key || openssl rand -hex 12 > pair.key)
```

在你平时登录视频网站的 Chrome 配置中打开 `chrome://extensions/`，启用开发者模式，点击「加载已解压的扩展程序」，选择本项目的 `Chrome遥控器` 目录。

运行 `networksetup -listallhardwareports` 找到家庭网络正在使用的接口，例如 Wi-Fi 的 en0。按实际接口启动：

```sh
LAN_INTERFACE=en0 node server.mjs
```

保持服务运行。用 `ipconfig getifaddr en0` 查看 Mac 的局域网地址，在手机打开 `http://<Mac局域网地址>:17836/`，首次操作前填入 Mac 上 `cat pair.key` 显示的配对码。Chrome 扩展通过本机回环端口 17837 连接服务。请仅在可信家庭网络使用此 HTTP 遥控器。

## 测试

在装有 Chrome 的 Mac 上运行 `node --test`。
