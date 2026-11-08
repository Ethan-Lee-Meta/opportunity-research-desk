const protocolVersion = '2026-07-28';
const categories = ['game', 'social', 'creator', 'income'];
const statuses = ['complete', 'partial', 'no_change'];
const resourceCategories = ['素材', '源码', 'Skill', 'Prompt', '工具'];
const textField = (maxLength) => ({ type: 'string', minLength: 1, maxLength });
const entrySchema = {
  type: 'object',
  additionalProperties: false,
  required: ['category', 'platform', 'title', 'summary', 'sourceUrl', 'observedOn'],
  properties: {
    category: { type: 'string', enum: categories },
    platform: textField(60),
    title: textField(120),
    summary: textField(500),
    sourceUrl: { ...textField(1800), format: 'uri' },
    observedOn: { type: 'string', format: 'date' },
    detail: { type: 'string', maxLength: 1600 },
  },
};
const toolDefinitions = [
  {
    name: 'research_list',
    description: '读取机会研究台最新 50 条线索和最近一次观察结果。',
    inputSchema: { type: 'object', additionalProperties: false, properties: {} },
    annotations: { readOnlyHint: true },
  },
  {
    name: 'research_upsert',
    description: '保存一轮研究观察。按来源链接和观察日期合并同一条记录。每轮最多 10 条，只提交已核实且有公开原始来源的信号。受限来源写在 note 里，缺失的数据不猜测。',
    inputSchema: {
      type: 'object',
      additionalProperties: false,
      required: ['entries', 'status', 'note'],
      properties: {
        entries: { type: 'array', maxItems: 10, items: entrySchema },
        status: { type: 'string', enum: statuses },
        note: textField(600),
      },
    },
    annotations: { readOnlyHint: false, destructiveHint: false, openWorldHint: false },
  },
  {
    name: 'game_resources',
    description: '查询探索台游戏开发资料库和新手路线。可按类型、关键词或阶段名称查询。用结果的 id 读取来源、许可、验收方法和调用提示词。',
    inputSchema: {
      type: 'object',
      additionalProperties: false,
      properties: {
        category: { type: 'string', enum: resourceCategories },
        query: { type: 'string', maxLength: 100 },
        id: { type: 'string', maxLength: 100 },
      },
    },
    annotations: { readOnlyHint: true },
  },
];

function json(value, status = 200) {
  return Response.json(value, { status, headers: { 'cache-control': 'no-store' } });
}

function rpcResult(id, result) {
  return json({ jsonrpc: '2.0', id, result });
}

function rpcError(id, code, message) {
  return json({ jsonrpc: '2.0', id, error: { code, message } });
}

function mcpOutput(value) {
  return { content: [{ type: 'text', text: JSON.stringify(value) }], structuredContent: value };
}

function mcpFailure(message) {
  return { content: [{ type: 'text', text: message }], isError: true };
}

class InvalidEntry extends Error {}

function requiredText(value, field, maxLength) {
  if (typeof value !== 'string' || !value.trim() || value.trim().length > maxLength) {
    throw new InvalidEntry(`${field} 需要 1–${maxLength} 个字符。`);
  }
  return value.trim();
}

