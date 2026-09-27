# 鹈鹕骑行派对

最多十人共处的紧凑 3D 骑行游乐岛。无需注册，点击开骑；自由探索、跳台、推球、聊天和自愿环岛挑战。不设计成长、解锁、赛季或付费属性。

源码仓库：[shellus/pelican-bike-party](https://github.com/shellus/pelican-bike-party)。公开源码不等同于已部署在线游戏。

## 启动

需要 Node.js 22.12 或更新版本。

```sh
npm ci
npm start
```

默认打开 `http://localhost:3000`。`HOST` 默认 `0.0.0.0`，`PORT` 默认 `3000`。同局域网的朋友可以通过运行机器的局域网地址加入；公网访问需要可达域名、HTTPS 与 WebSocket 反向代理。设置中的邀请按钮复制当前入口，localhost 链接只适用于本机。

生产构建与运行：

```sh
npm run build
npm run prod
```

开发模式直接处理源文件，修改后刷新页面；不会在游玩时自动刷新。生产模式只提供 `dist/` 内的构建产物。

## 玩法与验证

- [操作与游玩方式](docs/play.md)
- [网络、模拟与会话架构](docs/architecture.md)
- [配色、字体与控件设计规范](DESIGN.md)
- [验证命令与运行边界](docs/validation.md)
- [已知限制与后续工作](docs/known-gaps.md)

运行 `npm test` 验证物理与真实 WebSocket 客户端；`npm run build` 验证生产构建。浏览器与十人容量验证见对应文档。

## 目录

- `server.js`：开发/生产启动与静态资源服务。
- `server/`：权威世界、游客连接、聊天与环岛挑战。
- `shared/`：客户端与服务器共用的地图、地形与骑行物理。
- `src/game/`：Three.js 场景、骑手、镜头、输入与音效。
- `src/ui/`：React 游戏控件；临时面板使用 Radix Dialog。
- `public/assets/`：项目原有角色头像。
- `art-inbox/`、`art-ref/`：本地美术工作素材，不作为运行依赖。
- `tests/`、`scripts/`：自动验证与容量测试。

世界和挑战只保留在服务进程内存中。游客短线保留 30 秒，名字、外观和设置保存在浏览器；服务器重启会清空当次分数及挑战。原 Phaser 原型由 Git 初始提交保留。
