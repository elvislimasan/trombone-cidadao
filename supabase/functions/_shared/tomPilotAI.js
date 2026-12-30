import { tomOriginAllowed } from './tomCivic.js';
import { createTomInterpreter } from './tomGemini.js';

// Build a synthetic prompt using a closed vocabulary. Unknown words, names,
// identifiers and context are kept out of the provider and the cache.
const concepts = [
  ['quanto', 'quanto quantos quantas quantidade numero total'],
  ['valor', 'valor valores dinheiro grana verba montante investimento investimentos custa custam custo custos orcamento'],
  ['média', 'media medio'],
  ['obras', 'obra obras empreendimento empreendimentos construcao construcoes reformas infraestrutura'],
  ['reclamações', 'queixa queixas reclama reclamam reclamacoes problemas broncas relatos denuncias'],
  ['tempo', 'tempo demora demoram dias horas prazo levam'],
  ['resolução', 'solucao resolver resolucao resolvidas resolvem solucionar solucionadas resolvido'],
  ['mais', 'mais maior maiores lidera'],
  ['local', 'lugar lugares bairro bairros regiao regioes concentra concentram onde'],
  ['vereadores', 'parlamentar parlamentares vereadores vereanca legisladores edis representantes cadeiras'],
  ['Câmara', 'camara legislativo legislativa parlamento'],
  ['votação', 'votacao votaram votado decidido decidiram deliberado aprovaram aprovado sessao reuniao'],
  ['recente', 'ultima ultimo novas novos recente recentes ultimas ultimos'],
  ['muda', 'muda mudas plantinha plantinhas arvore arvorezinha plantar plantio'],
  ['pedido', 'pedir quero consigo solicitar ganhar adotar encomendar receber'],
  ['vias', 'vias ruas logradouros estradas'],
  ['sem', 'sem faltam falta carecem'],
  ['pavimentação', 'asfalto asfaltamento calcamento pavimentacao pavimentadas asfaltadas'],
  ['notícias', 'jornal noticias manchetes reportagens novidades noticiario'],
  ['aluguel', 'aluguel alugueis locacao locados alugados arrendados'],
  ['imóveis', 'casas predios imoveis imovel edificios'],
  ['farmácias', 'farmacias drogarias remedios medicamentos'],
  ['recuperar acesso', 'restauro recuperar recobrar esqueci perdi restaurar redefinir'],
  ['conta', 'conta cadastro login acesso credencial'],
];
const filler = new Set(('a o as os de da das do dos e em no na nos nas se ao aos para pra com por pelo pela ' +
  'eu uma um que qual quais quem como tem ha ai me diz diga mostre saber gostaria queria voce pode ' +
  'floresta cidade municipio municipal publica publicas publico publicos aqui pessoal dar vejo encontro ' +
  'estao esta ainda ficam foi sao ocupa ocupam casa calcada minha meu mes tom envolvida envolvido').split(' '));
const vocabulary = new Map();
for (const [label, words] of concepts) {
  for (const word of words.split(' ')) vocabulary.set(word, label);
}

const requirements = {
  workSum: ['obras', 'valor'],
  workAverage: ['obras', 'valor', 'média'],
  reportDuration: ['reclamações', 'tempo', 'resolução'],
  reportAreas: ['reclamações', 'local', 'mais'],
  members: ['vereadores'],
  sessions: ['votação', 'recente'],
  adopt: ['muda', 'pedido'],
  streets: ['vias', 'sem', 'pavimentação', 'quanto'],
  latestNews: ['notícias', 'recente'],
  rentals: ['aluguel', 'imóveis', 'valor'],
  pharmacies: ['farmácias', 'local'],
  password: ['conta', 'recuperar acesso'],
};

function syntheticQuestion(question) {
  const text = question.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
  if (text.length > 180 || /[^a-z ,?!]/.test(text)) return null;
  const selected = new Set();
  for (const word of text.split(/[ ,?!]+/)) {
    if (!word || filler.has(word)) continue;
    const concept = vocabulary.get(word);
    if (!concept) return null;
    selected.add(concept);
  }
  if (selected.size < 2 || selected.size > 6) return null;
  const labels = concepts.map(([label]) => label).filter(label => selected.has(label));
  const allowed = Object.keys(requirements).filter(key => {
    const [subject, ...details] = requirements[key];
    return selected.has(subject) && (!details.length || details.some(label => selected.has(label)));
  });
  if (!allowed.length) return null;
  const prompt = 'Escolha a consulta equivalente a estes conceitos ou clarify se faltar informação. ' + labels.join(', ');
  return { prompt, allowed };
}

export function createPilotAI({ supabaseUrl, apiKey, reserve, fetcher = fetch, onUsage = () => {} }) {
  if (!tomOriginAllowed(supabaseUrl, null) || !apiKey) return undefined;
  const interpret = createTomInterpreter({ apiKey, model: 'gemini-3.1-flash-lite', reserve, fetcher, onUsage });
  const cache = new Map();
  let retryAt = 0;
  return async question => {
    const selection = syntheticQuestion(question);
    if (!selection) return null;
    const { prompt: sample, allowed } = selection;
    const cached = cache.get(sample);
    if (cached && cached.expires > Date.now()) return cached.result;
    if (Date.now() < retryAt) return null;
    const result = interpret(sample, null).then(parsed => {
      if (!parsed) {
        cache.delete(sample);
        retryAt = Date.now() + 60_000;
      }
      if (parsed?.status !== '' || parsed?.term !== '' || !allowed.includes(parsed.topic)) return null;
      return { topic: parsed.topic, status: '', term: '' };
    }).catch(() => {
      cache.delete(sample);
      retryAt = Date.now() + 60_000;
      return null;
    });
    if (cache.size >= 100) cache.delete(cache.keys().next().value);
    cache.set(sample, { result, expires: Date.now() + 3600_000 });
    return result;
  };
}
