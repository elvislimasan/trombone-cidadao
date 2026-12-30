import { reportSubject } from './tomLanguage.js';

const reportForm = { label: 'Abrir formulário de bronca', to: '/mapa?criar_bronca=1' };
const myReports = { label: 'Abrir minhas broncas', to: '/painel-usuario' };
const publicMap = { label: 'Abrir mapa', to: '/mapa' };
const support = { label: 'Falar com a equipe', to: '/contato' };

const guides = {
  workSubtotal: {
    summary: 'Somei os valores informados nas fichas públicas das obras consultadas. Quando falta um valor válido, deixo essa ficha fora da soma. Por isso o subtotal pode ser menor que o investimento total.',
    guidance: 'O valor da ficha não comprova quanto foi pago. Para conferir uma obra, abra a ficha e consulte os documentos disponíveis.',
    actions: [{ label: 'Abrir obras públicas', to: '/obras-publicas' }],
  },
  reportNext: {
    summary: 'Confira no mapa se o problema já tem uma bronca aberta. Se encontrar, abra a ficha para acompanhar as atualizações. Se ainda não houver registro, marque o local e descreva o problema no formulário.',
    actions: [publicMap, reportForm],
  },
  lightingNext: {
    summary: 'Confira no mapa se o poste já tem uma bronca aberta. Se ainda não tiver, abra o formulário, escolha Iluminação pública e selecione o poste no mapa.',
    guidance: 'Depois do envio, acompanhe em Minhas broncas ou guarde o link privado se enviou sem conta.',
    actions: [publicMap, reportForm],
  },
  reportLocation: {
    summary: 'Na etapa Localização da bronca, marque o ponto no mapa. Para usar o GPS, permita a localização nas configurações do app ou do site e volte ao formulário.',
    guidance: 'Se o endereço detectado estiver incorreto, ajuste o marcador antes de continuar. Em ocorrências de iluminação, selecione o poste no mapa.',
    actions: [reportForm],
  },
  reportPhoto: {
    summary: 'Na etapa de fotos e vídeos da bronca, use Tirar Foto ou escolha uma imagem da galeria. Aguarde a imagem aparecer na prévia antes de avançar.',
    actions: [reportForm],
  },
  reportEdit: {
    summary: 'Entre com a conta que enviou a bronca, abra Minhas broncas e selecione Editar. A edição pelo autor está disponível enquanto a bronca aguarda aprovação.',
    guidance: 'Se já foi aprovada e você precisa corrigir uma informação, envie o link da ficha ao suporte.',
    actions: [myReports, support],
  },
  reportDelete: {
    summary: 'Entre com a conta que enviou a bronca, abra Minhas broncas e toque na lixeira da ficha. A plataforma mostra a confirmação antes de excluir.',
    actions: [myReports],
  },
  reportTrack: {
    summary: 'Para acompanhar uma bronca que você enviou com a sua conta, abra Minhas broncas e selecione a ficha para conferir a situação e as atualizações.',
    guidance: 'Se enviou anonimamente, abra o link privado recebido no fim do envio. Broncas públicas também podem ser consultadas no mapa.',
    actions: [myReports, publicMap],
  },
  reportResolution: {
    summary: 'Se você é o autor e a bronca está pendente ou em andamento, abra a ficha e toque em Marcar resolvido quando a opção estiver disponível. Siga as instruções para enviar a atualização.',
    actions: [myReports],
  },
  workFavorite: {
    summary: 'Entre na sua conta, abra a ficha da obra e toque no coração Favoritar. A ficha ficará em Obras favoritas.',
    actions: [{ label: 'Abrir obras públicas', to: '/obras-publicas' }, { label: 'Abrir obras favoritas', to: '/obras-favoritas' }],
  },
  workDocuments: {
    summary: 'Abra a ficha da obra e procure a seção Documentos. Toque no arquivo publicado para abrir. Quando o organizador mostrar as opções Grade e Lista, escolha Lista para ler o nome completo.',
    actions: [{ label: 'Abrir obras públicas', to: '/obras-publicas' }],
  },
  mapLayers: {
    summary: 'Abra o mapa e use o controle de camadas para alternar entre mapa padrão e satélite. Para centralizar na posição atual, use o botão de localização e dê a permissão ao dispositivo.',
    actions: [publicMap],
  },
  accountRecovery: {
    summary: 'Na tela Recuperar senha, informe o e-mail cadastrado e siga o link enviado para criar outra senha. Confira a pasta de spam caso o e-mail demore a aparecer.',
    actions: [{ label: 'Recuperar senha', to: '/recuperar-senha' }],
  },
};

