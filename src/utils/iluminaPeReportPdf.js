// PDF da verificação do Ilumina PE. Os números vêm de buildIluminaPeReport.
import { iluminaPeItems } from '../lib/iluminaPeReport.js';
const pdfText = (value) => String(value ?? '').replace(/[–—]/g, '-').replace(/…/g, '...').replace(/[“”]/g, '"').replace(/[‘’]/g, "'").replace(/[^\x20-\x7E\xA0-\xFF\n\r\t]/g, '');
const pct = (part, total) => total ? (part / total * 100).toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 }) + '%' : '-';
const br = (value) => Number(value || 0).toLocaleString('pt-BR');
const dateBr = (value) => value ? value.split('-').reverse().join('/') : '';
const itemsText = (items) => items.length ? items.join(', ') : '-';
const fold = (value) => String(value || '').normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().trim();
const STATES = ['acre', 'alagoas', 'amapa', 'amazonas', 'bahia', 'ceara', 'distrito federal', 'espirito santo', 'goias', 'maranhao', 'mato grosso', 'mato grosso do sul', 'minas gerais', 'para', 'paraiba', 'parana', 'pernambuco', 'piaui', 'rio de janeiro', 'rio grande do norte', 'rio grande do sul', 'rondonia', 'roraima', 'santa catarina', 'sao paulo', 'sergipe', 'tocantins'];

/**
 * Endereço curto para a tabela. O cadastro de postes guarda "Rua X - Bairro -
 * Cidade - Estado" e a solicitação repete o bairro; na tabela da cidade só
 * interessam rua e bairro, uma vez cada.
 */
export function shortAddress(address, neighborhood, { city = '', uf = '' } = {}) {
  const noise = new Set([fold(city), fold(uf), fold(`${city}-${uf}`), fold(`${city}/${uf}`), ...STATES].filter(Boolean));
  const parts = [];
  for (const part of String(address || '').split(/\s+-\s+|,/).map((item) => item.trim()).filter(Boolean)) {
    if (noise.has(fold(part)) || parts.some((kept) => fold(kept) === fold(part))) continue;
    parts.push(part);
  }
  if (neighborhood && !parts.some((part) => fold(part) === fold(neighborhood))) parts.push(neighborhood.trim());
  return parts.join(', ');
}

