import { readFile, writeFile, mkdir } from 'node:fs/promises';
import path from 'node:path';

const VAULT_ROOT = process.argv.includes('--vault-root')
  ? path.resolve(process.argv[process.argv.indexOf('--vault-root') + 1])
  : path.resolve(import.meta.dirname, '..');

const STEP = 'step7_generate_mocs';

/* === MAIN === */
async function main() {
  console.log(`[${STEP}] Vault root: ${VAULT_ROOT}`);

  /* === READ GLOBAL INDEX === */
  const indexPath = path.join(VAULT_ROOT, 'global_index.json');
  let index;
  try {
    const raw = await readFile(indexPath, 'utf-8');
    index = JSON.parse(raw);
  } catch (err) {
    console.error(`[${STEP}] FATAL: global_index.json not found. Run step2 first.`);
    console.error(`[${STEP}] Detail: ${err.message}`);
    process.exit(1);
  }

  /* === GROUP BY DOMAIN === */
  const byDomain = {};
  for (const entry of index) {
    const d = entry.domain;
    if (!byDomain[d]) byDomain[d] = [];
    byDomain[d].push(entry);
  }

  /* === GENERATE DOMAIN MOC FILES === */
  for (const [domain, entries] of Object.entries(byDomain)) {
    if (domain === 'root') continue;

    const mocContent = `---
title: "${domain} MOC"
type: moc
---

== {{title: MOC for ${domain}}} ==

\`\`\`dataview
TABLE title AS "标题", status AS "状态", tags AS "标签"
FROM "${domain}"
SORT file.mtime DESC
\`\`\`
`;

    const domainDir = path.join(VAULT_ROOT, domain);
    await mkdir(domainDir, { recursive: true });
    const mocPath = path.join(domainDir, `_MOC_${domain}.md`);
    await writeFile(mocPath, mocContent, 'utf-8');
    console.log(`[${STEP}] Created: ${domain}/_MOC_${domain}.md`);
  }

  const totalDomains = Object.keys(byDomain).filter(d => d !== 'root').length;

  /* === GENERATE DASHBOARD index.md === */
  const dashboardContent = `---
title: 知识库看板
type: dashboard
cssclasses: dashboard-container
---

== {{title: 知识库总览看板}} ==

\`\`\`dataviewjs
const total = dv.pages().length;
const weekAgo = dv.date("today").minus(dv.duration("7 days"));
const newWeek = dv.pages().where(p => p.file.mtime >= weekAgo).length;
const domains = new Set(dv.pages().map(p => p.file.folder)).size;
const orphans = dv.pages().filter(p => p.file.inlinks.length === 0 && p.file.outlinks.length === 0).length;

dv.paragraph(\`<div class="dashboard-grid">\`);
dv.paragraph(\`<div class="card stat-card"><div class="stat-num">\${total}</div><div class="stat-label">总文档数</div></div>\`);
dv.paragraph(\`<div class="card stat-card"><div class="stat-num">\${newWeek}</div><div class="stat-label">本周新增</div></div>\`);
dv.paragraph(\`<div class="card stat-card"><div class="stat-num">\${domains}</div><div class="stat-label">领域覆盖</div></div>\`);
dv.paragraph(\`<div class="card stat-card"><div class="stat-num">\${orphans}</div><div class="stat-label">孤立笔记</div></div>\`);
dv.paragraph(\`</div>\`);
\`\`\`

\`\`\`dataview
TABLE file.link AS "MOC", file.folder AS "领域"
WHERE type = "moc"
SORT file.folder ASC
\`\`\`
`;

  const dashboardPath = path.join(VAULT_ROOT, 'index.md');
  await writeFile(dashboardPath, dashboardContent, 'utf-8');
  console.log(`[${STEP}] Created: index.md (dashboard)`);

  console.log(`[${STEP}] Summary: Created ${totalDomains} MOC files + dashboard index.md`);
  process.exit(0);
}

main().catch((err) => {
  console.error(`[${STEP}] Fatal error: ${err.message}`);
  process.exit(1);
});