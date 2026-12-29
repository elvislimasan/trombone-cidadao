// PDF da verificação do Ilumina PE. Os números vêm de buildIluminaPeReport.
import { iluminaPeItems, iluminaPeLamps } from '../lib/iluminaPeReport.js';
const itemsText = (items) => items.length ? items.join(', ') : '-';
const pdfText = (value) => String(value ?? '').replace(/[–—]/g, '-').replace(/…/g, '...').replace(/[“”]/g, '"').replace(/[‘’]/g, "'").replace(/[^\x20-\x7E\xA0-\xFF\n\r\t]/g, '');
const br = (value) => Number(value || 0).toLocaleString('pt-BR');
const dateBr = (value) => value ? value.split('-').reverse().join('/') : '';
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

  const { poles, led, pending, reconcile, withoutPole, lamps } = report;
  const unconfirmedPoles = [...pending, ...reconcile];
  const metricRow = (metrics) => {
    metrics.forEach(([label, value, color], index) => {
      const x = margin + index * contentWidth / 3;
      doc.setTextColor(...color); doc.setFont('helvetica', 'bold'); doc.setFontSize(20); doc.text(br(value), x, y + 6);
      doc.setTextColor(...muted); doc.setFont('helvetica', 'normal'); doc.setFontSize(8.5); doc.text(pdfText(label), x, y + 12);
    });
    y += 18;
  };
  metricRow([['Postes vinculados', poles, ink], ['Postes com registro de LED', led.length, ink], ['Postes sem confirmação de LED', unconfirmedPoles.length, unconfirmedPoles.length ? red : ink]]);
  metricRow([['Lâmpadas previstas', lamps.planned, ink], ['Previstas em postes com LED', lamps.atLedPoles, ink], ['Solicitações sem poste vinculado', withoutPole.length, ink]]);
  y += 3;
  paragraph(`${period}. A planilha informa a quantidade prevista de lâmpadas. O inventário identifica o tipo de iluminação de cada poste. A quantidade efetivamente instalada depende da confirmação da execução em campo.`);
  y += 2;

  if (unconfirmedPoles.length) {
    heading('Postes vinculados sem confirmação de LED');
    const rows = unconfirmedPoles.map(row => ({ ...row, address: shortAddress(row.address, row.neighborhood, place) }))
      .sort((a, b) => fold(a.address).localeCompare(fold(b.address), 'pt-BR') || a.label.localeCompare(b.label, 'pt-BR', { numeric: true }));
    table(['Código do poste', 'Item Ilumina PE', 'Endereço', 'Lâmpadas previstas'], rows.map(row => [row.label, itemsText(row.items), row.address || 'Sem endereço', br(row.lamps)]), {
      foot: [[pdfText(`Postes vinculados: ${br(rows.length)}`), '', '', br(lamps.atUnconfirmedPoles)]],
      footStyles: { fillColor: [241, 245, 249], textColor: ink, fontStyle: 'bold', fontSize: 8.5 },
      showFoot: 'lastPage',
      columnStyles: { 0: { cellWidth: 38, fontStyle: 'bold' }, 1: { cellWidth: 28, halign: 'center' }, 3: { halign: 'right', cellWidth: 22 } },
      didParseCell: (cell) => { if (cell.column.index === 3 && cell.section !== 'body') cell.cell.styles.halign = 'right'; if (cell.column.index === 1 && cell.section === 'head') cell.cell.styles.halign = 'center'; if (cell.section === 'body' && cell.column.index === 3 && Number(cell.cell.raw) > 1) cell.cell.styles.fontStyle = 'bold'; },
    });
  }
  if (withoutPole.length) {
    heading('Solicitações sem poste vinculado');
    paragraph(`${br(withoutPole.length)} solicitações aguardam identificação do poste. Total de lâmpadas previstas nessas solicitações: ${br(lamps.withoutPole)}.`);
    table(['Protocolo', 'Item Ilumina PE', 'Endereço', 'Lâmpadas previstas'], withoutPole.map(item => [
      item.protocol || 'Sem protocolo', itemsText(iluminaPeItems(item.reference_point)),
      shortAddress(item.address, item.neighborhood, place) || 'Sem endereço', br(iluminaPeLamps(item.description, item.reference_point)),
    ]));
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
