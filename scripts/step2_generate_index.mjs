import { readFile, writeFile, readdir } from 'node:fs/promises';
import path from 'node:path';

const VAULT_ROOT = process.argv.includes('--vault-root')
  ? path.resolve(process.argv[process.argv.indexOf('--vault-root') + 1])
  : path.resolve(import.meta.dirname, '..');

const STEP = 'step2_generate_index';
const SKIP_DIRS = ['.obsidian', 'node_modules'];
const SKIP_PREFIXES = ['_automation_', '_MOC_'];

/* === RECURSIVE MD FILE SCANNER === */
async function walkMdFiles(dir) {
  const results = [];
  const entries = await readdir(dir, { withFileTypes: true });
  for (const entry of entries) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (SKIP_DIRS.includes(entry.name)) continue;
      results.push(...await walkMdFiles(fullPath));
    } else if (entry.isFile() && entry.name.endsWith('.md')) {
      if (SKIP_PREFIXES.some(p => entry.name.startsWith(p))) continue;
      results.push(fullPath);
    }
  }
  return results;
}

/* === EXTRACT FIRST HEADING (skip frontmatter & code blocks) === */
function extractTitle(content, fallbackName) {
  const lines = content.split('\n');
  let inFrontmatter = false;
  let frontmatterClosed = false;
  let inCodeBlock = false;

  for (const line of lines) {
    /* frontmatter detection */
    if (!frontmatterClosed && line === '---') {
      if (!inFrontmatter) {
        inFrontmatter = true;
        continue;
      } else {
        inFrontmatter = false;
        frontmatterClosed = true;
        continue;
      }
    }
    if (inFrontmatter) continue;

    /* code block detection */
    if (line.match(/^(```+|~~~+)/)) {
      inCodeBlock = !inCodeBlock;
      continue;
    }
    if (inCodeBlock) continue;

    /* first # heading */
    const headingMatch = line.match(/^#\s+(.+)$/);
    if (headingMatch) {
      return headingMatch[1].trim();
    }
  }
  return fallbackName;
}

/* === MAIN === */
async function main() {
  console.log(`[${STEP}] Vault root: ${VAULT_ROOT}`);

  const mdFiles = await walkMdFiles(VAULT_ROOT);
  console.log(`[${STEP}] Found ${mdFiles.length} markdown files.`);

  const index = [];
  const domainSet = new Set();

  for (const filePath of mdFiles) {
    const content = await readFile(filePath, 'utf-8');
    const relPath = path.relative(VAULT_ROOT, filePath).replace(/\\/g, '/');
    const name = path.basename(filePath, '.md');
    const title = extractTitle(content, name);
    const parentDir = path.dirname(relPath);
    const domain = parentDir === '.' || parentDir === '' ? 'root' : parentDir.split('/')[0];

    domainSet.add(domain);
    index.push({ path: relPath, name, title, domain });
  }

  const outputPath = path.join(VAULT_ROOT, 'global_index.json');
  await writeFile(outputPath, JSON.stringify(index, null, 2), 'utf-8');

  console.log(`[${STEP}] Indexed ${index.length} documents across ${domainSet.size} domains`);
  console.log(`[${STEP}] Output: ${outputPath}`);
  process.exit(0);
}

main().catch((err) => {
  console.error(`[${STEP}] Fatal error: ${err.message}`);
  process.exit(1);
});