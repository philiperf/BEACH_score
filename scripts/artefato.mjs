/*
 * Gera dist/: cópia do site com a previsão gravada, para hospedagens que bloqueiam acesso à rede
 * (como os artefatos do Claude). Só tem o mapa de relevo, sem o de ruas, e não se atualiza sozinha.
 * Uso: node scripts/artefato.mjs
 */
import { cp, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { gravarPrevisao } from "./previsao.mjs";

const raiz = new URL("../", import.meta.url);
const dist = new URL("dist/", raiz);

const trocar = (texto, de, para) => {
  if (!texto.includes(de)) throw new Error(`index.html mudou: não achei ${de}`);
  return texto.replace(de, () => para);
};
let html = await readFile(new URL("index.html", raiz), "utf8");
html = trocar(html, "</title>", `</title>
  <meta name="claude:search" content="Notas de 0 a 10 para as praias da Ilha de Florianópolis por horário, com mapa de relevo, vento, temperatura, ranking, clima, mar, atrações, restaurantes, acesso e lotação. Serve para escolher a praia e a hora. Previsão gravada na data mostrada no topo.">`);
// Instalação, prévia de link e a política de segurança do site não valem na cópia (quem hospeda tem a sua).
html = html.replace(/^ *<(link rel="(manifest|apple-touch-icon)"|meta property="og:|meta http-equiv="Content-Security-Policy").*\n/gm, "");
html = trocar(html, '  <script src="js/praias.js">', `  <script>globalThis.BeachScore = { PREVISAO_GRAVADA: true };</script>
  <script src="js/praias.js">`);

await rm(dist, { recursive: true, force: true });
await mkdir(dist);
for (const p of ["css", "js", "data", "img", "vendor/leaflet/leaflet.js", "vendor/leaflet/leaflet.css"]) await cp(new URL(p, raiz), new URL(p, dist), { recursive: true });
await writeFile(new URL("index.html", dist), html);
await gravarPrevisao(new URL("data/previsao.json", dist));
console.log("dist/ pronta");
