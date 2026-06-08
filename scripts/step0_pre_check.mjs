import { readFile } from 'node:fs/promises';
import path from 'node:path';

const VAULT_ROOT = process.argv.includes('--vault-root')
  ? path.resolve(process.argv[process.argv.indexOf('--vault-root') + 1])
  : path.resolve(import.meta.dirname, '..');

const STEP = 'step0_pre_check';

async function main() {
  console.log(`[${STEP}] Vault root: ${VAULT_ROOT}`);

  /* === CHECK OBSIDIAN DIR === */
  const pluginsPath = path.join(VAULT_ROOT, '.obsidian', 'community-plugins.json');
  let pluginsJSON;
  try {
    const raw = await readFile(pluginsPath, 'utf-8');
    pluginsJSON = JSON.parse(raw);
  } catch (err) {
    console.error(`[${STEP}] FATAL: .obsidian/community-plugins.json not found or unreadable.`);
    console.error(`[${STEP}] Detail: ${err.message}`);
    console.error(`[${STEP}] Run vault setup first or ensure --vault-root points to an Obsidian vault.`);
    process.exit(1);
  }

  if (!Array.isArray(pluginsJSON)) {
    console.error(`[${STEP}] FATAL: community-plugins.json is not a JSON array.`);
    process.exit(1);
  }

  /* === CHECK DATAVIEW PLUGIN === */
  const hasDataview = pluginsJSON.includes('dataview');
  if (!hasDataview) {
    console.error(`[${STEP}] FATAL: Dataview plugin not enabled.`);
    console.error(`[${STEP}] Install and enable it in Obsidian, then retry.`);
    process.exit(1);
  }

  console.log(`[${STEP}] Dataview plugin found. ✓`);

  /* === USER CONFIRMATION === */
  console.log('');
  console.log('⚠️  This operation is IRREVERSIBLE.');
  console.log('⚠️  Please ensure you have BACKED UP your vault.');
  console.log('');

  const answer = await readStdin("Type 'yes' to continue: ");
  const confirmed = answer.trim().toLowerCase() === 'yes' || answer.trim().toLowerCase() === 'y';

  if (!confirmed) {
    console.log(`[${STEP}] User did not confirm. Exiting.`);
    process.exit(2);
  }

  console.log(`[${STEP}] User confirmed. All checks passed. ✓`);
  process.exit(0);
}

function readStdin(prompt) {
  return new Promise((resolve) => {
    process.stdout.write(prompt);
    process.stdin.resume();
    process.stdin.once('data', (chunk) => {
      process.stdin.pause();
      resolve(chunk.toString('utf-8'));
    });
  });
}

main().catch((err) => {
  console.error(`[${STEP}] Unexpected error: ${err.message}`);
  process.exit(1);
});