import { writeFileSync } from 'node:fs';

const version = `${process.env.npm_package_version}-${Date.now()}`;
writeFileSync(new URL('../public/version.json', import.meta.url), JSON.stringify({ version }, null, 2) + '\n');
console.log(`Version updated: ${version}`);
