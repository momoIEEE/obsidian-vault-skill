import { readFile, writeFile, readdir, stat } from 'node:fs/promises';
import fs from 'node:fs';
import path from 'node:path';

const VAULT_ROOT = process.argv.includes('--vault-root')
  ? path.resolve(process.argv[process.argv.indexOf('--vault-root') + 1])
  : path.resolve(import.meta.dirname, '..');

const STEP = 'step1_fix_images';
const IMAGE_EXTENSIONS = /\.(png|jpg|jpeg|gif|webp|bmp|svg)$/i;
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

/* === PARSE FILE INTO ZONES (frontmatter / codeblock / normal) === */
function parseZones(lines) {
  const zones = []; /* each: { type: 'frontmatter'|'codeblock'|'normal', lineRange: [start, end] } */
  let i = 0;

  /* frontmatter: opening --- at line 0, closing --- somewhere after */
  if (lines[0] === '---') {
    let closeIdx = -1;
    for (let j = 1; j < lines.length; j++) {
      if (lines[j] === '---') { closeIdx = j; break; }
    }
    if (closeIdx > 0) {
      zones.push({ type: 'frontmatter', start: 0, end: closeIdx });
      i = closeIdx + 1;
    }
  }

  /* code blocks: ``` or ~~~ fences (any count >= 3) */
  while (i < lines.length) {
    const fenceMatch = lines[i].match(/^(```+|~~~+)/);
    if (fenceMatch) {
      const fence = fenceMatch[1];
      const fenceLen = fence.length;
      let closeIdx = -1;
      for (let j = i + 1; j < lines.length; j++) {
        if (lines[j].match(new RegExp(`^(${fence[0]}{${fenceLen},})\\s*$`))) {
          closeIdx = j; break;
        }
      }
      if (closeIdx > 0) {
        zones.push({ type: 'codeblock', start: i, end: closeIdx });
        i = closeIdx + 1;
      } else {
        /* unclosed code block — treat rest as codeblock */
        zones.push({ type: 'codeblock', start: i, end: lines.length - 1 });
        i = lines.length;
      }
    } else {
      /* find next fence start or end of file */
      let nextFence = -1;
      for (let j = i + 1; j < lines.length; j++) {
        if (lines[j].match(/^(```+|~~~+)/)) { nextFence = j; break; }
      }
      if (nextFence > 0) {
        zones.push({ type: 'normal', start: i, end: nextFence - 1 });
        i = nextFence;
      } else {
        zones.push({ type: 'normal', start: i, end: lines.length - 1 });
        i = lines.length;
      }
    }
  }
  return zones;
}

function isNormalZone(zones, lineIdx) {
  for (const z of zones) {
    if (lineIdx >= z.start && lineIdx <= z.end) return z.type === 'normal';
  }
  return true; /* default: treat as normal if no zone covers it */
}

/* === IMAGE REF REPLACEMENT === */
function extractImageName(refStr) {
  /* get just the filename from a path like "path/to/image.png" */
  const basename = path.basename(refStr);
  return basename;
}

function replaceMarkdownImage(line) {
  /* ![alt text](path/to/image.png) → ![[image.png]] */
  /* skip already ![[...]] format */
  const mdImgRegex = /!\[([^\]]*)\]\(([^)]+)\)/g;
  let newLine = line;
  let changed = false;
  let match;

  while ((match = mdImgRegex.exec(line)) !== null) {
    const [full, altText, imgPath] = match;
    const imgName = extractImageName(imgPath);
    if (!IMAGE_EXTENSIONS.test(imgName)) continue;
    /* skip if already obsidian format — shouldn't match regex but just in case */
    const replacement = `![[${imgName}]]`;
    newLine = newLine.replace(full, replacement);
    changed = true;
  }
  return { line: newLine, changed };
}

function replaceHtmlImage(line) {
  /* <img src="path/to/image.png" ...> → ![[image.png]] */
  const htmlImgRegex = /<img\s+[^>]*src\s*=\s*"([^"]+)"[^>]*>/gi;
  let newLine = line;
  let changed = false;
  let match;

  while ((match = htmlImgRegex.exec(line)) !== null) {
    const [full, imgPath] = match;
    const imgName = extractImageName(imgPath);
    if (!IMAGE_EXTENSIONS.test(imgName)) continue;
    const replacement = `![[${imgName}]]`;
    newLine = newLine.replace(full, replacement);
    changed = true;
  }
  return { line: newLine, changed };
}

