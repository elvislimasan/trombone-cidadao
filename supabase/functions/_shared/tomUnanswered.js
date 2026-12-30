const commonWords = new Set(`
  a ao as com como da das de do dos e ela elas em entre esse essa existe existem foi foram ha me na nas
  nao no nos o onde os ou para pela pelo por posso pra preciso quais qual quando quanta quantas quanto
  quantos que quem quero se sem ser tem todo todos um uma voce ontem hoje mes ano ultima ultimo mais
  abertas abertos fechadas frequencia horario horarios dias novo nova proximos proximas fazer feito
  cadastrar conferir consultar conseguir contar enviar listar pedir relatar resolver saber ver
  numero numeros quantidade total soma media percentual porcentagem valor valores custo custos
  maior menor menos mensal mensais mensalmente anual anuais dia semana semanas meses anos
  neste nesta nesse nessa passado passada ultimos ultimas atualmente ainda ja
  esta estao sao ficam ficaram deixou deixaram funcionar funcionando funciona funcionam precisa precisam necessita necessitam
  possui possuem falta faltam registradas cadastradas ativas inativas municipais estaduais federais
  concluidas previstas licitadas inacabadas atrasadas vencidas vigentes dentro prazo
`.trim().split(/\s+/));

const civicWords = new Set(`
  floresta trombone cidadao cidade municipio prefeitura municipal estado governo secretaria secretarias
  administracao app aplicativo site portal conta acesso formulario ouvidoria protocolo transparencia
  informacao atendimento dados servico servicos publico publicos publica publicas
  bronca broncas reclamacao reclamacoes ocorrencia ocorrencias denuncia denuncias reincidencia reincidencias
  anonimo anonima andamento aberto aberta pendente pendentes resolvida resolvidas resolucao aprovacao
  obra obras reforma reformas construcao construcoes paradas paralisadas inauguracao cronograma
  contrato contratos licitacao licitacoes empenho empenhos pagamento pagamentos orcamento gastos despesa despesas
  gasto gasta gastou gastando paga pagou pago pagos pagando custa custam custou investiu investe
  investimento investimentos investido verba recursos repasse repasses arrecadacao folha salarios servidores
  alugueis locacao locacoes alugado alugados locado locados predios
  rua ruas avenida bairro bairros calcamento asfalto pavimentacao buraco buracos transito transporte
  onibus lotacao lotacoes terminal passagem tarifas rota rotas linhas ponto escolares escolar
  lixo esgoto vazamento coleta residuos reciclagem limpeza urbana saneamento drenagem enchentes
  iluminacao postes poste lampada lampadas apagadas apagados troca manutencao energia agua abastecimento
  luminaria luminarias luz luzes acende acendem acender acesa acesas apagada apagado queimada queimadas
  queimado queimados defeito defeitos reparo reparos conserto substituicao substituidas instaladas
  pracas quadras bibliotecas vias calcadas estradas pontes academias quantitativo acendendo
  cisterna cisternas pipeiros arvores arvore arborizacao muda mudas poda plantio adocao agricultura
  camara vereador vereadores legislativo sessao sessoes voto votos votacao votacoes nominais
  projeto projetos lei leis pauta expediente aprovadas rejeitadas diario oficial
  peticao peticoes assinatura assinaturas abaixo assinado noticias mapa mapas patrulha patrulhas
  edital editais concurso concursos inscricao inscricoes vagas emprego trabalho cursos curso
  escola escolas creche creches matricula matriculas educacao merenda estudantes selecao selecoes
  beneficio beneficios cadunico social cadastro cadastramento bolsa familia desconto isencao auxilio
  iptu itbi iss imposto impostos taxa taxas alvara licenca licencas comercio empresa
  saude unidade unidades hospital hospitais exames consulta consultas vacina vacinas vacinacao
  medicamentos farmacia farmacias basica esporte cultura turismo feira feiras evento eventos
  imovel imoveis moradia aluguel terreno terrenos habitacao pessoas idoso idosa idosos inclusao
`.trim().split(/\s+/));

const examples = {
  obras: 'Quantas obras estão paralisadas em Floresta?',
  broncas: 'Quantas broncas de iluminação estão abertas?',
  peticoes: 'Quantas petições estão abertas em Floresta?',
  guia: 'Como acompanho uma bronca?',
  todos: 'Quantos postes estão apagados em Floresta?',
};

export function unansweredSample(question) {
  const text = question.normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase();
  // Skip volunteered personal details and never copy arbitrary text into telemetry.
  if (/@|https?:|www\.|\d[\d ().-]{6,}\d|\b(?:cpf|rg|meu nome|me chamo|meu telefone|meu endereco|meu celular|meu contato|meu email|meu pix|senha|prontuario|moro na|moro no)\b/.test(text)) return null;
  const tokens = text.match(/[\p{L}\p{N}]+/gu) || [];
  if (!tokens.some(token => civicWords.has(token))) return null;
  const words = [];
  for (const token of tokens) {
    const word = civicWords.has(token) || commonWords.has(token) ? token : '…';
    if (word !== '…' || words.at(-1) !== '…') words.push(word);
  }
  const sample = words.join(' ');
  return sample.length <= 240 ? sample : sample.slice(0, 240).replace(/ \S*$/, '');
}

export function tomRephraseGuidance(topic) {
  return `Faça uma pergunta direta por vez. Inclua o assunto e, se fizer diferença, o bairro ou o período. Por exemplo, “${examples[topic]}”`;
}