export async function buildIluminaPePdf({ report, municipality, dateFrom, dateTo, generatedAt = new Date() }) {
  const [{ jsPDF }, tableModule] = await Promise.all([import('jspdf'), import('jspdf-autotable')]);
  const autoTable = typeof tableModule.default === 'function' ? tableModule.default : tableModule.default.default;
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const width = doc.internal.pageSize.getWidth();
  const height = doc.internal.pageSize.getHeight();
  const margin = 14;
  const contentWidth = width - margin * 2;
  const red = [182, 23, 34];
  const ink = [30, 41, 59];
  const muted = [100, 116, 139];
  const city = [municipality.cidade?.name, municipality.cidade?.states?.uf].filter(Boolean).join('/');
  const place = { city: municipality.cidade?.name, uf: municipality.cidade?.states?.uf };
  const period = dateFrom || dateTo ? `Solicitações cadastradas ${dateFrom ? `de ${dateBr(dateFrom)} ` : ''}${dateTo ? `até ${dateBr(dateTo)}` : 'até hoje'}` : 'Todas as solicitações do Ilumina PE';
  const timestamp = generatedAt.toLocaleDateString('pt-BR') + ' às ' + generatedAt.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
  doc.setProperties({ title: `Verificação Ilumina PE - ${municipality.nome}`, subject: 'Verificação da troca por LED', author: municipality.nome, creator: 'Trombone Cidadão' });

  let y = 31;
  const ensureSpace = (space) => { if (y + space > height - 17) { doc.addPage(); y = 31; } };
  const heading = (value) => {
    // Título, texto de apoio, cabeçalho e ao menos duas linhas na mesma página.
    ensureSpace(48);
    doc.setFont('helvetica', 'bold'); doc.setFontSize(11); doc.setTextColor(...ink);
    doc.text(pdfText(value), margin, y); y += 5;
  };
  const paragraph = (value) => {
    doc.setFont('helvetica', 'normal'); doc.setFontSize(8.5); doc.setTextColor(...muted);
    const lines = doc.splitTextToSize(pdfText(value), contentWidth);
    ensureSpace(lines.length * 3.8 + 2);
    doc.text(lines, margin, y); y += lines.length * 3.8 + 2;
  };
  const table = (head, body, options = {}) => {
    autoTable(doc, {
      margin: { left: margin, right: margin, top: 31, bottom: 17 }, startY: y,
      head: [head.map(pdfText)], body: body.map((row) => row.map(pdfText)),
      styles: { font: 'helvetica', fontSize: 8, cellPadding: 1.8, textColor: ink, overflow: 'linebreak', lineColor: [226, 232, 240], lineWidth: 0.1 },
      headStyles: { fillColor: ink, textColor: [255, 255, 255], fontStyle: 'bold', fontSize: 7.5 },
      alternateRowStyles: { fillColor: [248, 250, 252] }, rowPageBreak: 'avoid', showHead: 'everyPage',
      ...options,
    });
    y = doc.lastAutoTable.finalY + 7;
  };

  const { poles, led, pending, reconcile, withoutPole } = report;
  const unconfirmed = pending.length + reconcile.length;
  const metrics = [['Postes no projeto', poles], ['Com LED no inventário', led.length], ['Sem LED confirmado', pending.length], ['A reconciliar', reconcile.length]];
  metrics.forEach(([label, value], index) => {
    const x = margin + index * contentWidth / 4;
    doc.setTextColor(...(index === 2 && value ? red : ink)); doc.setFont('helvetica', 'bold'); doc.setFontSize(17); doc.text(br(value), x, y + 5);
    doc.setTextColor(...muted); doc.setFont('helvetica', 'normal'); doc.setFontSize(8); doc.text(pdfText(label), x, y + 11);
  });
  y += 20;
  paragraph(`${period}. ${br(report.requests)} solicitações, ${br(report.items)} itens da planilha, ${br(poles)} postes distintos. Um poste conta como atualizado quando o inventário registra lâmpada LED; o status da solicitação e o aceso/apagado não bastam.`);
  y += 2;

  heading('Resumo');
  table(['Recorte', 'Postes', 'Do total'], [
    ['Com LED registrado no inventário', br(led.length), pct(led.length, poles)],
    ['Vinculados e sem LED confirmado', br(pending.length), pct(pending.length, poles)],
    ['Sem poste ativo e aprovado para conferir', br(reconcile.length), pct(reconcile.length, poles)],
    ['Sem confirmação de atualização', br(unconfirmed), pct(unconfirmed, poles)],
  ], { columnStyles: { 1: { halign: 'right', cellWidth: 24 }, 2: { halign: 'right', cellWidth: 24 } }, didParseCell: (cell) => { if (cell.section === 'body' && cell.row.index === 3) cell.cell.styles.fontStyle = 'bold'; } });
  if (report.resolvedWithoutLed) paragraph(`${br(report.resolvedWithoutLed)} postes têm solicitação resolvida, mas o inventário ainda não registra LED. Atualize o cadastro do poste ao encerrar o serviço.`);

  if (pending.length) {
    heading('Qualidade do cadastro dos postes sem LED');
    table(['Situação', 'Postes'], [
      ['Sem tipo de lâmpada no inventário', br(report.pendingQuality.noType)],
      ['Com outro tipo de lâmpada (sem conversão registrada)', br(report.pendingQuality.otherType)],
      ['Marcados como apagados', br(report.pendingQuality.off)],
    ], { columnStyles: { 1: { halign: 'right', cellWidth: 24 } } });
    paragraph('Sem tipo de lâmpada não prova que a troca deixou de acontecer: prova que ela não está confirmada no inventário.');
  }
  if (report.pendingStreets.length) {
    heading('Logradouros com mais pendências');
    table(['Logradouro', 'Postes sem LED'], report.pendingStreets.slice(0, 12).map(([street, total]) => [street, br(total)]), { columnStyles: { 1: { halign: 'right', cellWidth: 30 } } });
  }
  if (report.ledPowers.length) {
    heading('Potência dos postes com LED');
    table(['Potência', 'Postes'], report.ledPowers.map(([power, total]) => [power, br(total)]), { columnStyles: { 1: { halign: 'right', cellWidth: 24 } } });
  }
  if (pending.length) {
    heading('Fila de campo e de atualização cadastral');
    table(['Poste', 'Item(ns)', 'Inventário', 'Endereço', 'Solicitação'], pending.map((row) => [row.label, itemsText(row.items), row.inventory, shortAddress(row.address, row.neighborhood, place), row.requestStatus]), {
      columnStyles: { 0: { cellWidth: 30 }, 1: { cellWidth: 18 }, 2: { cellWidth: 32 }, 4: { cellWidth: 26 } },
      didParseCell: (cell) => { if (cell.section === 'body' && cell.column.index === 2 && /apagado/.test(cell.cell.raw)) cell.cell.styles.textColor = red; },
    });
  }
  if (reconcile.length || withoutPole.length) {
    heading('Itens a reconciliar no inventário');
    paragraph('O poste vinculado não está ativo e aprovado no inventário. Antes de abrir nova solicitação, confira renumeração, remoção ou mudança de coordenada.');
    table(['Item(ns)', 'Poste', 'Endereço', 'Protocolo'], [
      ...reconcile.map((row) => [itemsText(row.items), row.pole ? `${row.label} (${row.pole.lighting_status === 'removido' ? 'removido' : 'não aprovado'})` : 'Não encontrado', shortAddress(row.address, row.neighborhood, place), row.protocols.join(', ')]),
      ...withoutPole.map((item) => [itemsText(iluminaPeItems(item.reference_point)), 'Sem poste vinculado', shortAddress(item.address, item.neighborhood, place), item.protocol || '']),
    ], { columnStyles: { 0: { cellWidth: 20 }, 1: { cellWidth: 44 }, 3: { cellWidth: 34 } } });
  }

  const pages = doc.getNumberOfPages();
  for (let page = 1; page <= pages; page++) {
    doc.setPage(page);
    doc.setFillColor(...red); doc.rect(0, 0, width, 3, 'F');
    doc.setFont('helvetica', 'bold'); doc.setFontSize(14); doc.setTextColor(...ink); doc.text('Verificação Ilumina PE', margin, 14);
    doc.setFont('helvetica', 'normal'); doc.setFontSize(8.5); doc.setTextColor(...muted);
    doc.text(pdfText([municipality.nome, city].filter(Boolean).join(' · ')), margin, 20);
    doc.setDrawColor(226, 232, 240); doc.line(margin, 24, width - margin, 24);
    doc.setFontSize(7.5);
    doc.text(pdfText(`Gerado em ${timestamp} pelo Trombone Cidadão`), margin, height - 9);
    doc.text(`Página ${page} de ${pages}`, width - margin, height - 9, { align: 'right' });
  }
  return doc;
}

export async function downloadIluminaPePdf(options) {
  const doc = await buildIluminaPePdf(options);
  const name = `ilumina_pe_${options.municipality.cidade?.name || 'municipio'}_${new Date().toISOString().slice(0, 10)}`.replace(/[^a-zA-Z0-9_-]/g, '_');
  doc.save(`${name}.pdf`);
}
