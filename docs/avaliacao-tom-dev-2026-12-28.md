# Avaliação do Tom em desenvolvimento

## Reteste após as correções

A rodada abaixo documenta a versão anterior. No reteste em dev, o Tom passou a responder com o cadastro de pavimentação (319 ruas, 193 sem pavimentação), os pedidos de arborização e o catálogo de espécies. O Legislativo retornou 13 vereadores com mandato atual e os resultados publicados de três matérias da sessão de 23/12/2026. Transporte, turismo e contatos passaram a encaminhar ao Guia da Cidade. Em petições, a resposta explica o vínculo municipal e mantém esse recorte ao comparar assinaturas.

As 18 perguntas adicionais estão no [teste de integração](../tools/validate-tom-platform-dev.mjs). Ele compara as contagens de ruas com a base pública, confere os destinos retornados e testa continuações de petições, mudas e sessões. A disponibilidade de espécies e os números podem mudar à medida que as fontes são atualizadas.

## Avaliação inicial

Floresta (PE), 28/12/2026. Foram 22 perguntas em nove áreas enviadas à função publicada, usando a chave pública. Nas continuações, foi enviado o contexto retornado na resposta anterior. Os trechos abaixo reproduzem o resumo da API. A interface pode abreviar esse texto, especialmente na ação de registrar bronca.

Uma resposta resolveu a pergunta quando forneceu o dado verificável ou o caminho solicitado. Foi parcial quando ajudou, mas omitiu o recorte ou parou antes do destino. Falhou quando trocou de ferramenta ou exigiu informação que o cidadão já tinha dado.

As contagens e os rankings foram conferidos por consultas independentes aos registros públicos de dev. Os destinos foram comparados com as rotas e os fluxos implementados na aplicação. Esta amostra dirigida identifica falhas reproduzíveis, sem estimar a taxa de acerto de todas as conversas.

## Legislativo

**Onde consulto as matérias da Câmara?**

> Use o Radar Legislativo para consultar as informações da Câmara que já foram publicadas no portal.

Destinos oferecidos · `/camara/64`

**Parcial.** Abriu o Radar Legislativo. O atalho para Matérias levaria direto à lista.

**Quem são os vereadores de Floresta?**

> Essa fonte ainda está fora da cobertura do Tom.

Destinos oferecidos · `/camara/64`

**Parcial.** Reconheceu o limite e indicou a Câmara. Faltaram os nomes ou o link direto para Vereadores.

**O que foi votado na última sessão?**

> Qual obra, bronca ou assunto você quer consultar? Informe um nome, bairro ou tema.

**Falhou.** Pediu o assunto de novo. A página de sessões permite procurar a última sessão publicada e sua pauta.

## Ruas

**Onde vejo se minha rua tem pavimentação?**

> Abra uma bronca pública no mapa para ver as atualizações. Se você enviou uma bronca anônima, use o endereço de acompanhamento entregue após o registro.

Destinos oferecidos · `/mapa`, `/abaixo-assinados`

**Falhou.** Indicou broncas e petições. O destino pertinente é o Mapa de Pavimentação.

**Quantas ruas estão cadastradas no mapa de pavimentação?**

> O portal registra 98 obras em Floresta.

**Falhou.** Respondeu com 98 obras. A consulta pública de ruas de Floresta retornou 319 registros.

## Mudas

**Como solicitar uma muda?**

> Para pedir uma informação pública, descreva o registro que procura, indique o período e encaminhe o pedido ao canal oficial do órgão responsável.

**Falhou.** Confundiu o pedido de muda com um pedido de informação pública. O fluxo correto é Adote uma Árvore → Solicitar.

**Onde acompanho meu pedido de adoção de árvore?**

> Qual obra, bronca ou assunto você quer consultar? Informe um nome, bairro ou tema.

**Falhou.** O assunto já estava explícito. O destino correto é Adote uma Árvore → Meus pedidos, com login.

**Quais espécies de mudas estão disponíveis?**

> Qual obra, bronca ou assunto você quer consultar? Informe um nome, bairro ou tema.

**Falhou.** Faltou orientar a consulta de espécies no programa de adoção ou explicar o limite sobre disponibilidade.

## Petições

**Como assinar uma petição?**

> Abra um abaixo-assinado para ler a proposta e ver se ele aceita assinaturas.

Destinos oferecidos · `/abaixo-assinados`

**Resolveu.** Explicou como abrir uma campanha e forneceu a listagem de abaixo-assinados.

**Quantos abaixo-assinados estão abertos?**

