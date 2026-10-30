# Importação de produtos da Shopee

O editor mantém a URL colada pelo usuário, inclusive links curtos e parâmetros de afiliado. A consulta de fotos não gera nem substitui links de afiliado.

## Fontes de imagens

1. Metadados públicos da página e identificadores `image_ids`, quando disponíveis.
2. Open API de Afiliados da Shopee para links comuns sem imagens nos metadados. O Gatree identifica `shopId` e `itemId` na URL e consulta `productOfferV2` pelo produto exato.

A Open API fornece a imagem de capa em `imageUrl`; essa consulta não fornece a galeria completa da página. As fotos encontradas passam pela mesma validação de domínio e disponibilidade antes de serem oferecidas no editor.

Links curtos são resolvidos somente em hosts Shopee permitidos. Quando um redirecionamento revela o produto, os seus IDs podem ser usados pela API; o endereço salvo continua sendo o original. Um link que exigir login antes de revelar o produto pode não ser resolvido.

## Configuração em produção

Solicite acesso à Open API no [Portal de Afiliados da Shopee](https://affiliate.shopee.com.br/open_api). A consulta depende da aprovação e das credenciais fornecidas pela Shopee.

No projeto `gatree` da Vercel, adicione como **Secret**, somente em **Production**:

```dotenv
SHOPEE_AFFILIATE_APP_ID=""
SHOPEE_AFFILIATE_SECRET=""
```

Não use o prefixo `NEXT_PUBLIC_`, não coloque as chaves no código e não envie o Secret pelo chat. Faça um novo deploy após configurar as variáveis.

O endpoint e o formato da assinatura SHA256 seguem o [Explorer oficial](https://open-api.affiliate.shopee.com.br/explorer/v2). A assinatura é calculada sobre o corpo JSON exato enviado. As credenciais só são transmitidas ao endpoint fixo da API, sem seguir redirecionamentos.

## Limitações e validação

Sem credenciais, o fluxo existente de metadados continua disponível. Quando faltar uma foto e a consulta depender da API, o editor informa que a integração está pendente. Produtos fora do catálogo, falhas do serviço e limites de consultas têm respostas distintas.

Não há automação de login, leitura de cookies pessoais ou tentativa de contornar verificações de acesso da Shopee.

Os testes usam respostas simuladas para verificar consulta por IDs, assinatura, limites de resposta, rejeição de imagens externas e preservação do link original. A consulta autenticada real precisa ser validada após configurar o acesso à API; passar os testes locais não confirma a aprovação da conta nem a presença de um produto no catálogo.
