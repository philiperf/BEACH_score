"""
Desenha o fundo do mapa: relevo, cobertura do solo e profundidade do mar, em versão clara e escura.
Só precisa rodar de novo se o desenho mudar. Uso:
    pip install rasterio numpy scipy pillow
    python scripts/relevo.py

Fontes abertas:
- Elevação: Copernicus DEM GLO-30 (ESA/Airbus)
- Cobertura do solo: ESA WorldCover 10 m 2021 v200 (CC BY 4.0)
- Profundidade do mar: Terrain Tiles (Mapzen/AWS; ETOPO1, NOAA), aproximada
"""
import io
import math
import pathlib
import urllib.request

import numpy as np
import rasterio
from PIL import Image
from rasterio.enums import Resampling
from rasterio.transform import from_bounds
from rasterio.vrt import WarpedVRT
from rasterio.warp import transform_bounds
from scipy.ndimage import binary_erosion, gaussian_filter, label, map_coordinates

# Mantenha igual a LIMITES em js/mapa.js.
OESTE, SUL, LESTE, NORTE = -48.98, -27.98, -48.12, -27.13
LARGURA = 3000
DEM = "/vsicurl/https://copernicus-dem-30m.s3.amazonaws.com/Copernicus_DSM_COG_10_S28_00_W049_00_DEM/Copernicus_DSM_COG_10_S28_00_W049_00_DEM.tif"
SOLO = "/vsicurl/https://esa-worldcover.s3.eu-central-1.amazonaws.com/v200/2021/map/ESA_WorldCover_10m_2021_v200_S30W051_Map.tif"
MAR = "https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png"
SAIDA = pathlib.Path(__file__).resolve().parent.parent / "img"

caixa = transform_bounds("EPSG:4326", "EPSG:3857", OESTE, SUL, LESTE, NORTE)
ALTURA = round(LARGURA * (caixa[3] - caixa[1]) / (caixa[2] - caixa[0]))
METROS = (caixa[2] - caixa[0]) / LARGURA * math.cos(math.radians(27.6))  # tamanho real do pixel


def ler(url, escala, metodo):
    w, h = LARGURA * escala, ALTURA * escala
    with rasterio.open(url) as d, WarpedVRT(d, crs="EPSG:3857", transform=from_bounds(*caixa, w, h), width=w, height=h, resampling=metodo) as v:
        return v.read(1)


def profundidade(z=10):
    fx = lambda lon: (lon + 180) / 360 * 2**z
    fy = lambda lat: (1 - math.asinh(math.tan(math.radians(lat))) / math.pi) / 2 * 2**z
    x0, x1, y0, y1 = int(fx(OESTE)), int(fx(LESTE)), int(fy(NORTE)), int(fy(SUL))
    a = np.zeros(((y1 - y0 + 1) * 256, (x1 - x0 + 1) * 256), "f4")
    for x in range(x0, x1 + 1):
        for y in range(y0, y1 + 1):
            with urllib.request.urlopen(MAR.format(z=z, x=x, y=y), timeout=30) as r:
                t = np.asarray(Image.open(io.BytesIO(r.read())).convert("RGB")).astype("f4")
            a[(y - y0) * 256:(y - y0 + 1) * 256, (x - x0) * 256:(x - x0 + 1) * 256] = t[..., 0] * 256 + t[..., 1] + t[..., 2] / 256 - 32768
    a = gaussian_filter(np.clip(-a, 0, 90), 7)  # a fonte é grosseira: só a tendência interessa
    ys = np.linspace((fy(NORTE) - y0) * 256, (fy(SUL) - y0) * 256, ALTURA)
    xs = np.linspace((fx(OESTE) - x0) * 256, (fx(LESTE) - x0) * 256, LARGURA)
    return map_coordinates(a, np.meshgrid(ys, xs, indexing="ij"), order=1, mode="nearest")


def rampa(x, paradas):
    xs = [p[0] for p in paradas]
    cores = np.array([[int(p[1][i:i + 2], 16) for i in (1, 3, 5)] for p in paradas], "f4")
    return np.stack([np.interp(x, xs, cores[:, c]) for c in range(3)], -1).astype("f4")


print(f"{LARGURA}×{ALTURA}, {METROS:.0f} m por pixel")
alt = np.maximum(ler(DEM, 1, Resampling.cubic).astype("f4"), 0)
solo = ler(SOLO, 2, Resampling.nearest)
fracao = lambda *classes: np.isin(solo, classes).astype("f4").reshape(ALTURA, 2, LARGURA, 2).mean((1, 3))
agua = gaussian_filter(fracao(0, 80), 0.6)
mata, campo, cidade, areia, brejo = (gaussian_filter(f, 1.2) for f in (fracao(10, 20), fracao(30, 40), fracao(50), fracao(60), fracao(90, 95)))
fundo = profundidade()

# O modelo mede a copa das árvores e os telhados: suaviza para sobrar a forma dos morros.
liso = gaussian_filter(alt, 1.5)
dy, dx = np.gradient(liso, METROS)


