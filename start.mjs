import {createServer} from 'node:http';
import {Readable} from 'node:stream';
import {pipeline} from 'node:stream/promises';

const {default:app} = await import('./dist/server/index.js');
const hosted = process.env.PORT !== undefined;
const host = hosted ? '0.0.0.0' : '127.0.0.1';
const port = hosted ? Number(process.env.PORT) : 8787;
if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error('PORT must be an integer between 1 and 65535.');
const origin = 'http://' + host + ':' + port;
const server = createServer(async (incoming, outgoing) => {
  if (!hosted && (incoming.headers.host !== host + ':' + port || incoming.headers['sec-fetch-site'] === 'cross-site')) {
    outgoing.writeHead(403).end('Open the app directly at ' + origin);
    return;
  }
  try {
    if (!incoming.url?.startsWith('/') || incoming.url.startsWith('//')) {
      outgoing.writeHead(400).end('Invalid request path.');
      return;
    }
    const response = await app.fetch(new Request(origin + incoming.url, {method:incoming.method}));
    outgoing.writeHead(response.status, Object.fromEntries(response.headers));
    if (response.body) await pipeline(Readable.fromWeb(response.body), outgoing);
    else outgoing.end();
  } catch (error) {
    console.error(error.message);
    if (!outgoing.destroyed && !outgoing.headersSent) outgoing.writeHead(500).end('The search could not finish.');
  }
});
server.on('error', error => {
  console.error(error.code === 'EADDRINUSE' ? 'Port 8787 is already in use. If the recipe finder is already open, use ' + origin : error.message);
  process.exitCode = 1;
});
server.listen(port, host, () => console.log('Just the Recipe is ready at ' + origin));
