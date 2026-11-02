# Analytics: otimização, paridade e carga local

Ensaio de 1º de novembro de 2026, no Mac local. **Nenhuma requisição de teste, alteração de configuração ou implantação em produção.** PostgreSQL 17 descartável, 3 árvores, 60 links, 20 mil eventos históricos e 100 sessões fictícias; mesmo mix, máquina, Host e limites do ensaio anterior. Build Next em modo de produção executado apenas em loopback.

## Resultado

A rodada final aprovou até **300/s** nesta sequência e reprovou em **400/s**. A referência aprovava 250/s e saturava a 300/s. Isso é a faixa observada neste mix HTTP de 45s por etapa, não um limite universal nem uma estimativa de usuários simultâneos. Veja os critérios por endpoint, pois latência pode reprovar antes de haver erros HTTP.

## O que mudou

- `getTimeSeries`: agregação diária no PostgreSQL, preservando conversão UTC → fuso do servidor, limites inclusivos e contagem independente dos períodos sobrepostos. Formatação textual ocorre uma vez por dia agrupado; dias vazios continuam preenchidos na resposta.
- Totais de visualizações e grupos distintos de país/dispositivo/browser são calculados juntos. A combinação com todas as dimensões nulas continua contando como um grupo, como antes.
- Consultas de links, cliques e visitantes são compartilhadas somente dentro de cada requisição autorizada. Nenhum cache de resposta entre requisições, contas ou árvores.
- SQL usa parâmetros para valores e escape do identificador do schema, o mesmo configurado no adapter Prisma. Sem alteração de schema, índices, pool, regras de tracking ou dados existentes.
- A consulta de primeiro colocado foi mantida para preservar a seleção anterior em empates. Rankings, arredondamentos e denominadores dos top-N continuam iguais.

Consultas medidas no PostgreSQL durante a comparação dos handlers (incluem a busca da árvore):

| Resposta | Antes | Depois |
| -------- | ----: | -----: |
| full     |    20 |     12 |
| overview |     9 |      6 |
| views    |     3 |      2 |
| clicks   |     5 |      5 |
| insights |    13 |      6 |

Em 250/s, as consultas da série retornaram **6.801.610 linhas em 2252 chamadas** antes, contra **15.764 linhas em 1126 chamadas** depois. As contagens na API permanecem iguais; o que foi reduzido é a transferência de eventos individuais para o Node.

## Comparação de carga

Referência, aplicação `853555e`:

| Alvo  | Concluídas | Não iniciadas | Erros HTTP | Maior p95 por endpoint | Resultado |
| ----- | ---------: | ------------: | ---------: | ---------------------: | --------- |
| 250/s |      11251 |             0 |      0,00% |               264,5 ms | Aprovado  |
| 300/s |      12602 |           898 |      0,00% |             6.069,0 ms | Reprovado |
| 50/s  |       2250 |             0 |      0,00% |                29,5 ms | Aprovado  |

Versão final, aplicação `d8dfa9e` (o commit `46b76b0` acrescenta instrumentação de teste):

| Alvo  | Concluídas | Não iniciadas | Erros HTTP | Maior p95 por endpoint | Resultado |
| ----- | ---------: | ------------: | ---------: | ---------------------: | --------- |
| 250/s |      11251 |             0 |      0,00% |                18,2 ms | Aprovado  |
| 300/s |      13501 |             0 |      0,00% |                19,5 ms | Aprovado  |
| 400/s |      18001 |             0 |      0,00% |             1.049,7 ms | Reprovado |
| 600/s |      18412 |          8589 |      4,46% |             6.774,9 ms | Reprovado |
| 50/s  |       2251 |             0 |      0,00% |                13,9 ms | Aprovado  |

Mesma carga de 300/s:

| Endpoint           |  p95 antes | p95 depois |
| ------------------ | ---------: | ---------: |
| landing            |    71,0 ms |    14,1 ms |
| tree               |   102,7 ms |    18,3 ms |
| click              | 3.124,6 ms |     9,4 ms |
| trees_api          | 4.149,3 ms |    18,3 ms |
| analytics_overview | 6.061,7 ms |    13,3 ms |
| analytics_full     | 6.069,0 ms |    19,5 ms |

Em 300/s, a redução do pior p95 foi **99,7%**. Iterações não iniciadas passaram de 898 para 0. `dropped_iterations` representa carga que não chegou ao servidor; não é perda de eventos já aceitos.

## Recursos e gargalo restante

| Alvo final | CPU média Node | Event loop ocupado médio | RSS máximo | Conexões SQL ativas médias | Máx. lock waits |
| ---------- | -------------: | -----------------------: | ---------: | -------------------------: | --------------: |
| 250/s      |          77,3% |                    79,0% |  583,0 MiB |                       0,47 |               0 |
| 300/s      |          84,1% |                    82,9% |  581,5 MiB |                       0,45 |               0 |
| 400/s      |         104,9% |                    97,2% |  703,4 MiB |                       0,89 |               0 |
| 600/s      |         109,8% |                    98,3% |  843,8 MiB |                       1,13 |               0 |
| 50/s       |          32,4% |                    76,1% |  549,3 MiB |                       0,00 |               0 |

