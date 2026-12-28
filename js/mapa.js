/*
 * Mapa: relevo próprio (img/, feito por scripts/relevo.py) ou ruas (OpenStreetMap), pinos e fluxo do vento.
 * Quem decide o que cada pino mostra é js/app.js.
 */
(function (raiz) {
  const BS = (raiz.BeachScore = raiz.BeachScore || {});
  /** Vento em qualquer ponto: média das amostras, pesada pelo inverso do quadrado da distância. u para leste, v para norte. */
  BS.ventoEm = function (amostras, lat, lon) {
    let su = 0, sv = 0, sp = 0;
    for (const a of amostras) {
      const dx = (lon - a.lon) * 0.886, dy = lat - a.lat; // cos(27,6°)
      const p = 1 / (dx * dx + dy * dy + 1e-4);
      su += p * a.u; sv += p * a.v; sp += p;
    }
    return { u: su / sp, v: sv / sp };
  };
  /** De velocidade e direção de onde o vento vem para componentes de para onde ele vai. */
  BS.componentes = (vel, dir) => ({ u: -vel * Math.sin((dir * Math.PI) / 180), v: -vel * Math.cos((dir * Math.PI) / 180) });

  if (typeof L === "undefined") return; // nos testes não há navegador

  const LIMITES = [[-27.98, -48.98], [-27.13, -48.12]]; // iguais aos de scripts/relevo.py
  const FONTES_RELEVO = 'Relevo: <a href="https://spacedata.copernicus.eu/">Copernicus DEM</a>, <a href="https://esa-worldcover.org/">ESA WorldCover</a>';
  const LUGARES = [
    ["Centro", -27.5945, -48.548], ["Lagoa da Conceição", -27.556, -48.496, "agua"], ["Lagoa do Peri", -27.728, -48.562, "agua"],
    ["Baía Norte", -27.505, -48.585, "agua"], ["Baía Sul", -27.67, -48.592, "agua"], ["Oceano Atlântico", -27.655, -48.375, "agua"],
    ["Continente", -27.588, -48.603],
  ];

  const escuroDoSistema = matchMedia("(prefers-color-scheme: dark)");
  const temaEscuro = () => (document.documentElement.dataset.theme || (escuroDoSistema.matches ? "dark" : "light")) === "dark";

  const Fluxo = L.Layer.extend({
    initialize(amostras) { this.amostras = amostras; this.ligado = true; this.visivel = true; },
    onAdd(mapa) {
      this.tela = L.DomUtil.create("canvas", "fluxo leaflet-zoom-hide", mapa.getPane("vento"));
      this.tela.setAttribute("aria-hidden", "true");
      this.ctx = this.tela.getContext("2d");
      mapa.on("moveend resize", this.refazer, this);
      this.olho = new IntersectionObserver(([e]) => { this.visivel = e.isIntersecting; this.rodar(); });
      this.olho.observe(mapa.getContainer());
      this.refazer();
    },
    onRemove(mapa) {
      cancelAnimationFrame(this.quadro);
      this.quadro = 0;
      this.olho.disconnect();
      mapa.off("moveend resize", this.refazer, this);
      this.tela.remove();
    },
    mudar(amostras) { this.amostras = amostras; if (this._map) this.refazer(); },
    animar(ligado) { this.ligado = ligado; if (this._map) this.refazer(); },
    refazer() {
      const mapa = this._map, { x: w, y: h } = mapa.getSize(), dpr = Math.min(2, devicePixelRatio || 1);
      L.DomUtil.setPosition(this.tela, mapa.containerPointToLayerPoint([0, 0]));
      this.tela.width = w * dpr; this.tela.height = h * dpr;
      Object.assign(this.tela.style, { width: `${w}px`, height: `${h}px` });
      Object.assign(this.ctx, { strokeStyle: getComputedStyle(this.tela).color, lineWidth: 1.4, lineCap: "round" });
      this.ctx.scale(dpr, dpr);
      // Campo calculado numa malha de 24 px: basta para um vento que varia devagar.
      this.w = w; this.h = h; this.col = Math.ceil(w / 24) + 1;
      this.malha = [];
      for (let y = 0; y <= h + 24; y += 24) for (let x = 0; x < this.col * 24; x += 24) {
        const p = mapa.containerPointToLatLng([x, y]);
        this.malha.push(BS.ventoEm(this.amostras, p.lat, p.lng));
      }
      this.graos = Array.from({ length: Math.min(420, Math.round((w * h) / 1100)) }, () => this.novo(true));
      cancelAnimationFrame(this.quadro);
      this.quadro = 0;
      if (this.ligado) this.rodar();
      else this.parado();
    },
    novo(espalhar) { return { x: Math.random() * this.w, y: Math.random() * this.h, vida: (espalhar ? Math.random() : 1) * 2.6 + 0.6 }; },
    campo(x, y) { return this.malha[Math.floor(y / 24) * this.col + Math.floor(x / 24)]; },
    /** Sem animação: um traço curto por ponto, no sentido do vento. */
    parado() {
      this.ctx.globalAlpha = 0.6;
      for (const g of this.graos.slice(0, this.graos.length / 2)) {
        const c = this.campo(g.x, g.y);
        this.ctx.beginPath(); this.ctx.moveTo(g.x, g.y); this.ctx.lineTo(g.x + c.u * 0.8, g.y - c.v * 0.8); this.ctx.stroke();
      }
      this.ctx.globalAlpha = 1;
    },
    rodar() {
      if (this.quadro || !this.ligado || !this.visivel || !this._map) return;
      let antes = performance.now();
      const passo = (agora) => {
        this.quadro = 0;
        if (!this.visivel || !this.ligado) return;
        const dt = Math.min(0.05, (agora - antes) / 1000);
        antes = agora;
        const { ctx, w, h } = this;
        ctx.globalCompositeOperation = "destination-in";
        ctx.fillStyle = `rgb(0 0 0 / ${Math.exp(-2.6 * dt)})`;
        ctx.fillRect(0, 0, w, h);
        ctx.globalCompositeOperation = "source-over";
        ctx.beginPath();
        this.graos.forEach((g, i) => {
          const c = this.campo(g.x, g.y);
          const x = g.x + c.u * 2.4 * dt, y = g.y - c.v * 2.4 * dt;
          g.vida -= dt;
          if (g.vida <= 0 || x < 0 || y < 0 || x >= w || y >= h) { this.graos[i] = this.novo(); return; }
          ctx.moveTo(g.x, g.y); ctx.lineTo(x, y);
          g.x = x; g.y = y;
        });
        ctx.stroke();
        this.quadro = requestAnimationFrame(passo);
      };
      this.quadro = requestAnimationFrame(passo);
    },
  });

  BS.criarMapa = function (el) {
    const mapa = L.map(el, { zoomSnap: 0.25, scrollWheelZoom: false, minZoom: 9.5, maxZoom: 14, maxBounds: LIMITES, maxBoundsViscosity: 0.9 });
    const urlRelevo = () => `img/relevo-${temaEscuro() ? "escuro" : "claro"}.webp`;
    const relevo = L.imageOverlay(urlRelevo(), LIMITES, { attribution: FONTES_RELEVO, className: "relevo" });
    const lugares = L.layerGroup(LUGARES.map(([nome, lat, lon, tipo]) => L.marker([lat, lon], {
      interactive: false, keyboard: false, pane: "overlayPane",
      icon: L.divIcon({ className: `lugar ${tipo || ""}`, iconSize: [110, 16], html: nome }),
    })));
    const ruas = L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
      maxZoom: 18, attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
    });
    mapa.createPane("vento").style.zIndex = 450; // acima do fundo, abaixo dos pinos
    mapa.getPane("vento").style.pointerEvents = "none";
    const camada = L.layerGroup();
    const fluxo = new Fluxo([]);
    const voce = L.circleMarker([0, 0], { radius: 8, weight: 3, color: "#ffffff", fillColor: "#1b64be", fillOpacity: 1 }).bindTooltip("Você está aqui");

    const vestir = () => {
      el.classList.toggle("escuro", temaEscuro());
      if (!relevo._url.endsWith(urlRelevo())) relevo.setUrl(urlRelevo());
      if (mapa.hasLayer(fluxo)) fluxo.refazer();
    };
    escuroDoSistema.addEventListener("change", vestir);
    new MutationObserver(vestir).observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
    mapa.on("zoomend", () => el.classList.toggle("perto", mapa.getZoom() >= 12.5));

    return {
      leaflet: mapa,
      enquadrar(praias) {
        if (praias.length) mapa.fitBounds(praias.map((p) => [p.lat, p.lon]), { paddingTopLeft: [26, 64], paddingBottomRight: [26, 26], animate: false });
        if (!mapa.hasLayer(camada)) { camada.addTo(mapa); vestir(); }
      },
      /** true = ruas; false = relevo. */
      fundo(comRuas) {
        const [entra, sai] = comRuas ? [[ruas], [relevo, lugares]] : [[relevo, lugares], [ruas]];
        sai.forEach((c) => c.remove());
        entra.forEach((c) => c.addTo(mapa));
        mapa.setMaxZoom(comRuas ? 18 : 14);
      },
      /** pinos: [{praia, el, tamanho, titulo, ordem, aoClicar}] */
      pinos(lista) {
        camada.clearLayers();
        for (const p of lista) {
          L.marker([p.praia.lat, p.praia.lon], {
            icon: L.divIcon({ className: "", iconSize: [p.tamanho, p.tamanho], html: p.el }),
            title: p.titulo, alt: p.titulo, zIndexOffset: p.ordem * 1000, riseOnHover: true,
          }).on("click", p.aoClicar).addTo(camada);
        }
      },
      /** Ponto azul na posição da pessoa; null tira. */
      eu(pos) {
        if (pos) voce.setLatLng([pos.lat, pos.lon]).addTo(mapa); else voce.remove();
      },
      /** amostras: [{lat, lon, u, v}] em km/h; null tira o fluxo do mapa. */
      vento(amostras, animado) {
        if (!amostras || !amostras.length) { fluxo.remove(); return; }
        fluxo.ligado = animado;
        fluxo.mudar(amostras);
        if (!mapa.hasLayer(fluxo)) fluxo.addTo(mapa);
      },
    };
  };
})(globalThis);
