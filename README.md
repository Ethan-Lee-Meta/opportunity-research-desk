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
- 导入从源站导出的快照使用 `npm run import-research -- /path/to/research-snapshot.json`。重复导入按来源和观察日期去重。
- `/api/research` 提供读取。授权的 `/mcp` 提供研究读写和游戏资料查询。原 Sites 定时任务绑定原站。自托管站的更新任务可通过 `/mcp` 单独配置。
- 浏览器收藏和笔记按站点地址存放。原地址上的本地记录可通过原站导出留档。