Referência em 300/s: CPU Node 115,2%, event loop 98,3%, RSS máximo 885,6 MiB. CPU de 100% equivale aproximadamente a um núcleo. Os limites continuam em 10 conexões por pool; foram vistas até 20 conexões totais. A instrumentação não mede diretamente a fila de cada pool, portanto não atribui toda a espera somente ao event loop ou somente ao pool. As etapas reprovadas e as métricas acima delimitam o gargalo restante; não se justifica simplesmente aumentar o banco com base nesses dados.

Em 400/s, o event loop ficou ocupado em média 97,2%, sem lock waits nas amostras. Nos 12 SQLs de maior custo acumulado, o maior tempo médio foi 2,38 ms e o maior tempo individual, 11,60 ms. O perfil final apontou Next/React em 65,5% das amostras ativas inclusivas, analytics em 0,38% e date-fns em 0,15%. São proporções da execução inteira, com categorias sobrepostas, não uma comparação de CPU por requisição. O gargalo restante aponta para processamento/renderização e espera na aplicação/cliente; a formatação de eventos da série deixou de ser um consumidor relevante nesse perfil.

## Houve perda ou diferença de informação?

**Não foi encontrada diferença nos cenários comparados.** Foram 1697 comparações estritas de status e JSON, sem remover campos nem reordenar arrays para acomodar diferenças. Abrangem todas as métricas e a resposta completa, períodos, 6 fusos, DST, ano bissexto, limites ±1 ms, dias sem eventos, dimensões nulas, cidades codificadas/Unicode, links sociais/removidos, rankings, CTR, insights, árvores vazias e autorização 401/403/404/400.

O hash SHA-256 de todos os campos dos **24000 eventos** foi igual antes/depois das leituras: `60e751852afbc4d0ac3a650c376800afcaf0433c712e5ccf41628f7996f776ff`. Um evento novo ficou visível na requisição seguinte. Mantivemos as regras existentes de período, inclusive sobreposição entre atual/anterior e a definição atual de visitante distinto; não houve redefinição dessas métricas.

Na rodada final de carga, os **25014 eventos esperados** das respostas válidas, incluindo aquecimento, coincidiram com o armazenamento por árvore/link em todas as etapas: conciliação exata. Nenhum evento de origem inesperada foi encontrado. Essa auditoria compara quantidades por origem, sem um ID único de requisição; não é prova formal de entrega exatamente uma vez. As comparações de respostas usam dados estáveis; sob novas gravações concorrentes a API continua sem oferecer um snapshot transacional global, como antes.

## Rodadas intermediárias e limites da conclusão

A primeira implementação (`8d69c51`) passou em 250/s; em 300/s reduziu o pior p95 de 6069,0 para 1657,3 ms e os descartes de 898 para 10, mas ainda reprovou os SLOs. Em 400/s, p95 de 5294,3 ms e 1185 descartes. Em 250/s o p95 intermediário foi maior que o da referência (442,5 contra 264,5 ms); não foi ocultada essa regressão. A versão final combina também as contagens de visitantes.

A primeira execução final (`2026-11-02T01-42-54-838Z`) reprovou em 250/s: 1,45% de falhas, 324 descartes e p95 máximo de 4099,3 ms. Os logs registraram recusas de conexão entre o gerador Docker e a porta local e falhas no proxy de locale do Next; a recuperação em 50/s passou. Mantivemos os artefatos e repetimos o mesmo comando. A causa exata das recusas não foi isolada; esse resultado impede tratar a rodada final como garantia de capacidade estável. A tabela principal mostra a repetição identificada abaixo, e não uma média de várias execuções. Máquina, PostgreSQL e gerador compartilham recursos; o teste não mede navegador/LCP, CDN, cold starts nem escala da Vercel.

Na repetição, as etapas de 250/300/400/s não tiveram falhas HTTP; em 600/s também ocorreram recusas de conexão e falhas no proxy local. Portanto, os 4,46% de falhas em 600/s descrevem a saturação do conjunto local, incluindo transporte, e não podem ser atribuídos integralmente ao analytics ou ao banco. A degradação de latência em 400/s já aparece antes dessas falhas.

## Reproduzir e consultar evidências

```sh
npm run test:analytics:local
GATREE_BREAKPOINT_RATES=250,300,400,600 GATREE_BREAKPOINT_DIAGNOSTICS=0 GATREE_K6_CPU_PROFILE=1 npm run load:breakpoint
node tests/load/summarize-breakpoint.mjs reports/load/<timestamp>
node --max-old-space-size=1024 tests/load/summarize-cpu.mjs reports/load/<timestamp>
```

O perfil de CPU precisa dos sourcemaps do exato build testado, antes de outro build. As proporções inclusivas se sobrepõem e o perfil inclui aquecimento/recuperação; não some essas categorias.

Arquivos em `reports/load/` (ignorados pelo Git e pelo deploy):

- Referência: `2026-11-02T01-32-28-883Z`.
- Implementação intermediária: `2026-11-02T01-37-35-917Z`.
- Final com falhas de conexão: `2026-11-02T01-42-54-838Z`.
- Repetição final: `2026-11-02T01-46-12-196Z`.
- Paridade e contagem de queries: `2026-11-02T01-45-45-210Z/analytics-parity.json`.

Cada execução guarda HTML k6, métricas JSON, SQLs, recursos, log do servidor e conciliação de eventos. Servidor e bancos descartáveis são encerrados após o teste. As alterações desta tarefa estão somente no repositório local, sem push ou deploy.
