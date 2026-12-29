const fold = word => word.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
const vocabulary = `árvore árvores plantadas plantados plantio mudas catálogo espécies bairros broncas reclamações
postes lâmpadas apagados apagadas queimadas iluminação vereadores vereadoras parlamentares sessão sessões votação votações
transporte ônibus lotações pavimentação pavimentadas pavimentados farmácias estabelecimentos comércio turismo turísticos turísticas
missão missões patrulha patrulhas notícias estatísticas notificações imóveis alugados favoritas favoritos embaixador embaixadores
contato suporte operação pipeiros petições assinaturas obras resolvidas pendentes andamento orçamento projetos município comunidade
arborização prefeitura secretarias demandas configurações cadastro aplicativo senhas campanhas categorias vereadores legislativo
conferência colecionáveis sensoriamento indicadores auditorias moderação planejadas planejados registradas registradas
quantas quantos quantidade período passado passada disponíveis histórico aluguéis locação drogarias restaurantes`.split(/\s+/);

const variants = new Map();
const originals = new Set(vocabulary.map(fold));
function add(variant, word) {
  if (originals.has(variant) || variant.length < 4) return;
  if (!variants.has(variant)) variants.set(variant, word);
  else if (variants.get(variant) !== word) variants.set(variant, null);
}
for (const word of vocabulary) {
  const key = fold(word);
  for (let i = 0; i < key.length; i++) {
    add(key.slice(0, i) + key[i] + key.slice(i), word);
    // Internal omissions only. Endings often distinguish valid Portuguese words.
    if (i > 0 && i < key.length - 1) add(key.slice(0, i) + key.slice(i + 1), word);
    if (i + 1 < key.length) add(key.slice(0, i) + key[i + 1] + key[i] + key.slice(i + 2), word);
  }
}
const informal = new Map(Object.entries({
  qtas: 'quantas', qtos: 'quantos', qnts: 'quantos', qntas: 'quantas', qntsas: 'quantas',
  sesao: 'sessão', misao: 'missão', turisitcos: 'turísticos', notificaoes: 'notificações',
  paralizada: 'paralisada', paralizadas: 'paralisadas',
}));
// Real words and names that also resemble a domain term must keep their meaning.
for (const literal of ['barros', 'seção', 'seções', 'conta', 'contos', 'potes', 'caras', 'apartadas', 'contado', 'porte', 'muda', 'plantas']) variants.delete(fold(literal));

export function interpretTomSpelling(question) {
  // Keep identifiers, quoted titles and explicitly introduced place names literal.
  const parts = question.split(/("[^"]*"|“[^”]*”|https?:\/\/\S+|[\w.+-]+@[\w.-]+|\b(?:rua|avenida|bairro|praça)\s+(?:(?:d[ao]s?|de)\s+)?[\p{L}’-]+(?:\s+\p{Lu}[\p{L}’-]*)*)/gui);
  return parts.map((part, index) => {
    if (index % 2) return part;
    return part.replace(/\bquais barros\b/gi, 'quais bairros')
      .replace(/\bsecao da c[aâ]mara\b/gi, 'sessão da Câmara')
      .replace(/[\p{L}\p{M}\d_-]+/gu, token => {
        const key = fold(token);
        return informal.get(key) || variants.get(key) || token;
      });
  }).join('');
}
