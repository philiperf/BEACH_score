/*
 * Motor da nota (0 a 10). Funções puras, sem DOM nem rede.
 *
 * 1. Cada fator vira uma subnota de 0 a 100 por uma curva (interpolação linear entre pontos).
 * 2. Os fatores formam quatro notas: clima, mar, atrações e acesso. Em clima e mar, a nota é 70% a média
 *    ponderada e 30% o pior fator principal: sol a 14 °C não pode virar um clima 8.
 * 3. A nota final é a média ponderada das quatro, mas nunca passa de FOLGA pontos acima da pior
 *    entre clima e mar: restaurante bom não salva praia com mar bravo.
 * 4. Travas de segurança limitam o teto (raios, chuva forte, mar perigoso, vendaval, água imprópria).
 */
(function (raiz) {
  const BS = (raiz.BeachScore = raiz.BeachScore || {});

  const PESO_PIOR_FATOR = 0.3;
  const PESO_MINIMO_PRINCIPAL = 14; // fatores com esse peso ou mais podem ser "o pior fator principal"
  const FOLGA = 1.5;
  const VALIDADE_LAUDO_DIAS = 45; // no inverno a coleta é mensal
  // Extensão típica de água (m) para o vento formar onda nas baías e nas lagoas.
  const PISTA_BAIA_M = 8000;
  const PISTA_LAGOA_M = 2000;
  const VENTO_AGITA = 10; // km/h a partir dos quais o vento muda a superfície da água
  const VENTO_FORTE = 20; // km/h a partir dos quais o efeito fica evidente
  // Força = altura corrigida por período e vento (m). O último nível não tem fim.
  const NIVEIS_MAR = [
    { ate: 0.3, nome: "Quase sem ondas" }, { ate: 0.6, nome: "Ondas fracas" }, { ate: 1, nome: "Ondas moderadas" },
    { ate: 1.6, nome: "Ondas fortes" }, { ate: Infinity, nome: "Ondas muito fortes" },
  ];
  // Faixas da escala Beaufort (km/h, vento médio), com nomes para quem está na areia.
  const NIVEIS_VENTO = [
    { ate: 12, nome: "Muito fraco", faixa: "até 11" }, { ate: 20, nome: "Fraco", faixa: "12 a 19" }, { ate: 29, nome: "Moderado", faixa: "20 a 28" },
    { ate: 39, nome: "Forte", faixa: "29 a 38" }, { ate: Infinity, nome: "Muito forte", faixa: "39 ou mais" },
  ];
  // Vento na areia (km/h) que começa a levantar areia seca: cerca de 6 m/s para a fina. A diferença entre os tipos é estimativa.
  const LEVANTA_AREIA = { fina: 22, media: 26, grossa: 34 };
  const AREIA_VOANDO = 10; // km/h acima do início: deixa de ser só rente ao chão
  const DESCONTO_AREIA = 25; // pontos (de 100) que a areia voando tira da subnota de vento
  const VENTO_RUIM = 32; // km/h na areia a partir dos quais o vento limita a nota de clima
  // Teto da nota (0 a 10) quando a chuva é quase certa, pela quantidade em mm/h. Garoa já acaba com o dia de praia.
  const TETO_CHUVA = [[0, 5.5], [0.1, 4], [0.5, 3], [1, 2.5], [2, 2], [4, 1.5]];
  const QUEDA_PRESSAO = -3; // hPa em 3 h: sinal de frente chegando

  // [valor medido, subnota]
  const CURVAS = {
    sensacao: [[14, 0], [18, 15], [22, 50], [25, 82], [27, 100], [32, 100], [35, 78], [38, 45], [42, 10]],
    chuvaProb: [[10, 100], [30, 80], [50, 50], [70, 25], [90, 5], [100, 0]],
    chuvaMm: [[0, 100], [0.2, 75], [0.5, 50], [1, 30], [3, 5], [5, 0]],
    nuvens: [[25, 100], [50, 78], [75, 48], [100, 20]],
    vento: [[0, 92], [8, 100], [15, 88], [22, 62], [30, 32], [40, 8], [50, 0]],
    uv: [[2, 100], [5, 90], [7, 70], [9, 45], [11, 20], [13, 0]],
    agua: [[15, 0], [18, 25], [20, 50], [22, 75], [24, 95], [26, 100]],
    // Chuva acumulada antes da visita (mm): lava ruas e rios para o mar.
    posChuva: [[0, 100], [5, 85], [15, 50], [30, 15], [50, 0]],
    // Posição da maré entre a mais baixa (0) e a mais alta (1) da semana: maré cheia come a faixa de areia.
    mare: [[0, 100], [0.5, 85], [1, 45]],
  };

  const FATORES = {
    sensacao: "Sensação térmica",
    chuva: "Chuva",
    nuvens: "Nuvens",
    uv: "Índice UV",
    ondas: "Ondas",
    vento: "Vento",
    agua: "Temperatura da água",
    limpeza: "Limpeza da água",
    areia: "Faixa de areia e fundo",
    posChuva: "Chuva nos dias anteriores",
    mare: "Maré",
    restaurantes: "Restaurantes",
    passeios: "Passeios",
    estrutura: "Estrutura",
    lotacao: "Lotação da praia",
    transito: "Trânsito",
    vagas: "Estacionamento",
    chegada: "Chegada à areia",
  };
  const CATEGORIAS = { clima: "Clima", mar: "Mar e areia", atracoes: "Atrações", acesso: "Acesso e lotação" };

  // Pesos em %: `categorias` soma 100, e os fatores de cada categoria também.
  // Vento: para banho é conforto na areia (clima), porque a agitação da água já está em "ondas".
  // No surf fica no mar, porque é ele que alisa ou estraga a onda.
  // Pressão não tem peso: ninguém a sente e a previsão de chuva e vento já a considera. Queda rápida vira aviso.
  const PERFIS = {
    geral: {
      nome: "Banho e areia",
      categorias: { clima: 40, mar: 36, atracoes: 12, acesso: 12 },
      pesos: {
        clima: { chuva: 30, sensacao: 28, vento: 18, nuvens: 14, uv: 10 },
        mar: { ondas: 34, limpeza: 18, areia: 17, agua: 17, posChuva: 9, mare: 5 },
        atracoes: { restaurantes: 45, passeios: 35, estrutura: 20 },
        acesso: { lotacao: 45, transito: 25, vagas: 15, chegada: 15 },
      },
      ondas: [[0.5, 100], [0.8, 85], [1.2, 60], [1.6, 32], [2, 12], [2.5, 0]],
      marPerigoso: 2,
    },
    familia: {
      nome: "Família com crianças",
      categorias: { clima: 37, mar: 37, atracoes: 13, acesso: 13 },
      pesos: {
        clima: { chuva: 28, sensacao: 26, uv: 18, vento: 16, nuvens: 12 },
        mar: { ondas: 38, limpeza: 19, areia: 16, agua: 14, posChuva: 9, mare: 4 },
        atracoes: { estrutura: 45, restaurantes: 30, passeios: 25 },
        acesso: { lotacao: 35, transito: 25, vagas: 20, chegada: 20 },
      },
      ondas: [[0.25, 100], [0.5, 82], [0.8, 48], [1.1, 20], [1.5, 0]],
      marPerigoso: 1.3,
    },
    surf: {
      nome: "Surf",
      categorias: { clima: 19, mar: 70, atracoes: 4, acesso: 7 },
      pesos: {
        clima: { sensacao: 38, chuva: 35, uv: 15, nuvens: 12 },
        mar: { ondas: 52, vento: 28, agua: 8, limpeza: 5, posChuva: 3, mare: 2, areia: 2 },
        atracoes: { restaurantes: 45, passeios: 35, estrutura: 20 },
        acesso: { lotacao: 45, transito: 25, vagas: 15, chegada: 15 },
      },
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

  /** Onda (m) que o vento levanta em uma pista curta de água. JONSWAP: Hs = 0,0016 · U · raiz(F/g). */
  const ondaLocal = (vento, pista) => 0.0016 * (vento / 3.6) * Math.sqrt(pista / 9.81);
  /** Quanto da onda chega, pela direção. Parte da ondulação contorna as pontas (minimo); a onda curta de vento, menos. */
  const chega = (direcao, frente, minimo) => (ok(direcao) ? minimo + (1 - minimo) * Math.max(0, alinhamento(direcao, frente)) : 1);

  /**
   * Onda estimada na arrebentação, em duas partes: ondulacao (vem de longe) e doVento (formada perto).
   * É a direção de cada uma contra a frente da praia que separa a praia exposta da abrigada.
   */
  function partesDaOnda(praia, h) {
    const frontal = Math.max(0, alinhamento(h.ventoDir, praia.frente));
    if (praia.baia || praia.lagoa) {
      if (!ok(h.vento)) return null;
      return { ondulacao: 0, doVento: ondaLocal(h.vento, praia.lagoa ? PISTA_LAGOA_M : PISTA_BAIA_M) * (0.3 + 0.7 * frontal) };
    }
    if (!ok(h.ondaMar)) return null;
    const swell = ok(h.swell) ? h.swell : h.ondaMar;
    const vaga = ok(h.vaga) ? h.vaga : 0;
    // O que falta para a onda total é ondulação secundária, com a direção média do mar.
    const resto = ok(h.swell) ? Math.sqrt(Math.max(0, h.ondaMar ** 2 - swell ** 2 - vaga ** 2)) : 0;
    return {
      ondulacao: praia.exposicao * Math.hypot(swell * chega(ok(h.swell) ? h.swellDir : h.ondaDir, praia.frente, 0.25), resto * chega(h.ondaDir, praia.frente, 0.25)),
      doVento: Math.max(praia.exposicao * vaga * chega(h.vagaDir, praia.frente, 0.1), ok(h.vento) ? ondaLocal(h.vento, praia.pista || PISTA_BAIA_M) * frontal : 0),
    };
  }
  /** Altura total: a energia das partes se soma, não a altura. */
  function ondaNaPraia(praia, h) {
    const p = partesDaOnda(praia, h);
    return p && Math.hypot(p.ondulacao, p.doVento);
  }

  /** Mesma altura com período longo quebra com mais força. */
  const pesoDoPeriodo = (periodo) => (ok(periodo) ? limitar(Math.sqrt(periodo / 8), 0.8, 1.3) : 1);
  /**
   * Vento do mar quase não aumenta a onda, mas a faz quebrar mais longe e espalhada: a faixa de arrebentação chega
   * a dobrar em laboratório (Douglass, 1990). Os 25% são uma escolha, não uma medição. Vento da terra não reduz.
   */
  const agitacaoDoVento = (deFrente) => 1 + 0.25 * limitar((deFrente - VENTO_AGITA) / 25, 0, 1);

  /** Lado do vento em relação à praia. deFrente em km/h: positivo vem do mar, negativo vem da terra. */
  function ventoNaAgua(praia, v) {
    if (!ok(v.vento) || !ok(v.ventoDir)) return null;
    const a = alinhamento(v.ventoDir, praia.frente);
    const lado = a > 0.5 ? "mar" : a < -0.5 ? "terra" : "lado";
    const forte = v.vento >= VENTO_FORTE;
    return {
      lado, deFrente: v.vento * a, fraco: v.vento < VENTO_AGITA, forte,
      superficie: v.vento < VENTO_AGITA || lado === "terra" ? "lisa"
        : lado === "mar" ? (forte ? "muito agitada" : "agitada") : forte ? "agitada" : "levemente agitada",
    };
  }
  const nivelMar = (forca) => (ok(forca) ? NIVEIS_MAR.find((n) => forca < n.ate) : null);

  /** Vento sentido na areia: vento de terra chega amortecido pelos morros e pela vegetação. */
  function ventoNaPraia(praia, h) {
    if (!ok(h.vento)) return null;
    const misto = ok(h.rajada) ? 0.7 * h.vento + 0.3 * h.rajada : h.vento;
    return misto * (0.825 + 0.175 * alinhamento(h.ventoDir, praia.frente));
  }

  const nivelVento = (vento) => (ok(vento) ? NIVEIS_VENTO.find((n) => Math.round(vento) < n.ate) : null);

  /** Quanto o vento levanta de areia: grau de 0 (nada) a 1 (voando). Areia molhada não voa. */
  function areiaNoVento(praia, v) {
    if (!ok(v.ventoAreia)) return null;
    const molhada = v.chuvaMm >= 0.2 || v.chuva24 >= 5;
    const grau = molhada ? 0 : limitar((v.ventoAreia - LEVANTA_AREIA[praia.grao || "media"]) / AREIA_VOANDO, 0, 1);
    return { molhada, grau, nivel: grau === 0 ? "parada" : grau < 1 ? "pode levantar" : "voando" };
  }

  /** Acrescenta a uma hora do modelo os valores estimados para a praia. */
  function horaNaPraia(praia, h) {
    const partes = partesDaOnda(praia, h);
    const fechada = praia.baia || praia.lagoa;
    // O período do mar todo sobe com a ondulação secundária, mais longa, e cai com a onda de vento: vale o maior.
    const periodos = [h.ondaPeriodo, h.swellPeriodo].filter(ok);
    const periodo = fechada || !periodos.length ? null : Math.max(...periodos);
    const forcaLimpa = partes && Math.hypot(partes.ondulacao * pesoDoPeriodo(periodo),
      partes.doVento * (fechada ? 1 : 0.8)); // onda de vento tem período curto
    const agua = ventoNaAgua(praia, h);
    // A previsão do mar não vale para as lagoas: nem temperatura, nem maré, nem ondulação.
    const semMar = praia.lagoa ? { agua: null, mare: null, mareRel: null, mareTend: null, ondaMar: null, ondaDir: null, ondaPeriodo: null, swell: null, swellDir: null, swellPeriodo: null, vaga: null, vagaDir: null, vagaPeriodo: null } : null;
    return Object.assign({}, h, semMar, {
      onda: partes && Math.hypot(partes.ondulacao, partes.doVento),
      periodo,
      ondulacao: partes && partes.ondulacao,
      ondaVento: partes && partes.doVento,
      forcaLimpa, // sem a agitação do vento: é a que vale no surf, onde o vento já é um fator à parte
      forca: partes && forcaLimpa * (fechada || !agua ? 1 : agitacaoDoVento(agua.deFrente)),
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
    const t = media(validos(horas, "t"));
    if (t !== null) r.t = t + 1800; // meio do intervalo
    for (const k of ["temp", "sensacao", "nuvens", "umidade", "agua", "pressao", "periodo", "chuva24", "chuvaAnterior", "mare", "mareRel", "mareTend"]) r[k] = media(validos(horas, k));
    for (const k of ["chuvaProb", "chuvaMm", "vento", "rajada", "ventoAreia", "uv", "ondaMar", "onda", "ondulacao", "ondaVento", "forca", "forcaLimpa", "codigo"]) r[k] = maximo(validos(horas, k));
    r.pressaoDelta = minimo(validos(horas, "pressaoDelta"));
    r.ventoDir = mediaDirecao(horas, "ventoDir");
    r.ondaDir = mediaDirecao(horas, "ondaDir");
    r.swellDir = mediaDirecao(horas, "swellDir");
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
    const areiaSolta = areiaNoVento(praia, v);
    if (vento !== null && !perfil.ventoTerral && areiaSolta) vento = Math.max(0, vento - DESCONTO_AREIA * areiaSolta.grau);
    const limpeza = qualidadeDaAgua(praia);
    const entorno = BS.entorno ? BS.entorno(praia) : {};
    const fixa = (x) => (ok(x) ? x : null);
    return {
      ondas: curva(perfil.ondas, perfil.ventoTerral ? v.forcaLimpa : v.forca),
      sensacao: curva(CURVAS.sensacao, v.sensacao),
      chuva: prob === null ? mm : mm === null ? prob : Math.min(prob, mm),
      vento,
      nuvens: curva(CURVAS.nuvens, v.nuvens),
      agua: curva(CURVAS.agua, v.agua),
      uv: curva(CURVAS.uv, v.uv),
      // Baía sem laudo não ganha o benefício da dúvida; em mar aberto o fator só sai da conta.
      limpeza: limpeza ? 100 * (1 - limpeza.ruins.length / limpeza.pontos.length) : praia.baia || praia.lagoa ? 40 : null,
      areia: ok(praia.areia) ? [10, 35, 75, 100][praia.areia] : null,
      posChuva: curva(CURVAS.posChuva, v.chuvaAnterior),
      // Maré cheia some com a praia estreita e quase não muda a larga.
      mare: ok(v.mareRel) ? 100 - (100 - curva(CURVAS.mare, v.mareRel)) * [1.3, 1.3, 1, 0.5][praia.areia ?? 2] : null,
      restaurantes: fixa(entorno.restaurantes),
      passeios: fixa(entorno.passeios),
      estrutura: fixa(entorno.estrutura),
    };
  }

  /** Situação da água pelos laudos do IMA (data/balneabilidade.js). null = sem coleta válida. */
  function qualidadeDaAgua(praia, agora = Date.now()) {
    const recente = (p) => agora - Date.parse(p.coleta) < VALIDADE_LAUDO_DIAS * 864e5;
    const pontos = (praia.ima || []).map((n) => (BS.BALNEABILIDADE || {})[n])
      .filter((p) => p && recente(p) && (p.condicao === "PRÓPRIO" || p.condicao === "IMPRÓPRIO"));
    return pontos.length ? { pontos, ruins: pontos.filter((p) => p.condicao === "IMPRÓPRIO") } : null;
  }

  /**
   * Quanto a chuva limita a nota: vale inteiro com 70% de chance ou mais e some em 40%. Chuva fraca com o céu
   * aberto é pancada passageira e pesa metade. No surf a garoa não atrapalha: só contam chuva e chuva forte.
   */
  function tetoDaChuva(v, perfil) {
    const mm = v.chuvaMm;
    if (!ok(mm) && !ok(v.chuvaProb)) return null;
    const porQuantidade = mm >= 4 ? 3 : mm >= 1 ? 5 : 10; // vale com qualquer chance
    let teto = porQuantidade;
    if (!perfil.ventoTerral) {
      let certeza = ok(v.chuvaProb) ? limitar((v.chuvaProb - 40) / 30, 0, 1) : mm > 0 ? 1 : 0;
      if (!(mm >= 1) && ok(v.nuvens)) certeza *= limitar(0.5 + (v.nuvens - 40) / 80, 0.5, 1);
      teto = Math.min(teto, 10 - (10 - curva(TETO_CHUVA, mm || 0)) * certeza);
    }
    if (teto > 7) return null;
    return { teto, texto: mm >= 4 ? "Chuva forte prevista" : mm >= 1 ? "Chuva prevista" : mm >= 0.1 ? "Chuva fraca prevista" : "Chance alta de chuva" };
  }

  function travas(praia, v, perfil) {
    const t = [];
    if (v.codigo >= 95) t.push({ cat: "clima", teto: 1.5, texto: "Risco de trovoada: saia da água e da areia" });
    const chuva = tetoDaChuva(v, perfil);
    if (chuva) t.push({ cat: "clima", ...chuva });
    if (v.forca >= perfil.marPerigoso) t.push({ cat: "mar", teto: 4, texto: "Ondas fortes demais para este perfil" });
    const agua = ventoNaAgua(praia, v);
    if (!perfil.ventoTerral && agua && agua.lado === "terra" && agua.forte) {
      t.push({ cat: "mar", teto: 10, texto: "Vento da terra: boias e pranchas podem ser levadas para longe da costa" }); // só avisa
    }
    // Sol e calor não compensam vento forte na areia: o teto cai de 8 (32 km/h) até 4 (48 km/h).
    if (!perfil.ventoTerral && v.ventoAreia >= VENTO_RUIM) {
      t.push({ cat: "clima", teto: limitar(8 - (v.ventoAreia - VENTO_RUIM) / 4, 4, 8), texto: `Vento forte na areia${ok(v.rajada) ? `, com rajadas de ${Math.round(v.rajada)} km/h` : ""}` });
    }
    if (v.rajada >= 60) t.push({ cat: perfil.pesos.clima.vento ? "clima" : "mar", teto: 3, texto: "Rajadas de vento acima de 60 km/h" });
    if (v.chuva24 >= 20) t.push({ cat: "mar", teto: 5, texto: `${Math.round(v.chuva24)} mm de chuva nas 24 h anteriores: evite entrar no mar` });
    const laudo = qualidadeDaAgua(praia);
    if (laudo && laudo.ruins.length) {
      const todos = laudo.ruins.length === laudo.pontos.length;
      // Todos os pontos impróprios: teto 4. Só parte deles: o teto sobe na proporção dos pontos próprios.
      t.push({
        cat: "mar",
        teto: 9 - (5 * laudo.ruins.length) / laudo.pontos.length,
        texto: todos ? "Água imprópria para banho no último laudo do IMA"
          : `Água imprópria em ${laudo.ruins.length} de ${laudo.pontos.length} pontos de coleta do IMA`,
      });
    }
    // As baías recebem esgoto e quase sempre têm pontos impróprios: sem laudo, a nota não passa de boa.
    if (!laudo && (praia.baia || praia.lagoa)) t.push({ cat: "mar", teto: 6.5, texto: "Água sem análise do IMA nesta praia" });
    if (ok(v.pressaoDelta) && v.pressaoDelta <= QUEDA_PRESSAO) t.push({ cat: "clima", teto: 10, texto: "Pressão caindo rápido: o tempo pode virar" }); // só avisa
    return t;
  }

  const arredondar = (x) => Math.round(x * 10) / 10;

  /** Nota de uma categoria, ou null se faltar metade dos dados (enganaria mais do que ajudaria). */
  function avaliarCategoria(id, perfil, subs, alertas) {
    const pesos = perfil.pesos[id];
    const fatores = Object.keys(pesos).map((f) => ({ id: f, nome: FATORES[f], peso: pesos[f], sub: subs[f] }));
    const comDado = fatores.filter((f) => f.sub !== null);
    const total = comDado.reduce((s, f) => s + f.peso, 0);
    if (total < 50) return { id, nome: CATEGORIAS[id], nota: null, fatores };
    const media = comDado.reduce((s, f) => s + f.sub * f.peso, 0) / total;
    let valor = media;
    if (id === "clima" || id === "mar") {
      const principais = comDado.filter((f) => f.peso >= PESO_MINIMO_PRINCIPAL);
      const pior = Math.min(...principais.map((f) => f.sub));
      valor = (1 - PESO_PIOR_FATOR) * media + PESO_PIOR_FATOR * pior;
    }
    const tetos = alertas.filter((a) => a.cat === id).map((a) => a.teto);
    return { id, nome: CATEGORIAS[id], nota: Math.min(valor / 10, ...tetos), fatores };
  }

  /**
   * Nota de uma praia para valores já agregados. Devolve null se não der para avaliar o clima.
   * pesosCategoria: {clima, mar, atracoes, acesso} para trocar os pesos do perfil (qualquer escala).
   * movimento: "vazia" ou "cheia" quando a ilha foge do normal da época; qualquer outro valor = normal.
   */
  function avaliar(praia, v, perfilId, pesosCategoria, movimento) {
    const perfil = PERFIS[perfilId] || PERFIS.geral;
    const subs = subnotas(praia, v, perfil);
    const alertas = travas(praia, v, perfil);
    const categorias = {};
    categorias.clima = avaliarCategoria("clima", perfil, subs, alertas);
    if (categorias.clima.nota === null) return null;
    const acesso = BS.estimarAcesso(praia, v.t, categorias.clima.nota, movimento); // dia feio esvazia a praia
    Object.assign(subs, acesso.subs);
    for (const id of ["mar", "atracoes", "acesso"]) categorias[id] = avaliarCategoria(id, perfil, subs, alertas);
    // Praia vazia porque o dia está ruim não é vantagem: o acesso não puxa a nota para cima do clima e do mar.
    const doDia = [categorias.clima.nota, categorias.mar.nota].filter(ok);
    if (categorias.acesso.nota !== null) categorias.acesso.nota = Math.min(categorias.acesso.nota, Math.min(...doDia) + FOLGA);

    const soma = (p) => Object.values(categorias).reduce((s, c) => s + (c.nota === null ? 0 : p[c.id]), 0);
    let pesos = pesosCategoria || perfil.categorias;
    if (!(soma(pesos) > 0)) pesos = perfil.categorias;
    const total = soma(pesos);
    let media = 0;
    for (const c of Object.values(categorias)) {
      c.peso = c.nota === null ? 0 : (100 * pesos[c.id]) / total;
      if (c.nota !== null) media += (c.nota * c.peso) / 100;
    }
    // Só segura a nota quem tem peso: quem zera "mar" não quer ser limitado por ele.
    const essenciais = [categorias.clima, categorias.mar].filter((c) => c.peso > 0);
    const limite = Math.min(...essenciais.map((c) => c.nota + FOLGA));
    const bruta = Math.min(media, limite);
    const nota = Math.min(bruta, ...alertas.map((a) => a.teto));
    for (const c of Object.values(categorias)) if (c.nota !== null) c.nota = arredondar(c.nota);

    return {
      nota: arredondar(nota),
      base: bruta, // desempata praias seguradas pelo mesmo teto
      segurada: media > limite && nota === bruta ? essenciais.reduce((a, b) => (b.nota < a.nota ? b : a)).nome : null,
      categorias,
      fatores: Object.values(categorias).flatMap((c) => c.fatores),
      alertas,
      valores: v,
      acesso,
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
    PERFIS, FATORES, CATEGORIAS, NIVEIS, CURVAS, NIVEIS_MAR, NIVEIS_VENTO,
    curva, alinhamento, partesDaOnda, ondaNaPraia, ventoNaAgua, nivelMar, nivelVento, areiaNoVento, ventoNaPraia, horaNaPraia, agregar, qualidadeDaAgua, avaliar, nivel, montarIntervalos,
  });
})(typeof globalThis !== "undefined" ? globalThis : window);
