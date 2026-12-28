# Beach Score

Notas de 0 a 10 para as praias da Ilha de Florianópolis, agora e nos próximos dias, em intervalos de x em x horas.

- Ranking e mapa do horário escolhido, com a explicação de cada nota.
- Grade com todas as praias por horário.
- Três perfis: banho e areia, família com crianças e surf.

## Como abrir

Não precisa instalar nada nem ter chave de API.

- **No computador:** `npm start` e abra <http://localhost:8080>. Abrir o `index.html` com dois cliques também funciona, mas o fundo do mapa pode não carregar.
- **Na internet, de graça:** no GitHub, em *Settings → Pages*, escolha *Deploy from a branch*, a branch principal e a pasta `/ (root)`.

## De onde vêm os dados

| Dado | Fonte | Atualização |
|---|---|---|
| Temperatura, sensação, chuva, nuvens, vento, pressão, UV | [Open-Meteo](https://open-meteo.com/) | Ao abrir a página (cache de 15 min) |
| Ondas e temperatura da água | [Open-Meteo Marine](https://open-meteo.com/en/docs/marine-weather-api) | Ao abrir a página (cache de 15 min) |
| Balneabilidade | [IMA/SC](https://balneabilidade.ima.sc.gov.br/) | GitHub Action diária, que atualiza `data/balneabilidade.js` |

O uso gratuito da Open-Meteo é para fins não comerciais.

A Action só roda depois que o workflow estiver na branch principal. Para atualizar à mão: `npm run balneabilidade`.

## Como a nota é calculada

1. Cada fator recebe uma subnota de 0 a 100 por uma curva.
2. `base` é a média das subnotas, com os pesos do perfil.
3. `nota = 70% base + 30% pior fator principal`, para que um dia de sol a 14 °C não ganhe 8.
4. Riscos limitam o máximo: trovoada 1,5; chuva forte ou rajadas acima de 60 km/h 3; mar agitado ou água imprópria 4; chuva moderada 5.

| Fator | Banho e areia | Família | Surf |
|---|---|---|---|
| Ondas | 20 | 26 | 40 |
| Sensação térmica | 18 | 16 | 8 |
| Chuva | 18 | 17 | 8 |
| Vento | 15 | 14 | 25 |
| Nuvens | 10 | 6 | 3 |
| Temperatura da água | 9 | 8 | 8 |
| Índice UV | 7 | 10 | 4 |
| Tendência da pressão | 3 | 3 | 4 |

Pesos, curvas e limites ficam no início de `js/score.js`. As praias ficam em `js/praias.js`.

## Limitações

- O modelo de ondas tem células de vários quilômetros. A onda em cada praia é estimada pela direção da ondulação, pela direção para a qual a praia olha e por um fator de exposição (`exposicao`) definido à mão, ainda não calibrado com observações.
- O tempo também vem de poucas células para a ilha toda, então praias vizinhas costumam ter o mesmo tempo. O que mais as diferencia é onda, vento e qualidade da água.
- Não há dados de correntes de retorno, águas-vivas, lotação ou trânsito. Siga as bandeiras dos guarda-vidas.

## Desenvolvimento

`npm test` roda os testes do cálculo. O site é HTML, CSS e JavaScript puros, com o [Leaflet](https://leafletjs.com/) incluído em `vendor/`.
