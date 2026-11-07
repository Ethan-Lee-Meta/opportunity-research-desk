import { createHash, randomUUID } from 'node:crypto';
import { execFile } from 'node:child_process';
import { mkdir, readFile, rename, rm, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { promisify } from 'node:util';

const limit = 8;
const historyLimit = 48;
const timeout = 15_000;
const dayMs = 86_400_000;
const runFile = promisify(execFile);

function text(value, length = 180) {
  if (typeof value !== 'string') return '';
  return Array.from(value.replace(/\s+/g, ' ').trim()).slice(0, length).join('');
}

function safeUrl(value, allowedDomains) {
  try {
    const parsed = new URL(value);
    if (parsed.protocol === 'https:' && !parsed.username && !parsed.password &&
      allowedDomains.some(domain => parsed.hostname === domain || parsed.hostname.endsWith('.' + domain))) {
      return parsed.href;
    }
  } catch {}
  return '';
}

function date(value) {
  const time = Date.parse(value);
  return Number.isFinite(time) ? new Date(time).toISOString() : null;
}

function identifier(value) {
  return createHash('sha256').update(String(value)).digest('hex').slice(0, 20);
}

const mechanics = [
  { pattern: /数独|sudoku|no two cats|one cat in each|place .*cat.*region/i, label: '区域约束推理',
    analysis: '玩家根据区域、行列或相邻限制排除候选位置，确定性规则为提示和难度分级提供了依据。',
    advice: '做一份 5×5 网格试玩，先只教一条限制。离线检验关卡的唯一解，并记录首关完成率。' },
  { pattern: /三消|消消乐|match[ -]?3|match three/i, label: '三消',
    analysis: '匹配相同元素后消除，格局重排为下一步提供新机会；可观察新手何时从随手点按转向提前规划。',
    advice: '先验证棋盘和 5 个短目标关，给连锁一次清楚的反馈。暂时只记录平均步数与放弃位置。' },
  { pattern: /跑酷|endless run|runner|dodge obstacles/i, label: '跑酷',
    analysis: '移动、躲避和拾取形成即时反应循环，障碍可读性与重新开局的速度会影响体验。',
    advice: '用三条跑道和 60 秒障碍序列测试左右滑动的容错，在加入养成前先核对失败原因。' },
  { pattern: /塔防|tower defen[cs]e/i, label: '塔防',
    analysis: '玩家在有限资源和敌人波次之间做分配，用敌人差异来检验选择是否有意义。',
    advice: '做两种塔、三种敌人和五波进攻，测试调整摆放是否能明显改变结果。' },
  { pattern: /color sort|colour sort|颜色分类|倒水|水排序/i, label: '颜色分类',
    analysis: '把混合的颜色分到对应容器。先释放空间还是先凑齐颜色，是适合观察的局部决策。',
    advice: '先做四种颜色和可撤销操作，观察用户在哪一步需要提示以及是否能理解不能移动的原因。' },
  { pattern: /colo[u]?ring by numbers?|paint by numbers?|数字填色/i, label: '数字填色',
    analysis: '用数字映射颜色，逐步把局部填色变成完整图案。可读的标记和完成反馈决定节奏。',
    advice: '只做一张小图和 4 色调色板，在手机上验证数字大小、误触率和完成反馈。' },
  { pattern: /merge|合成/i, label: '合成升级',
    analysis: '把低级物件合成到更高等级，有限的格位迫使玩家在留存和立即合成之间取舍。',
    advice: '用九格棋盘和两条三级合成链做试玩，观察玩家何时需要更清楚的升级预览。' },
  { pattern: /mahjongg? solitaire|piles of mahjong|麻将消除/i, label: '叠牌配对',
    analysis: '配对消除可取出的牌来暴露底层牌，配对选择和叠层布局共同影响后续空间。',
    advice: '先做 12 对牌的可解布局，用遮挡标记说明为何某张牌当前不可取。' },
  { pattern: /hidden objects?|找物|找茬/i, label: '视觉找物',
    analysis: '玩家在密集画面中寻找目标。背景对比度、目标提示和重复物体决定搜索成本。',
    advice: '用一幅小图和 5 个目标测试误触与找物时间，把移动端缩放作为单独一项。' },
  { pattern: /screw|bolts and nuts|螺丝|拧钉/i, label: '拆卸顺序',
    analysis: '先拆哪颗螺丝会改变遮挡和可用空间，观察玩家能否预判一次操作的结果。',
    advice: '用两层木板和三个暂存位做关卡，先给被遮挡和不可移动状态清楚的反馈。' },
  { pattern: /方块|block puzzle|block blast|拼图|jigsaw/i, label: '空间拼放',
    analysis: '围绕形状、空位和摆放顺序做选择，能用可读的棋盘直接解释动作结果。',
    advice: '用一块固定棋盘和少量形状验证 60 秒内的上手过程；用不同图形和关卡建立原创表达。' },
  { pattern: /经营|管理店铺|tycoon|manage your|run your .*shop|restaurant|idle/i, label: '经营与资源',
    analysis: '投入与回报构成循环，研究时可以分开记录主动操作和等待时间。',
    advice: '只保留一种资源、一个订单目标和一次可选升级，测试每轮是否有值得做的决定。' },
  { pattern: /数独|puzzle|益智|解谜|brain teaser/i, label: '解谜线索',
    analysis: '商店文案标明益智或解谜；具体胜负条件和解法仍需实际试玩核对。',
    advice: '挑 3 个首关，分别记录初始状态、合法动作、失败条件和过关目标，再设计自己的单一玩法。' },
];

const development = [
  { pattern: /变现|收入|销量|营销|预告|trailer|\bpv\b|launch|marketing|wishlist|revenue|monetiz|ads/i,
    label: '发行与变现',
    analysis: '标题或摘要涉及推广、上线或收入。平台口径、受众和时间段会影响结果的可比性。',
    advice: '为同一个试玩分别做玩法版和场景版的介绍，跟踪打开率与首局完成率；收益另记真实成本。' },
  { pattern: /复盘|心得|postmortem|lessons? learned|fail(?:ed|ure)|经验/i, label: '复盘',
    analysis: '来源涉及项目过程或经验，值得拆出背景、行动和结果三部分。',
    advice: '只选一项能在你自己的试玩里重做的动作，先写指标和停止条件。' },
  { pattern: /game.?jam|48.?hour|ludum|原型|prototype|jam entry/i, label: '快速原型',
    analysis: '来源与短周期原型相关，最有用的对照是时间预算、核心交互和测试范围。',
    advice: '用两天做一屏、一条规则、一次重开，把试玩观察写成下一轮的待验证假设。' },
  { pattern: /引擎|框架|工具|tutorial|godot|unity|phaser|engine|shader|html5|webgl/i, label: '实现与工具',
    analysis: '来源可能提供引擎或工具的实现线索。功能覆盖、兼容性和许可需要回原项目验证。',
    advice: '先在空白项目复现一种输入或渲染效果，实测目标手机浏览器；复用前核对代码和素材许可。' },
  { pattern: /设计|关卡|机制|game design|mechanic|level design|playtest/i, label: '玩法与测试',
    analysis: '标题或摘要涉及机制或关卡，适合提取一个可以独立测试的交互。',
    advice: '将描述改写成「玩家做什么、系统怎么响应、何时结束」，用一个短关卡验证。' },
];

function gameAnalysis(title, description) {
  return mechanics.find(rule => rule.pattern.test(title + ' ' + description)) ?? {
    label: '待试玩',
    analysis: '榜单给出关注信号，商店简介暂时不足以确定具体玩法循环。',
    advice: '先试玩前三分钟，记下核心动作、成功反馈和再玩一局的理由，再决定是否做原型。',
  };
}

function developerAnalysis(title, description) {
  return development.find(rule => rule.pattern.test(title + ' ' + description)) ?? {
    label: '开发线索',
    analysis: '目前的证据来自作者描述或社区讨论，适合筛出可进一步核对的制作经验。',
    advice: '打开原文，挑一个可验证的制作或推广动作，写下所需时间、适用平台和验证指标。',
  };
}

function withAnalysis(summary, notes, tags = []) {
  return { summary, analysis: notes.analysis, advice: notes.advice, tags: [...new Set([notes.label, ...tags])] };
}

async function request(url, fetchImpl, accept = 'application/json') {
  const result = await fetchImpl(url, {
    headers: { Accept: accept, 'User-Agent': 'OpportunityDeskResearch/1.0' },
    signal: AbortSignal.timeout(timeout),
  });
  if (!result.ok) throw new Error('HTTP ' + result.status);
  const body = await result.text();
  if (body.length > 2_500_000) throw new Error('返回超出大小限制');
  return accept === 'application/json' ? JSON.parse(body) : body;
}

function appleSource(country, genre, platform, chart) {
  const url = 'https://apps.apple.com/' + country + '/iphone/charts/' + genre + '?chart=top-free';
  const endpoint = 'https://itunes.apple.com/' + country + '/rss/topfreeapplications/limit=10/genre=' + genre + '/json';
  return {
    id: 'app-store-' + country + '-' + genre, platform, category: 'game', title: chart, url,
    scope: '官方 iPhone 免费分类榜样本，榜位用于发现玩法，不代表收入、日活或微信小游戏排名。',
    async collect({ fetchImpl }) {
      const result = await request(endpoint, fetchImpl);
      const { entry: list, updated } = result.feed ?? {};
      if (!Array.isArray(list) || list.length === 0) throw new Error('榜单格式变更或没有有效条目');
      const entries = list.slice(0, limit).flatMap((item, index) => {
        const title = text(item['im:name']?.label, 120);
        const id = item.id?.attributes?.['im:id'];
        const sourceUrl = safeUrl(item.link?.attributes?.href || item.id?.label, ['apple.com']);
        if (!title || !/^\d+$/.test(String(id)) || !sourceUrl) return [];
        const description = text(item.summary?.label, 950);
        const image = safeUrl(item['im:image']?.at(-1)?.label, ['mzstatic.com']);
        const notes = gameAnalysis(title, description);
        return [{
          id, title, sourceUrl, image, imageAlt: title + ' · App Store 图标',
          ...withAnalysis(description ? '商店资料：' + text(description, 120) : '榜单未提供可读的商店描述。', notes),
          rank: index + 1, metric: chart + ' · 第 ' + (index + 1) + ' 名',
        }];
      });
      if (!entries.length) throw new Error('榜单条目字段变更');
      return { entries, sourceUpdatedAt: date(updated?.label) };
    },
  };
}

const crazyGames = {
  id: 'crazygames-puzzle', platform: 'CrazyGames', category: 'game', title: '网页版热门益智游戏',
  url: 'https://www.crazygames.com/c/puzzle',
  scope: '平台益智页的 Top games 公开展示顺序，面向网页即玩游戏。展示位不是活跃用户量或收入。',
  async collect({ fetchImpl, url }) {
    let html;
    try {
      html = await request(url, fetchImpl, 'text/html');
    } catch (error) {
      if (fetchImpl !== fetch || !(error instanceof TypeError || error.name === 'TimeoutError')) throw error;
      // On some hosts Node's connection to this CDN times out while system curl succeeds.
      const result = await runFile('curl', [
        '--fail', '--silent', '--show-error', '--proto', '=https',
        '--connect-timeout', '5', '--max-time', '12', '--header', 'Accept: text/html', url,
      ], { maxBuffer: 2_500_000, timeout: 13_000 });
      html = result.stdout;
    }
    const data = html.match(/<script\b[^>]*\bid=["']__NEXT_DATA__["'][^>]*>([\s\S]*?)<\/script>/i)?.[1];
    if (!data) throw new Error('热门页面格式变更');
    const list = JSON.parse(data).props?.pageProps?.topGames;
    if (!Array.isArray(list) || !list.length) throw new Error('热门页面没有有效条目');
    const entries = list.slice(0, limit).flatMap((item, index) => {
      const title = text(item.name, 140);
      if (!title || !/^\d+$/.test(String(item.id)) || !/^[a-z0-9-]+$/.test(item.slug ?? '')) return [];
      const sourceUrl = 'https://www.crazygames.com/game/' + item.slug;
      const image = /^[a-z0-9_/-]+(?:\.(?:png|jpe?g|webp|avif))?$/i.test(item.cover ?? '')
        ? 'https://imgs.crazygames.com/' + item.cover + '?metadata=none&width=480&height=270&fit=crop'
        : '';
      const notes = gameAnalysis(title, 'puzzle');
      return [{
        id: item.id, title, sourceUrl, image, imageAlt: title + ' · CrazyGames 封面',
        ...withAnalysis('网页即玩益智游戏' + (item.mobileFriendly ? '，原站标记支持移动端。' : '。'), notes, ['浏览器即玩']),
        metric: '益智热门 · 展示位 ' + (index + 1),
      }];
    });
    if (!entries.length) throw new Error('热门游戏条目字段变更');
    return { entries };
  },
};

const github = {
  id: 'github-game-jam', platform: 'GitHub', category: 'developer', title: '近期 Game Jam 项目',
  url: 'https://github.com/topics/game-jam',
  scope: 'GitHub 官方仓库搜索，收录 90 天内有推送且至少 10 星的 Game Jam 项目，按更新时间查看。星标不是游玩数据。',
  async collect({ fetchImpl, now }) {
    const after = new Date(now.getTime() - 90 * dayMs).toISOString().slice(0, 10);
    const query = new URLSearchParams({
      q: 'topic:game-jam stars:>=10 pushed:>=' + after + ' archived:false fork:false',
      sort: 'updated', order: 'desc', per_page: '12',
    });
    const result = await request('https://api.github.com/search/repositories?' + query, fetchImpl);
    if (!Array.isArray(result.items) || result.incomplete_results) throw new Error('仓库查询结果不完整');
    return { entries: result.items.slice(0, limit).flatMap(item => {
      const title = text(item.full_name, 140);
      const sourceUrl = safeUrl(item.html_url, ['github.com']);
      if (!title || !sourceUrl || !item.id) return [];
      const description = text(item.description, 160);
      const image = safeUrl(item.owner?.avatar_url, ['avatars.githubusercontent.com']);
      const license = text(item.license?.spdx_id, 40);
      const licenseLabel = license && license !== 'NOASSERTION' ? 'GitHub 标记许可 ' + license : '许可需到原仓库核对';
      const notes = developerAnalysis(title, description || 'Game Jam');
      return [{
        id: item.id, title, sourceUrl, image, imageAlt: title + ' · 仓库所有者头像',
        ...withAnalysis(description ? '仓库简介：' + description : '仓库没有提供简介。', notes, ['Game Jam', text(item.language, 30)].filter(Boolean)),
        metric: (Number(item.stargazers_count) || 0).toLocaleString('en') + ' 星 · ' + licenseLabel,
        publishedAt: date(item.created_at), sourceUpdatedAt: date(item.pushed_at),
      }];
    }) };
  },
};

const hackerNews = {
  id: 'hn-game-dev', platform: 'Hacker News', category: 'developer', title: '游戏开发与创作者讨论',
  url: 'https://hn.algolia.com/?q=game%20jam',
  scope: '公开搜索索引中 90 天内的游戏开发主题，至少 2 个评论。讨论热度与观点由原帖和评论支持。',
  async collect({ fetchImpl, now }) {
    const after = Math.floor((now.getTime() - 90 * dayMs) / 1000);
    const batches = await Promise.all(['game jam', 'game development'].map(async phrase => {
      const query = new URLSearchParams({
        query: phrase, tags: 'story', hitsPerPage: '20', numericFilters: 'created_at_i>' + after + ',num_comments>=2',
      });
      const result = await request('https://hn.algolia.com/api/v1/search_by_date?' + query, fetchImpl);
      if (!Array.isArray(result.hits)) throw new Error('讨论索引格式变更');
      return result.hits;
    }));
    const items = [...new Map(batches.flat().map(item => [item.objectID, item])).values()]
      .filter(item => /game.?jam|game develop|game design|game engine|video game|indie game|gamedev|Show HN:.*game|postmortem/i.test(item.title ?? ''))
      .sort((a, b) => b.created_at_i - a.created_at_i).slice(0, limit);
    return { entries: items.flatMap(item => {
      const title = text(item.title, 160);
      if (!title || !/^\d+$/.test(item.objectID)) return [];
      const description = text(decodeMarkup(typeof item.story_text === 'string' ? item.story_text : '').replace(/<[^>]+>/g, ' '), 260);
      return [{
        id: item.objectID, title, sourceUrl: 'https://news.ycombinator.com/item?id=' + item.objectID,
        ...withAnalysis(description ? '原帖线索：' + text(description, 120) : 'Hacker News 公开讨论，作者与社区观点详见原帖。', developerAnalysis(title, description), ['社区讨论']),
        metric: (Number(item.num_comments) || 0) + ' 条评论 · ' + (Number(item.points) || 0) + ' 点',
        publishedAt: date(item.created_at),
      }];
    }) };
  },
};

function decodeMarkup(value) {
  return value.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1').replace(/&(#x[\da-f]+|#\d+|amp|quot|lt|gt|apos|nbsp);/gi, (raw, key) => {
    const named = { amp: '&', quot: '"', lt: '<', gt: '>', apos: "'", nbsp: ' ' };
    if (key[0] !== '#') return named[key.toLowerCase()] ?? raw;
    const hex = key[1].toLowerCase() === 'x';
    const code = Number.parseInt(key.slice(hex ? 2 : 1), hex ? 16 : 10);
    return code >= 0 && code <= 0x10ffff ? String.fromCodePoint(code) : raw;
  });
}

function xmlValue(item, field) {
  return decodeMarkup(item.match(new RegExp('<' + field + '(?:\\s[^>]*)?>([\\s\\S]*?)<\\/' + field + '>', 'i'))?.[1] ?? '');
}

const indienova = {
  id: 'indienova-dev', platform: 'indienova', category: 'developer', title: '国内独立游戏开发文章',
  url: 'https://indienova.com/indie-game-development/',
  scope: '从 indienova 官方 RSS 选取最新「开发」分类文章。若本批没有开发文章，保留最近收录的开发文章。',
  retainRecent: true,
  async collect({ fetchImpl }) {
    const xml = await request('https://indienova.com/feed/', fetchImpl, 'application/rss+xml, application/xml, text/xml');
    const items = [...xml.matchAll(/<item(?:\s[^>]*)?>([\s\S]*?)<\/item>/gi)];
    if (!items.length) throw new Error('RSS 没有可识别的条目');
    return { entries: items.flatMap(([, item]) => {
      const sourceUrl = safeUrl(xmlValue(item, 'link').trim(), ['indienova.com']);
      const title = text(xmlValue(item, 'title'), 140);
      if (!title || !sourceUrl || (!sourceUrl.includes('/indie-game-development/') && !/<category>\s*(?:<!\[CDATA\[)?\s*开发/.test(item))) return [];
      const description = text(xmlValue(item, 'description').replace(/<[^>]+>/g, ' '), 150);
      const content = xmlValue(item, 'content:encoded');
      const image = safeUrl(content.match(/<img\b[^>]*\bsrc=["']([^"']+)/i)?.[1], ['indienova.com']);
      return [{
        id: identifier(sourceUrl), title, sourceUrl, image, imageAlt: title + ' · 原文配图',
        ...withAnalysis(description || 'indienova 公开开发文章。', developerAnalysis(title, description), ['中文开发文章']),
        metric: '开发文章', publishedAt: date(xmlValue(item, 'pubDate')),
      }];
    }).slice(0, limit) };
  },
};

const automatic = [
  appleSource('cn', 7003, 'App Store 中国区', '免费休闲榜'),
  appleSource('us', 7012, 'App Store 美国区', '免费益智榜'),
  crazyGames, indienova, github, hackerNews,
];

const manual = [
  { id: 'wechat-minigames', platform: '微信小游戏', category: 'game', title: '小游戏榜单',
    url: 'https://developers.weixin.qq.com/minigame/', scope: '正式榜单需在微信内观察。未配置可验证的开放榜单接口。' },
  { id: 'douyin-minigames', platform: '抖音小游戏', category: 'game', title: '小游戏榜单',
    url: 'https://developer.open-douyin.com/', scope: '官方开发入口可查，未配置可验证的公开排名接口。' },
  { id: 'taptap-hot', platform: 'TapTap', category: 'game', title: '热门榜',
    url: 'https://www.taptap.cn/top/download', scope: '保留官方榜单入口，当前服务器直连返回访问限制。' },
  { id: 'itch-html5', platform: 'itch.io', category: 'game', title: '热门 HTML5 游戏',
    url: 'https://itch.io/games/html5', scope: '可在原站按可在浏览器玩与热门筛选，当前服务器未验证稳定访问。' },
  { id: 'x-dev', platform: 'X', category: 'developer', title: '独立开发者动态',
    url: 'https://x.com/search?q=%23gamedev&src=typed_query', scope: '暂无获授权的 X API 配置。原帖可手动查阅。' },
  { id: 'itch-devlogs', platform: 'itch.io', category: 'developer', title: '独立开发日志',
    url: 'https://itch.io/devlogs', scope: '可在原站按设计、复盘或教程筛选，当前服务器未验证稳定访问。' },
];

function errorMessage(error) {
  if (error.name === 'TimeoutError' || error.name === 'AbortError') return '请求超时';
  if (error instanceof TypeError) return '连接失败或响应不可读';
  if (error instanceof SyntaxError) return '返回的数据格式发生变化';
  return text(error.message, 160) || '采集失败';
}

export async function collectMonitor({ previous = {}, now = new Date(), fetchImpl = fetch, definitions = automatic } = {}) {
  const checkedAt = now.toISOString();
  const oldSources = new Map((previous.sources ?? []).map(source => [source.id, source]));
  const oldBySource = Map.groupBy(previous.entries ?? [], entry => entry.sourceId);
  const historyBySource = Map.groupBy(previous.history ?? [], entry => entry.sourceId);
  const updates = await Promise.all(definitions.map(async ({ collect, retainRecent, ...source }) => {
    const oldSource = oldSources.get(source.id);
    const oldEntries = oldBySource.get(source.id) ?? [];
    try {
      const { entries, sourceUpdatedAt } = await collect({ fetchImpl, now, url: source.url });
      const previousEntries = new Map([...(historyBySource.get(source.id) ?? []), ...oldEntries].map(entry => [entry.id, entry]));
      const merged = new Map();
      let newCount = 0;
      for (const raw of entries) {
        const id = source.id + ':' + raw.id;
        if (merged.has(id)) continue;
        const previousEntry = previousEntries.get(id);
        if (!previousEntry) newCount++;
        merged.set(id, {
          ...raw, id, sourceId: source.id, category: source.category, platform: source.platform,
          observedOn: checkedAt.slice(0, 10), firstSeenAt: previousEntry?.firstSeenAt ?? checkedAt,
          lastSeenAt: checkedAt, isNew: !previousEntry, previousRank: previousEntry?.rank ?? null,
        });
      }
      if (retainRecent) for (const old of oldEntries) if (!merged.has(old.id)) merged.set(old.id, { ...old, isNew: false });
      const nextEntries = [...merged.values()].slice(0, limit);
      return {
        source: {
          ...source, status: 'ok', checkedAt, lastSuccessAt: checkedAt, count: nextEntries.length, newCount,
          sourceUpdatedAt: sourceUpdatedAt ?? null,
          message: entries.length ? '' : (nextEntries.length ? '本轮无新文章，展示近期收录。' : '本轮没有符合条件的条目。'),
        },
        entries: nextEntries,
      };
    } catch (error) {
      const lastSuccessAt = oldSource?.lastSuccessAt ?? null;
      return {
        source: {
          ...source, status: lastSuccessAt ? 'stale' : 'error', checkedAt, lastSuccessAt,
          sourceUpdatedAt: oldSource?.sourceUpdatedAt ?? null, count: oldEntries.length, newCount: 0,
          message: errorMessage(error) + (lastSuccessAt ? '，保留上次结果。' : '，暂无自动结果。'),
        },
        entries: oldEntries.map(entry => ({ ...entry, isNew: false })),
      };
    }
  }));
  const entries = updates.flatMap(update => update.entries);
  const activeIds = new Set(entries.map(entry => entry.id));
  const history = [...new Map([...(previous.history ?? []), ...(previous.entries ?? [])].map(entry => [entry.id, entry])).values()]
    .filter(entry => !activeIds.has(entry.id) && Date.parse(entry.lastSeenAt ?? entry.firstSeenAt) >= now.getTime() - 14 * dayMs)
    .sort((a, b) => Date.parse(b.lastSeenAt ?? b.firstSeenAt) - Date.parse(a.lastSeenAt ?? a.firstSeenAt))
    .slice(0, historyLimit).map(entry => ({ ...entry, isNew: false }));
  return {
    version: 1, checkedAt,
    sources: [...updates.map(update => update.source), ...manual.map(source => ({
      ...source, status: 'manual', checkedAt: null, lastSuccessAt: null, count: 0, newCount: 0, message: source.scope,
    }))],
    entries, history,
  };
}

export async function readMonitorCache(path) {
  try {
    const value = JSON.parse(await readFile(path, 'utf8'));
    if (value.version !== 1 || !Array.isArray(value.sources) || !Array.isArray(value.entries) ||
      (value.history !== undefined && !Array.isArray(value.history))) {
      throw new Error('已有监测缓存格式不正确');
    }
    return value;
  } catch (error) {
    if (error.code === 'ENOENT') return {};
    throw error;
  }
}

export async function writeMonitorCache(path, value) {
  await mkdir(dirname(path), { recursive: true });
  const temporary = path + '.' + randomUUID() + '.tmp';
  try {
    await writeFile(temporary, JSON.stringify(value) + '\n', { mode: 0o640, flag: 'wx' });
    await rename(temporary, path);
  } finally {
    await rm(temporary, { force: true });
  }
}

async function main() {
  const dryRun = process.argv.includes('--dry-run');
  const cache = resolve(process.env.DESK_MONITOR_CACHE || 'data/monitor.json');
  const value = await collectMonitor({ previous: await readMonitorCache(cache) });
  if (dryRun) {
    console.log(JSON.stringify(value));
  } else {
    await writeMonitorCache(cache, value);
    for (const source of value.sources.filter(item => item.status !== 'manual')) {
      console.log(source.id + ': ' + source.status + ', ' + source.count + ' entries' + (source.message ? ' (' + source.message + ')' : ''));
    }
  }
  if (!value.sources.some(source => source.status === 'ok')) process.exitCode = 1;
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) await main();
