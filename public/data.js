window.RESEARCH_DATA = {
  updatedAt: '2026-11-05',
  monitoring: { enabled: false, title: '持续监测待配置', detail: '当前为首版研究工作台。尚未接入自动采集、定时更新或社交账号。', nextRun: '未设置', lastRun: '尚无自动运行记录' },
  sources: [
    {id:'wechat', name:'微信小游戏', type:'发行平台', url:'https://developers.weixin.qq.com/minigame/dev/guide/', status:'待复核', focus:'轻量玩法、广告策略、审核与接入要求', limit:'公开文档不等于实时热门榜；榜单需单独记录来源与日期。'},
    {id:'taptap', name:'TapTap', type:'发现与反馈', url:'https://www.taptap.cn/', status:'待复核', focus:'新游、评论中的痛点、玩家讨论', limit:'评分、关注量与评论数不能直接推算收入。'},
    {id:'douyin', name:'抖音开放平台', type:'发行平台', url:'https://developer.open-douyin.com/', status:'待复核', focus:'短视频展示、小游戏接入、内容与投放要求', limit:'仅研究公开可访问页面；登录数据不自动获取。'},
    {id:'xiaohongshu', name:'小红书创作服务平台', type:'内容平台', url:'https://creator.xiaohongshu.com/', status:'待复核', focus:'AI 内容选题、真实演示、平台规则', limit:'游戏分发能力与账号资质需单独确认，不视为已开放发行渠道。'},
    {id:'vivo', name:'vivo 开放平台', type:'发行平台', url:'https://dev.vivo.com.cn/', status:'待复核', focus:'快游戏接入、包体、测试与审核', limit:'可用能力、结算与主体要求以当前官方规则为准。'},
    {id:'steam', name:'Steam / Steamworks', type:'PC 发行平台', url:'https://partner.steamgames.com/doc/home', status:'待复核', focus:'PC 玩家需求、愿望单、商店页、发行准备', limit:'不能把移动小游戏收入模型直接套用于 Steam。'},
    {id:'x', name:'X 创作者观察', type:'创作分享', url:'https://x.com/', status:'待复核', focus:'独立开发过程、发布复盘、获客与收入方法', limit:'未接入账号或搜索流；收入截图只是作者自述，不等于可复现证据。'},
    {id:'itch', name:'itch.io', type:'补充渠道', url:'https://itch.io/', status:'待复核', focus:'原型发布、Game Jam、低成本获取反馈', limit:'适合验证与反馈的候选渠道，不保证商业收入。'}
  ],
  findings: [],
  tasks: [
    {id:'t1', track:'游戏研究', title:'建立平台入口与规则清单', priority:'P0', status:'inprogress', next:'核验官方文档与公开榜单，记录可访问性和更新时间。', output:'平台来源登记册', gate:'研究可继续'},
    {id:'t2', track:'游戏研究', title:'采集首批玩法样本', priority:'P0', status:'todo', next:'每个平台选 3–5 个有明确来源的样本，拆解前 30 秒、核心循环和失败反馈。', output:'玩法拆解卡 + 来源链接', gate:'公开内容研究'},
    {id:'t3', track:'创作者与变现', title:'收集开发者复盘与盈利路径', priority:'P1', status:'todo', next:'记录作者、发布时间、平台、实际投入及收益证据；保留失败案例。', output:'创作者证据卡', gate:'不接触作者、不代发消息'},
    {id:'t4', track:'方案与 MVP', title:'筛选一个可验证的游戏方向', priority:'P0', status:'todo', next:'比较制作难度、可拍摄性、差异点、合规成本，写出一个可证伪假设。', output:'方向比较 + MVP 设计', gate:'只做研究与设计'},
    {id:'t5', track:'方案与 MVP', title:'确认范围后再开始实际开发', priority:'P0', status:'waiting', next:'由你在对话中明确确认游戏方向、首发平台和 MVP 范围后，才开始写游戏代码。', output:'明确审批记录', gate:'必须手动确认'},
    {id:'t6', track:'小红书内容', title:'制作首组 AI / GPT 内容方案', priority:'P1', status:'todo', next:'先完成选题、图文结构和视频分镜；发布前复核规则与素材权利。', output:'图文草案 + 视频脚本', gate:'发布需要单独授权'},
    {id:'t7', track:'其他收入', title:'验证一个低成本 AI 服务', priority:'P1', status:'todo', next:'从已有技能选一个服务，制作自有样例，收集真实需求，先验证付费意愿。', output:'服务说明 + 验证清单', gate:'不承诺收入、不代收付款'},
    {id:'t8', track:'持续机制', title:'配置研究频率与更新记录', priority:'P0', status:'todo', next:'建立可访问的来源与稳定更新方式，设置频率后才标记监测启用。', output:'运行记录 + 下次更新', gate:'不得把计划当成已运行'}
  ],
  ideas: [
    {id:'desk', title:'90 秒桌面收纳', eyebrow:'观察与决策', tag:'低制作成本', platform:'微信 / 抖音候选', pitch:'在有限桌面中放好不同形状的物件，用一次“刚刚好”的整理获得清晰反馈。', hypothesis:'玩家是否愿意为了更整齐的结果重复挑战同一关？', loop:'看目标 → 拖放与旋转 → 检查空间 → 获得整理反馈 → 再挑战', scope:['1 个桌面主题、8 个关卡','拖放、旋转、重置与本地进度','只验证核心操作，不接广告、不做账号系统'], exclude:'不做付费道具、排行榜、联机、复杂关卡生成。', test:'邀请 5 位真实测试者，记录首次独立完成、卡住点与主动重玩。样本只用于找问题，不作统计结论。', risk:'拖放误触与同质化；需要自制视觉风格和清楚的空间规则。', monetization:'若核心体验成立，再研究可选提示或续关广告；不预设广告收益。', screens:['关卡目标 · 整理小桌面','主玩法 · 网格、物件、旋转','结算 · 完成图、再试一次']},
    {id:'store', title:'小店补货手账', eyebrow:'轻量经营', tag:'中等制作成本', platform:'微信 / vivo 候选', pitch:'用短回合做进货决策，看清预算、库存与需求之间的取舍。', hypothesis:'不用长时间等待，短回合的经营取舍是否足以让玩家继续下一天？', loop:'看需求 → 分配预算 → 经营一天 → 看反馈 → 调整策略', scope:['1 间店、4 类商品、7 个游戏日','固定可解释的需求事件','账本反馈与结束复盘'], exclude:'不做真实支付、多人交易、抽卡或无尽数值系统。', test:'测试者能否说清一次盈亏的原因，是否主动尝试另一种进货组合。', risk:'数值调优成本较高；反馈不清会变成盲猜。', monetization:'先验证乐趣；后续可评估买断扩展或合规广告，不承诺回报。', screens:['开店准备 · 今日预算','补货台 · 数量与预期需求','收店账本 · 收入、损耗、原因']},
    {id:'pipe', title:'一笔管线救援', eyebrow:'短局解谜', tag:'低至中制作成本', platform:'移动端优先 / PC 待验证', pitch:'用有限步数连通管线，为小屋供水，在一眼能看懂的局面中寻找更优路线。', hypothesis:'一眼可读的目标能否带来低学习成本和可分享的解法？', loop:'观察障碍 → 画路线 → 试运行 → 修正 → 完成', scope:['12 个手工关卡、3 类地块','撤销、重置、清晰的水流演示','只做单机完整体验'], exclude:'不做复杂物理模拟、关卡编辑器或社交系统。', test:'记录首次理解规则的时间、解法差异和失败后是否继续尝试。', risk:'题材常见，差异点必须来自规则组合与关卡，不复制竞品表达。', monetization:'PC 版是否适合买断需重新验证内容量与玩家预期。', screens:['目标说明 · 让水流到小屋','画线关卡 · 障碍与步数','结果反馈 · 路线回放']}
  ],
  content: [
    {id:'c1', type:'图文 · 6 页', title:'同一份杂乱记录，怎样用 GPT 整理成行动清单', hook:'不展示“神奇提示词”，展示输入、修改过程与可核对的结果。', pages:['封面：从一堆记录到 3 个下一步','原始样例：只用自己编写的虚构会议记录','第一次输出：标出遗漏和不准确之处','第二次修改：补充负责人、时间和验收条件','人工核对：保留待确认项，不编造决定','总结：适用场景、局限、使用的工具与 AI 说明'], checks:'不上传客户信息；不用虚构成功案例；截图与工具说明应对应真实测试。'},
    {id:'c2', type:'短视频 · 45–60 秒', title:'一个 AI 游戏点子，怎样缩成真正能测试的 MVP', hook:'把“做一款游戏”压缩为一个玩家动作、一个反馈和一个测试问题。', pages:['0–5 秒：展示过大的功能清单','5–15 秒：只留下一个核心动作','15–30 秒：用纸面流程展示三个画面','30–45 秒：说明怎么请测试者验证','45–60 秒：强调这是设计演示，尚未开发'], checks:'明确区分原型示意与已开发产品；不使用他人游戏素材冒充自己的作品。'},
    {id:'c3', type:'图文 · 对照实验', title:'AI 生成的资料，哪几处最需要自己核对', hook:'用一个真实小实验讲清：语气确定，不代表内容准确。', pages:['选一个低风险日常问题','保存原始提问和输出','逐条核对官方来源','标出准确、错误和无法确认','给出简单复核清单'], checks:'不伪造错误案例或夸大准确率；涉及医疗、金融、法律时不提供专业结论。'}
  ]
};
// Working plan, updated after clarifying the three independent long-term workstreams.
Object.assign(window.RESEARCH_DATA, {
  version:'0.1 · 规划工作台',
  monitoring:{enabled:false,title:'定时研究已暂停',detail:'先明确任务、来源与所需信息。此前创建的定时研究已暂停；本站没有运行采集器，也不会自动更新。',nextRun:'暂停中，未安排',lastRun:'尚无已完成的自动研究记录'},
  publications:[
    {name:'微信小游戏',level:'优先评估',kind:'轻量移动游戏',fit:'短局解谜、收纳、简单策略等小体量方向可先评估。',needs:'个人主体资格、类目与资质、适配和广告接入门槛。',risk:'能用 AI 制作不代表符合发行和商业化要求。',url:'https://developers.weixin.qq.com/minigame/dev/guide/',verified:false},
    {name:'抖音小游戏',level:'优先评估',kind:'内容带动的移动游戏',fit:'一眼能看懂、可录制短视频展示的单一核心玩法。',needs:'开发者主体、游戏接入、审核、内容与商业化要求。',risk:'获取流量仍需验证；不能只看播放量推断收入。',url:'https://developer.open-douyin.com/',verified:true},
    {name:'vivo / OPPO 等快游戏',level:'条件适合',kind:'安卓厂商渠道',fit:'当一个核心玩法已验证，再评估多渠道复用。',needs:'各平台引擎支持、包体、主体、资质与 SDK 适配。',risk:'额外适配和测试会挤占单人制作时间。',url:'https://dev.vivo.com.cn/',verified:false},
    {name:'TapTap',level:'条件适合',kind:'玩家社区与发行渠道',fit:'适合有完整可玩版本、愿意长期迭代和接收反馈的小型游戏。',needs:'确认当前可用的发行产品形态、个人开发者流程和适用政策。',risk:'不要把 TapTap 直接等同于微信式小游戏运行容器。',url:'https://www.taptap.cn/',verified:true},
    {name:'Steam',level:'后期评估',kind:'PC 发行',fit:'可形成独立完整体验的精品小型解谜、策略或叙事游戏。',needs:'商店材料、PC 适配、内容量、发行成本与支持投入。',risk:'首作不宜从大世界、联网或重资产游戏起步。',url:'https://partner.steamgames.com/doc/home',verified:true},
    {name:'小红书小工具',level:'条件适合',kind:'轻量互动工具',fit:'官方文档已展示 HTML/CSS/JS、Canvas/WebGL；可作为轻互动方向的候选。',needs:'当前账号资格、游戏类目是否适用、审核与变现能力。',risk:'文档说明不能直接请求外部网络。小工具与小程序不是同一产品；资格尚未核实。',url:'https://miniapp-sandbox.xiaohongshu.com/minitool/doc',verified:true},
    {name:'Web / itch.io',level:'优先评估',kind:'原型与玩家反馈',fit:'浏览器单机原型可减少早期渠道适配，先验证核心乐趣。',needs:'目标平台 HTML5 发布要求、浏览器兼容与测试者来源。',risk:'发布容易不等于获客容易，也不代表收入有保证。',url:'https://itch.io/',verified:false},
    {name:'CrazyGames / Poki',level:'条件适合',kind:'浏览器游戏分发',fit:'完成度较高、开局快、键鼠或触屏操作简单的网页游戏。',needs:'提交标准、SDK、性能、审核与合作条款。',risk:'可能需要平台筛选；不能把上线或分成视为已获批。',url:'https://developer.crazygames.com/',verified:false},
    {name:'App Store / Google Play',level:'后期评估',kind:'独立移动应用',fit:'验证过需求且有持续维护能力后再考虑。',needs:'开发者账号、地区和主体资格、隐私政策、审核与设备测试。',risk:'上架维护与获客投入对单人首作偏重。',url:'https://developer.apple.com/app-store/',verified:false}
  ],
  sources:[
    {id:'taptap',name:'TapTap 热门榜',type:'市场样本',url:'https://www.taptap.cn/top/cn',status:'入口已核验',focus:'榜单变化、游戏形态、评论中的体验痛点',limit:'榜单自身刷新频率与我们的研究频率不同；排名不是收入。',required:'榜单地区、类别、采样时间、作品链接、名次变化。'},
    {id:'steam',name:'Steam 官方榜单',type:'市场样本',url:'https://store.steampowered.com/charts/',status:'入口已核验',focus:'PC 类型热度、在玩人数与作品特征',limit:'记录地区和榜单口径；PC 需求不能直接替代移动小游戏需求。',required:'地区、榜单类别、日期、定价、核心循环、玩家反馈。'},
    {id:'wechat-rank',name:'引力引擎 · 微信榜单',type:'市场样本',url:'https://rank.gravity-engine.com/wechat/day/',status:'公开部分已核验',focus:'微信小游戏候选样本与变化',limit:'第三方统计，仅前 20 条公开可见；完整与历史数据需要登录。不是微信官方榜。',required:'来源口径、日期、公开范围、作品与名次；不猜收入。'},
    {id:'douyin-data',name:'抖音官方游戏数据工具',type:'官方规则与数据',url:'https://developer.open-douyin.com/docs/resource/zh-CN/mini-game/operation1/user-ops/game-management/aipluginpackageforaifullchaincollaboration',status:'需要授权',focus:'官方开发者工具中的游戏数据与榜单能力',limit:'文档存在不代表账号已连接；需要开发者登录与授权。',required:'可用账号、授权范围、指标口径与取数成本。'},
    {id:'vivo',name:'vivo 官方社区',type:'官方规则与数据',url:'https://bbs.vivo.com.cn/newbbs/thread/38518621?show_title=1',status:'入口已核验',focus:'官方社区说明与应用内游戏榜单路径',limit:'尚未核验公开榜单数据接口；可能需要人工查看。',required:'榜单入口、登录限制、可复核截图与日期。'},
    {id:'steam-api',name:'Steam 玩家人数 API 文档',type:'官方规则与数据',url:'https://partner.steamgames.com/doc/webapi/ISteamUserStats',status:'文档已核验',focus:'单个游戏的当前玩家人数指标',limit:'当前在玩人数不是销量、收入或愿望单数；本站未接入 API。',required:'AppID、采样时间、地区与指标定义。'},
    {id:'x',name:'X 独立开发者分享',type:'创作者故事',url:'https://docs.x.com/x-api/posts/search/introduction',status:'需要授权',focus:'制作过程、发布复盘、营销、失败经验',limit:'API 搜索需开发者访问及付费使用；未接入搜索流。',required:'作者、原帖、日期、项目、成本、收入证据与可复用结论。'},
    {id:'itch',name:'itch.io / Game Jam',type:'市场样本',url:'https://itch.io/',status:'候选待核验',focus:'小体量游戏、原型、Game Jam 作品与反馈',limit:'探索候选入口，尚未建立样本或持续采集。',required:'制作周期、团队规模、玩法、反馈与公开源链接。'},
    {id:'web',name:'CrazyGames / Poki',type:'市场样本',url:'https://www.crazygames.com/',status:'候选待核验',focus:'浏览器小游戏、开局速度、跨设备交互',limit:'展示顺序不等于收入；平台收录不等于适合个人首作。',required:'分类、玩法操作、广告插入、时长和设备兼容。'},
    {id:'dev-stories',name:'Game Developer / 开发复盘',type:'创作者故事',url:'https://www.gamedeveloper.com/',status:'候选待核验',focus:'独立开发复盘、设计取舍、成本与发行经验',limit:'优先原作者与可核验案例；不把成功故事当普遍结果。',required:'原作者、日期、人数、时间、投入、结果和失败限制。'},
    {id:'reddit',name:'Reddit / 开发社区',type:'创作者故事',url:'https://www.reddit.com/r/gamedev/',status:'候选待核验',focus:'常见失败点、工具实践、玩家测试与获客反馈',limit:'帖子是个人经验，不默认真实或可复制；遵守访问限制。',required:'原帖链接、时间、作者声明、独立佐证。'},
    {id:'classic',name:'经典游戏机制档案',type:'经典玩法',url:'',status:'待建样本',focus:'推箱子、扫雷、贪吃蛇、打砖块等机制的抽象与变体',limit:'只借鉴机制思路；不复制名称、美术、音效、代码或原版关卡。',required:'规则、目标、操作、反馈、失败条件、可变化维度。'},
    {id:'xhs-tool',name:'小红书小工具文档',type:'官方规则与数据',url:'https://miniapp-sandbox.xiaohongshu.com/minitool/doc',status:'文档已核验',focus:'轻互动网页的技术边界与部署方式',limit:'支持 HTML/CSS/JS 包与 Canvas/WebGL；不能直接请求外部网络。个人资格未核验。',required:'账号资格、适用类目、审核、外链与变现规则。'},
    {id:'xhs-ads',name:'小红书广告与授权数据',type:'官方规则与数据',url:'https://ad-market.xiaohongshu.com/',status:'授权范围待确认',focus:'区分广告客户数据与普通笔记研究能力',limit:'该入口面向广告或授权数据，不能当成通用公开笔记搜索 API。',required:'官方数据权限、适用产品、规则更新时间。'}
  ],
  findings:[
    {title:'先区分“发行平台”与“情报来源”',kind:'研究结构',text:'微信、TapTap、抖音、小红书、vivo、Steam 是候选发行方向，不是监测范围的上限。研究还覆盖浏览器游戏、Game Jam、开发者复盘、玩家社区和经典机制。',source:'用户已澄清的任务范围',url:''},
    {title:'实时连接尚未建立，部分数据有明确门槛',kind:'已核验的接入限制',text:'微信第三方榜单公开部分有限；抖音官方数据需开发者登录授权；X API 需要开发者访问和付费使用。现阶段保留来源与人工补录路径，不把入口当成已连接的数据。',source:'X API 定价文档',url:'https://docs.x.com/x-api/getting-started/pricing'},
    {title:'小红书新增候选：小工具，需要单独核实资格',kind:'条件性线索',text:'官方小工具文档支持 HTML/CSS/JS 打包及 Canvas/WebGL，但不能直接请求外部网络。是否适合游戏、当前账号能否发布和如何变现，仍需逐项核验。',source:'小红书小工具官方文档',url:'https://miniapp-sandbox.xiaohongshu.com/minitool/doc'}
  ],
  tasks:[
    {id:'g1',stream:'games',track:'发行评估',title:'比较适合个人 AI 开发的发行渠道',priority:'先做',status:'inprogress',next:'先评估低成本原型路径与当前账号可用性，再比较微信、抖音、厂商渠道和 Steam 的商业发行门槛。',needs:'个人主体 / 所在地区、预算、可用开发设备；官方接入与商业化规则。',output:'适合 / 有条件适合 / 不宜首发的渠道比较',gate:'无需先选定平台才能研究'},
    {id:'g2',stream:'games',track:'市场观察',title:'建立更广的小游戏观察样本',priority:'先做',status:'todo',next:'从移动、PC、网页与 Game Jam 中筛选小体量作品，避免只看用户列出的发行平台。',needs:'可访问榜单、作品页、玩家评论；采样日期、地区和指标口径。',output:'首批 10–15 个游戏样本 + 核心循环拆解',gate:'不把热度等同于收入'},
    {id:'g3',stream:'games',track:'开发者经验',title:'收集单人开发与盈利复盘',priority:'持续',status:'todo',next:'先找有投入、周期、成本和失败说明的原作者案例；X 只是来源之一。',needs:'开发日志、原帖、访谈、广告或买断经验、可核验结果。',output:'经验卡：方法 / 成本 / 证据 / 可复用条件',gate:'自述收入明确标注，不承诺收益'},
    {id:'g4',stream:'games',track:'经典灵感',title:'拆解经典玩法并提出原创变化',priority:'先做',status:'todo',next:'从推箱子、扫雷、贪吃蛇、打砖块等抽象机制出发，改变约束、目标或反馈。',needs:'经典规则、机制拆解、原创变体草图、相关知识产权检查。',output:'经典机制 × 新约束 的灵感矩阵',gate:'不复制原版素材、关卡或品牌'},
    {id:'g5',stream:'games',track:'方向筛选',title:'筛出 2–3 个单人可控的小项目',priority:'随后',status:'todo',next:'优先 2D、单机、一个核心动作、少量手工关卡；剔除大型开放世界、复杂联机和重资产方向。',needs:'技能、每周时间与预算；前序样本、经典机制和平台适配约束。',output:'方向比较：差异点 / 工作量 / 风险 / 验证问题',gate:'候选想法不等于已选方向'},
    {id:'g6',stream:'games',track:'MVP 与设计',title:'为选定方向准备最小可测设计',priority:'随后',status:'todo',next:'写出玩法规则、3 个关键画面、最小关卡集、验收标准与明确不做的功能。',needs:'候选方向、目标设备、操作方式、玩家测试计划。',output:'MVP 说明 + 页面流程 / 设计草图',gate:'设计可推进，实际开发等待确认'},
    {id:'g7',stream:'games',track:'实际开发',title:'你手动确认方向后，才开始开发',priority:'确认点',status:'waiting',next:'由你在对话中明确选定方向后，再进入实际游戏开发；本页不会自动启动开发。',needs:'你的明确方向确认，以及对应 MVP 范围。',output:'可玩原型 → 测试 → 决定是否继续',gate:'必须手动确认',locked:true},
    {id:'g8',stream:'games',track:'持续研究',title:'明确监测来源与恢复频率',priority:'待安排',status:'paused',next:'先完成来源可访问性和研究产物设计，再安排持续检查。当前定时研究已暂停。',needs:'来源清单、更新频率、摘要口径、失败记录与页面更新方式。',output:'有时间戳的研究批次与变化摘要',gate:'页面更新能力尚未接通'},
    {id:'x1',stream:'content',track:'定位与规则',title:'建立 AI / GPT 内容定位与规则检查',priority:'独立长期',status:'todo',next:'整理目标读者、内容主题与官方最新规则；不把经验清单当作完整平台规则。',needs:'账号定位、内容形式、官方社区与创作规则、AI 标识和商业内容要求。',output:'主题矩阵 + 发布前规则检查表',gate:'先做真实演示与证据'},
    {id:'x2',stream:'content',track:'内容制作',title:'形成可复用的图文与短视频流程',priority:'独立长期',status:'todo',next:'先做一个能真实演示的小案例，再写标题、图文结构、分镜与复核说明。',needs:'真实操作结果、自有或获许可素材、工具版本与适用范围。',output:'图文草案 / 视频脚本 / 素材清单',gate:'对外发布需要单独授权'},
    {id:'x3',stream:'content',track:'复盘',title:'用内容表现改进后续选题',priority:'独立长期',status:'todo',next:'发布后记录阅读、收藏、有效评论及成本，不只追求播放量。',needs:'你可提供的后台数据或获授权的数据来源。',output:'选题复盘与下一轮实验',gate:'尚未连接账号或后台数据'},
    {id:'i1',stream:'income',track:'机会筛选',title:'比较电脑与 AI 可交付的服务',priority:'独立长期',status:'todo',next:'从资料整理、内容辅助与轻量工具中找明确客户问题，不把“能做”当成“有人愿意付费”。',needs:'个人技能与时间、目标客户、需求样本、交付边界。',output:'机会清单：客户 / 产物 / 成本 / 风险',gate:'先验证需求，不承诺收益'},
    {id:'i2',stream:'income',track:'小实验',title:'验证一个低投入的收费服务',priority:'独立长期',status:'todo',next:'用自有资料制作样例，再测试目标客户是否愿意付费；先不买课程、不订阅额外工具。',needs:'一个明确客户群、自有样例、成本预算与交付标准。',output:'试验记录：需求 / 时间成本 / 可重复性',gate:'联系客户与收费按正常授权执行'},
    {id:'i3',stream:'income',track:'长期复盘',title:'保留有效机会，停止低价值投入',priority:'独立长期',status:'todo',next:'按净收益、交付耗时、复购可能与风险复盘，避免把忙碌当盈利。',needs:'真实收入与成本记录；不使用虚构收益。',output:'继续 / 调整 / 停止的证据与理由',gate:'没有真实交易时不显示盈利数字'}
  ],
  classics:[
    {name:'推箱子',mechanic:'有限空间中的位置与顺序决策',variation:'改成单向传送带或可合并货箱，减少操作种类。',scope:'单机 2D、少量地块、手工关卡',risk:'关卡设计与不可逆死局提示',idea:'小仓库换班'},
    {name:'扫雷',mechanic:'用局部线索推理未知区域',variation:'把数字线索改为两种独立约束，支持无时间压力的推理。',scope:'固定小棋盘、明确规则、离线关卡',risk:'保证可推理性，避免只能猜测',idea:'灯塔航线'},
    {name:'贪吃蛇',mechanic:'路径规划与持续增长形成空间压力',variation:'取消实时移动，改成有限步数的回合制采集。',scope:'一个动作、一步一格、短关卡',risk:'规则同质化；需要可解释的新约束',idea:'口袋采集员'},
    {name:'打砖块',mechanic:'反弹、位置控制与即时反馈',variation:'每回合先选择一个角度，再观察一次确定性的连锁结果。',scope:'2D、简单碰撞、少量可重复关卡',risk:'碰撞稳定性与触屏输入体验',idea:'一发连锁'}
  ]
});
window.RESEARCH_DATA.publications.find(x=>x.name==='微信小游戏').needs='当前后台核实个人主体资格、地区、类目、资质与费用，再核对广告接入门槛。';
window.RESEARCH_DATA.publications.find(x=>x.name==='vivo / OPPO 等快游戏').needs='vivo 个人应用接入已有官方依据，但个人游戏发行路径尚未确认；分别核对快游戏要求、包体与 SDK。';
window.RESEARCH_DATA.publications.find(x=>x.name==='Steam').url='https://partner.steamgames.com/doc/gettingstarted/appfee';
window.RESEARCH_DATA.publications.find(x=>x.name==='Steam').needs='官方 App Fee 与适用条件、商店材料、PC 适配、内容量与长期支持投入。';
window.RESEARCH_DATA.publications.find(x=>x.name==='TapTap').url='https://developer.taptap.cn/docs/store/';
window.RESEARCH_DATA.publications.unshift({name:'TapTap Maker / 创意工坊',level:'优先评估',kind:'小型游戏原型路径',fit:'本地开发公告提供单人实验的候选路线。先与当前账号可用性一起核查。',needs:'产品开放范围、账号资格、本地工具流程、内容条款与商业化边界。',risk:'尚未实际测试，不等于常规 APK 商业发行。',url:'https://www.taptap.cn/moment/821837049639207708',verified:true});
window.RESEARCH_DATA.publications.find(x=>x.name==='小红书小工具').level='优先评估';
// Dated research snapshot. These records do not alter browser-saved user data.
window.RESEARCH_DATA.sources.forEach(source => { source.registeredAt = source.registeredAt || '2026-11-05'; });
window.RESEARCH_DATA.findings.forEach(finding => { finding.observedAt = finding.observedAt || '2026-11-05'; });
window.RESEARCH_DATA.updatedAt = '2026-11-06';
window.RESEARCH_DATA.version = '0.2 · 研究快照';
window.RESEARCH_DATA.monitoring = {
  enabled: true,
  title: '每日外部研究已启用',
  detail: '每日检查可访问的公开来源。网站内容通过核验后重新发布更新；本站没有实时采集器，也不会自动同步外部研究结果。',
  nextRun: '每日一次 · 以任务安排为准',
  lastRun: '本页更新于 2026-11-06'
};
window.RESEARCH_DATA.gameSamples = [
  {
    id: 'taptap-965376-20261106',
    title: '今天也在捡垃圾',
    image: '/visuals/case-trash.svg',
    imageAlt: '玩法示意图：搜集物品，在背包中取舍，估价出售。',
    imageCredit: '玩法示意图 · 原创绘制',
    imageCreditUrl: 'https://www.taptap.cn/app/965376?os=android',
    observedAt: '2026-11-06',
    source: 'TapTap 作品页',
    url: 'https://www.taptap.cn/app/965376?os=android',
    attribution: '开发者自述为 AI 生成作品。此处记录作者声明，不等于已独立审计其制作过程。',
    gameplay: '30 天期限内，在体力与背包容量之间取舍；采集、估值、出售，再升级。',
    signals: '观察时：热门榜第 7；评分 8.9，605 条评价。',
    limitation: '排名、评分与评价数会变化，仅是当时页面快照，不是销量或收入证据。当前为来源观察，未实际试玩。'
  },
  {
    id: 'taptap-956393-20261106',
    title: '多米诺的子弹工厂',
    image: '/visuals/case-domino.svg',
    imageAlt: '玩法示意图：搭建轨道，布置加工设施，向防线输送弹药。',
    imageCredit: '玩法示意图 · 原创绘制',
    imageCreditUrl: 'https://www.taptap.cn/app/956393/topic?type=official',
    observedAt: '2026-11-06',
    source: 'TapTap 作品页',
    url: 'https://www.taptap.cn/app/956393?os=android',
    attribution: '开发者自述代码由 AI 编写、美术素材使用 AI。制作过程与人力投入尚未独立核验。',
    gameplay: '目前登记 AI 制作声明与作品页信号；核心玩法、工期与成本仍需进一步研究。',
    signals: '观察时：评分 9.3，816 条评分；聚光灯榜第 3，基于 GameJam 投票。',
    limitation: '聚光灯名次不是下载量、销量或收入；评分与榜位会变化。当前为来源观察，未实际试玩。'
  }
];
window.RESEARCH_DATA.sampleCandidate = {
  title: '待验证方向：原创的小型采集与决策循环',
  hypothesis: '一屏地图、少量物品、体力与背包取舍、3–5 分钟一局，能否形成清晰且值得重玩的决策体验？',
  boundary: '这是从机制观察延伸出的设计假设，不是已选项目。需原创规则与素材，先做比较和 MVP 设计；实际游戏开发仍须你手动确认。'
};
Object.assign(window.RESEARCH_DATA.tasks.find(task => task.id === 'g2'), {
  status: 'inprogress',
  next: '已登记 2 个 TapTap 公开页面样本。继续补充移动、PC、网页与 Game Jam 的小体量作品，并区分来源观察与实际试玩。'
});
Object.assign(window.RESEARCH_DATA.tasks.find(task => task.id === 'g8'), {
  title: '记录每日研究与网站更新',
  priority: '持续',
  status: 'inprogress',
  next: '每日外部研究已启用。持续核对来源和变化，重要发现经检查后重新发布到网站；本站没有实时采集或自动同步。',
  gate: '外部每日研究已启用，本站无实时采集器'
});
// 2026-11-07: additive research update; no layout redesign or user-state migration.
window.RESEARCH_DATA.updatedAt = '2026-11-07';
window.RESEARCH_DATA.version = '0.3 · 研究快照';
window.RESEARCH_DATA.monitoring.lastRun = '本页更新于 2026-11-07';
window.RESEARCH_DATA.latestResearchSummary = '新增 Meowdoku 榜单与规则观察，以及一份非 AI 游戏作者复盘；历史样本保留。';
window.RESEARCH_DATA.gameSamples.unshift({
  id: 'apple-meowdoku-20261107',
  title: 'Meowdoku',
  observedAt: '2026-11-07',
  source: 'Apple 官方作品页',
  url: 'https://apps.apple.com/us/app/meowdoku/id6761760135',
  chartUrl: 'https://apps.apple.com/us/iphone/charts/7012?chart=top-free',
  attributionLabel: '来源口径',
  attribution: 'Apple 美国区 iPhone 免费益智榜的本次页面快照。Apple 未显示该榜单快照的更新时间；本工作台没有此前可比记录。',
  gameplay: '每个颜色区域放一只猫；不能在同一行或同一列，也不能相邻（包括对角线）。',
  signals: '观察时：美国区 iPhone 免费益智榜第 1。只记录该地区、设备与分类，不推断上升趋势。',
  limitation: '榜位可能变化；不是收入、下载量或商业成功证据。当前为公开页面与规则观察，未实际试玩。'
});
window.RESEARCH_DATA.additionalCandidates = [{
  title: '未批准假设：带解释提示的小格子逻辑谜题',
  hypothesis: '以原创主题和规则组合做小棋盘解谜，提供可解释的提示与撤销；关卡唯一解必须经验证。先判断玩家是否理解推理依据，再考虑扩展内容。',
  boundary: '这是待验证的原创方向，不复制 Meowdoku 的品牌、素材或关卡。当前没有生成关卡、验证唯一解或开发原型；实际游戏开发仍需你手动确认。'
}];
window.RESEARCH_DATA.creatorRetrospectives = [{
  id: 'deep-space-retrospective-20261107',
  title: 'Deep Space Exploitation · 作者年度复盘',
  observedAt: '2026-11-07',
  source: '作者原始 devlog',
  url: 'https://juhrjuhr.itch.io/deep-space-exploitation/devlog/1752551/1-year-retrospective-stats-graphs-and-thoughts',
  reported: '作者自报：13 个月、销量 4,626 份；gross 为 $32,158，扣除 Steam 分成后的金额为 $19,091.80（均沿用作者原文口径）。',
  limitation: '数字未经独立审计，分成后金额不是净利润，不能当作已扣除全部研发、营销、工时和其他成本的收入。该作品不是 AI 生成游戏，不能用来证明 AI 小游戏的盈利能力。',
  takeaway: '可借鉴的是按周期记录销量、销售总额、平台分成与完整成本，再判断投入是否值得；这些数字不是我们项目的收益预测。'
}];
window.RESEARCH_DATA.sources.push(
  {id:'apple-us-puzzle',name:'Apple 美国区免费益智榜',type:'市场样本',url:'https://apps.apple.com/us/iphone/charts/7012?chart=top-free',status:'入口已核验',focus:'美国区 iPhone 免费益智游戏的榜单快照与规则线索',limit:'Apple 未显示榜单快照更新时间；首次记录，没有历史变化比较。榜位不是收入。',required:'地区、设备、类别、观察日期、作品链接与规则。',registeredAt:'2026-11-07'},
  {id:'deep-space-devlog',name:'Deep Space Exploitation 作者复盘',type:'创作者故事',url:'https://juhrjuhr.itch.io/deep-space-exploitation/devlog/1752551/1-year-retrospective-stats-graphs-and-thoughts',status:'原文已核验',focus:'作者自报的销量、gross、平台分成和时间周期',limit:'未独立审计；分成后金额不是净利润，也不是 AI 生成游戏案例。',required:'原文口径、周期、全部成本与可复用条件。',registeredAt:'2026-11-07'}
);
Object.assign(window.RESEARCH_DATA.tasks.find(task=>task.id==='g2'), {next:'已登记 3 个公开页面样本，包括 TapTap 与 Apple 美国区免费益智榜。继续补充其他地区、PC、网页与 Game Jam，并区分来源观察与实际试玩。'});
Object.assign(window.RESEARCH_DATA.tasks.find(task=>task.id==='g3'), {status:'inprogress',next:'已收录 1 份非 AI 游戏作者复盘，明确区分 gross、平台分成后金额与净利润。继续补齐制作投入、失败案例和适用条件。'});
