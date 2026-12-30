export const reportSubject = /\b(?:broncas?|reclamac(?:ao|oes)|ocorrencias?|denuncias?|chamados?|relatos?)\b/;
export const publicTitle = (value, fallback) => (typeof value === 'string' ? value
  .replace(/\b\d{3}\.?\d{3}\.?\d{3}-?\d{2}\b/g, '[dado omitido]')
  .replace(/(?:\(?\d{2}\)?[ -]?)?\b\d{4,5}-\d{4}\b/g, '[dado omitido]')
  .replace(/[\w.+-]+@[\w.-]+\.[a-z]{2,}/gi, '[dado omitido]').trim().slice(0, 180) : '') || fallback;
const reportVerb = /\b(?:cadastrar|cadastro|registrar|registro|abrir|abro|enviar|envio|mandar|mando|fazer|faco|criar|crio|formalizar|protocolar|comunicar|reportar|relatar|reclamar|denunciar)\b/;
const identityWords = /\b(?:anonim\w*|identific\w*|identidade|sigilo|privacidade|login|conta|logad[oa]|logar|cpf|meu nome|minha identidade|meus dados|dados pessoais|me cadastrar|sem cadastro|quem (?:eu )?sou)\b/;
const permissionWords = /\b(?:precis\w*|obrigatori\w*|obrigad[oa]|obrigacao|necessari\w*|exig\w*|pedem|posso|da para|tem que|tenho que|e preciso|sem)\b/;

export function reportParticipationIntent(text) {
  if (!reportSubject.test(text) && !/\b(?:(?:relatar|reportar|comunicar|registrar) (?:um |o )?problema|reclamar|denunciar)\b/.test(text)) return null;
  const submitting = reportVerb.test(text);
  const anonymous = /\banonim\w*\b/.test(text);
  const aliasesOnly = /^(?:broncas?|reclamac(?:ao|oes)|ocorrencias?|denuncias?|chamados?|relatos?)\W+(?:anonim\w*|sem (?:conta|login|cadastro)|com sigilo)[?!. ]*$/.test(text);
  const procedural = /\b(?:como|onde|quero|preciso|gostaria|posso|me ajude|da para)\b/.test(text);
  if (identityWords.test(text) && (aliasesOnly || (submitting && (procedural || permissionWords.test(text))) || (anonymous && permissionWords.test(text)))) return 'reportIdentity';
  if (submitting && procedural && !/\b(?:quant[oa]s|qual (?:e )?o total|consultar|acompanhar)\b/.test(text)) return 'report';
  return null;
}

export function isReportIdentityFollowup(text) {
  const brief = text.replace(/^(?:e |mas )/, '').replace(/[?!. ]+$/, '');
  return identityWords.test(brief) && /^(?:da |tem |preciso |posso |pode |sem |anonim|com |me |meu |minha |cpf|login|identidade|sigilo)/.test(brief)
    && !reportSubject.test(brief)
    && /^(?:(?:[^ ]+) ){0,8}(?:anonim\w*|cpf|identificar|identidade|meu nome|meus dados|login|conta|cadastro|cadastrar|dados pessoais|sigilo|privacidade|logar|logad[oa]|quem (?:eu )?sou)(?: (?:mesmo|tambem|entao))?$/.test(brief);
}

const lightingAsset = /\b(?:postes?|lampadas?|luminarias?|pontos? de (?:iluminacao|luz))\b/;
const lightingFault = /\b(?:apagad[oa]s?|queimad[oa]s?|sem (?:luz|iluminacao)|nao (?:acendem?|funcionam?|(?:esta|estao|ta|tao) (?:funcionando|acendendo|aces[ao]s?))|deix(?:ou|aram) de (?:acender|funcionar))\b/;

export function wantsLightingCount(text) {
  return lightingAsset.test(text) && lightingFault.test(text) && (
    /\b(?:quant[oa]s?|quantidade|numero|total|quantitativo)\b/.test(text)
    || /^(?:(?:e|as|os) )*(?:postes|lampadas|luminarias|pontos de (?:iluminacao|luz))\b/.test(text)
  );
}

const workStatuses = [
  ['stalled', /\b(?:paralisad[oa]s?|parad[oa]s?|suspens[oa]s?|interrompid[oa]s?|travadas?|empacadas?|sem (?:avanco|atividade|movimentacao|sair do lugar)|nao andam?)\b/],
  ['in-progress', /\b(?:em (?:andamento|execucao)|andando|em curso)\b/],
  ['completed', /\b(?:concluid[oa]s?|finalizad[oa]s?|terminad[oa]s?)\b/],
  ['unfinished', /\b(?:inacabad[oa]s?|incomplet[oa]s?)\b/],
  ['planned', /\b(?:previst[oa]s?|planejad[oa]s?|programad[oa]s?)\b/],
  ['tendered', /\b(?:licitad[oa]s?)\b/],
];

export function workStatusIn(text) {
  const matches = workStatuses.flatMap(([id, pattern]) => {
    const match = pattern.exec(text);
    return match ? [{ id, term: match[0], index: match.index }] : [];
  });
  return matches.length === 1 ? matches[0] : null;
}

export function workStatusOnly(text) {
  const cleaned = text.replace(/^(?:e )?(?:(?:as|os|so|somente|apenas|e) )*/, '').replace(/[?!. ]+$/, '');
  const match = workStatusIn(cleaned);
  return match?.term === cleaned ? match.id : null;
}
