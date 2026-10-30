# Captura de produtos e área de afiliados

A extensão MV3 captura fotos e o título da página de produto aberta pelo usuário na Shopee Brasil ou SHEIN. A captura é iniciada por um clique, não usa a API das lojas e não transmite cookies, senhas ou histórico.

## Instalação inicial

1. Abra `/affiliates` no Gatree e baixe a extensão.
2. Extraia o ZIP, abra `chrome://extensions` ou `edge://extensions` e habilite o Modo do desenvolvedor.
3. Use **Carregar sem compactação** e selecione a pasta `gatree-capture` extraída.
4. Abra um produto, espere a galeria carregar e clique no botão **Importar para o Gatree**, no canto inferior da página. O painel abre e captura o título e as fotos. O ícone da barra do navegador continua disponível como alternativa.
5. Revise o título, selecione até oito fotos e clique em **Revisar no Gatree**. Use **Atualizar fotos** para ler uma galeria que terminou de carregar.
6. Faça login, se necessário, escolha a capa, o link de destino e a árvore, e publique.

Esta distribuição inicial é um ZIP instalável localmente. A publicação na Chrome Web Store exige uma etapa separada de cadastro e revisão; não foi publicada automaticamente.

### Atualizar a versão instalada

A partir da versão **0.4.0**, o popup e o painel flutuante consultam a versão publicada ao abrir e avisam quando há uma atualização, com botão de download e instruções. O ícone na barra também recebe um indicador **↑**. É possível usar **Verificar** para consultar novamente. A primeira atualização para 0.4.0 precisa ser feita manualmente para habilitar esses avisos.

Baixe o ZIP, extraia e substitua os arquivos dentro da pasta já carregada. Clique em **Recarregar** no cartão da extensão em `chrome://extensions` ou `edge://extensions` e recarregue as abas das lojas. A instalação sem compactação continua exigindo essa etapa manual; não há OTA de código ou atualização automática da pasta.

A consulta lê apenas `{ "version": "…" }` de `/downloads/gatree-capture-version.json`, sem cookies ou dados do produto. O resultado fica em `storage.local` por uma hora; falhas aguardam cinco minutos antes de uma nova tentativa automática, e o botão **Verificar** permite tentar antes. Uma falha nessa consulta não bloqueia a captura. O JSON público permite CORS, sem alterar o acesso das APIs autenticadas. Nenhum script remoto é carregado ou executado.

## Rascunhos e links de afiliado

A captura não gera um link de afiliado. A origem capturada é guardada separadamente do endereço de destino, que aceita links da mesma loja, incluindo encurtadores conhecidos da Shopee e SHEIN. O Gatree preserva os parâmetros. Fotos, título e CTA do card usam `/api/click/[id]` para registrar o clique e redirecionar ao destino escolhido.

Nada é publicado ao receber a captura. Os rascunhos pertencem à conta autenticada, persistem no banco e podem ser salvos ou excluídos na área de afiliados. A publicação cria um link e marca o rascunho como publicado na mesma transação: entregas ou cliques repetidos não publicam um segundo card. O usuário pode editar o título, destino, fotos e capa pelo editor da árvore depois da publicação.

## Transferência e permissões

- `activeTab` e `scripting`: leitura temporária da aba após o clique do usuário.
- `storage.session`: guarda até vinte capturas pendentes por até 24 horas enquanto o navegador permanece aberto. Os dados não são sincronizados com a conta do navegador.
- `storage.local`: guarda somente a versão publicada e os horários de consulta, para evitar requisições repetidas.
- Content script em `https://gatree.vercel.app/*`: entrega a captura apenas na rota de afiliados, com UUID e validação da aba criada pela extensão.
- Content scripts nos seis hosts exatos de Shopee e SHEIN declarados no manifest: mostram o menu apenas em páginas de produto. O título e as fotos só são extraídos ao abrir o painel ou atualizar a captura; não há coleta em segundo plano. Isso exige permissão de acesso persistente a essas lojas para o menu aparecer automaticamente.
- O painel usa Shadow DOM, estilos isolados, Escape para fechar e uma opção para ocultar o menu no produto atual. Detecta navegações de SPA sem alterar os scripts ou o histórico da loja.
- Mensagens de envio do menu são aceitas somente da página principal de um produto suportado, com a mesma identidade de produto da captura. Capturas antigas e iframes não podem abrir uma revisão.
- A URL de transferência contém somente um identificador aleatório; título, imagens e dados de produto não vão na query string.
- A captura é removida da extensão após confirmação de persistência pelo Gatree. Fechar o navegador antes da transferência pode perder capturas pendentes.
- Sem permissões `cookies`, `history`, `webRequest` ou `<all_urls>`, sem tokens privados dentro da extensão.
- O servidor autentica, valida propriedade, tamanho, campos e domínios exatos das imagens e lojas. As server actions mantêm a verificação de origem do Next.js. Não foi criado um endpoint CORS aberto para a extensão.
- Rascunhos são privados e a área não deve ser indexada.

## Captura e limitações

Os adaptadores usam JSON-LD Product, galerias específicas das lojas e Open Graph. Há fallback limitado à região visível do produto; o usuário deve conferir as fotos para excluir imagens de outras variações ou recomendações. A extensão não automatiza login, não contorna CAPTCHA e não garante fotos ainda não carregadas. Mudanças no HTML das lojas podem exigir atualizações dos seletores.

A versão inicial conserva URLs das imagens nos CDNs das lojas. Elas podem expirar ou sofrer bloqueio de hotlink; a revisão mostra falhas de carregamento. Não há reupload automático para Blob, R2 ou Imgur. Preço e estoque não são sincronizados nem exibidos como dados atuais.

## Desenvolvimento

Fonte: `extensions/gatree-capture`. Sem dependências de runtime ou scripts remotos. O empacotamento gera as versões clássicas do extrator e do contexto de produto, além dos estilos compartilhados para o widget.

- `npm run extension:package`: gera ícones e `public/downloads/gatree-capture.zip` (usa `sharp` e o utilitário `zip`). O pacote tem uma lista explícita de arquivos; não contém `.env`, código do servidor ou testes.
- `npm test`: testa validação, compatibilidade dos cards antigos, extração em DOMs de teste, vínculo da transferência à aba e expiração/consumo da captura.
- Migração aditiva: `prisma/migrations/20261030010000_affiliate_drafts/migration.sql`.
- A extensão distribuída aponta apenas para a origem de produção. Para outro domínio, atualize juntos `manifest.json`, `background.js`, `bridge.js`, `capture-ui.js` e `updates.js` e gere um novo ZIP.
- Para publicar uma atualização, incremente `manifest.json` e execute `npm run extension:package` antes do deploy. O comando gera o ZIP e o JSON de versão a partir do mesmo manifest.

Os testes com DOMs de exemplo não substituem a validação em páginas reais das lojas com a extensão instalada. Nenhuma sessão de loja é exportada ou reaproveitada pelo servidor.

Referências: [Chrome activeTab](https://developer.chrome.com/docs/extensions/develop/concepts/activeTab), [mensagens entre scripts](https://developer.chrome.com/docs/extensions/develop/concepts/messaging).
