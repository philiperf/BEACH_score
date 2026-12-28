const test = require("node:test");
const assert = require("node:assert/strict");
require("../js/praias.js");
require("../js/score.js");
require("../js/dados.js");
const BS = globalThis.BeachScore;

const praia = (id) => BS.PRAIAS.find((p) => p.id === id);
const HORA_BOA = {
  dia: true, temp: 27, sensacao: 28, umidade: 65, chuvaProb: 5, chuvaMm: 0, codigo: 1, nuvens: 15,
  pressao: 1015, pressaoDelta: 0, vento: 10, ventoDir: 60, rajada: 16, uv: 5,
  ondaMar: 0.8, ondaDir: 100, ondaPeriodo: 8, agua: 24,
};
const nota = (id, muda = {}, perfil = "geral") => {
  const p = Object.assign({}, praia(id), muda.praia);
  return BS.avaliar(p, BS.agregar([BS.horaNaPraia(p, { ...HORA_BOA, ...muda })]), perfil);
};

test("catálogo: ids únicos, pontos de mar existentes, coordenadas na ilha", () => {
  assert.equal(new Set(BS.PRAIAS.map((p) => p.id)).size, BS.PRAIAS.length);
  for (const p of BS.PRAIAS) {
    assert.ok(BS.PONTOS_MAR[p.mar], p.id);
    assert.ok(p.lat < -27.37 && p.lat > -27.86 && p.lon < -48.35 && p.lon > -48.62, p.id);
  }
});

test("pesos de cada perfil somam 100", () => {
  for (const p of Object.values(BS.PERFIS)) assert.equal(Object.values(p.pesos).reduce((a, b) => a + b), 100);
});

test("curva interpola e satura nas pontas", () => {
  const c = [[0, 0], [10, 100]];
  assert.deepEqual([-5, 5, 20].map((x) => BS.curva(c, x)), [0, 50, 100]);
  assert.equal(BS.curva(c, null), null);
});

test("dia bom é excelente; dia frio com sol não é bom", () => {
  assert.ok(nota("jurere").nota >= 8.5);
  assert.ok(nota("jurere", { sensacao: 14, temp: 15, agua: 17 }).nota < 6);
});

test("cada fator piorado derruba a nota", () => {
  const ref = nota("mole").nota;
  for (const pior of [{ sensacao: 17 }, { chuvaProb: 80 }, { vento: 40, rajada: 55 }, { nuvens: 100 }, { uv: 12 }, { agua: 17 }, { ondaMar: 2.2 }, { pressaoDelta: -4 }]) {
    assert.ok(nota("mole", pior).nota < ref, JSON.stringify(pior));
  }
});

test("travas de segurança limitam o teto", () => {
  assert.ok(nota("jurere", { codigo: 95 }).nota <= 1.5);
  assert.ok(nota("jurere", { chuvaMm: 5 }).nota <= 3);
  assert.ok(nota("joaquina", { ondaMar: 3, ondaDir: 140 }).nota <= 4);
});

test("ondulação de sul: norte da ilha fica abrigado, leste/sul recebem", () => {
  const sul = { ondaMar: 2, ondaDir: 160, ondaPeriodo: 11 };
  const onda = (id) => BS.ondaNaPraia(praia(id), sul);
  assert.ok(onda("jurere") < 0.3);
  assert.ok(onda("joaquina") > 1.5);
  assert.ok(nota("jurere", sul).nota > nota("joaquina", sul).nota);
});

test("nas baías a onda vem do vento, não do oceano", () => {
  const o = (vento, ventoDir) => BS.ondaNaPraia(praia("sambaqui"), { ondaMar: 4, vento, ventoDir });
  assert.ok(o(10, 280) < 0.2);
  assert.ok(o(40, 280) > o(40, 100));
});

test("surf prefere onda e vento terral", () => {
  const mar = { ondaMar: 1.4, ondaDir: 110, ondaPeriodo: 10, vento: 18, rajada: 24 };
  assert.ok(nota("mole", mar, "surf").nota > nota("jurere", mar, "surf").nota);
  assert.ok(nota("mole", { ...mar, ventoDir: 290 }, "surf").nota > nota("mole", { ...mar, ventoDir: 110 }, "surf").nota);
});

test("sem dado do mar ainda há nota e o que falta é informado; sem tempo, não há nota", () => {
  const r = nota("mole", { ondaMar: null, agua: null });
  assert.deepEqual(r.faltando.sort(), ["Ondas", "Temperatura da água"]);
  assert.equal(nota("mole", { sensacao: null, chuvaProb: null, chuvaMm: null, nuvens: null, vento: null }), null);
});

