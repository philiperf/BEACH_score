/*
 * Gera dist/: cópia do site com a previsão gravada, para hospedagens que bloqueiam acesso à rede
 * (como os artefatos do Claude). Só tem o mapa de relevo, sem o de ruas, e não se atualiza sozinha.
 * Uso: node scripts/artefato.mjs
 */
import { cp, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";

const raiz = new URL("../", import.meta.url);
const dist = new URL("dist/", raiz);
const require = createRequire(import.meta.url);
for (const f of ["praias", "score", "dados"]) require(new URL(`js/${f}.js`, raiz).pathname);

const previsao = await globalThis.BeachScore.baixar();
if (!previsao.mar) throw new Error("A previsão do mar não respondeu; tente de novo.");
// Só o que a página usa.
for (const k of ["tempo", "mar"]) previsao[k] = previsao[k].map(({ hourly }) => ({ hourly }));

const trocar = (texto, de, para) => {
  if (!texto.includes(de)) throw new Error(`index.html mudou: não achei ${de}`);
  return texto.replace(de, () => para);
};
let html = await readFile(new URL("index.html", raiz), "utf8");
html = trocar(html, "</title>", `</title>
  <meta name="claude:search" content="Notas de 0 a 10 para as praias da Ilha de Florianópolis por horário, com mapa de relevo, vento, temperatura, ranking, clima, mar, atrações, restaurantes, acesso e lotação. Serve para escolher a praia e a hora. Previsão gravada na data mostrada no topo.">`);
// Instalação e prévia de link só fazem sentido no site.
html = html.replace(/^ *<(link rel="(manifest|apple-touch-icon)"|meta property="og:).*\n/gm, "");
html = trocar(html, '  <script src="js/praias.js">', `  <script>globalThis.BeachScore = { PREVISAO_GRAVADA: "data/previsao.json" };</script>
  <script src="js/praias.js">`);

await rm(dist, { recursive: true, force: true });
await mkdir(dist);
for (const p of ["css", "js", "data", "img", "vendor/leaflet/leaflet.js", "vendor/leaflet/leaflet.css"]) await cp(new URL(p, raiz), new URL(p, dist), { recursive: true });
await writeFile(new URL("index.html", dist), html);
await writeFile(new URL("data/previsao.json", dist), JSON.stringify(previsao));
console.log(`dist/ pronta, previsão de ${new Date(previsao.quando).toISOString()}`);
