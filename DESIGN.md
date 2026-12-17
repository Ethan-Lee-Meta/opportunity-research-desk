---
name: 探索台 Opportunity Desk
description: 一人公司的机会雷达与拆解台 — 深绿雷达台，证据分级，数字先行
colors:
  bg: "#f6f7f1"
  paper: "#ffffff"
  ink: "#172b22"
  ink-2: "#2c4237"
  muted: "#53655b"
  muted-2: "#46584d"
  line: "#e1e7dd"
  green: "#1d644b"
  dark: "#163c30"
  mint: "#edf4e8"
  accent: "#d7f492"
  warm: "#fff1d9"
  lav: "#efeafa"
typography:
  family: "Inter, PingFang SC, Microsoft YaHei, system-ui, sans-serif"
  h1: { size: "clamp(30px, 4vw, 49px)", weight: 820, tracking: "-0.028em", leading: 1.16 }
  h2: { size: "clamp(20px, 2vw, 28px)", weight: 820, tracking: "-0.022em" }
  h3: { size: "18px", weight: 820, tracking: "-0.012em", leading: 1.32 }
  body: { size: "13px", leading: 1.6 }
  small: { size: "11px", leading: 1.5 }
rounded: { card: "18px", control: "9px", pill: "5px" }
spacing: { section: "32px", card-gap: "14px", card-pad: "14px 15px" }
---

# 探索台设计规范

## 气质

深绿雷达台：冷静、可信、数字先行。不是营销落地页，是工作台。所有视觉决策服务于「快速扫读证据」。

## 颜色

- 底色 bg 暖灰绿，纸面纯白，深绿 dark 只用于导航选中、筛选选中、英雄区
- accent 荧光黄绿只作点缀（英雄区高亮、数据强调），面积不超过 5%
- 六个专题各有主题色，用于专题卡与标签，不扩散到正文
- 正文对比度：ink/bg、muted-2/paper 均满足 WCAG AA

## 排版

- 标题紧字距（负 tracking），正文行高 1.6，数字用 tabular-nums 对齐
- 层级靠字重与字号，不靠颜色；每屏一个视觉重心
- 中文不使用斜体强调，用字重

## 组件

- 卡片：白底、1px line 边框、18px 圆角、轻阴影；hover 上浮 2px 加深阴影
- 筛选按钮：最小高度 36px（移动端 40px），选中态深绿底白字
- 标签 pill：小字重粗，证据等级标签颜色按等级区分
- 焦点态：3px 绿色 outline，offset 3px，键盘可达

## 响应式

- 卡片网格：宽屏 3 列，1180px 以下 2 列，560px 以下 1 列
- 侧边栏 216px，移动端折叠
- 触控目标不小于 40px

## 动效

- 只做 hover 上浮与颜色过渡，180ms ease
- prefers-reduced-motion 时全部关闭
- 不用滚动劫持、视差、自动播放

## 禁忌（去 AI 味）

- 不用紫蓝渐变、玻璃拟态堆叠、emoji 图标
- 不用「震惊体」标题与空洞口号
- 图标用线性 SVG，统一描边
- 每张卡必须有真实数字或证据，不放装饰性假数据

## 审计记录（2026-12-16，Jonny 设计标准栈）
- 四查：紫蓝渐变、卡套卡、emoji 图标、令牌一致性。emoji 图标为零（线性 SVG），卡套卡未发现系统性嵌套。
- 发现并修复：desk.css 残留紫色渐变英雄区死代码（后被深绿覆盖但仍在文件）、violet 游戏介绍区渐变、薰衣草底色光晕、顶栏毛玻璃——均与上文禁忌冲突，已改为深绿/mint 令牌并去掉 backdrop-filter。
- 保留：专题主题色中的 violet 标签色为小面积分类色，不作渐变与大面积底色；新增渐变只允许深绿系。
- 每次改版后全站搜紫色系渐变色值与 emoji 字符，残留清零才算过。
- 2026-12-17 两设计帖（红鱼 Google 资源 / Isk 10 设计技能）审计：CSS 后段紫色覆盖层（--topic #584287 等）与深绿令牌冲突，已在文件尾优化层收敛回深绿/暖棕/青灰分类色，紫色死代码被覆盖不再生效；主题卡 auto-fit 改固定 4x2/2x4/1 列；八宽度 320/375/430/768/1024/1180/1280/1440 断点补齐；焦点 3px、触控 ≥42px、muted 对比度加深；首页专题链接直达八专题、去重复 llms 按钮。方法卡 design-skill-minimal-stack / anti-ai-slop-gate。
