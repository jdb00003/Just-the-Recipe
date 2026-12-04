import {mkdir, readFile, copyFile, writeFile} from 'node:fs/promises';

const path = relative => new URL(relative, import.meta.url);
await mkdir(path('./dist/server/'), {recursive:true});
const html = await readFile(path('./index.html'), 'utf8');
await writeFile(path('./dist/server/page.generated.mjs'), 'export default ' + JSON.stringify(html) + ';\n');
await copyFile(path('./worker.mjs'), path('./dist/server/index.js'));