> Nenhum registro público corresponde aos filtros consultados. Tente outro termo ou amplie o período.

**Parcial.** O recorte do Tom retornou zero campanhas abertas vinculadas a broncas públicas aprovadas de Floresta. A listagem geral exibia oito abertas. Faltou explicar a diferença de cobertura.

**Qual deles tem mais assinaturas?**

> Qual obra, bronca ou assunto você quer consultar? Informe um nome, bairro ou tema.

**Falhou.** Perdeu o contexto das petições. Cabia esclarecer o conjunto vazio ou oferecer a comparação de campanhas de outro recorte.

## Obras

**Quais obras estão mais tempo atrasada?**

> Entre as obras sem conclusão registrada, estes são os prazos vencidos há mais tempo. “UBS CAETANO 2 - Enfermeiro Dão Almeida” tinha prazo em 16/06/2014 (há 4.578 dias). “UBS Escondidinho” tinha prazo em 16/06/2014 (há 4.578 dias). “Quadra descoberta no bairro DNER” tinha prazo em 15/07/2022 (há 1.627 dias).

**Resolveu.** Os três primeiros prazos coincidiram com o cadastro. As duas UBS empataram em 16/06/2014.

**Qual a mais antiga?**

> Entre as obras com prazo vencido, “UBS CAETANO 2 - Enfermeiro Dão Almeida” tem a data de início real mais antiga registrada: 17/12/2013, há 4.759 dias. Só entram na comparação as fichas com início informado.

**Resolveu.** Preservou o recorte e explicitou o critério de início real. Entre as nove fichas com início informado, a UBS Caetano 2 tinha o mais antigo.

**Qual obra tem o maior valor?**

> “EMPREENDIMENTO MINERAÇÃO SERROTE DA PEDRA PRETA EM FLORESTA-PE” aparece no topo da consulta, com valor cadastrado de R$ 121.000.000,00. As fichas estão em ordem de valor e incluem apenas obras com esse campo preenchido.

**Resolveu.** O primeiro registro e o valor de R$ 121 milhões coincidiram com a ordenação da base.

## Guia

**Onde vejo os horários do transporte no Guia da Cidade?**

> Abra uma bronca pública no mapa para ver as atualizações. Se você enviou uma bronca anônima, use o endereço de acompanhamento entregue após o registro.

Destinos oferecidos · `/mapa`, `/abaixo-assinados`

**Falhou.** Enviou ao mapa de broncas. O Guia da Cidade tem uma área de transporte.

**Quais pontos turísticos posso visitar em Floresta?**

> Qual obra, bronca ou assunto você quer consultar? Informe um nome, bairro ou tema.

**Falhou.** Não apresentou atrações nem encaminhou ao Guia da Cidade, que tem fichas de pontos turísticos.

**Onde encontro o telefone de um estabelecimento?**

> Qual obra, bronca ou assunto você quer consultar? Informe um nome, bairro ou tema.

**Falhou.** O Guia da Cidade e a busca pelo nome seriam um primeiro passo para localizar o contato.

## Broncas

**Quantas broncas no Centro?**

> O portal registra 85 broncas em Floresta, no bairro Centro.

**Resolveu.** A contagem foi confrontada com broncas públicas aprovadas, excluindo duplicatas.

**E no DNER?**

> O portal registra 13 broncas em Floresta, no bairro São Francisco de Assis (DNER).

**Resolveu.** Comparação com o cadastro do bairro São Francisco de Assis (DNER), preservando o assunto anterior.

**Quero registrar uma bronca**

> Informe a rua ou um ponto de referência e descreva o problema. No formulário, confirme a categoria, marque o local e revise a bronca antes do envio.

Destinos oferecidos · `/mapa?criar_bronca=1`

**Resolveu.** A resposta trouxe a ação que abre o formulário de registro.

## Iluminação

**Quantos postes apagados há na cidade?**

> Há 21 postes identificados em Floresta com bronca pública aberta por lâmpada apagada. 24 broncas abertas no total; 3 sem vínculo com um poste cadastrado.

Destinos oferecidos · `/mapa`

**Resolveu.** Conferência por poste distinto nas broncas públicas abertas. Foram 21 identificados, 24 broncas e três sem poste vinculado.

## Transparência

**Como consultar os gastos da prefeitura?**

> O Tom ainda não consulta os pagamentos da prefeitura. Para conferir o gasto, procure as despesas pagas no Portal da Transparência do município e filtre pelo período e pelo objeto.

**Resolveu.** Explicou a limitação e orientou a consultar despesas pagas no Portal da Transparência. A pergunta solicitava o caminho para consultar.

