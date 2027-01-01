const test = require("node:test");
const assert = require("node:assert/strict");
require("../js/praias.js");
require("../data/restaurantes.js");
require("../data/atracoes.js");
require("../js/atracoes.js");
require("../js/acesso.js");
require("../js/sol.js");
require("../data/movimento.js");
require("../js/score.js");
require("../js/dados.js");
require("../js/dia.js");
require("../js/mapa.js");
const BS = globalThis.BeachScore;

const praia = (id) => BS.PRAIAS.find((p) => p.id === id);
const HORA_BOA = {
  dia: true, temp: 27, sensacao: 28, umidade: 65, chuvaProb: 5, chuvaMm: 0, codigo: 1, nuvens: 15,
  pressao: 1015, pressaoDelta: 0, vento: 10, ventoDir: 60, rajada: 16, uv: 5,
  ondaMar: 0.8, ondaDir: 100, ondaPeriodo: 8, agua: 24, chuva24: 0, chuvaAnterior: 0, mare: 0, mareRel: 0.5, mareTend: 0.1,
};
// Quarta-feira de julho às 11h (UTC-3): fora de temporada.
HORA_BOA.t = Date.UTC(2026, 6, 15, 14) / 1000;
const nota = (id, muda = {}, perfil = "geral", pesos, movimento) => {
  const p = Object.assign({}, praia(id), muda.praia);
  return BS.avaliar(p, BS.agregar([BS.horaNaPraia(p, { ...HORA_BOA, ...muda })]), perfil, pesos, movimento);
};

test("catálogo: ids únicos, pontos de mar existentes, coordenadas na ilha", () => {
  assert.equal(new Set(BS.PRAIAS.map((p) => p.id)).size, BS.PRAIAS.length);
  for (const p of BS.PRAIAS) {
    assert.ok(BS.PONTOS_MAR[p.mar], p.id);
    assert.ok(p.lat < -27.37 && p.lat > -27.86 && p.lon < -48.35 && p.lon > -48.62, p.id);
  }
});

test("pesos de cada perfil somam 100", () => {
  const soma = (o) => Object.values(o).reduce((a, b) => a + b);
  for (const p of Object.values(BS.PERFIS)) {
    assert.equal(soma(p.categorias), 100);
    for (const [cat, pesos] of Object.entries(p.pesos)) {
      assert.equal(soma(pesos), 100, `${p.nome}: ${cat}`);
      for (const f of Object.keys(pesos)) assert.ok(BS.FATORES[f], f);
    }
  }
});

test("curva interpola e satura nas pontas", () => {
  const c = [[0, 0], [10, 100]];
  assert.deepEqual([-5, 5, 20].map((x) => BS.curva(c, x)), [0, 50, 100]);
  assert.equal(BS.curva(c, null), null);
});

test("dia bom é excelente; dia frio com sol não é bom", () => {
  assert.ok(nota("jurere").nota >= 8.3);
  assert.ok(nota("jurere", { sensacao: 14, temp: 15, agua: 17 }).nota < 6);
});

