import { writeFile, mkdir } from 'node:fs/promises';
import path from 'node:path';

const VAULT_ROOT = process.argv.includes('--vault-root')
  ? path.resolve(process.argv[process.argv.indexOf('--vault-root') + 1])
  : path.resolve(import.meta.dirname, '..');

const STEP = 'step8_deploy_config';

const DASHBOARD_CSS = `/* === DASHBOARD CSS SNIPPET === */
.dashboard-container {
  --card-bg: var(--background-secondary, #1e1e2e);
  --card-border: var(--background-modifier-border, #45475a);
  --stat-color: var(--text-normal, #cdd6f4);
  --stat-muted: var(--text-muted, #6c7086);
  --stat-accent: var(--interactive-accent, #89b4fa);
  --card-radius: 12px;
  --grid-gap: 16px;
}

.dashboard-grid {
  display: flex;
  flex-wrap: row;
  gap: var(--grid-gap);
  justify-content: flex-start;
  align-items: stretch;
  flex-wrap: wrap;
  margin-bottom: 24px;
}

.card {
  background: var(--card-bg);
  border: 1px solid var(--card-border);
  border-radius: var(--card-radius);
  padding: 20px;
  flex: 1 1 180px;
  min-width: 140px;
  transition: transform 0.2s ease, box-shadow 0.2s ease;
}

.card:hover {
  transform: translateY(-2px);
  box-shadow: 0 4px 12px rgba(0, 0, 0, 0.15);
}

.stat-card {
  text-align: center;
}

.stat-num {
  font-size: 2.5em;
  font-weight: 700;
  color: var(--stat-accent);
  line-height: 1.2;
  margin-bottom: 4px;
}

.stat-label {
  font-size: 0.85em;
  color: var(--stat-muted);
  text-transform: uppercase;
  letter-spacing: 0.5px;
}

/* === MOC LIST CARD === */
.dashboard-container .moc-section {
  margin-top: 24px;
}

.dashboard-container .moc-section h3 {
  color: var(--stat-accent);
  margin-bottom: 12px;
}

.dashboard-container .moc-section ul {
  list-style: none;
  padding: 0;
}

.dashboard-container .moc-section ul li {
  padding: 8px 12px;
  border-radius: 8px;
  margin-bottom: 4px;
  transition: background 0.15s ease;
}

.dashboard-container .moc-section ul li:hover {
  background: var(--card-border);
}
`;

/* === MAIN === */
async function main() {
  console.log(`[${STEP}] Vault root: ${VAULT_ROOT}`);

  /* === CREATE SNIPPETS DIRECTORY === */
  const snippetsDir = path.join(VAULT_ROOT, '.obsidian', 'snippets');
  await mkdir(snippetsDir, { recursive: true });

  /* === WRITE DASHBOARD CSS === */
  const cssPath = path.join(snippetsDir, 'dashboard.css');
  await writeFile(cssPath, DASHBOARD_CSS, 'utf-8');

  console.log(`[${STEP}] Deployed CSS snippets to .obsidian/snippets/dashboard.css`);
  process.exit(0);
}

main().catch((err) => {
  console.error(`[${STEP}] Fatal error: ${err.message}`);
  process.exit(1);
});