/* === MAIN === */
async function main() {
  console.log(`[${STEP}] Vault root: ${VAULT_ROOT}`);

  const mdFiles = await walkMdFiles(VAULT_ROOT);
  console.log(`[${STEP}] Found ${mdFiles.length} markdown files to process.`);

  let processedCount = 0;
  let fixedRefCount = 0;
  let missingImageCount = 0;
  const missingImages = []; /* { file, line, imageName } */

  for (const filePath of mdFiles) {
    const raw = await readFile(filePath, 'utf-8');
    const lines = raw.split('\n');
    const zones = parseZones(lines);
    let fileChanged = false;
    let localFixes = 0;

    for (let idx = 0; idx < lines.length; idx++) {
      if (!isNormalZone(zones, idx)) continue;

      let line = lines[idx];

      /* skip lines that already contain ![[ ]] image format */
      if (/\!\[\[/.test(line) && !/!\[([^\]]*)\]\(/.test(line)) continue;

      const mdResult = replaceMarkdownImage(line);
      if (mdResult.changed) {
        line = mdResult.line;
        localFixes++;
        fileChanged = true;
      }

      const htmlResult = replaceHtmlImage(line);
      if (htmlResult.changed) {
        line = htmlResult.line;
        localFixes++;
        fileChanged = true;
      }

      lines[idx] = line;
    }

    /* verify referenced images exist */
    for (let idx = 0; idx < lines.length; idx++) {
      if (!isNormalZone(zones, idx)) continue;
      const obsidianImgRegex = /\!\[\[([^]]+)\]\]/g;
      let imgMatch;
      while ((imgMatch = obsidianImgRegex.exec(lines[idx])) !== null) {
        const imgName = imgMatch[1];
        if (!IMAGE_EXTENSIONS.test(imgName)) continue;
        const imagePath = path.join(VAULT_ROOT, '附件', 'images', imgName);
        if (!fs.existsSync(imagePath)) {
          const relFile = path.relative(VAULT_ROOT, filePath).replace(/\\/g, '/');
          missingImages.push({ file: relFile, line: idx + 1, imageName: imgName });
          missingImageCount++;
        }
      }
    }

    if (fileChanged) {
      await writeFile(filePath, lines.join('\n'), 'utf-8');
      processedCount++;
      fixedRefCount += localFixes;
    }
  }

  /* === WRITE ERROR LOG === */
  if (missingImages.length > 0) {
    const errorPath = path.join(VAULT_ROOT, '_automation_errors.md');
    let existingContent = '';
    try {
      existingContent = await readFile(errorPath, 'utf-8');
    } catch { /* file doesn't exist yet */ }

    /* append or create ## 图片缺失 section */
    const sectionHeader = '## 图片缺失';
    const newEntries = missingImages.map(m =>
      `- [${m.file}:${m.line}] ${m.imageName} (referenced in ${m.file})`
    ).join('\n');

    if (existingContent.includes(sectionHeader)) {
      /* append after existing section */
      const idx = existingContent.indexOf(sectionHeader);
      const nextSectionIdx = existingContent.indexOf('\n## ', idx + sectionHeader.length);
      const insertPoint = nextSectionIdx > 0 ? nextSectionIdx : existingContent.length;
      existingContent =
        existingContent.slice(0, insertPoint) +
        '\n' + newEntries + '\n' +
        existingContent.slice(insertPoint);
    } else {
      if (existingContent.trim().length > 0) {
        existingContent += '\n\n' + sectionHeader + '\n' + newEntries + '\n';
      } else {
        existingContent = sectionHeader + '\n' + newEntries + '\n';
      }
    }

    await writeFile(errorPath, existingContent, 'utf-8');
    console.log(`[${STEP}] Missing images logged to _automation_errors.md`);
  }

  console.log(`[${STEP}] Summary: Processed ${processedCount} files, fixed ${fixedRefCount} image refs, ${missingImageCount} missing images logged`);
  process.exit(0);
}

main().catch((err) => {
  console.error(`[${STEP}] Fatal error: ${err.message}`);
  process.exit(1);
});