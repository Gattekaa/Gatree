# Resultados iniciais de carga

Execução em **1º de novembro de 2026**, às 21:03 (America/Sao_Paulo). Código-base da aplicação: `43b8688`. A suíte adicionada nesta alteração foi executada sobre esse código.

## Resultado

**Aprovado na carga exercitada.** Smoke local, carga progressiva e smoke de produção passaram em todos os thresholds. A carga principal entregou **4.120 requisições medidas em 170s**, com pico configurado de **50 requisições/s por 30s**, sem requisições descartadas, sem falhas HTTP e com 100% dos checks de status e conteúdo corretos. Não foi procurado o ponto de ruptura.

Os seis requests de aquecimento de cada perfil local ficam fora dos percentis por endpoint. O total da execução principal no k6 é 4.126 requests, incluindo esse aquecimento. O smoke local teve 40 requests medidos e 6 de aquecimento.

## Carga principal: ambiente isolado

| Endpoint           | Requests medidos |     p95 |     p99 | Limite p95 |
| ------------------ | ---------------: | ------: | ------: | ---------: |
| landing            |              824 | 16,3 ms | 25,0 ms |     800 ms |
| tree               |             1236 | 17,1 ms | 24,0 ms |     500 ms |
| click              |              412 | 11,5 ms | 18,5 ms |     300 ms |
| trees_api          |              824 | 18,6 ms | 24,3 ms |     500 ms |
| analytics_overview |              412 | 21,2 ms | 34,2 ms |    1000 ms |
| analytics_full     |              412 | 46,7 ms | 67,3 ms |    1500 ms |

A alocação inicial foi de 30 VUs, com limite de 60. O k6 observou no máximo **2 VUs ativos**; 50 requisições/s não equivalem a 50 usuários simultâneos. Não houve iterações descartadas, e todas as 4.120 iterações planejadas terminaram.

### Verificação no banco e servidor

O banco começou com 20.000 eventos e terminou com **21668**. Foram gravadas **1250 visualizações** e **418 cliques**, exatamente as quantidades esperadas somando os dois perfis locais e seus aquecimentos. O verificador também confirmou zero linhas de erro no log do servidor. Nenhum evento de teste foi gravado nas árvores de produção.

O analytics completo foi o endpoint com maior p95 (46,7 ms), ainda abaixo de seu limite de 1.500 ms. O teste não revelou falhas que exigissem alteração no código da aplicação.

### Ambiente

- Node v24.13.0, Next 16.4.3, k6 1.5.0 e PostgreSQL 17.
- Mac ARM64 com 10 CPUs lógicas e 16 GiB de memória; aplicação, banco e gerador compartilham a máquina.
- Um processo `next start`, pool PostgreSQL de até 10 conexões, papel de runtime CRUD e rate limit SQL habilitado.
- Sessão JWT da conta fictícia: callback real de autenticação e atualização da sessão.
- Massa: 3 árvores, 60 links e 20.000 eventos históricos distribuídos em 14 dias.
- Contêiner temporário, servidor e credenciais locais removidos após a execução.

## Registro histórico: checagem leve já encerrada

A suíte foi posteriormente restrita ao ambiente local. O comando e o perfil de produção foram removidos. Os números abaixo registram somente a checagem que já havia terminado.

Destino: https://gatree.vercel.app. Foram **60 requests medidos em 30s (2/s)**, mais três requests de aquecimento. Apenas landing page, arquivo estático e resposta 401 esperada da API sem autenticação. Todos os checks passaram, sem erros ou descartes.

| Endpoint   | Requests medidos |      p95 |      p99 | Limite p95 |
| ---------- | ---------------: | -------: | -------: | ---------: |
| landing    |               20 | 551,9 ms | 577,5 ms |    1200 ms |
| static     |               20 |  32,3 ms |  43,1 ms |     300 ms |
| auth_guard |               20 | 239,3 ms | 240,7 ms |     700 ms |

Essa checagem confirma funcionamento e latência nessa baixa taxa. **Não demonstra a capacidade máxima de produção**, nem mede a capacidade do banco real sob carga autenticada. A diferença de latência em relação ao teste local envolve outro ambiente e a rede; esses dados não permitem atribuir a diferença a um gargalo específico.

## Artefatos e reprodução

- Local: `reports/load/2026-11-02T00-02-48-615Z/` — relatórios HTML do smoke e da carga, JSON bruto, ambiente, log e conciliação automática em `verification.json`.
- Produção: `reports/load/2026-11-02T00-06-51-367Z-production/` — relatório HTML e JSON do smoke.
- Os relatórios brutos ficam fora do Git; os arquivos produzidos acompanham a execução no workspace.
- [Como executar novamente](load-testing.md).

Este é um teste HTTP com aquecimento, não um teste de navegador ou de LCP. Não cobre cold starts, falhas de provedores, uploads, login OAuth, execução da extensão, tráfego distribuído ou stress prolongado.
