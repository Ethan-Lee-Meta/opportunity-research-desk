# 探索台

小游戏研究、MVP 方案、游戏开发资料和小红书内容工作台。自托管版本使用 Node.js 24 和 SQLite，运行时无第三方依赖。

## 启动

1. 安装 Node.js 24，执行 `npm run build`。
2. 在项目目录创建 `.env`，设置独立的 `DESK_PASSWORD`，至少 16 个字符。默认登录名为 `desk`，可用 `DESK_USER` 更改。将 `.env` 的读取权限限制在运行账户。
3. 执行 `npm start`。服务默认监听 `127.0.0.1:8484`，可通过 SSH 本地转发，或由同机 HTTPS 反向代理提供访问。

直接在网络上监听时，同时设置 `DESK_HOST`、`DESK_TLS_CERT`、`DESK_TLS_KEY`，并使用客户端信任、与访问地址匹配的证书。可通过 `DESK_PORT` 调整端口。

需要允许匿名浏览时，在完成网站对外开放所需的备案和 HTTPS 配置后设置 `DESK_PUBLIC_READ=1`。访问页面、静态素材和研究读取接口无需登录。管理用的 `/mcp` 与写入操作继续要求管理员凭证。反向代理与应用在同一台机器时，应用可保持监听 `127.0.0.1`。

## 数据与更新

- SQLite 默认存放于 `data/research.sqlite`，可用 `DESK_DB` 指定服务器持久路径。迁移随服务启动执行。
- 导入从源站导出的公开研究快照使用 `npm run import-research -- /path/to/research-snapshot.json`。以来源和观察日期去重，有更新版本时保留较新的记录。
- `/api/research` 提供研究记录读取，授权的 `/mcp` 提供研究读写和游戏资料查询。
- 浏览器收藏和笔记按站点地址存放。原地址上的本地记录可通过原站导出留档。

## 游戏与开发者监测

- `npm run monitor` 从已配置的公开榜单和开发者来源生成监测快照。采集器和 Web 服务使用 `DESK_MONITOR_CACHE` 指定同一个文件，默认 `data/monitor.json`。采集过程使用独立快照，无需网站管理凭证。
- `GET /api/monitor` 读取最近快照，支持 `HEAD`。启用 `DESK_PUBLIC_READ=1` 后可匿名读取。首次生成前返回空列表，读到不可用的快照时返回 `503`。来源状态 `ok` 表示抓取成功，`stale` 表示保留上次成功结果，`error` 表示抓取失败且没有可用缓存，`manual` 表示需手动查看。
- 榜单观察、作者原文与探索台的玩法推断分开记录。名次按来源和口径解读，图片来自公开来源，缺图时保留文字摘要。登录、授权或接口受限的平台需要另外接入。
- CrazyGames 的 Node 网络请求超时时，采集器会尝试用系统 `curl` 读取同一个公开页面。建议在 Ubuntu 上保留 `curl`。

### Ubuntu 定时运行

已用 systemd 部署的服务器可把 `DESK_MONITOR_CACHE=/var/lib/opportunity-desk/monitor.json` 加入 Web 服务的环境文件（当前为 `/etc/opportunity-desk.env`），并重启 Web 服务。下面的安装命令使用当前发布目录与已有的 Node 可执行文件，先校验并写入两个 systemd 单元。第一个任务手动触发，后续每六小时运行，停机错过的任务将在恢复后补跑一次。

```sh
sudo bash deploy/install-monitor-service.sh /opt/opportunity-desk/releases/RELEASE_COMMIT /opt/opportunity-desk/runtime/v24.22.2/bin/node
sudo systemctl daemon-reload
sudo systemctl start opportunity-desk-monitor.service
sudo systemctl enable --now opportunity-desk-monitor.timer
systemctl list-timers opportunity-desk-monitor.timer
sudo journalctl -u opportunity-desk-monitor.service -n 30 --no-pager
```

部署新版本时，用新发布路径重新安装单元，再执行 `daemon-reload`。监测文件保存在同一个持久目录，换版时可继续使用。

### 两个站点入口

本 GitHub 仓库是前端与随版本发布资料的唯一维护位置。ECS 和 ChatGPT Site 用同一版 `public/`、`worker/` 与 `scripts/build.mjs` 构建。Sites 的 `.openai/hosting.json`、D1、登录设置和现有研究任务保留在原项目。发布前核对两个产物的前端资源版本。

原 Sites 的每日研究写入 D1。同步至免登录的 ECS 时，先从原库筛出公开资料，再导入 ECS。个人笔记、登录信息与后台统计不属于公开快照。ECS 的自动采集快照可随前端版本发布到 Sites，页面标明采集时间及快照性质。未配置可从两端访问的授权传输前，动态数据按此流程同步，不随代码推送自动互传。
