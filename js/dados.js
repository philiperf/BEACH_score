/*
 * Previsão de tempo e mar. O site lê data/previsao.json, gravada 2 vezes por dia pela Action (scripts/previsao.mjs).
 * Só se esse arquivo faltar ou envelhecer é que o navegador consulta a Open-Meteo direto. Sem chave de API.
 */
(function (raiz) {
  const BS = (raiz.BeachScore = raiz.BeachScore || {});

  const URL_TEMPO = "https://api.open-meteo.com/v1/forecast";
  const URL_MAR = "https://marine-api.open-meteo.com/v1/marine";
  const DIAS = 7;
  const DIAS_PASSADOS = 2; // para somar a chuva que caiu antes da visita
  const CHAVE = "beachscore:dados:v4";
  const ARQUIVO = "data/previsao.json";
  const VELHA_MS = 20 * 3600 * 1000; // maior intervalo normal entre gravações: 17 h, mais o atraso da Action
  const VALIDADE_MS = 12 * 3600 * 1000; // cache da consulta direta: no máximo 2 por dia por aparelho

  const VARS_TEMPO = [
    "temperature_2m", "apparent_temperature", "relative_humidity_2m", "precipitation_probability",
    "precipitation", "weather_code", "cloud_cover", "pressure_msl", "wind_speed_10m",
    "wind_direction_10m", "wind_gusts_10m", "uv_index", "is_day",
  ];
  const VARS_MAR = ["wave_height", "wave_direction", "wave_period", "sea_surface_temperature", "sea_level_height_msl",
    // A onda total separada em ondulação (vem de longe) e onda de vento (formada ali).
    "swell_wave_height", "swell_wave_direction", "swell_wave_period", "wind_wave_height", "wind_wave_direction", "wind_wave_period"];

  function montarUrl(base, pontos, variaveis, extra) {
    const q = new URLSearchParams(Object.assign({
      latitude: pontos.map((p) => p.lat).join(","),
      longitude: pontos.map((p) => p.lon).join(","),
      hourly: variaveis.join(","),
      timezone: "America/Sao_Paulo",
      timeformat: "unixtime",
      forecast_days: DIAS,
      past_days: DIAS_PASSADOS,
    }, extra));
    return `${base}?${q}`;
  }

  async function buscarJson(url) {
    let r;
    let corpo = null;
    // Falha passageira é comum em rede de celular: tenta de novo uma vez.
    for (let tentativa = 1; !corpo; tentativa++) {
      try {
        r = await fetch(url, { signal: AbortSignal.timeout(12000) });
        corpo = await r.json();
      } catch (e) {
        if (tentativa === 2) throw e;
        await new Promise((ok) => setTimeout(ok, 1000));
      }
    }
    if (!r.ok) throw new Error(corpo.reason || `HTTP ${r.status}`);
    return Array.isArray(corpo) ? corpo : [corpo]; // um único ponto vem como objeto
  }

  /** Junta tempo + mar em uma lista de horas por praia. */
  function combinar(praias, tempo, idsMar, mar) {
    const marPorId = {};
    idsMar.forEach((id, k) => {
      const h = mar && mar[k] && mar[k].hourly;
      if (!h) return;
      const niveis = (h.sea_level_height_msl || []).filter((v) => v !== null);
      marPorId[id] = { h, idx: new Map(h.time.map((t, i) => [t, i])), baixa: Math.min(...niveis), alta: Math.max(...niveis) };
    });
    return praias.map((praia, k) => {
      const h = tempo[k].hourly;
      const m = marPorId[praia.mar];
      // Chuva entre duas posições da série; null se a série não alcança tão atrás.
      const somaChuva = (de, ate) => (de < 0 ? null : h.precipitation.slice(de, ate).reduce((a, b) => a + (b || 0), 0));
      return h.time.map((t, i) => {
        // Chuva e rajada da Open-Meteo referem-se à hora ANTERIOR ao carimbo: a hora t→t+1 está em i+1.
        const s = i + 1 < h.time.length ? i + 1 : i;
        const j = m ? m.idx.get(t) : undefined;
        const doMar = (v) => (j === undefined || !m.h[v] ? null : m.h[v][j]);
        const antes = i >= 3 ? h.pressure_msl[i - 3] : null;
        const agora = h.pressure_msl[i];
        const chuva24 = somaChuva(i - 23, i + 1);
        const chuva48 = somaChuva(i - 47, i - 23);
        const nivel = doMar("sea_level_height_msl");
        const vizinho = (k) => (j === undefined ? null : (m.h.sea_level_height_msl || [])[j + k] ?? null);
        return BS.horaNaPraia(praia, {
          t,
          dia: h.is_day[i] === 1,
          temp: h.temperature_2m[i],
          sensacao: h.apparent_temperature[i],
          umidade: h.relative_humidity_2m[i],
          chuvaProb: h.precipitation_probability[s],
          chuvaMm: h.precipitation[s],
          codigo: h.weather_code[i],
          nuvens: h.cloud_cover[i],
          pressao: agora,
          pressaoDelta: antes === null || agora === null ? null : agora - antes,
          vento: h.wind_speed_10m[i],
          ventoDir: h.wind_direction_10m[i],
          rajada: h.wind_gusts_10m[s],
          uv: h.uv_index[i],
          ondaMar: doMar("wave_height"),
          ondaDir: doMar("wave_direction"),
          ondaPeriodo: doMar("wave_period"),
          swell: doMar("swell_wave_height"),
          swellDir: doMar("swell_wave_direction"),
          swellPeriodo: doMar("swell_wave_period"),
          vaga: doMar("wind_wave_height"),
          vagaDir: doMar("wind_wave_direction"),
          vagaPeriodo: doMar("wind_wave_period"),
          agua: doMar("sea_surface_temperature"),
          chuva24,
          // A chuva de anteontem ainda conta, mas menos.
          chuvaAnterior: chuva24 === null ? null : chuva24 + 0.4 * (chuva48 || 0),
          mare: nivel,
          mareRel: nivel === null || m.alta <= m.baixa ? null : (nivel - m.baixa) / (m.alta - m.baixa),
          mareTend: vizinho(1) === null || vizinho(-1) === null ? null : vizinho(1) - vizinho(-1),
        });
      });
    });
  }

  /** Baixa tempo e mar. Falha se o tempo falhar; sem o mar, devolve mar: null. */
  async function baixar() {
    const ids = Object.keys(BS.PONTOS_MAR);
    const [tempo, mar] = await Promise.allSettled([
      buscarJson(montarUrl(URL_TEMPO, BS.PRAIAS, VARS_TEMPO)),
      buscarJson(montarUrl(URL_MAR, ids.map((id) => BS.PONTOS_MAR[id]), VARS_MAR, { cell_selection: "sea" })),
    ]);
    if (tempo.status === "rejected") throw tempo.reason;
    return { quando: Date.now(), ids: BS.PRAIAS.map((p) => p.id), tempo: tempo.value, mar: mar.status === "fulfilled" ? mar.value : null };
  }

  /** A previsão só serve se for das mesmas praias, na mesma ordem. */
  const serve = (c) => !!c && Array.isArray(c.tempo) && Array.isArray(c.ids) && c.ids.join() === BS.PRAIAS.map((p) => p.id).join();
  function lerCache() {
    try {
      const c = JSON.parse(localStorage.getItem(CHAVE));
      return serve(c) ? c : null;
    } catch { return null; }
  }
  async function lerArquivo() {
    try {
      const r = await fetch(ARQUIVO, { cache: "no-cache" });
      const c = r.ok ? await r.json() : null;
      return serve(c) ? c : null;
    } catch { return null; } // sem rede, ou página aberta com dois cliques
  }

  /**
   * Devolve {horas: [[...] por praia], quando: ms, velho: bool, semMar: bool}.
   * velho = a previsão passou da idade normal e não deu para buscar outra.
   */
  async function carregar() {
    const ids = Object.keys(BS.PONTOS_MAR);
    const montar = (c, velho) => ({
      horas: combinar(BS.PRAIAS, c.tempo, ids, c.mar), quando: c.quando, velho, semMar: !c.mar,
    });
    const idade = (c) => Date.now() - c.quando;
    const arquivo = await lerArquivo();
    // PREVISAO_GRAVADA: cópia para hospedagem sem acesso à internet (scripts/artefato.mjs).
    if (arquivo && (BS.PREVISAO_GRAVADA || idade(arquivo) < VELHA_MS)) return montar(arquivo, false);
    const cache = lerCache();
    if (cache && idade(cache) < VALIDADE_MS) return montar(cache, false);

    let novo;
    try {
      novo = await baixar();
    } catch (e) {
      const reserva = [arquivo, cache].filter(Boolean).sort((a, b) => b.quando - a.quando)[0];
      if (reserva) return montar(reserva, true);
      throw e;
    }
    // Não guarda resposta sem o mar: a próxima abertura deve tentar de novo.
    if (novo.mar) try { localStorage.setItem(CHAVE, JSON.stringify(novo)); } catch { /* sem espaço ou modo privado */ }
    return montar(novo, false);
  }

  Object.assign(BS, { carregar, baixar, combinar, montarUrl, VARS_TEMPO, VARS_MAR, URL_TEMPO, URL_MAR, VALIDADE_MS });
})(typeof globalThis !== "undefined" ? globalThis : window);
