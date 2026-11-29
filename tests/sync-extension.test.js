import assert from 'node:assert/strict';
import { copyFile, mkdir, mkdtemp, readFile, readdir, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { pathToFileURL } from 'node:url';

const modules = ['detectors.js', 'nano-spans.js', 'policy.js', 'redaction.js', 'scan.js'];
const source = new URL('../', import.meta.url);

test('sync script creates the extension core and refreshes stale copies', async () => {
  const fixture = await mkdtemp(join(tmpdir(), 'pasteguard-sync-'));
  try {
    await mkdir(join(fixture, 'scripts'));
    const script = join(fixture, 'scripts', 'sync-extension.mjs');
    await copyFile(new URL('scripts/sync-extension.mjs', source), script);
    await Promise.all(modules.map(file => copyFile(new URL(file, source), join(fixture, file))));

    const scriptUrl = pathToFileURL(script);
    await import(scriptUrl.href);
    const core = join(fixture, 'extension', 'core');
    assert.deepEqual((await readdir(core)).sort(), modules);
    for (const file of modules) {
      assert.deepEqual(await readFile(join(core, file)), await readFile(join(fixture, file)), file);
    }

    await copyFile(join(fixture, 'policy.js'), join(core, 'scan.js'));
    scriptUrl.search = '?refresh';
    await import(scriptUrl.href);
    assert.deepEqual(await readFile(join(core, 'scan.js')), await readFile(join(fixture, 'scan.js')));
  } finally {
    await rm(fixture, { recursive: true, force: true });
  }
});

test('shipped extension core matches the web app core byte for byte', async () => {
  assert.deepEqual((await readdir(new URL('extension/core/', source))).sort(), modules);
  for (const file of modules) {
    assert.deepEqual(
      await readFile(new URL(`extension/core/${file}`, source)),
      await readFile(new URL(file, source)),
      file,
    );
  }
});
