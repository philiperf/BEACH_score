/*
 * Baixa os laudos de balneabilidade do IMA/SC e grava data/balneabilidade.js.
 * O site do IMA não permite leitura direta por outras páginas (CORS), por isso a cópia local.
 * Uso: node scripts/balneabilidade.mjs
 */
import { writeFile } from "node:fs/promises";

const URL_IMA = "https://balneabilidade.ima.sc.gov.br/relatorio/mapa";
const DESTINO = new URL("../data/balneabilidade.js", import.meta.url);
const FLORIANOPOLIS = "4205407"; // código IBGE

const r = await fetch(URL_IMA, { signal: AbortSignal.timeout(30000) });
if (!r.ok) throw new Error(`IMA respondeu HTTP ${r.status}`);
const pontos = (await r.json()).filter((p) => p.MUNICIPIO_COD_IBGE === FLORIANOPOLIS);
// Resposta parcial ou formato novo: melhor manter o arquivo anterior do que apagar laudos.
if (pontos.length < 50) throw new Error(`Só ${pontos.length} pontos de Florianópolis; o formato mudou?`);

const SITUACOES = ["PRÓPRIO", "IMPRÓPRIO", "SUSPENSO", "INDEFINIDO"];
const saida = {};
for (const p of pontos) {
  const numero = parseInt(String(p.PONTO_NOME).replace(/\D/g, ""), 10);
  if (!numero || !/^\d{4}-\d{2}-\d{2}/.test(p.ULTIMA_COLETA || "")) continue;
  saida[numero] = { condicao: SITUACOES.includes(p.CONDICAO) ? p.CONDICAO : "INDEFINIDO", coleta: p.ULTIMA_COLETA.slice(0, 10), local: String(p.LOCALIZACAO || p.PONTO_NOME).replace(/[^\p{L}\p{N} .,;:/()°ºª'-]/gu, " ").replace(/\s+/g, " ").trim().slice(0, 160) };
}
const linhas = Object.entries(saida).map(([n, p]) => `  ${n}: ${JSON.stringify(p)},`).join("\n");
await writeFile(DESTINO, `/* Gerado por scripts/balneabilidade.mjs a partir de ${URL_IMA}. Não edite à mão. */
(function (raiz) {
  (raiz.BeachScore = raiz.BeachScore || {}).BALNEABILIDADE = {
${linhas.replace(/^/gm, "  ")}
  };
})(typeof globalThis !== "undefined" ? globalThis : window);
`);
console.log(`${Object.keys(saida).length} pontos gravados`);