export function usageIntent(text) {
  if (reportSubject.test(text) && !/\b(admin|painel municipal|painel da prefeitura|equipe municipal)\b/.test(text)) {
    if (/\b(?:localizacao|gps|marcador|pino)\b/.test(text) && /\b(?:como|permitir|permite|ativar|ativacao|desativad[oa]|bloquead[oa]|sem|erro|problema|errad[oa])\b/.test(text)) return 'reportLocation';
    if (/\b(?:foto[s]?|video[s]?|galeria)\b/.test(text) && /\b(?:como|adicion\w*|anex\w*|tirar|enviar|colocar)\b/.test(text)) return 'reportPhoto';
    if (/\b(?:editar?|corrigir|alterar|modificar|edicao)\b/.test(text)) return 'reportEdit';
    if (/\b(?:exclu(?:ir|o)|apag(?:ar|o)|remov(?:er|o)|delet(?:ar|o)|exclusao)\b/.test(text)) return 'reportDelete';
    if (/\b(?:marcar (?:(?:a |uma |minha )?bronca )?(?:como )?resolvid[oa]|informar (?:que resolveu|a resolucao)|confirmar (?:a )?resolucao)\b/.test(text)) return 'reportResolution';
    if (/\b(?:como (?:eu )?acompanho|como (?:eu )?acompanhar|acompanhar? (?:a |uma |minha )?bronca|(?:andamento|status) da (?:minha bronca|bronca anonima))\b/.test(text)) return 'reportTrack';
  }
  if (/\b(?:como|onde|quero|posso|consigo)\b/.test(text)
      && /\b(?:favoritar|salvar|marcar como favorita)\b/.test(text) && /\bobras?\b/.test(text)) return 'workFavorite';
  if (/\bobras?\b/.test(text) && /\b(?:arquivos?|documentos?|nome completo)\b/.test(text)
      && /\b(?:como|onde|abrir|baixar|visualizar|ver|lista|nome completo)\b/.test(text)) return 'workDocuments';
  if (/\b(?:mapa|camada|camadas)\b/.test(text) && /\b(?:satelite|mudar (?:a )?camada|trocar (?:o )?tipo do mapa)\b/.test(text)) return 'mapLayers';
  if (/\b(?:esqueci|perdi|recuper(?:ar|o)|redefin(?:ir|o)|reset(?:ar|o))\b/.test(text)
      && /\bsenha\b/.test(text) && !/\b(?:pipa|prefeitura|municipal)\b/.test(text)) return 'accountRecovery';
  return null;
}

export function usageFollowup(query, prior) {
  if (query.context || !['todos', 'guia', 'broncas'].includes(query.topic)) return null;
  const text = query.question.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().trim().replace(/[?!.]+$/, '');
  if (['lighting', 'broncas'].includes(prior?.topic) && /^(?:e )?(?:agora|o que (?:eu )?faco(?: agora)?|como (?:eu )?(?:denuncio|denunciar|registro|registrar)(?: isso)?)$/.test(text)) {
    return prior.topic === 'lighting' ? 'lightingNext' : 'reportNext';
  }
  if (prior?.tool === 'reportSubmission' || (Object.hasOwn(guides, prior?.usage) && /^(report|lighting)/.test(prior.usage))) {
    if (/^(?:e )?(?:como|onde) (?:eu )?(?:acompanho|acompanhar|vejo o andamento)(?: depois| isso| a minha bronca)?$/.test(text)) return 'reportTrack';
    if (/^(?:e )?(?:como (?:eu )?)?(?:anexo|anexar|adiciono|adicionar|envio|enviar) (?:uma? )?(?:fotos?|videos?)$/.test(text)) return 'reportPhoto';
    if (/^(?:e )?(?:como (?:eu )?)?(?:marco|marcar|corrijo|corrigir) (?:o local|a localizacao)$/.test(text)) return 'reportLocation';
  }
  if (!Object.hasOwn(guides, prior?.usage)) return null;
  if (prior.usage === 'reportEdit' && /^(?:e |mas )?(?:(?:se )?(?:ela )?(?:ja )?(?:foi|estiver|esta) aprovada|preciso (?:entrar|fazer login|de conta))$/.test(text)) return 'reportEdit';
  if (prior.usage === 'reportTrack' && /^(?:e |mas )?(?:se )?(?:enviei |foi )?anonim(?:amente|a|o)$/.test(text)) return 'reportTrack';
  if (prior.usage === 'reportLocation' && /^(?:e |mas )?(?:se )?(?:estou )?sem (?:gps|localizacao)$/.test(text)) return 'reportLocation';
  return null;
}

export function usageAnswer(usage) {
  return { ...guides[usage], platformKnowledge: true, knowledgeVersion: 2, scope: { usage } };
}