# A ilha fica em destaque e o continente, mais apagado. A erosão corta as pontes, que ligam os dois.
blocos, _ = label(binary_erosion(agua < 0.5, iterations=4))
linha = lambda lat, lon: (int((NORTE - lat) / (NORTE - SUL) * ALTURA), int((lon - OESTE) / (LESTE - OESTE) * LARGURA))
ilha = blocos == blocos[linha(-27.53, -48.47)]
print(f"ilha: {ilha.sum() * METROS**2 / 1e6:.0f} km²")
perto_da_ilha = np.clip(gaussian_filter(ilha.astype("f4"), 6) * 4, 0, 1)
longe = (blocos > 0) & ~ilha
longe[:, linha(0, -48.44)[1]:] = False  # as ilhotas a leste não são continente
continente = np.clip(gaussian_filter(longe.astype("f4"), 6) * 4, 0, 1) * (1 - perto_da_ilha)


def sombra(exagero):
    """Luz de vários lados, com a de noroeste mais forte; 1 = terreno plano."""
    gx, gy = -dx * exagero, dy * exagero * -1
    n = np.sqrt(gx**2 + gy**2 + 1)
    total = 0
    plano = 0
    for azimute, elevacao, peso in ((315, 40, 0.6), (270, 50, 0.15), (0, 50, 0.15), (225, 60, 0.1)):
        a, e = math.radians(azimute), math.radians(elevacao)
        lx, ly, lz = math.sin(a) * math.cos(e), -math.cos(a) * math.cos(e), math.sin(e)
        total = total + peso * np.clip((gx * lx + gy * ly + lz) / n, 0, None)
        plano += peso * lz
    return total / plano


TEMAS = {
    "claro": dict(
        relevo=[(0, "#dfe6cf"), (60, "#cbdab4"), (200, "#aac795"), (400, "#93b585"), (700, "#a9b18f"), (1200, "#d5cfbd")],
        mata="#a5c593", campo="#dbe3bd", cidade="#e6e0d8", areia="#f6e8bf", brejo="#bcd3b4",
        mar=[(0, "#c3e4ea"), (8, "#afd9e5"), (25, "#93c8dc"), (45, "#7ab5d0"), (80, "#619fc0")],
        costa="#ffffff", brilho=0.55, traco="#5d8b9b", exagero=2.2, contraste=0.85, piso=0.5, noite="#3f5f63", apagado="#d9e4dc"),
    "escuro": dict(
        relevo=[(0, "#30443b"), (60, "#365144"), (200, "#416452"), (400, "#527560"), (700, "#61786a"), (1200, "#7b8578")],
        mata="#35584a", campo="#46573f", cidade="#535a5b", areia="#6d6650", brejo="#2b4440",
        mar=[(0, "#1b414e"), (8, "#173946"), (25, "#122e3b"), (45, "#0e2531"), (80, "#0a1c27")],
        costa="#5fa3b3", brilho=0.32, traco="#79aebb", exagero=2.4, contraste=1.1, piso=0.38, noite="#0c1c22", apagado="#1f2f31"),
}
hexa = lambda c: np.array([int(c[i:i + 2], 16) for i in (1, 3, 5)], "f4")
lamina = lambda a, cor, peso: a + (hexa(cor) - a) * peso[..., None]

for nome, t in TEMAS.items():
    terra = rampa(liso, t["relevo"])
    for camada, forca in (("mata", 0.45), ("campo", 0.6), ("brejo", 0.6), ("cidade", 0.75), ("areia", 0.95)):
        terra = lamina(terra, t[camada], locals()[camada] * forca)
    luz = 1 + (sombra(t["exagero"]) - 1) * t["contraste"]
    # Sombra puxada para a cor da noite, nunca preta.
    escuro = np.clip((1 - luz) * 0.9, 0, 1 - t["piso"])
    terra = np.where(luz[..., None] <= 1, lamina(terra, t["noite"], escuro),
                     terra + (255 - terra) * np.clip((luz - 1) * 0.55, 0, 0.6)[..., None])
    terra = lamina(terra, t["apagado"], continente * 0.5)
    mar = rampa(fundo, t["mar"])
    # Água rasa clareia junto à costa.
    perto = np.clip(gaussian_filter(1 - agua, 9) * 1.6, 0, 1) * 0.6 + np.clip(gaussian_filter(1 - agua, 3) * 1.6, 0, 1) * 0.4
    mar = lamina(mar, t["costa"], perto * t["brilho"])
    img = terra * (1 - agua[..., None]) + mar * agua[..., None]
    margem = np.clip(1 - np.abs(agua - 0.5) * 2.2, 0, 1)
    img = lamina(img, t["traco"], margem * 0.55)
    # As bordas somem na cor do fundo do mapa.
    borda = np.minimum.outer(np.minimum(np.arange(ALTURA), np.arange(ALTURA)[::-1]), np.full(LARGURA, 1e9))
    borda = np.minimum(borda, np.minimum(np.arange(LARGURA), np.arange(LARGURA)[::-1])[None, :])
    img = lamina(img, t["mar"][2][1], np.clip(1 - borda / 160, 0, 1) ** 1.5)
    arq = SAIDA / f"relevo-{nome}.webp"
    Image.fromarray(np.clip(img, 0, 255).astype("u1")).save(arq, quality=80, method=6)
    print(arq.name, f"{arq.stat().st_size / 1024:.0f} KB")
