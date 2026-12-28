/*
 * Grava data/previsao.json com a previsão de todas as praias, para o site não consultar a Open-Meteo a cada visita.
 * Só grava se algum valor mudou: os modelos soltam previsão nova a cada 6 h (tempo) ou 12 h (ondas), e gravar
 * a mesma coisa toda hora só incharia o histórico do repositório.
 * Cada consulta gasta cerca de 57 das 10.000 grátis por dia. Uso: node scripts/previsao.mjs
 */
import { readFile, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";

const raiz = new URL("../", import.meta.url);
const require = createRequire(import.meta.url);
for (const f of ["praias", "score", "dados"]) require(new URL(`js/${f}.js`, raiz).pathname);
const BS = globalThis.BeachScore;

export async function gravarPrevisao(destino) {
  const { quando, ids, tempo, mar } = await BS.baixar();
  if (!mar) throw new Error("A previsão do mar não respondeu; mantendo o arquivo anterior.");
  // Só as séries que a página usa, e só números: nada mais do que vem de fora entra no site.
  const limpar = (lista, variaveis, n) => {
    if (lista.length !== n) throw new Error(`Esperava ${n} pontos, vieram ${lista.length}`);
    return lista.map(({ hourly }) => ({
      hourly: Object.fromEntries(["time", ...variaveis].map((k) => {
        if (!Array.isArray(hourly[k]) || hourly[k].length < 24 || !hourly[k].every((v) => v === null || Number.isFinite(v))) throw new Error(`Série inválida: ${k}`);
        return [k, hourly[k]];
      })),
    }));
  };
  const saida = { quando, ids, tempo: limpar(tempo, BS.VARS_TEMPO, ids.length), mar: limpar(mar, BS.VARS_MAR, Object.keys(BS.PONTOS_MAR).length) };
  const semHora = (x) => JSON.stringify({ ...x, quando: 0 });
  const anterior = await readFile(destino, "utf8").then(JSON.parse).catch(() => null);
  if (anterior && semHora(anterior) === semHora(saida)) return console.log("Nada mudou desde a última gravação");
  await writeFile(destino, JSON.stringify(saida));
  console.log(`Previsão de ${ids.length} praias gravada, ${new Date(quando).toISOString()}`);
}

if (process.argv[1] && import.meta.url.endsWith(process.argv[1].split("/").pop())) await gravarPrevisao(new URL("data/previsao.json", raiz));
