// Verificação de uma licitação do Ilumina PE.
//
// Cada solicitação `ilumina_pe` aponta para um poste. O relatório não pergunta
// se a solicitação foi encerrada: pergunta se o inventário confirma a troca,
// ou seja, se o poste está cadastrado com lâmpada LED. Foi essa a leitura do
// relatório de produção de 24/11/2026 (docs/RELATORIO_ILUMINA_PE_PRODUCAO_2026-11-24.md),
// que antes saía de consultas manuais.
import { normalizeLampType } from './lightingCatalog.js';
import { REPORT_STATUSES } from './municipalReports.js';

export const ILUMINA_PE_ISSUE_TYPE = 'ilumina_pe';
const BATCH = 500;
const POLE_BATCH = 150;
const REPORT_FIELDS = 'id,protocol,title,status,pole_id,reference_point,address,neighborhood,description,created_at';
const POLE_FIELDS = 'id,identifier,plate,address,lamp_type,lamp_power_w,lighting_status,validation_status';

/** Itens da planilha, lidos do ponto de referência gravado pelo importador. */
export function iluminaPeItems(referencePoint) {
  const match = String(referencePoint || '').match(/\bite(?:m|ns)\s+([\d,\se]+)/i);
  return match ? match[1].split(/[,\se]+/).map(Number).filter(Number.isFinite).filter(Boolean) : [];
}

/**
 * Luminárias LED previstas na solicitação.
 *
 * A planilha não tem coluna de quantidade de pontos: ela vem na potência
 * ("4x(150)"), e o importador a escreveu na descrição, uma frase por serviço:
 * "Troca de ... por 4 luminárias LED de 150 W cada, conforme o projeto
 * Ilumina PE (itens 111, 112 da planilha)." Cada item da frase leva essa
 * quantidade. Sem frase reconhecível, conta uma por item (ou uma no total).
 */
export function iluminaPeLamps(description, referencePoint) {
  let total = 0;
  for (const sentence of String(description || '').split(/\n+|(?<=planilha\)\.)\s+/)) {
    const lamps = sentence.match(/\bpor\s+(?:(\d+)\s+lumin[aá]rias|lumin[aá]ria)\s+LED/i);
    if (!lamps) continue;
    total += Number(lamps[1] || 1) * Math.max(1, iluminaPeItems(sentence.replace(/^.*?\(/, '(')).length);
  }
  return total || Math.max(1, iluminaPeItems(referencePoint).length);
}

const isOff = (pole) => ['apagado', 'manutencao'].includes(pole.lighting_status);
const poleLabel = (pole) => String(pole?.identifier || pole?.plate || '').trim();
const statusLabel = (value) => REPORT_STATUSES.find(([id]) => id === value)?.[1] || value || 'Não informado';

/** Situação do poste no inventário: `led`, `pending` ou `reconcile`. */
export function classifyIluminaPePole(pole) {
  if (!pole || pole.validation_status !== 'approved' || pole.lighting_status === 'removido') return 'reconcile';
  return normalizeLampType(pole.lamp_type) === 'LED' ? 'led' : 'pending';
}

function inventoryLabel(pole) {
  const type = normalizeLampType(pole.lamp_type);
  const lamp = type ? `${type}${pole.lamp_power_w ? `, ${pole.lamp_power_w} W` : ''}` : 'Sem tipo';
  // is_broken não serve: a migração 089 o liga enquanto houver solicitação aberta
  // no poste, e a própria solicitação do Ilumina PE conta. Só o status diz se está apagado.
  const off = isOff(pole);
  return off ? `${lamp}; apagado` : lamp;
}