function plainObject(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function readGameResources(input = {}) {
  const learningAsset = assets['/game-learning.json'];
  const learning = learningAsset ? JSON.parse(learningAsset.data) : { stages: [], items: [] };
  const stageTitles = Object.fromEntries(learning.stages.map(stage => [stage.id,stage.title]));
  const items = ['/followup-git.json','/followup-forge.json','/followup-kit.json']
    .flatMap(path => JSON.parse(assets[path].data).items).concat(learning.items);
  if (input.id) {
    const item = items.find(resource => resource.id === input.id);
    return {item:item?.stage ? {...item,stageTitle:stageTitles[item.stage]} : item ?? null};
  }
  const terms = typeof input.query === 'string' ? input.query.trim().toLowerCase().split(/\s+/).filter(Boolean) : [];
  const matches = items.filter(item => {
    if (input.category && item.category !== input.category) return false;
    const searchable = [item.id,item.title,item.summary,item.usage,item.license,item.collection,item.keywords,stageTitles[item.stage]].join(' ').toLowerCase();
    return terms.every(term => searchable.includes(term));
  });
  return {total:matches.length,items:matches.slice(0,8).map(({id,title,category,summary,license,url,prompt,stage,reviewedAt}) =>
    ({id,title,category,summary,license,url,hasPrompt:!!prompt,...(stage?{stageTitle:stageTitles[stage],reviewedAt}:{})}))};
}

function normalizeEntry(value, index) {
  if (!plainObject(value) || !categories.includes(value.category)) {
    throw new InvalidEntry(`第 ${index + 1} 条记录的 category 无效。`);
  }
  const rawUrl = requiredText(value.sourceUrl, 'sourceUrl', 1800);
  let url;
  try {
    url = new URL(rawUrl);
  } catch {
    throw new InvalidEntry('sourceUrl 需要完整的网址。');
  }
  if (!['https:', 'http:'].includes(url.protocol) || url.username || url.password || url.href.length > 1800) {
    throw new InvalidEntry('sourceUrl 需要不含账号凭据的 HTTP(S) 网址。');
  }
  const observedOn = requiredText(value.observedOn, 'observedOn', 10);
  const day = new Date(`${observedOn}T00:00:00Z`);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(observedOn) || Number.isNaN(day.valueOf()) || day.toISOString().slice(0, 10) !== observedOn) {
    throw new InvalidEntry('observedOn 需要有效的 YYYY-MM-DD 日期。');
  }
  if (value.detail !== undefined && (typeof value.detail !== 'string' || value.detail.length > 1600)) {
    throw new InvalidEntry('detail 最多 1600 个字符。');
  }
  return {
    category: value.category,
    platform: requiredText(value.platform, 'platform', 60),
    title: requiredText(value.title, 'title', 120),
    summary: requiredText(value.summary, 'summary', 500),
    sourceUrl: url.href,
    observedOn,
    detail: value.detail?.trim() || '',
  };
}

async function readResearch(db, includeIncome = false) {
  const selectEntries = `
    SELECT id, category, platform, title, summary, source_url AS sourceUrl,
           observed_on AS observedOn, detail, updated_at AS updatedAt
    FROM research_entries`;
  const latest = 'ORDER BY observed_on DESC, updated_at DESC, id DESC LIMIT 50';
  const queries = [
    db.prepare(`${selectEntries} ${latest}`),
    db.prepare(`
      SELECT status, note, finished_at AS finishedAt, entry_count AS entryCount
      FROM research_last_run WHERE id = 1
    `),
  ];
  if (includeIncome) queries.push(db.prepare(`${selectEntries} WHERE category = 'income' ${latest}`));
  const [entries, runs, income] = await db.batch(queries);
  return { entries: entries.results, lastRun: runs.results[0] ?? null, ...(income ? { incomeEntries: income.results } : {}) };
}

async function writeResearch(db, input) {
  if (!plainObject(input) || !Array.isArray(input.entries) || input.entries.length > 10 || !statuses.includes(input.status)) {
    throw new InvalidEntry('请提供有效的 status 和最多 10 条 entries。');
  }
  if (input.status === 'no_change' && input.entries.length > 0) {
    throw new InvalidEntry('no_change 状态需要空的 entries。');
  }
  const note = requiredText(input.note, 'note', 600);
  const entries = new Map();
  input.entries.forEach((entry, index) => {
    const normalized = normalizeEntry(entry, index);
    entries.set(`${normalized.observedOn} ${normalized.sourceUrl}`, normalized);
  });
  const finishedAt = new Date().toISOString();
  const writes = Array.from(entries.values(), (entry) => db.prepare(`
    INSERT INTO research_entries (category, platform, title, summary, source_url, observed_on, detail, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT (source_url, observed_on) DO UPDATE SET
      category = excluded.category, platform = excluded.platform, title = excluded.title,
      summary = excluded.summary, detail = excluded.detail, updated_at = excluded.updated_at
    WHERE updated_at <= excluded.updated_at AND (
      category <> excluded.category OR platform <> excluded.platform OR title <> excluded.title
      OR summary <> excluded.summary OR detail <> excluded.detail
    )
  `).bind(entry.category, entry.platform, entry.title, entry.summary, entry.sourceUrl, entry.observedOn, entry.detail, finishedAt));
  writes.push(db.prepare(`
    INSERT INTO research_last_run (id, status, note, finished_at, entry_count) VALUES (1, ?, ?, ?, ?)
    ON CONFLICT (id) DO UPDATE SET status = excluded.status, note = excluded.note,
      finished_at = excluded.finished_at, entry_count = excluded.entry_count
    WHERE finished_at <= excluded.finished_at
  `).bind(input.status, note, finishedAt, entries.size));
  await db.batch(writes);
  return { status: input.status, note, finishedAt, entryCount: entries.size };
}