test("agregar: risco usa o pior momento e direção faz média circular", () => {
  const r = BS.agregar([{ chuvaProb: 10, sensacao: 20, ventoDir: 350, pressaoDelta: 1 }, { chuvaProb: 80, sensacao: 30, ventoDir: 10, pressaoDelta: -3 }]);
  assert.equal(r.chuvaProb, 80);
  assert.equal(r.sensacao, 25);
  assert.equal(r.pressaoDelta, -3);
  assert.ok(Math.min(r.ventoDir, 360 - r.ventoDir) < 0.01);
});

test("intervalos: agora + janelas de x horas, sem buracos e sem noite", () => {
  const horas = Array.from({ length: 48 }, (_, i) => ({ t: i * 3600, dia: i % 24 >= 6 && i % 24 < 19 }));
  const s = BS.montarIntervalos(horas, 10.5 * 3600, 4, 24);
  assert.equal(s[0].agora, true);
  assert.deepEqual(s[0].indices, [10]);
  assert.deepEqual(s[1].indices, [11, 12, 13, 14]);
  assert.deepEqual(s[2].indices, [15, 16, 17, 18]);
  assert.deepEqual(s[3].indices, [30]); // janela 27h–31h: só a hora clara conta
  assert.deepEqual([s[3].inicio, s[3].fim], [30 * 3600, 31 * 3600]); // e o rótulo acompanha
  const todas = s.flatMap((x) => x.indices);
  assert.equal(new Set(todas).size, todas.length);
  assert.deepEqual(todas, horas.map((h, i) => i).filter((i) => i >= 10 && i < 34 && horas[i].dia));
  assert.equal(BS.montarIntervalos(horas, 2 * 3600, 2, 24)[0].agora, false); // de madrugada
  assert.deepEqual(BS.montarIntervalos(horas, 99 * 3600, 2, 24), []); // dados velhos
});

test("combinar: chuva e rajada deslocadas para a hora que descrevem", () => {
  const n = 5, col = (f) => Array.from({ length: n }, (_, i) => f(i));
  const hourly = { time: col((i) => i * 3600) };
  for (const v of BS.VARS_TEMPO) hourly[v] = col(() => 1);
  hourly.precipitation = col((i) => i);
  hourly.pressure_msl = col((i) => 1010 - i);
  const mar = { hourly: { time: col((i) => i * 3600), wave_height: col(() => 1), wave_direction: col(() => 90), wave_period: col(() => 8), sea_surface_temperature: col(() => 23) } };
  const [h] = BS.combinar([praia("mole")], [{ hourly }], ["leste"], [mar]);
  assert.equal(h[1].chuvaMm, 2);
  assert.equal(h[3].pressaoDelta, -3);
  assert.equal(h[0].pressaoDelta, null);
  assert.equal(h[0].agua, 23);
  const [semMar] = BS.combinar([praia("mole")], [{ hourly }], ["leste"], null);
  assert.equal(semMar[0].onda, null);
});

test("balneabilidade: teto proporcional aos pontos impróprios; laudo velho ou suspenso não conta", () => {
  const original = BS.BALNEABILIDADE;
  const hoje = new Date().toISOString().slice(0, 10);
  const com = (...c) => {
    BS.BALNEABILIDADE = Object.fromEntries(c.map((condicao, i) => [i + 1, { condicao, coleta: hoje, local: "x" }]));
    return nota("jurere", { praia: { ima: c.map((_, i) => i + 1) } });
  };
  try {
    const limpa = com("PRÓPRIO", "PRÓPRIO");
    assert.equal(limpa.alertas.length, 0);
    assert.equal(com("IMPRÓPRIO").nota, 4);
    assert.equal(com("IMPRÓPRIO", "PRÓPRIO").alertas[0].teto, 6.5);
    assert.equal(com("SUSPENSO").alertas.length, 0);
    BS.BALNEABILIDADE = { 1: { condicao: "IMPRÓPRIO", coleta: "2020-01-01", local: "x" } };
    assert.equal(nota("jurere", { praia: { ima: [1] } }).alertas.length, 0);
  } finally { BS.BALNEABILIDADE = original; }
});

test("arquivo de balneabilidade cobre todos os pontos do catálogo", () => {
  require("../data/balneabilidade.js");
  for (const p of BS.PRAIAS) for (const n of p.ima) assert.ok(BS.BALNEABILIDADE[n], `${p.id}: ponto ${n}`);
});
