import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { TikTokLiveConnection, WebcastEvent } from 'tiktok-live-connector';

const USER = process.env.TIKTOK_USER;
const PORT = process.env.PORT || 3000;
if (!USER) { console.error('Ajoute TIKTOK_USER=ton_pseudo'); process.exit(1); }

const state = { likes: 0, online: false };
const clients = new Set();
const send = () => clients.forEach(r => r.write(`data: ${JSON.stringify(state)}\n\n`));

const tiktok = new TikTokLiveConnection(USER);
let timer;
const retry = () => { clearTimeout(timer); timer = setTimeout(connect, 30000); };
async function connect() {
  try {
    const room = await tiktok.connect();
    state.online = true;
    state.likes = Number(room?.roomInfo?.data?.like_count ?? 0);
    console.log('Connecté au live de', USER);
    send();
  } catch (e) {
    console.log('Pas connecté (live pas lancé ?) :', e.message);
    retry();
  }
}
tiktok.on(WebcastEvent.LIKE, d => {
  const total = Number(d.totalLikeCount ?? d.total ?? 0);
  if (total > state.likes) { state.likes = total; send(); }
});
tiktok.on('disconnected', () => { state.online = false; send(); retry(); });
tiktok.on('error', e => console.log('Erreur :', e?.info || e?.message || e));

http.createServer(async (req, res) => {
  if (req.url.startsWith('/events')) {
    res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache', 'X-Accel-Buffering': 'no' });
    clients.add(res);
    res.write(`data: ${JSON.stringify(state)}\n\n`);
    req.on('close', () => clients.delete(res));
    return;
  }
  res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
  res.end(await readFile(new URL('./index.html', import.meta.url)));
}).listen(PORT, () => console.log(`Page : http://localhost:${PORT}`));

connect();