async function authorizedService(request, env) {
  const proof = request.headers.get('X-Research-Service');
  const expected = env.RESEARCH_SERVICE_PROOF_HASH;
  if (!/^[0-9a-f]{64}$/.test(proof ?? '') || !/^[0-9a-f]{64}$/.test(expected ?? '')) return false;
  const bytes = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(proof));
  const digest = Array.from(new Uint8Array(bytes), byte => byte.toString(16).padStart(2,'0')).join('');
  let difference = 0;
  for (let i = 0; i < expected.length; i++) difference |= expected.charCodeAt(i) ^ digest.charCodeAt(i);
  return difference === 0;
}

function authorizedResearchOwner(request, env) {
  const caller = request.headers.get('oai-authenticated-user-id');
  return Boolean(caller && (!env.RESEARCH_OWNER_USER_ID || caller === env.RESEARCH_OWNER_USER_ID));
}

async function handleMcp(request, env) {
  if (request.method !== 'POST') {
    return new Response(null, { status: 405, headers: { allow: 'POST' } });
  }
  let message;
  try {
    message = await request.json();
  } catch {
    return rpcError(null, -32700, 'Parse error');
  }
  if (!plainObject(message) || message.jsonrpc !== '2.0' || typeof message.method !== 'string') {
    return rpcError(null, -32600, 'Invalid request');
  }
  const { method, params, id } = message;
  if (id === undefined) return new Response(null, { status: 202 });
  if (typeof id !== 'string' && typeof id !== 'number' && id !== null) {
    return rpcError(null, -32600, 'Invalid request');
  }
  if (method === 'server/discover') {
    return rpcResult(id, { supportedVersions: [protocolVersion], capabilities: { tools: {} } });
  }
  if (method === 'initialize') {
    const accepted = ['2025-11-25', '2025-06-18', '2025-03-26', '2024-11-05'];
    return rpcResult(id, {
      protocolVersion: accepted.includes(params?.protocolVersion) ? params.protocolVersion : protocolVersion,
      capabilities: { tools: {} },
      serverInfo: { name: 'opportunity-research-desk', version: '1.0.0' },
    });
  }
  if (method === 'ping') return rpcResult(id, {});
  if (method === 'tools/list') return rpcResult(id, { tools: toolDefinitions });
  if (method !== 'tools/call') return rpcError(id, -32601, 'Method not found');
  if (!toolDefinitions.some((tool) => tool.name === params?.name)) {
    return rpcError(id, -32602, 'Unknown tool');
  }
  // Sites supplies this identity after enforcing the current owner-only audience.
  if (!authorizedResearchOwner(request, env)) {
    return rpcResult(id, mcpFailure('请使用有权限的站点所有者账号连接此工具。'));
  }
  if (params.name === 'game_resources') {
    return rpcResult(id, mcpOutput(readGameResources(plainObject(params.arguments) ? params.arguments : {})));
  }
  if (!env.DB) return rpcResult(id, mcpFailure('研究数据库暂不可用。'));
  try {
    const result = params.name === 'research_list'
      ? await readResearch(env.DB)
      : await writeResearch(env.DB, params.arguments);
    return rpcResult(id, mcpOutput(result));
  } catch (error) {
    const message = error instanceof InvalidEntry ? error.message : '保存或读取失败，可稍后重试。';
    return rpcResult(id, mcpFailure(message));
  }
}

export async function handleResearch(request, env) {
  const { pathname: path, searchParams } = new URL(request.url);
  if (path === '/mcp') return handleMcp(request, env);
  if (path !== '/api/research') return null;
  if (request.method === 'POST') {
    if (!(await authorizedService(request, env))) return json({error:'需要有效的研究写入授权。'},403);
    if (!request.headers.get('content-type')?.startsWith('application/json')) return json({error:'需要 JSON 请求。'},415);
    try {
      const raw = await request.text();
      if (raw.length > 40000) return json({error:'研究批次过大。'},413);
      return json(await writeResearch(env.DB, JSON.parse(raw)));
    } catch(error) {
      if (error instanceof InvalidEntry || error instanceof SyntaxError) return json({error:'研究批次格式无效。'},400);
      return json({error:'研究数据库暂不可用。'},503);
    }
  }
  if (request.method !== 'GET') {
    return new Response(null, { status: 405, headers: { allow: 'GET, POST' } });
  }
  // A Sites dispatch bearer grants entry to the Site, not the owner's research.
  if (syncConfigured(env) && !authorizedResearchOwner(request, env) && !(await authorizedService(request, env))) {
    return json({ error: '需要研究读取授权。' }, 403);
  }
  try {
    return json(await readResearch(env.DB, searchParams.get('include') === 'income'));
  } catch {
    return json({ error: '研究数据库暂不可用。' }, 503);
  }
}
