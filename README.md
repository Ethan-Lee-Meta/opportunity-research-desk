# 探索台

研究国内、海外与跨境的网络收入机会。按变现方式和平台比较客户、准入、收费、成交证据与验证成本。游戏、内容制作和工具是专题。自托管版本使用 Node.js 24 和 SQLite，运行时无第三方依赖。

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

## 网络收入平台监测

- `/#coverage` 可按地区、变现方式和采集状态查看平台。`public/income-sources.json` 记录官方入口和访问方式，`public/income-evidence.json` 保留人工核对的规则、收费、经营者自述和平台汇总成交。收录时间、官网更新时间、成交期间和计费口径分别记录。
- `research/income-cases.json` 记录每个平台的一条主要案例或证据缺口，含获客、收费、成交、成本和首步。构建生成精简索引 `/income-case-index.json` 与单平台 JSON。引用经营者自述、公开平台订单或平台汇总时分别标记，到账凭证单独说明。
- GitHub 的现有中转任务每六小时采集可访问的一手规则与定价，`direction=income` 可手动刷新。受限渠道显示人工核查，失败时保留上次成功和来源。自动抓到规则或报价不会被标成已成交。
- 自动采集的退避状态由现有中转任务跨运行保留。到期重试在下一次中转调度执行，限流时遵守 `Retry-After`（暂停封顶 7 天）。403 等访问失败不会永久拉黑：首次 24 小时后复查、再次失败 7 天后复查，401 为 7 天，410、无效地址、重定向和第二次 404 为 30 天。状态文件损坏时会被隔离为 `.corrupt-<时间戳>` 并重新开始，不会卡死后续同步。自托管可用独立的 `DESK_INCOME_STATE_DIR` 保存重试状态，按需配置公开目录之外的 `DESK_INCOME_SNAPSHOT_DIR` 保存原始 HTML。采集重试的回归测试用 `npm run test:income` 运行，改动 `scripts/**` 时 CI 自动执行。页面已抓取但未识别到证据时 6 小时后重试，格式不可读和其他 HTTP 错误走临时退避；capture 可见文本超过 250 KiB 时会记录省略警告而不是静默丢弃。任务缓存未恢复或保存失败时日志会给出 warning。pending 快照重放的那一轮不采集新数据，新鲜数据延迟约一个调度周期，这是防推送失败丢快照的预期行为。自托管私有历史每来源默认保留最近 20 个 revision（`DESK_INCOME_HISTORY_KEEP` 可调），超出的 revision 及其独占的原始 HTML 会被清理。ECS monitor 地址可用 `DESK_MONITOR_URL` 覆盖，站点有域名后应改为 HTTPS 地址。
- Sites 应用迁移后，可把仓库变量 `DESK_INCOME_PIPELINE_INTAKE` 设为 `1`，用现有中转凭证提交规则页面的可见文本和推进周批次。每条 capture 带确定性 `idempotencyKey`（URL、channel 与正文的 SHA-256，不含 `capturedAt`），intake 失败后下一次全量扫描会重提同一内容；启用前 Sites 端必须按 `idempotencyKey` 去重。周批次 tick 无论 intake 成功与否都会执行，失败的资料靠重提补齐。规则页面属于参考资料。GitHub 中转分支和任务缓存只保存可公开的采集结果及重试状态。
- 经授权的 `/api/sync/income-monitor` 接收新快照，沿用已有同步凭证。`/income-monitor.json` 供页面和 AI 读取，也作为根目录 JSON 进入 `desk-sync/site-export.json`，现有 ECS 镜像可直接接收。游戏定时监测独立保留为专题。

### 两个站点入口

`main` 维护两端共享的界面、AI 目录和自托管源码。ChatGPT Site 在独立的 Sites 源仓库发布，共享文件应在两个源码仓库一起更新；Sites 专有的 `.openai/hosting.json`、D1、完整 Codex 快照、登录设置和研究任务留在原项目。发布后以首页 CSS/JS 的 `?v=` 和 `desk-sync/site-export.json` 的 `revision` 核对实际对外版本。

在 ChatGPT Site 正常发布界面或写入研究后，GitHub Actions 每 30 分钟读取用于公开同步的前端资源和研究字段，更新私有仓库的 `desk-sync` 分支。ECS 每 15 分钟通过本仓库的只读部署密钥拉取该分支，校验后原子切换免登录入口。删除的研究记录随完整快照移除；失败时沿用上一份快照。私人笔记、登录凭证和后台统计不属于公开资料。

ECS 每六小时采集。中转任务核验公开采集响应的 Ed25519 签名，再将新快照写到原 Sites 的 D1 监测表和 GitHub。原站的每日研究任务继续写原 D1。两条链路各自保留最后一次成功结果。GitHub `main` 存服务和构建源码，`desk-sync` 存原站已经发布的前端及公开研究、采集快照。服务与自动化代码升级仍走两个入口的正常发布流程。

部署配置项：Sites 使用 `DESK_SYNC_TOKEN_SHA256`、`DESK_MONITOR_PUBLIC_KEY`；GitHub Actions 使用 `DESK_SITES_SERVICE_TOKEN`、`DESK_SYNC_KEY` 两项加密 Secrets，以及 `DESK_SITES_ORIGIN`、`DESK_MONITOR_PUBLIC_KEY`、`DESK_SYNC_ENABLED` 三项变量。ECS Web 服务使用 `DESK_MONITOR_SIGNING_KEY` 和 `DESK_SITE_MIRROR`。先配置签名与只读 GitHub 访问，用 `deploy/install-site-mirror-service.sh` 安装接收单元，再运行一次 GitHub `Relay Desk updates` 验证两条方向。仓库中不保存私钥或令牌。

## 方案手册和 AI 目录

- 人类从首页或 `/#plans` 进入手册。每个主题保留适用场景、最小行动、验收、来源和许可。游戏雷达、收入案例和小红书样稿仍可从左侧专题进入。
- AI 从 `/ai-catalog.json` 选一个主题，只读相应 `path`。需要更完整的游戏资料时，已连接的 Codex 可用 `research_workbench` 按分区、关键词和 ID 精查。Sites 和独立自托管构建有 `/llms.txt`；现有 ECS 镜像保留 JSON 入口，避免旧接收端拒绝 `.txt`。
- 补充资料时先确认公开来源及许可，归入收益、游戏、视频与漫剧、Skill 与资源之一。稳定条目 ID，记录下一步、验收和原始证据。`source-reviewed` 表示记录了来源；`example` 表示已有案例或样稿；`draft` 表示待验证方案。有实际运行证据时记录版本、环境和日期。
- 先收录能回答重复问题的精简摘要；完整资料链接回原专题。目录加任意一个主题的预算为 8 KiB，更新后运行 `npm run build`、`npm run test:guide`。这条检查也验证前端导入都能进入现有 ECS 镜像。
- 离线资源优先预取许可明确、版本固定、当前有用途的小包。清单记录官方来源、实际下载地址、许可、哈希、大小和导入验收；依赖齐全后才算可用。用户本地存放 `E:\Codex\Resources`，站内只发布可公开的来源和许可，不依赖本机路径。
