// HTTPS in front of the local dev servers, so other devices on the Wi-Fi can use the
// microphone (browsers only allow it on https, or on localhost).
//
//   node scripts/dev-https.mjs           -> https://<this machine's IP>:8443
//
// Start the API (scripts/dev-api.ps1, port 8000) and Expo web (port 8081) first. /api goes
// to the API, everything else (and Expo's live reload) to Expo. The certificate is
// self-signed: each device sees a warning once and continues past it.
// Env: HTTPS_PORT (8443), API_PORT (8000), WEB_PORT (8081).
import { execSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import http from 'node:http';
import https from 'node:https';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PORT = Number(process.env.HTTPS_PORT ?? 8443);
const API = Number(process.env.API_PORT ?? 8000);
const WEB = Number(process.env.WEB_PORT ?? 8081);

const lan = Object.values(os.networkInterfaces())
  .flat()
  .filter((a) => a && a.family === 'IPv4' && !a.internal)
  .map((a) => a.address);

const dir = path.join(root, '.data', 'https');
if (!existsSync(path.join(dir, 'cert.pem'))) {
  console.log('Making a certificate for this machine (once)…');
  // One command line (addresses are plain IPv4), so `uv` is found the way a terminal finds it.
  execSync(`uv run --directory services/api python ../../scripts/dev-cert.py ${lan.join(' ')}`, {
    cwd: root,
    stdio: 'inherit',
  });
}
const tls = { key: readFileSync(path.join(dir, 'key.pem')), cert: readFileSync(path.join(dir, 'cert.pem')) };

const target = (url = '') => (url.startsWith('/api/') || url === '/api' ? API : WEB);

const server = https.createServer(tls, (req, res) => {
  const port = target(req.url);
  const upstream = http.request(
    { host: '127.0.0.1', port, path: req.url, method: req.method, headers: req.headers },
    (up) => {
      res.writeHead(up.statusCode ?? 502, up.headers);
      up.pipe(res);
    },
  );
  upstream.on('error', () => {
    if (!res.headersSent) res.writeHead(502, { 'content-type': 'text/plain' });
    res.end(`Nothing on port ${port}. Is the ${port === API ? 'API' : 'Expo web'} server running?`);
  });
  req.pipe(upstream);
});

// WebSockets (Expo's live reload): pass the upgrade through as raw bytes.
server.on('upgrade', (req, socket, head) => {
  const up = net.connect(target(req.url), '127.0.0.1', () => {
    const lines = [`${req.method} ${req.url} HTTP/${req.httpVersion}`];
    for (let i = 0; i < req.rawHeaders.length; i += 2) {
      lines.push(`${req.rawHeaders[i]}: ${req.rawHeaders[i + 1]}`);
    }
    up.write(lines.join('\r\n') + '\r\n\r\n');
    if (head?.length) up.write(head);
    up.pipe(socket);
    socket.pipe(up);
  });
  up.on('error', () => socket.destroy());
  socket.on('error', () => up.destroy());
});

server.listen(PORT, '0.0.0.0', () => {
  console.log(`HTTPS on port ${PORT} -> API :${API}, app :${WEB}`);
  for (const ip of ['localhost', ...lan]) console.log(`  https://${ip}:${PORT}`);
  console.log('First visit on each device: a certificate warning. Continue past it.');
});
