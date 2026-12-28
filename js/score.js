/*
 * Motor da nota (0 a 10). Funções puras, sem DOM nem rede.
 *
 * 1. Cada fator vira uma subnota de 0 a 100 por uma curva (interpolação linear entre pontos).
 * 2. base = média das subnotas ponderada pelos pesos do perfil.
 * 3. nota = 70% base + 30% pior fator principal: um dia com sol e 14 °C não pode ganhar 8.
 * 4. Travas de segurança limitam o teto (raios, chuva forte, mar perigoso, vendaval, água imprópria).
 */
(function (raiz) {
  const BS = (raiz.BeachScore = raiz.BeachScore || {});

  const PESO_PIOR_FATOR = 0.3;
  const PESO_MINIMO_PRINCIPAL = 10; // fatores com peso >= 10 podem ser "o pior fator principal"
  const VALIDADE_LAUDO_DIAS = 45; // no inverno a coleta é mensal
  const FETCH_BAIA_M = 8000; // extensão típica de água para o vento formar onda nas baías

  // [valor medido, subnota]
  const CURVAS = {
    sensacao: [[14, 0], [18, 15], [22, 50], [25, 82], [27, 100], [32, 100], [35, 78], [38, 45], [42, 10]],
    chuvaProb: [[10, 100], [30, 80], [50, 50], [70, 25], [90, 5], [100, 0]],
    chuvaMm: [[0, 100], [0.2, 75], [0.5, 50], [1, 30], [3, 5], [5, 0]],
    nuvens: [[25, 100], [50, 78], [75, 48], [100, 20]],
    vento: [[0, 92], [8, 100], [15, 88], [22, 62], [30, 32], [40, 8], [50, 0]],
    uv: [[2, 100], [5, 90], [7, 70], [9, 45], [11, 20], [13, 0]],
    agua: [[15, 0], [18, 25], [20, 50], [22, 75], [24, 95], [26, 100]],
    pressao: [[-5, 0], [-3, 40], [-2, 70], [-1, 100]],
  };

  const FATORES = {
    ondas: "Ondas",
    sensacao: "Sensação térmica",
    chuva: "Chuva",
    vento: "Vento",
    nuvens: "Nuvens",
    agua: "Temperatura da água",
    uv: "Índice UV",
    pressao: "Tendência da pressão",
  };

  const PERFIS = {
    geral: {
      nome: "Banho e areia",
      pesos: { ondas: 20, sensacao: 18, chuva: 18, vento: 15, nuvens: 10, agua: 9, uv: 7, pressao: 3 },
      ondas: [[0.5, 100], [0.8, 85], [1.2, 60], [1.6, 32], [2, 12], [2.5, 0]],
      marPerigoso: 2,
    },
    familia: {
      nome: "Família com crianças",
      pesos: { ondas: 26, sensacao: 16, chuva: 17, vento: 14, uv: 10, agua: 8, nuvens: 6, pressao: 3 },
      ondas: [[0.25, 100], [0.5, 82], [0.8, 48], [1.1, 20], [1.5, 0]],
      marPerigoso: 1.3,
    },
    surf: {
      nome: "Surf",
      pesos: { ondas: 40, vento: 25, chuva: 8, sensacao: 8, agua: 8, uv: 4, pressao: 4, nuvens: 3 },
      ondas: [[0.3, 0], [0.7, 42], [1, 78], [1.3, 100], [2, 100], [2.5, 75], [3.2, 35], [4, 5]],
      marPerigoso: 3.2,
      ventoTerral: true, // vento de terra (terral) alisa a onda; maral estraga
    },
  };

  const NIVEIS = [
    { min: 8, id: "excelente", nome: "Excelente" },
    { min: 6.5, id: "boa", nome: "Boa" },
    { min: 5, id: "regular", nome: "Regular" },
    { min: 3, id: "fraca", nome: "Fraca" },
    { min: -Infinity, id: "evite", nome: "Evite" },
  ];

  const ok = (v) => typeof v === "number" && Number.isFinite(v);
  const limitar = (v, a, b) => Math.min(b, Math.max(a, v));
  const rad = (g) => (g * Math.PI) / 180;

  function curva(pontos, x) {
    if (!ok(x)) return null;
    if (x <= pontos[0][0]) return pontos[0][1];
    for (let i = 1; i < pontos.length; i++) {
      const [x1, y1] = pontos[i];
      if (x <= x1) {
        const [x0, y0] = pontos[i - 1];
        return y0 + ((y1 - y0) * (x - x0)) / (x1 - x0);
      }
    }
    return pontos[pontos.length - 1][1];
  }

  /** 1 = vem de frente para a praia (do mar), -1 = vem de trás (da terra). Direções "de onde vem". */
  const alinhamento = (direcao, frente) => (ok(direcao) ? Math.cos(rad(direcao - frente)) : 0);

  /** Altura estimada na arrebentação (m), a partir da onda em alto-mar ou do vento, nas baías. */
  function ondaNaPraia(praia, h) {
    if (praia.baia) {
      if (!ok(h.vento)) return null;
      // Crescimento limitado pela pista (JONSWAP): Hs = 0,0016 · U · raiz(F/g)
      const u = h.vento / 3.6;
      const frontal = Math.max(0, alinhamento(h.ventoDir, praia.frente));
      return 0.0016 * u * Math.sqrt(FETCH_BAIA_M / 9.81) * (0.3 + 0.7 * frontal);
    }
    if (!ok(h.ondaMar)) return null;
    // Parte da energia contorna as pontas (refração), por isso nunca zera.
    const direcional = ok(h.ondaDir) ? 0.25 + 0.75 * Math.max(0, alinhamento(h.ondaDir, praia.frente)) : 1;
    return h.ondaMar * praia.exposicao * direcional;
  }

  /** Mesma altura com período longo quebra com mais força. */
  const forcaDaOnda = (altura, periodo) =>
    ok(altura) ? altura * (ok(periodo) ? limitar(Math.sqrt(periodo / 8), 0.8, 1.3) : 1) : null;

  /** Vento sentido na areia: vento de terra chega amortecido pelos morros e pela vegetação. */
  function ventoNaPraia(praia, h) {
    if (!ok(h.vento)) return null;
    const misto = ok(h.rajada) ? 0.7 * h.vento + 0.3 * h.rajada : h.vento;
    return misto * (0.825 + 0.175 * alinhamento(h.ventoDir, praia.frente));
  }

  /** Acrescenta a uma hora do modelo os valores estimados para a praia. */
  function horaNaPraia(praia, h) {
    const onda = ondaNaPraia(praia, h);
    return Object.assign({}, h, {
      onda,
      forca: forcaDaOnda(onda, praia.baia ? null : h.ondaPeriodo),
      ventoAreia: ventoNaPraia(praia, h),
    });
  }

  const validos = (horas, k) => horas.map((h) => h[k]).filter(ok);
  const media = (v) => (v.length ? v.reduce((a, b) => a + b, 0) / v.length : null);
  const maximo = (v) => (v.length ? Math.max(...v) : null);
  const minimo = (v) => (v.length ? Math.min(...v) : null);

  function mediaDirecao(horas, k) {
    const v = validos(horas, k);
    if (!v.length) return null;
    const x = media(v.map((d) => Math.cos(rad(d))));
    const y = media(v.map((d) => Math.sin(rad(d))));
    return ((Math.atan2(y, x) * 180) / Math.PI + 360) % 360;
  }

  /**
   * Resume as horas de um intervalo. Conforto usa média; risco usa o pior momento,
   * para que uma pancada de chuva não desapareça dentro de uma janela de 6 h.
   */
  function agregar(horas) {
    const r = {};
    for (const k of ["temp", "sensacao", "nuvens", "umidade", "agua", "pressao", "ondaPeriodo"]) r[k] = media(validos(horas, k));
    for (const k of ["chuvaProb", "chuvaMm", "vento", "rajada", "ventoAreia", "uv", "ondaMar", "onda", "forca", "codigo"]) r[k] = maximo(validos(horas, k));
    r.pressaoDelta = minimo(validos(horas, "pressaoDelta"));
    r.ventoDir = mediaDirecao(horas, "ventoDir");
    r.ondaDir = mediaDirecao(horas, "ondaDir");
    return r;
  }

  function subnotas(praia, v, perfil) {
    const prob = curva(CURVAS.chuvaProb, v.chuvaProb);
    const mm = curva(CURVAS.chuvaMm, v.chuvaMm);
    let vento = curva(CURVAS.vento, v.ventoAreia);
    if (vento !== null && perfil.ventoTerral && ok(v.ventoDir)) {
      const forte = limitar((v.vento || 0) / 20, 0, 1); // vento fraco não importa de onde vem
      vento = limitar(vento - 35 * forte * alinhamento(v.ventoDir, praia.frente), 0, 100);
    }
    return {
      ondas: curva(perfil.ondas, v.forca),
      sensacao: curva(CURVAS.sensacao, v.sensacao),
      chuva: prob === null ? mm : mm === null ? prob : Math.min(prob, mm),
      vento,
      nuvens: curva(CURVAS.nuvens, v.nuvens),
      agua: curva(CURVAS.agua, v.agua),
      uv: curva(CURVAS.uv, v.uv),
      pressao: curva(CURVAS.pressao, v.pressaoDelta),
    };
  }

  /** Situação da água pelos laudos do IMA (data/balneabilidade.js). null = sem coleta válida. */
  function qualidadeDaAgua(praia, agora = Date.now()) {
    const recente = (p) => agora - Date.parse(p.coleta) < VALIDADE_LAUDO_DIAS * 864e5;
    const pontos = (praia.ima || []).map((n) => (BS.BALNEABILIDADE || {})[n])
      .filter((p) => p && recente(p) && (p.condicao === "PRÓPRIO" || p.condicao === "IMPRÓPRIO"));
    return pontos.length ? { pontos, ruins: pontos.filter((p) => p.condicao === "IMPRÓPRIO") } : null;
  }

  function travas(praia, v, perfil) {
    const t = [];
    if (v.codigo >= 95) t.push({ teto: 1.5, texto: "Risco de trovoada: saia da água e da areia" });
    if (v.chuvaMm >= 4) t.push({ teto: 3, texto: "Chuva forte prevista" });
    else if (v.chuvaMm >= 1) t.push({ teto: 5, texto: "Chuva prevista" });
    if (v.forca >= perfil.marPerigoso) t.push({ teto: 4, texto: "Mar agitado para este perfil" });
    if (v.rajada >= 60) t.push({ teto: 3, texto: "Rajadas de vento acima de 60 km/h" });
    const agua = qualidadeDaAgua(praia);
    if (agua && agua.ruins.length) {
      const todos = agua.ruins.length === agua.pontos.length;
      // Todos os pontos impróprios: teto 4. Só parte deles: o teto sobe na proporção dos pontos próprios.
      t.push({
        teto: 9 - (5 * agua.ruins.length) / agua.pontos.length,
        texto: todos ? "Água imprópria para banho no último laudo do IMA"
          : `Água imprópria em ${agua.ruins.length} de ${agua.pontos.length} pontos de coleta do IMA`,
      });
    }
    return t;
  }

  /** Nota de uma praia para valores já agregados. Devolve null se faltar dado essencial. */
  function avaliar(praia, v, perfilId) {
    const perfil = PERFIS[perfilId] || PERFIS.geral;
    const subs = subnotas(praia, v, perfil);
    const fatores = Object.keys(perfil.pesos).map((id) => ({ id, nome: FATORES[id], peso: perfil.pesos[id], sub: subs[id] }));
    const comDado = fatores.filter((f) => f.sub !== null);
    const pesoTotal = comDado.reduce((s, f) => s + f.peso, 0);
    // Sem pelo menos 60% do peso, a nota enganaria mais do que ajudaria.
    if (pesoTotal < 60) return null;

    const base = comDado.reduce((s, f) => s + f.sub * f.peso, 0) / pesoTotal;
    const principais = comDado.filter((f) => f.peso >= PESO_MINIMO_PRINCIPAL);
    const pior = principais.reduce((a, b) => (b.sub < a.sub ? b : a));
    const semTrava = ((1 - PESO_PIOR_FATOR) * base + PESO_PIOR_FATOR * pior.sub) / 10;
    const alertas = travas(praia, v, perfil);
    const nota = Math.min(semTrava, ...alertas.map((a) => a.teto));

    return {
      nota: Math.round(nota * 10) / 10,
      base: base / 10,
      pior,
      fatores,
      alertas,
      valores: v,
      faltando: fatores.filter((f) => f.sub === null).map((f) => f.nome),
    };
  }

  const nivel = (nota) => NIVEIS.find((n) => nota >= n.min);

  /**
   * Divide o horizonte em "agora" (a hora corrente) + janelas de x horas.
   * horas: [{t: epoch s, dia: bool}] em ordem. Janelas sem nenhuma hora de sol são descartadas,
   * e as que pegam o amanhecer ou o anoitecer são encurtadas para as horas de sol.
   */
  function montarIntervalos(horas, agora, passo, horizonte) {
    const i0 = horas.findIndex((h) => h.t <= agora && agora < h.t + 3600);
    if (i0 < 0) return [];
    const fim = Math.min(horas.length, i0 + horizonte);
    const lista = [];
    const incluir = (a, b, ehAgora) => {
      const indices = [];
      for (let i = a; i < b; i++) if (horas[i].dia) indices.push(i);
      if (!indices.length) return;
      const ultima = indices[indices.length - 1];
      lista.push({ inicio: horas[indices[0]].t, fim: horas[ultima].t + 3600, indices, agora: ehAgora });
    };
    incluir(i0, i0 + 1, true);
    for (let a = i0 + 1; a < fim; a += passo) incluir(a, Math.min(a + passo, fim), false);
    return lista;
  }

  Object.assign(BS, {
    PERFIS, FATORES, NIVEIS, CURVAS,
    curva, alinhamento, ondaNaPraia, ventoNaPraia, horaNaPraia, agregar, qualidadeDaAgua, avaliar, nivel, montarIntervalos,
  });
})(typeof globalThis !== "undefined" ? globalThis : window);
