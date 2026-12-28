/*
 * Abre o site sem sinal. Os arquivos vêm sempre da rede quando ela responde; a cópia guardada só entra
 * se a rede falhar ou demorar. Só trata arquivos do próprio site: ruas e consultas diretas à Open-Meteo não passam por aqui.
 */
const CACHE = "beachscore-v2";
const ESPERA_MS = 4000;
const ARQUIVOS = [
  "./", "css/style.css", "vendor/leaflet/leaflet.css", "vendor/leaflet/leaflet.js",
  "js/praias.js", "js/atracoes.js", "js/acesso.js", "js/sol.js", "js/score.js", "js/dados.js", "js/dia.js", "js/mapa.js", "js/app.js",
  "data/balneabilidade.js", "data/restaurantes.js", "data/atracoes.js", "data/movimento.js", "data/previsao.json",
  "img/relevo-claro.webp", "img/relevo-escuro.webp", "manifest.webmanifest", "img/icone-192.png",
];

self.addEventListener("install", (e) => {
  self.skipWaiting();
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(ARQUIVOS)));
});
self.addEventListener("activate", (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k.startsWith("beachscore-") && k !== CACHE).map((k) => caches.delete(k))))
    .then(() => self.clients.claim()));
});

self.addEventListener("fetch", (e) => {
  const { request } = e;
  if (request.method !== "GET" || !request.url.startsWith(self.registration.scope)) return;
  e.respondWith(responder(e, request));
});

async function responder(evento, request) {
  const cache = await caches.open(CACHE);
  const chave = request.mode === "navigate" ? "./" : request;
  // "no-cache" confere com o servidor: evita misturar arquivos de versões diferentes depois de uma atualização.
  const rede = fetch(request.mode === "navigate" ? request.url : request, { cache: "no-cache" }).then((r) => {
    if (r.ok) evento.waitUntil(cache.put(chave, r.clone()));
    return r;
  });
  const guardada = await cache.match(chave);
  if (!guardada) return rede;
  const demora = new Promise((ok) => { setTimeout(() => ok(guardada), ESPERA_MS); });
  return Promise.race([rede.catch(() => guardada), demora]);
}