/** Junta solicitações por poste e calcula os quadros do relatório. */
export function buildIluminaPeReport(reports, poles) {
  const poleById = new Map(poles.map((pole) => [pole.id, pole]));
  const byPole = new Map();
  const withoutPole = [];
  for (const report of reports) {
    if (report.pole_id == null) { withoutPole.push(report); continue; }
    const key = report.pole_id;
    if (!byPole.has(key)) byPole.set(key, []);
    byPole.get(key).push(report);
  }
  const rows = [...byPole.entries()].map(([poleId, items]) => {
    const pole = poleById.get(poleId) || null;
    const situation = classifyIluminaPePole(pole);
    const pdfItems = [...new Set(items.flatMap((item) => iluminaPeItems(item.reference_point)))].sort((a, b) => a - b);
    return {
      poleId, pole, situation, items: pdfItems,
      lamps: items.reduce((sum, item) => sum + iluminaPeLamps(item.description, item.reference_point), 0),
      label: poleLabel(pole) || `Poste ${poleId}`,
      address: pole?.address || items[0].address || '',
      neighborhood: items[0].neighborhood || '',
      inventory: pole ? inventoryLabel(pole) : 'Não encontrado',
      off: Boolean(pole && isOff(pole)),
      protocols: items.map((item) => item.protocol).filter(Boolean),
      requestStatus: [...new Set(items.map((item) => statusLabel(item.status)))].join(', '),
    };
  }).sort((a, b) => (a.items[0] ?? Infinity) - (b.items[0] ?? Infinity) || a.label.localeCompare(b.label, 'pt-BR'));

  const led = rows.filter((row) => row.situation === 'led');
  const pending = rows.filter((row) => row.situation === 'pending');
  const reconcile = rows.filter((row) => row.situation === 'reconcile');
  const count = (list, test) => list.filter(test).length;
  const powers = new Map();
  for (const row of led) {
    const key = row.pole.lamp_power_w ? `${row.pole.lamp_power_w} W` : 'Sem potência';
    powers.set(key, (powers.get(key) || 0) + 1);
  }
  // O cadastro grafa a mesma rua com e sem acento ("Antônio"/"Antonio") e
  // abreviada ("Av."). Agrupa pela forma dobrada e mostra a primeira grafia.
  const streets = new Map();
  for (const row of pending) {
    const street = String(row.address || 'Sem endereço').split(/,|\s-\s/)[0].trim() || 'Sem endereço';
    const key = street.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/^av\.?\s/, 'avenida ').replace(/^r\.?\s/, 'rua ').replace(/\s+/g, ' ');
    const current = streets.get(key) || { name: street, total: 0 };
    streets.set(key, { ...current, total: current.total + 1 });
  }
  const lampsOf = (list) => list.reduce((sum, row) => sum + row.lamps, 0);
  const withoutPoleLamps = withoutPole.reduce((sum, item) => sum + iluminaPeLamps(item.description, item.reference_point), 0);
  return {
    requests: reports.length,
    lamps: {
      planned: lampsOf(rows) + withoutPoleLamps,
      atLedPoles: lampsOf(led),
      atUnconfirmedPoles: lampsOf(pending) + lampsOf(reconcile),
      withoutPole: withoutPoleLamps,
    },
    items: new Set(reports.flatMap((report) => iluminaPeItems(report.reference_point))).size,
    poles: rows.length,
    led, pending, reconcile, withoutPole,
    pendingQuality: {
      noType: count(pending, (row) => !normalizeLampType(row.pole.lamp_type)),
      otherType: count(pending, (row) => Boolean(normalizeLampType(row.pole.lamp_type))),
      off: count(pending, (row) => row.off),
    },
    ledPowers: [...powers.entries()].sort((a, b) => b[1] - a[1]),
    pendingStreets: [...streets.values()].map(({ name, total }) => [name, total]).filter(([, total]) => total > 1).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'pt-BR')),
    resolvedWithoutLed: count(pending, (row) => /Resolvida/.test(row.requestStatus)),
  };
}

/** Lê as solicitações do Ilumina PE da cidade e os postes vinculados. */
export async function loadIluminaPeReport(client, { cityId, dateFrom, dateTo }) {
  const reports = [];
  for (let from = 0; ; from += BATCH) {
    let request = client.from('reports').select(REPORT_FIELDS)
      .eq('city_id', cityId).eq('category_id', 'iluminacao').eq('issue_type', ILUMINA_PE_ISSUE_TYPE)
      .order('created_at').order('id').range(from, from + BATCH - 1);
    if (dateFrom) request = request.gte('created_at', new Date(`${dateFrom}T00:00:00`).toISOString());
    if (dateTo) {
      const end = new Date(`${dateTo}T00:00:00`);
      end.setDate(end.getDate() + 1);
      request = request.lt('created_at', end.toISOString());
    }
    const { data, error } = await request;
    if (error) throw error;
    reports.push(...(data || []));
    if ((data || []).length < BATCH) break;
  }
  const ids = [...new Set(reports.map((report) => report.pole_id).filter((id) => id != null))];
  const poles = [];
  for (let start = 0; start < ids.length; start += POLE_BATCH) {
    const { data, error } = await client.from('poles').select(POLE_FIELDS)
      .eq('city_id', cityId).in('id', ids.slice(start, start + POLE_BATCH));
    if (error) throw error;
    poles.push(...(data || []));
  }
  return buildIluminaPeReport(reports, poles);
}
