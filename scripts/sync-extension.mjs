import { copyFile, mkdir } from 'node:fs/promises';

const modules = ['detectors.js', 'redaction.js', 'nano-spans.js', 'policy.js', 'scan.js'];
const core = new URL('../extension/core/', import.meta.url);

await mkdir(core, { recursive: true });
await Promise.all(modules.map(file => copyFile(
  new URL(`../${file}`, import.meta.url),
  new URL(file, core),
)));
