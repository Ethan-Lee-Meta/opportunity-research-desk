import { readFileSync } from 'node:fs';

export function incomeCaseAssets() {
  const { reviewedOn, cases } = JSON.parse(readFileSync('research/income-cases.json', 'utf8'));
  const { platforms } = JSON.parse(readFileSync('public/income-sources.json', 'utf8'));
  const platformIds = new Set(platforms.map(platform => platform.id));
  const levels = new Set(['settlement', 'platform-recorded', 'self-reported', 'aggregate', 'unverified']);
  const audiences = new Set(['个人', '小团队', '平台', '待确认']);
  const tiers = new Set(['低', '中', '高', '待核']);
  const fields = ['title', 'acquisition', 'charging', 'transaction', 'costs', 'firstStep', 'period'];
  const date = value => typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) && Number.isFinite(Date.parse(value));
  if (!date(reviewedOn) || !Array.isArray(cases) || cases.length !== platformIds.size) {
    throw new Error('Income cases must cover every platform in the directory');
  }
  const assets = [];
  const index = [];
  function add(path, data) {
    assets.push([path, { type: 'application/json; charset=utf-8', binary: false, data: JSON.stringify(data) }]);
  }
  for (const item of cases) {
    if (!item || !/^[a-z0-9-]+$/.test(item.platformId) || !platformIds.delete(item.platformId) ||
        !levels.has(item.level) || !audiences.has(item.audience) || !tiers.has(item.costTier) ||
        fields.some(field => typeof item[field] !== 'string' || !item[field].trim() || item[field].length > 480) ||
        (item.sourceDate !== null && !date(item.sourceDate)) || !Array.isArray(item.sources) || !item.sources.length) {
      throw new Error('Invalid income case: ' + (item?.platformId ?? '(missing platform ID)'));
    }
    for (const source of item.sources) {
      const url = new URL(source.url);
      if (!source.label?.trim() || url.protocol !== 'https:' || url.username || url.password) {
        throw new Error('Invalid case source: ' + item.platformId);
      }
    }
    const { platformId, title, level, audience, costTier } = item;
    const path = `/income-case-${platformId}.json`;
    index.push({ platformId, title, level, audience, costTier, path });
    add(path, { version: 1, reviewedOn, ...item });
  }
  add('/income-case-index.json', { version: 1, reviewedOn, cases: index });
  return assets;
}
