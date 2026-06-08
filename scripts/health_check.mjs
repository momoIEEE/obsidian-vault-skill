import { readFile, writeFile, readdir } from 'node:fs/promises';
import fs from 'node:fs';
import path from 'node:path';

const VAULT_ROOT = process.argv.includes('--vault-root')
  ? path.resolve(process.argv[process.argv.indexOf('--vault-root') + 1])
  : path.resolve(import.meta.dirname, '..');

const STEP = 'health_check';
const SKIP_DIRS = ['.obsidian', 'node_modules'];
const SKIP_PREFIXES = ['_automation_', '_MOC_'];
const IMAGE_EXTENSIONS = /\.(png|jpg|jpeg|gif|webp|bmp|svg)$/i;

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

/* === EXTRACT ALL [[target]] AND [[target|alias]] LINKS === */
function extractLinks(content) {
  const links = [];
  /* match [[target]] and [[target|alias]], skip ![[]] image refs */
  const wikilinkRegex = /(?<!\!)\[\[([^\]]+)\]\]/g;
  let match;
  while ((match = wikilinkRegex.exec(content)) !== null) {
    const inner = match[1];
    /* split on | for alias */
    const parts = inner.split('|');
    const target = parts[0].trim();
    /* skip if target looks like an image extension */
    if (IMAGE_EXTENSIONS.test(target)) continue;
    links.push(target);
  }
  return links;
}

/* === EXTRACT IMAGE REFERENCES === */
function extractImageRefs(content) {
  const images = [];
  const regex = /\!\[\[([^\]]+)\]\]/g;
  let match;
  while ((match = regex.exec(content)) !== null) {
    const imgName = match[1].trim();
    if (IMAGE_EXTENSIONS.test(imgName)) {
      images.push(imgName);
    }
  }
  return images;
}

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

  /* === BUILD NAME/TITLE LOOKUP === */
  const nameSet = new Set();
  const titleSet = new Set();
  for (const entry of index) {
    nameSet.add(entry.name);
    titleSet.add(entry.title);
  }

  /* === SCAN ALL MD FILES === */
  const mdFiles = await walkMdFiles(VAULT_ROOT);

  const brokenLinks = []; /* { source, target } */
  const missingImages = []; /* { source, imageName } */
  const linkGraph = {}; /* filePath → { inlinks: Set, outlinks: Set } */

  for (const filePath of mdFiles) {
    const content = await readFile(filePath, 'utf-8');
    const relPath = path.relative(VAULT_ROOT, filePath).replace(/\\/g, '/');

    /* extract wikilinks */
    const outTargets = extractLinks(content);
    linkGraph[relPath] = { inlinks: new Set(), outlinks: new Set(outTargets) };

    /* check broken links */
    for (const target of outTargets) {
      if (!nameSet.has(target) && !titleSet.has(target)) {
        brokenLinks.push({ source: relPath, target });
      }
    }

    /* extract and check image refs */
    const imgs = extractImageRefs(content);
    for (const imgName of imgs) {
      const imagePath = path.join(VAULT_ROOT, '附件', 'images', imgName);
      if (!fs.existsSync(imagePath)) {
        missingImages.push({ source: relPath, imageName: imgName });
      }
    }
  }

  /* === BUILD INLINKS (reverse graph) === */
  for (const [sourcePath, data] of Object.entries(linkGraph)) {
    for (const target of data.outlinks) {
      /* find the file that matches this target */
      for (const entry of index) {
        if (entry.name === target || entry.title === target) {
          if (linkGraph[entry.path]) {
            linkGraph[entry.path].inlinks.add(sourcePath);
          }
        }
      }
    }
  }

  /* === CHECK ORPHAN NOTES === */
  const orphans = [];
  for (const entry of index) {
    const graphEntry = linkGraph[entry.path];
    if (!graphEntry) {
      /* file not scanned (might be in a skip dir or missing) */
      orphans.push(entry.path);
      continue;
    }
    if (graphEntry.inlinks.size === 0 && graphEntry.outlinks.size === 0) {
      orphans.push(entry.path);
    }
  }

  /* === WRITE ERROR REPORT === */
  const errorPath = path.join(VAULT_ROOT, '_automation_errors.md');
  let report = '';

  if (brokenLinks.length > 0) {
    report += '## 断链文档\n';
    for (const bl of brokenLinks) {
      report += `- [[${bl.target}]] referenced in ${bl.source} (target not found)\n`;
    }
    report += '\n';
  }

  if (missingImages.length > 0) {
    report += '## 图片缺失\n';
    for (const mi of missingImages) {
      report += `- ${mi.imageName} (referenced in ${mi.source})\n`;
    }
    report += '\n';
  }

  if (orphans.length > 0) {
    report += '## 孤立笔记\n';
    for (const o of orphans) {
      report += `- ${o} (no inlinks or outlinks)\n`;
    }
    report += '\n';
  }

  if (report.trim().length === 0) {
    report = '## 全部检查通过 ✓\n\nNo broken links, missing images, or orphan notes found.\n';
  }

  await writeFile(errorPath, report, 'utf-8');

  /* === PRINT SUMMARY === */
  const brokenCount = brokenLinks.length;
  const missingImgCount = missingImages.length;
  const orphanCount = orphans.length;
  const totalIssues = brokenCount + missingImgCount + orphanCount;

  console.log(`[${STEP}] Broken links: ${brokenCount}`);
  console.log(`[${STEP}] Missing images: ${missingImgCount}`);
  console.log(`[${STEP}] Orphan notes: ${orphanCount}`);
  console.log(`[${STEP}] Report written to _automation_errors.md`);

  if (totalIssues > 0) {
    console.error(`[${STEP}] Issues found, see _automation_errors.md`);
    process.exit(1);
  } else {
    console.log(`[${STEP}] All checks passed. ✓`);
    process.exit(0);
  }
}

main().catch((err) => {
  console.error(`[${STEP}] Fatal error: ${err.message}`);
  process.exit(1);
});