test("cada fator piorado derruba a nota", () => {
  const ref = nota("mole").base; // sem arredondar: a maré mexe em centésimos
  for (const pior of [{ sensacao: 17 }, { chuvaProb: 80 }, { vento: 40, rajada: 55 }, { nuvens: 100 }, { uv: 12 }, { agua: 17 }, { chuvaAnterior: 30 }, { mareRel: 1 }, { ondaMar: 2.2 }]) {
    assert.ok(nota("mole", pior).base < ref, JSON.stringify(pior));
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

test("sem dado do mar a categoria some e o resto é repesado; sem clima não há nota", () => {
  const r = nota("mole", { ondaMar: null, agua: null, mareRel: null });
  assert.equal(r.categorias.mar.nota, null);
  assert.equal(r.categorias.mar.peso, 0);
  assert.ok(Math.abs(r.categorias.clima.peso + r.categorias.atracoes.peso + r.categorias.acesso.peso - 100) < 1e-9);
  assert.equal(nota("mole", { sensacao: null, chuvaProb: null, chuvaMm: null }), null);
});

test("nota final: média ponderada das quatro, limitada a 1,5 acima da pior entre clima e mar", () => {
  const r = nota("mole");
  const c = r.categorias;
  const media = (c.clima.nota * 36 + c.mar.nota * 40 + c.atracoes.nota * 12 + c.acesso.nota * 12) / 100;
  assert.ok(Math.abs(r.nota - media) <= 0.11, `${r.nota} x ${media}`);
  const bravo = nota("joaquina", { ondaMar: 1.9, ondaDir: 140, vento: 38, rajada: 55, ventoDir: 140 });
  assert.ok(bravo.nota <= bravo.categorias.mar.nota + 1.5 + 0.05);
});

test("pesos do usuário: só clima, e tudo zero volta ao perfil", () => {
  const so = nota("mole", {}, "geral", { clima: 100, mar: 0, atracoes: 0, acesso: 0 });
  assert.equal(so.nota, so.categorias.clima.nota);
  assert.equal(nota("mole", {}, "geral", { clima: 0, mar: 0, atracoes: 0, acesso: 0 }).nota, nota("mole").nota);
});

test("atrações: toda praia tem foco válido, todo restaurante tem bairro conhecido", () => {
  for (const p of BS.PRAIAS) {
    assert.ok(p.focos.length && p.focos.every((f) => BS.FOCOS[f]), p.id);
    const e = BS.entorno(p);
    for (const k of ["restaurantes", "passeios", "estrutura"]) assert.ok(e[k] >= 0 && e[k] <= 100, p.id);
  }
  for (const r of BS.RESTAURANTES) assert.ok(BS.BAIRROS[r.bairro], r.nome);
  assert.ok(BS.entorno(praia("campeche")).restaurantes > BS.entorno(praia("brava")).restaurantes);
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
  const mar = { hourly: { time: col((i) => i * 3600), wave_height: col(() => 1), wave_direction: col(() => 90), wave_period: col(() => 8), sea_surface_temperature: col(() => 23), sea_level_height_msl: col((i) => i / 10) } };
  const [h] = BS.combinar([praia("mole")], [{ hourly }], ["leste"], [mar]);
  assert.equal(h[1].chuvaMm, 2);
  assert.equal(h[3].pressaoDelta, -3);
  assert.equal(h[0].pressaoDelta, null);
  assert.equal(h[0].agua, 23);
  assert.equal(h[4].mareRel, 1);
  assert.equal(h[0].chuva24, null); // série curta demais para somar 24 h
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

test("chuva: garoa quase certa já derruba a nota; pancada com sol, pouca chance e surf perdem menos", () => {
  const hoje = { chuvaProb: 95, chuvaMm: 0.3, nuvens: 100, sensacao: 25, codigo: 51 }; // 1º/1/2027, que dava 5,7
  for (const p of BS.PRAIAS) assert.ok(nota(p.id, hoje).nota < 4, p.nome);
  const chuvas = [0, 0.1, 0.5, 1, 2, 4].map((chuvaMm) => nota("jurere", { ...hoje, chuvaMm }).nota);
  assert.ok(chuvas.every((n, i) => !i || n < chuvas[i - 1]), chuvas.join());
  assert.ok(chuvas[5] <= 1.5);
  assert.ok(nota("jurere", { ...hoje, nuvens: 30 }).nota > nota("jurere", hoje).nota + 2);
  assert.ok(!nota("jurere", { ...hoje, chuvaProb: 35 }).alertas.some((a) => /huva/.test(a.texto)));
  assert.ok(!nota("mole", hoje, "surf").alertas.some((a) => /huva/.test(a.texto)));
  assert.ok(nota("mole", { ...hoje, chuvaMm: 5 }, "surf").nota <= 3);
});

test("chuva anterior soma as 24 h até a hora avaliada", () => {
  const n = 60, col = (f) => Array.from({ length: n }, (_, i) => f(i));
  const hourly = { time: col((i) => i * 3600) };
  for (const v of BS.VARS_TEMPO) hourly[v] = col(() => 0);
  hourly.precipitation = col((i) => (i === 10 ? 10 : i === 40 ? 6 : i === 51 ? 99 : 0));
  const [h] = BS.combinar([praia("mole")], [{ hourly }], [], null);
  assert.equal(h[50].chuva24, 6); // a chuva das 50 às 51 h (carimbo 51) ainda não caiu
  assert.equal(h[50].chuvaAnterior, 6 + 0.4 * 10);
});

const em = (iso) => Date.parse(`${iso}-03:00`) / 1000;

test("calendário: Carnaval, feriado, temporada e hora local", () => {
  const c = (iso) => BS.calendario(em(iso));
  assert.equal(c("2027-02-09T12:00:00").epoca, 1); // terça de Carnaval de 2027
  assert.ok(c("2027-02-11T12:00:00").epoca < 1);
  assert.equal(c("2026-04-03T12:00:00").folga, true); // Sexta-feira Santa de 2026
  assert.equal(c("2026-12-28T23:30:00").hora, 23.5);
  assert.equal(c("2026-12-28T12:00:00").epoca, 1);
  assert.ok(c("2026-07-15T12:00:00").dia < c("2026-07-18T12:00:00").dia);
});

test("acesso: praia cheia no verão à tarde, vazia no inverno e com chuva", () => {
  const lot = (id, iso, clima = 8, modo = "normal") => BS.estimarAcesso(praia(id), em(iso), clima, modo).lotacao;
  const pico = lot("canasvieiras", "2027-01-02T15:00:00");
  assert.ok(pico > 0.9);
  assert.ok(lot("canasvieiras", "2026-07-15T15:00:00") < 0.2);
  assert.ok(lot("canasvieiras", "2027-01-02T15:00:00", 1) < pico / 2);
  assert.ok(lot("canasvieiras", "2027-01-02T07:00:00") < pico / 2);
  assert.ok(lot("canasvieiras", "2027-01-02T15:00:00", 8, "vazia") < pico);
  assert.ok(nota("mole", {}, "geral", null, "cheia").categorias.acesso.nota <= nota("mole", {}, "geral", null, "vazia").categorias.acesso.nota);
  for (const p of BS.PRAIAS) for (const s of Object.values(BS.estimarAcesso(p, em("2027-01-02T15:00:00"), 8, "cheia").subs)) assert.ok(s >= 0 && s <= 100, p.id);
});

test("vento conta no clima para banho e no mar para surf; pressão só avisa", () => {
  const cat = (perfil, id) => Object.keys(BS.PERFIS[perfil].pesos[id]);
  assert.ok(cat("geral", "clima").includes("vento") && !cat("geral", "mar").includes("vento"));
  assert.ok(cat("familia", "clima").includes("vento") && !cat("familia", "mar").includes("vento"));
  assert.ok(cat("surf", "mar").includes("vento") && !cat("surf", "clima").includes("vento"));
  const caindo = nota("mole", { pressaoDelta: -4 });
  assert.equal(caindo.base, nota("mole").base);
  assert.ok(caindo.alertas.some((a) => /Pressão/.test(a.texto)));
  assert.equal(nota("mole", { rajada: 70 }).alertas[0].cat, "clima");
  assert.equal(nota("mole", { rajada: 70 }, "surf").alertas[0].cat, "mar");
});

test("maré cheia pesa mais em praia estreita do que em larga", () => {
  const mare = (id) => nota(id, { mareRel: 1 }).fatores.find((f) => f.id === "mare").sub;
  assert.ok(mare("ponta-das-canas") < mare("jurere") && mare("jurere") < mare("campeche"));
});

test("lagoas: sem dado do mar, mas com nota", () => {
  for (const p of BS.PRAIAS.filter((x) => x.lagoa)) {
    const r = nota(p.id);
    assert.equal(r.valores.agua, null);
    assert.equal(r.valores.mareRel, null);
    assert.ok(r.categorias.mar.nota > 0 && r.valores.onda < 0.2, p.id);
    assert.ok(!BS.entorno(p).atracoes.some((a) => a.nome === p.nome));
  }
});

test("movimento: aviso com fonte não muda a nota e cita praias existentes", () => {
  for (const a of BS.AVISOS) {
    assert.ok(a.url.startsWith("https://") && a.fonte && a.dias > 0);
    for (const id of a.praias) assert.ok(praia(id), id);
  }
  const t = em("2026-12-28T15:00:00");
  assert.ok(BS.estimarAcesso(praia("mole"), t, 8, "vazia").lotacao < BS.estimarAcesso(praia("mole"), t, 8, "auto").lotacao);
});

test("pôr do sol: hora confere com a Open-Meteo e só valem praias viradas para ele", () => {
  const min = (t) => { const d = new Date((t - 3 * 3600) * 1000); return d.getUTCHours() * 60 + d.getUTCMinutes(); };
  const s = BS.sol(-27.592, -48.531, em("2026-12-28T12:00:00"));
  assert.ok(Math.abs(min(s.poe) - (19 * 60 + 11)) <= 2 && Math.abs(min(s.nasce) - (5 * 60 + 19)) <= 2);
  assert.ok(Math.abs(BS.sol(-27.592, -48.531, em("2026-12-28T23:30:00")).poe - s.poe) < 1); // mesmo dia na ilha
  const horas = [{ t: Math.floor(s.poe / 3600) * 3600, nuvens: 20, chuvaProb: 0 }];
  const lista = BS.porDoSol(BS.PRAIAS, () => horas, em("2026-12-28T12:00:00")).map((x) => x.praia.id);
  assert.ok(lista.slice(0, 3).includes("santo-antonio") && !lista.includes("mole") && !lista.includes("campeche"));
});

test("arquivos do modo sem sinal existem e cobrem os scripts da página", () => {
  const fs = require("node:fs"), path = require("node:path");
  const ler = (f) => fs.readFileSync(path.join(__dirname, "..", f), "utf8");
  const lista = JSON.parse(`[${ler("sw.js").match(/ARQUIVOS = \[([\s\S]*?),?\s*\];/)[1]}]`);
  for (const f of lista) assert.ok(fs.existsSync(path.join(__dirname, "..", f)), f);
  for (const [, f] of ler("index.html").matchAll(/<script src="([^"]+)"/g)) assert.ok(lista.includes(f), f);
  for (const i of JSON.parse(ler("manifest.webmanifest")).icons) assert.ok(fs.existsSync(path.join(__dirname, "..", i.src)), i.src);
});

test("filtro de votos: poucos votos não passam, e muitos votos pesam mais que nota perfeita", () => {
  assert.equal(BS.passaNoFiltro({ google: [5, 20] }), false);
  assert.equal(BS.passaNoFiltro({ google: [4.4, 20000] }), false);
  assert.equal(BS.passaNoFiltro({ google: [4.8, 8000] }), true);
  assert.ok(BS.notaAjustada([4.8, 8000]) > BS.notaAjustada([5, 20]));
  assert.ok(!BS.entorno(praia("lagoinha-do-leste")).atracoes.some((a) => a.nome.includes("Coroa")));
  for (const id of Object.keys(BS.VOTOS_PRAIA)) assert.ok(praia(id), id);
});

test("vento do mapa: a direção é de onde vem e o fluxo aponta para onde vai", () => {
  const perto = (a, b) => assert.ok(Math.abs(a - b) < 1e-9, `${a} ≠ ${b}`);
  const nordeste = BS.componentes(10, 45);
  assert.ok(nordeste.u < 0 && nordeste.v < 0); // vai para sudoeste
  perto(BS.componentes(10, 180).v, 10); // vento sul vai para o norte
  const amostras = [Object.assign({ lat: -27.4, lon: -48.4 }, BS.componentes(10, 180)), Object.assign({ lat: -27.8, lon: -48.4 }, BS.componentes(20, 180))];
  perto(BS.ventoEm(amostras, -27.6, -48.4).v, 15); // no meio do caminho, a média
  assert.ok(BS.ventoEm(amostras, -27.41, -48.4).v < 10.5); // perto de uma amostra, o valor dela
});

test("oeste: baía calma, com pouca areia, não vence praia boa de mar aberto", () => {
  const oeste = BS.PRAIAS.filter((p) => p.regiao === "Oeste");
  assert.ok(oeste.length >= 10 && oeste.every((p) => p.baia && typeof p.areia === "number"));
  const daIlha = (id) => BS.avaliar(praia(id), BS.agregar([HORA_BOA].map((h) => BS.horaNaPraia(praia(id), h))), "geral");
  assert.ok(daIlha("santo-antonio").categorias.mar.nota < daIlha("jurere-internacional").categorias.mar.nota);
  const semLaudo = daIlha("garcia");
  assert.ok(semLaudo.categorias.mar.nota <= 6.5);
  assert.ok(semLaudo.alertas.some((a) => /sem análise/.test(a.texto)));
});

// Dia inteiro com o mesmo tempo bom, para testar só a escolha.
const DIA = em("2027-01-10T00:00:00");
const horasDoDia = (muda = () => ({})) => (i) => Array.from({ length: 24 }, (_, k) => BS.horaNaPraia(BS.PRAIAS[i], { ...HORA_BOA, t: DIA + k * 3600, dia: k >= 5 && k < 19, ...muda(k, BS.PRAIAS[i]) }));
const planejar = (opcoes, muda) => BS.montarDia({
  dia: DIA, de: 9, ate: 20, horasDe: horasDoDia(muda), notaDe: (i, h) => BS.avaliar(BS.PRAIAS[i], BS.agregar(h), "geral"), ...opcoes,
});

test("meu dia: praia, almoço, praia e pôr do sol, em ordem e sem sobrepor", () => {
  const planos = planejar({});
  assert.equal(planos.length, 3);
  assert.equal(new Set(planos.map((p) => p.paradas[0].praia.id)).size, 3);
  for (const { paradas } of planos) {
    assert.deepEqual(paradas.map((p) => p.tipo), ["praia", "almoco", "praia", "sol"]);
    for (let k = 1; k < paradas.length; k++) assert.ok(paradas[k].de >= paradas[k - 1].ate);
    assert.ok(!["cafe", "noite"].includes(paradas[1].rest.cat) && !paradas[1].rest.barco);
  }
});

test("meu dia: respeita horário, preço e hora atual", () => {
  const tipos = (o) => planejar(o)[0].paradas.map((p) => p.tipo);
  assert.deepEqual(tipos({ de: 8, ate: 11 }), ["praia"]);
  assert.deepEqual(tipos({ de: 15, ate: 20 }), ["praia", "sol"]);
  assert.deepEqual(planejar({ de: 12, ate: 12 }), []);
  assert.deepEqual(planejar({ agora: DIA + 21 * 3600 }), []);
  assert.ok(planejar({ agora: DIA + 10.5 * 3600 })[0].paradas[0].de >= DIA + 10.5 * 3600);
  for (const { paradas } of planejar({ preco: "$$" })) for (const p of paradas) if (p.rest) assert.ok(["$", "$$"].includes(p.rest.preco));
  for (const { paradas } of planejar({ de: 9, ate: 12 })) assert.ok(paradas.every((p) => p.praia.acesso === "facil")); // trilha não cabe
});

test("meu dia: sem pôr do sol quando o céu está encoberto", () => {
  const { paradas } = planejar({}, () => ({ nuvens: 100 }))[0];
  assert.ok(paradas.every((p) => p.tipo !== "sol"));
  assert.ok(paradas[paradas.length - 1].ate > DIA + 18.5 * 3600); // aproveita a praia até o sol se pôr
});

test("meu dia: troca de praia quando a manhã é boa em um lado e a tarde em outro", () => {
  const [p] = planejar({}, (k, praia) => ({ chuvaProb: (praia.regiao === "Norte") === (k < 13) ? 0 : 95, chuvaMm: (praia.regiao === "Norte") === (k < 13) ? 0 : 3 }));
  const praias = p.paradas.filter((x) => x.tipo === "praia").map((x) => x.praia.regiao === "Norte");
  assert.deepEqual(praias, [true, false]);
});

test("restaurantes: categoria e bairro existem", () => {
  for (const r of BS.RESTAURANTES) assert.ok(BS.CATEGORIAS_RESTAURANTE[r.cat] && BS.BAIRROS[r.bairro], r.nome);
});

test("previsão gravada: a página só lê o arquivo do site, avisa se envelheceu e recusa outra lista de praias", async () => {
  const fs = require("node:fs"), path = require("node:path");
  const cru = JSON.parse(fs.readFileSync(path.join(__dirname, "../data/previsao.json"), "utf8"));
  assert.deepEqual(cru.ids, BS.PRAIAS.map((p) => p.id));
  const original = globalThis.fetch;
  const buscas = [];
  const simular = (arquivo) => { globalThis.fetch = async (url) => { buscas.push(String(url)); return { ok: !!arquivo, status: arquivo ? 200 : 404, json: async () => arquivo }; }; };
  try {
    simular({ ...cru, quando: Date.now() - 3600e3 });
    assert.equal((await BS.carregar()).velho, false);
    const quando = Date.now() - 30 * 3600e3;
    simular({ ...cru, quando });
    const velha = await BS.carregar();
    assert.deepEqual([velha.velho, velha.quando], [true, quando]);
    simular({ ...cru, quando: Date.now(), ids: cru.ids.slice(1) });
    await assert.rejects(BS.carregar());
    simular(null);
    await assert.rejects(BS.carregar());
    assert.deepEqual(buscas, Array(4).fill("data/previsao.json"));
  } finally { globalThis.fetch = original; }
});

test("agendador: pede a rotina ao GitHub, só avisa às 6h e 18h, e acusa chave ruim", async () => {
  const { default: agendador } = await import("../agendador/cloudflare.mjs");
  assert.deepEqual(Object.keys(agendador), ["scheduled"]); // sem endereço público que dispare
  const original = globalThis.fetch, log = console.log;
  let pedido, status = 204;
  globalThis.fetch = async (url, opcoes) => { pedido = { url, ...opcoes }; return { ok: status < 300, status }; };
  console.log = () => {};
  const rodar = (hora, chave = " teste\n") => agendador.scheduled({ scheduledTime: Date.UTC(2026, 11, 29, hora, 25) }, { CHAVE_GITHUB: chave });
  try {
    for (const [hora, avisar] of [[9, "true"], [21, "true"], [15, "false"]]) {
      await rodar(hora);
      assert.deepEqual(JSON.parse(pedido.body), { ref: "main", inputs: { avisar } });
    }
    assert.equal(pedido.headers.Authorization, "Bearer teste");
    for (status of [401, 403, 404, 500]) await assert.rejects(rodar(15));
    await assert.rejects(rodar(15, ""), /CHAVE_GITHUB/);
  } finally { globalThis.fetch = original; console.log = log; }
});

test("segurança: política ativa, sem código embutido, sem dados pessoais e actions fixadas", () => {
  const fs = require("node:fs"), path = require("node:path");
  const ler = (f) => fs.readFileSync(path.join(__dirname, "..", f), "utf8");
  const html = ler("index.html");
  const csp = html.match(/Content-Security-Policy" content="([^"]+)"/)[1];
  assert.ok(/script-src 'self';/.test(csp) && /default-src 'none'/.test(csp) && !/unsafe/.test(csp));
  assert.match(csp, /connect-src 'self';/); // o celular de quem visita não consulta outros sites
  assert.ok(!/<script(?![^>]*src=)|\son\w+=|\sstyle=/.test(html));
  for (const f of fs.readdirSync(path.join(__dirname, "../js"))) assert.ok(!/\.innerHTML|insertAdjacentHTML|document\.write|\beval\(/.test(ler(`js/${f}`)), f);
  for (const [, ref] of ler(".github/workflows/dados.yml").matchAll(/uses: \S+@(\S+)/g)) assert.match(ref, /^[0-9a-f]{40}$/);
  // Só o endereço genérico do robô pode aparecer.
  for (const f of ["index.html", "README.md", "sw.js", ...["js", "data", "scripts", "agendador"].flatMap((d) => fs.readdirSync(path.join(__dirname, "..", d)).map((x) => `${d}/${x}`))]) {
    assert.ok(!/[\w.+-]+@(gmail|hotmail|outlook|yahoo|icloud)\./i.test(ler(f)), f);
  }
});

test("vento: a praia exposta fica mais agitada que a abrigada, e inverte quando o vento vira", () => {
  const mar = { ondaMar: 1, ondaDir: 100, ondaPeriodo: 7, swell: 0.8, swellDir: 100, swellPeriodo: 7, vaga: 0.6, vagaPeriodo: 3 };
  const v = (id, ventoDir) => BS.horaNaPraia(praia(id), { ...HORA_BOA, ...mar, vento: 25, ventoDir, vagaDir: ventoDir });
  const nordeste = 30, sul = 185;
  for (const [id, frente, costas] of [["ingleses", nordeste, sul], ["jurere", nordeste, sul], ["pantano-do-sul", sul, nordeste]]) {
    assert.ok(v(id, frente).forca > 1.2 * v(id, costas).forca, id);
    assert.equal(BS.ventoNaAgua(praia(id), v(id, frente)).lado, "mar");
    assert.equal(BS.ventoNaAgua(praia(id), v(id, costas)).superficie, "lisa");
  }
  // A ondulação não depende do vento.
  assert.equal(v("ingleses", nordeste).ondulacao, v("ingleses", sul).ondulacao);
});

test("onda: as partes somam em energia e cobrem a onda total do modelo", () => {
  const h = { ondaMar: 1.3, ondaDir: 110, swell: 0.8, swellDir: 110, vaga: 0.6, vagaDir: 110, vento: 0, ventoDir: 110 };
  const p = BS.partesDaOnda({ ...praia("mole"), frente: 110 }, h);
  assert.ok(Math.abs(Math.hypot(p.ondulacao, p.doVento) - 1.3) < 1e-9);
  assert.ok(Math.abs(p.doVento - 0.6) < 1e-9);
});

test("vento da terra forte avisa sobre boia sem mudar a nota; no surf não avisa", () => {
  const boia = (r) => r.alertas.some((a) => a.texto.includes("boias"));
  const terral = { vento: 24, rajada: 30, ventoDir: 170 };
  assert.ok(boia(nota("jurere", terral)));
  assert.ok(!boia(nota("jurere", { ...terral, ventoDir: 350 })) && !boia(nota("jurere", terral, "surf")));
  assert.ok(nota("jurere", terral).alertas.every((a) => a.teto === 10));
});

test("previsão antiga, sem ondulação separada, ainda funciona", () => {
  const v = BS.horaNaPraia(praia("mole"), { ...HORA_BOA, swell: null, vaga: null });
  assert.ok(v.forca > 0.4 && BS.nivelMar(v.forca).nome);
  assert.equal(BS.nivelMar(null), null);
});

test("superfície do mar: cada faixa de vento e cada lado", () => {
  const s = (vento, ventoDir) => BS.ventoNaAgua(praia("mole"), { vento, ventoDir }).superficie; // olha para 120°
  assert.deepEqual([9, 15, 20].map((v) => s(v, 120)), ["lisa", "agitada", "muito agitada"]);
  assert.deepEqual([9, 15, 20].map((v) => s(v, 210)), ["lisa", "levemente agitada", "agitada"]);
  assert.deepEqual([9, 15, 30].map((v) => s(v, 300)), ["lisa", "lisa", "lisa"]);
});

test("gravação da previsão: igual não regrava, diferente regrava, sem mar ou inválida não estraga o arquivo", async () => {
  const fs = require("node:fs"), os = require("node:os"), path = require("node:path");
  const { gravarPrevisao } = await import("../scripts/previsao.mjs");
  const cru = JSON.parse(fs.readFileSync(path.join(__dirname, "../data/previsao.json"), "utf8"));
  const destino = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "previsao-")), "p.json");
  const original = globalThis.fetch, log = console.log;
  const responder = (tempo, mar) => { globalThis.fetch = async (url) => ({ ok: true, json: async () => (String(url).includes("marine") ? mar : tempo) }); };
  console.log = () => {};
  try {
    responder(cru.tempo, cru.mar);
    await gravarPrevisao(destino);
    const antes = fs.readFileSync(destino, "utf8");
    await gravarPrevisao(destino);
    assert.equal(fs.readFileSync(destino, "utf8"), antes);
    const outro = structuredClone(cru.tempo);
    outro[0].hourly.temperature_2m[50] += 1;
    responder(outro, cru.mar);
    await gravarPrevisao(destino);
    const depois = fs.readFileSync(destino, "utf8");
    assert.notEqual(depois, antes);
    outro[0].hourly.temperature_2m[50] = "<b>";
    await assert.rejects(gravarPrevisao(destino));
    assert.equal(fs.readFileSync(destino, "utf8"), depois);
  } finally { globalThis.fetch = original; console.log = log; }
});

test("escala do vento: limites das faixas", () => {
  assert.deepEqual([0, 11, 12, 15, 19, 20, 28, 29, 38, 39, 90].map((v) => BS.nivelVento(v).nome),
    ["Muito fraco", "Muito fraco", "Fraco", "Fraco", "Fraco", "Moderado", "Moderado", "Forte", "Forte", "Muito forte", "Muito forte"]);
  assert.equal(BS.nivelVento(11.6).nome, "Fraco"); // na tela aparece 12
  assert.equal(BS.nivelVento(null), null);
});

test("areia no vento: fina levanta antes da grossa, e molhada não levanta", () => {
  const v = (ventoAreia, muda) => ({ ventoAreia, chuvaMm: 0, chuva24: 0, ...muda });
  const nivel = (grao, ...a) => BS.areiaNoVento({ grao }, v(...a)).nivel;
  assert.deepEqual(["fina", "media", "grossa", undefined].map((g) => nivel(g, 24)), ["pode levantar", "parada", "parada", "parada"]);
  assert.equal(nivel("fina", 33), "voando");
  assert.equal(nivel("fina", 33, { chuva24: 8 }), "parada");
  assert.equal(BS.areiaNoVento({}, {}), null);
});

test("vento forte limita o clima, menos no surf", () => {
  const forte = { vento: 40, rajada: 55, ventoDir: 45 };
  const r = nota("ingleses", forte);
  assert.ok(r.categorias.clima.nota <= 6, String(r.categorias.clima.nota));
  assert.ok(r.alertas.some((a) => a.texto.includes("Vento forte na areia")));
  assert.ok(!nota("ingleses", forte, "surf").alertas.some((a) => a.texto.includes("na areia,")));
  assert.ok(nota("ingleses", { vento: 24, rajada: 40, ventoDir: 45 }).nota < nota("ingleses", { vento: 24, rajada: 40, ventoDir: 225 }).nota);
});
