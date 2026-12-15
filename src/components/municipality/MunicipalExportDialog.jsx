import { TaskDialogContent, TaskDialogFooter } from '@/components/ui/task-dialog';
import React, { useEffect, useMemo, useState } from 'react';
import { CheckCircle2, ChevronDown, Download, FileText, Lightbulb, Loader2, Table2, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Dialog, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { supabase } from '@/lib/customSupabaseClient';
import { DEMAND_PRIORITIES, DEMAND_STATUSES } from '@/lib/municipalDemand';
import { REPORT_AGES, REPORT_STATUSES } from '@/lib/municipalReports';
import { EXPORT_DEFAULT_FILTERS, EXPORT_QUEUES, exportLabel, groupExportRecords, loadMunicipalExport, loadMunicipalExportNeighborhoods } from '@/lib/municipalExport';
import { TIPOS_DE_PROBLEMA_ESGOTO, TIPOS_DE_PROBLEMA_ILUMINACAO_MUNICIPAL, rotuloDoTipoDeProblema } from '@/lib/reportCategoryFields';

// O CSS dos modais (task-dialog.css) força 48px e 16px em input e select para
// toque no celular, mas não no botão do status. Aqui todos os controles usam a
// mesma medida: 48px/16px no celular e 40px/14px a partir do tablet.
const controlClass = 'w-full min-w-0 rounded-lg border border-edge-default bg-surface-raised px-3 text-content-primary !h-12 !min-h-12 !text-base md:!h-10 md:!min-h-10 md:!text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand disabled:opacity-60';
const labelClass = 'grid min-w-0 content-start gap-1.5 text-xs font-medium text-content-secondary';
const GROUPS = [['none', 'Sem agrupamento'], ['status', 'Status'], ['responsible', 'Responsável'], ['channel', 'Secretaria'], ['neighborhood', 'Bairro'], ['category', 'Categoria']];

function SelectField({ label, value, options, onChange, allLabel, disabled = false, className = '' }) {
  return <label className={labelClass + ' ' + className}>{label}<select value={value} onChange={(event) => onChange(event.target.value)} disabled={disabled} className={controlClass}>
    {allLabel && <option value="all">{allLabel}</option>}{options.map(([id, name]) => <option key={id} value={id}>{name}</option>)}
  </select></label>;
}

function Section({ title, action, children, className = '' }) {
  return <section className={'min-w-0 space-y-3 border-t border-edge-subtle pt-5 first:border-t-0 first:pt-0 ' + className}>
    <div className="flex min-h-7 items-center justify-between gap-3"><h3 className="text-sm font-semibold text-content-primary">{title}</h3>{action}</div>
    {children}
  </section>;
}

/** Botões de rádio em pílula, com a mesma altura dos campos. */
function Segmented({ label, name, value, options, onChange }) {
  return <fieldset className="grid min-w-0 content-start gap-1.5"><legend className="mb-1.5 text-xs font-medium text-content-secondary">{label}</legend>
    <div className="grid min-w-0 auto-cols-fr grid-flow-col gap-1 rounded-lg border border-edge-default bg-surface-subtle p-1">
      {options.map((option) => { const Icon = option.icon; const active = value === option.value; return <label key={option.value} className={'flex min-h-10 min-w-0 items-center justify-center gap-2 rounded-md px-2 text-[13px] transition-colors md:min-h-8 ' + (active ? 'bg-surface-raised font-semibold text-content-primary shadow-sm ' : 'text-content-secondary ') + (option.disabled ? 'cursor-not-allowed opacity-50' : 'cursor-pointer hover:text-content-primary')}>
        <input type="radio" name={name} value={option.value} checked={active} disabled={option.disabled} onChange={() => onChange(option.value)} className="sr-only" />
        {Icon && <Icon className={'h-3.5 w-3.5 shrink-0 ' + (active ? 'text-brand' : '')} />}<span className="truncate">{option.label}</span>{option.count != null && <span className="tabular-nums text-content-tertiary">{option.count}</span>}
      </label>; })}
    </div>
  </fieldset>;
}

export default function MunicipalExportDialog({ kind, context, initialFilters, selectedIds = [], onClose }) {
  const demands = kind === 'demands';
  const [filters, setFilters] = useState(() => ({ ...EXPORT_DEFAULT_FILTERS, ...initialFilters }));
  const [scope, setScope] = useState(selectedIds.length ? 'selected' : 'filtered');
  const [format, setFormat] = useState('pdf');
  const [layout, setLayout] = useState('table');
  const [groupBy, setGroupBy] = useState('none');
  const [result, setResult] = useState({ filters: null, scope: null, records: [], loading: true, error: '', progress: 0 });
  const [exporting, setExporting] = useState(false);
  const [feedback, setFeedback] = useState('');
  const [downloadError, setDownloadError] = useState('');
  const [revision, setRevision] = useState(0);
  const [advancedOpen, setAdvancedOpen] = useState(false);
  const [iluminaState, setIluminaState] = useState({ loading: false, message: '', error: '' });
  const showIluminaPe = !demands && (context.enabledCategoryIds || []).includes('iluminacao');
  const [neighborhoods, setNeighborhoods] = useState({ names: [], loading: true, error: false });
  const [neighborhoodRevision, setNeighborhoodRevision] = useState(0);
  const busy = result.loading || result.filters !== filters || result.scope !== scope;
  const statuses = demands ? DEMAND_STATUSES : REPORT_STATUSES;
  const sortOptions = [['recentes', 'Mais recentes'], ['antigas', 'Mais antigas'], ...(demands ? [['prazo', 'Prazo mais próximo']] : [['status_asc', 'Status (A–Z)'], ['status_desc', 'Status (Z–A)']])];
  const members = useMemo(() => [...new Map((context.members || []).map((member) => [member.user_id, member.perfil?.name || 'Membro da equipe'])).entries()].sort((a, b) => a[1].localeCompare(b[1], 'pt-BR')), [context.members]);
  const channels = (context.channels || []).map((channel) => [String(channel.id), channel.nome]);
  const categories = (context.categories || []).map((category) => [category.id, category.name]);
  const neighborhoodOptions = useMemo(() => [...new Set([...neighborhoods.names, filters.neighborhood].filter(Boolean))]
    .sort((a, b) => a.localeCompare(b, 'pt-BR')).map(name => [name, name]), [neighborhoods.names, filters.neighborhood]);
  const issueTypes = filters.category === 'iluminacao' ? TIPOS_DE_PROBLEMA_ILUMINACAO_MUNICIPAL : filters.category === 'esgoto' ? TIPOS_DE_PROBLEMA_ESGOTO : [];
  const update = (key, value) => { setFilters((current) => ({ ...current, [key]: value, ...(key === 'category' ? { issueType: 'all' } : {}) })); setFeedback(''); setDownloadError(''); };

  useEffect(() => {
    const controller = new AbortController();
    setNeighborhoods({ names: [], loading: true, error: false });
    loadMunicipalExportNeighborhoods(supabase, {
      kind, municipalityId: context.municipality.id, cityId: context.municipality.city_id,
      enabledCategoryIds: context.enabledCategoryIds, visibility: filters.visibility, signal: controller.signal,
    }).then(names => {
      if (!controller.signal.aborted) setNeighborhoods({ names, loading: false, error: false });
    }).catch(() => {
      if (!controller.signal.aborted) setNeighborhoods({ names: [], loading: false, error: true });
    });
    return () => controller.abort();
  }, [kind, context.municipality.id, context.municipality.city_id, context.enabledCategoryIds, filters.visibility, neighborhoodRevision]);

  useEffect(() => {
    const controller = new AbortController();
    setResult({ filters, scope, records: [], loading: true, error: '', progress: 0 });
    const timer = window.setTimeout(async () => {
      try {
        const allRecords = await loadMunicipalExport(supabase, {
          kind, municipalityId: context.municipality.id, cityId: context.municipality.city_id, userId: context.userId, enabledCategoryIds: context.enabledCategoryIds,
          filters, scope: 'filtered', signal: controller.signal,
          onProgress: (progress) => { if (!controller.signal.aborted) setResult((current) => ({ ...current, progress })); },
        });
        const chosen = new Set(selectedIds);
        const records = scope === 'selected' ? allRecords.filter((record) => chosen.has(record.id)) : allRecords;
        if (!controller.signal.aborted) setResult({ filters, scope, records, total: allRecords.length, loading: false, error: '', progress: records.length });
      } catch (failure) {
        if (!controller.signal.aborted) setResult({ filters, scope, records: [], loading: false, error: failure.message || 'Não foi possível carregar os registros.', progress: 0 });
      }
    }, 350);
    return () => { window.clearTimeout(timer); controller.abort(); };
  }, [kind, context.municipality.id, context.municipality.city_id, context.userId, context.enabledCategoryIds, filters, scope, selectedIds, revision]);

  const dateError = filters.dateFrom && filters.dateTo && filters.dateFrom > filters.dateTo ? 'A data final deve ser igual ou posterior à data inicial.' : '';
  const filterSummary = () => {
    const rows = [['Abrangência', scope === 'selected' ? 'Selecionados' : 'Todas as páginas']];
    if (groupBy !== 'none') rows.push(['Agrupamento', exportLabel(GROUPS, groupBy)]);
    if (filters.statuses.length) rows.push(['Status', filters.statuses.map((id) => exportLabel(statuses, id)).join(', ')]);
    else rows.push(['Status', 'Todos os status']);
    if (!demands) rows.push(['Visibilidade', filters.visibility === 'internal' ? 'Internas' : 'Públicas']);
    if (!demands && filters.issueType !== 'all') rows.push(['Tipo de problema', rotuloDoTipoDeProblema(filters.category, filters.issueType)]);
    if (filters.query.trim()) rows.push(['Busca', filters.query.trim()]);
    if (filters.responsible !== 'all') rows.push(['Responsável', exportLabel([['unassigned', 'Sem responsável'], ...members], filters.responsible)]);
    if (filters.channel !== 'all') rows.push(['Secretaria', exportLabel(channels, filters.channel)]);
    if (filters.category !== 'all') rows.push(['Categoria', exportLabel(categories, filters.category)]);
    if (filters.neighborhood.trim()) rows.push(['Bairro', filters.neighborhood.trim()]);
    if (filters.priority !== 'all') rows.push(['Prioridade', exportLabel(DEMAND_PRIORITIES, filters.priority)]);
    if (filters.age !== 'all') rows.push(['Idade da solicitação', exportLabel(REPORT_AGES, filters.age)]);
    if (filters.orderLink !== 'all') rows.push([demands ? 'Vínculo com solicitação' : 'Ordem de serviço', exportLabel(orderLinkOptions, filters.orderLink)]);
    if (filters.queue !== 'all') rows.push(['Fila de atendimento', exportLabel(EXPORT_QUEUES, filters.queue)]);
    if (filters.overdue) rows.push(['Prazo', 'Somente atrasadas']);
    if (filters.dueToday) rows.push(['Vencimento', 'Vencem hoje']);
    const date = (value) => value ? value.split('-').reverse().join('/') : 'Sem limite';
    if (filters.dateFrom) rows.push([demands ? 'Criada a partir de' : 'Registrada de', date(filters.dateFrom)]);
    if (filters.dateTo) rows.push([demands ? 'Criada até' : 'Registrada até', date(filters.dateTo)]);
    rows.push(['Ordenação', exportLabel(sortOptions, filters.sort)]);
    return rows;
  };
  const orderLinkOptions = [['all', 'Com e sem vínculo'], ['linked', demands ? 'Com solicitação vinculada' : 'Com ordem de serviço'], ['unlinked', demands ? 'Sem solicitação vinculada' : 'Sem ordem de serviço']];
  const activeFilters = [];
  const chip = (key, label, value, reset) => activeFilters.push({ key, label, value, remove: () => update(key, reset) });
  if (filters.query.trim()) chip('query', 'Busca', filters.query.trim(), '');
  if (!demands && filters.issueType !== 'all') chip('issueType', 'Tipo de problema', rotuloDoTipoDeProblema(filters.category, filters.issueType), 'all');
  filters.statuses.forEach((id) => activeFilters.push({ key: 'status-' + id, label: 'Status', value: exportLabel(statuses, id), remove: () => update('statuses', filters.statuses.filter((value) => value !== id)) }));
  if (filters.category !== 'all') chip('category', 'Categoria', exportLabel(categories, filters.category), 'all');
  if (filters.neighborhood.trim()) chip('neighborhood', 'Bairro', filters.neighborhood.trim(), '');
  if (filters.responsible !== 'all') chip('responsible', 'Responsável', exportLabel([['unassigned', 'Sem responsável'], ...members], filters.responsible), 'all');
  if (filters.channel !== 'all') chip('channel', 'Secretaria', exportLabel(channels, filters.channel), 'all');
  if (filters.age !== 'all') chip('age', 'Idade da solicitação', exportLabel(REPORT_AGES, filters.age), 'all');
  if (filters.orderLink !== 'all') chip('orderLink', demands ? 'Vínculo com solicitação' : 'Ordem de serviço', exportLabel(orderLinkOptions, filters.orderLink), 'all');
  if (filters.priority !== 'all') chip('priority', 'Prioridade', exportLabel(DEMAND_PRIORITIES, filters.priority), 'all');
  if (filters.queue !== 'all') chip('queue', 'Fila de atendimento', exportLabel(EXPORT_QUEUES, filters.queue), 'all');
  if (filters.overdue) chip('overdue', 'Prazo', 'Somente atrasadas', false);
  if (filters.dueToday) chip('dueToday', 'Vencimento', 'Vencem hoje', false);
  if (filters.sort !== 'recentes') chip('sort', 'Ordenação', exportLabel(sortOptions, filters.sort), 'recentes');
  if (filters.dateFrom) chip('dateFrom', demands ? 'Criada a partir de' : 'Registrada de', filters.dateFrom.split('-').reverse().join('/'), '');
  if (filters.dateTo) chip('dateTo', demands ? 'Criada até' : 'Registrada até', filters.dateTo.split('-').reverse().join('/'), '');
  const mainFilters = activeFilters.filter((filter) => ['category', 'neighborhood', 'responsible', 'channel', 'query'].includes(filter.key) || filter.key.startsWith('status-'));
  const download = async (event) => {
    event.preventDefault();
    if (busy || exporting || dateError || result.error || !result.records.length) return;
    setExporting(true); setDownloadError(''); setFeedback('');
    try {
      const { downloadMunicipalExport } = await import('@/utils/municipalExport');
      await downloadMunicipalExport({ records: result.records, kind, municipality: context.municipality, format, layout, groupBy, filterSummary: filterSummary() });
      setFeedback(`${format.toUpperCase()} gerado com ${result.records.length.toLocaleString('pt-BR')} registros.`);
    } catch (failure) { setDownloadError(failure.message || 'Não foi possível gerar o arquivo. Tente novamente.'); }
    finally { setExporting(false); }
  };

  const downloadIluminaPe = async () => {
    if (iluminaState.loading || dateError) return;
    setIluminaState({ loading: true, message: '', error: '' });
    try {
      const [{ loadIluminaPeReport }, { downloadIluminaPePdf }] = await Promise.all([import('@/lib/iluminaPeReport'), import('@/utils/iluminaPeReportPdf')]);
      const report = await loadIluminaPeReport(supabase, { cityId: context.municipality.city_id, dateFrom: filters.dateFrom, dateTo: filters.dateTo });
      if (!report.requests) { setIluminaState({ loading: false, message: '', error: 'Nenhuma solicitação do Ilumina PE no período escolhido.' }); return; }
      await downloadIluminaPePdf({ report, municipality: context.municipality, dateFrom: filters.dateFrom, dateTo: filters.dateTo });
      setIluminaState({ loading: false, error: '', message: `${report.poles.toLocaleString('pt-BR')} postes verificados: ${report.led.length.toLocaleString('pt-BR')} com LED e ${(report.pending.length + report.reconcile.length).toLocaleString('pt-BR')} sem confirmação.` });
    } catch (failure) {
      setIluminaState({ loading: false, message: '', error: failure.message || 'Não foi possível gerar a verificação.' });
    }
  };

  const statusText = filters.statuses.length ? filters.statuses.map((id) => exportLabel(statuses, id)).join(', ') : 'Todos os status';
  const advancedFilterCount = [filters.age !== 'all', filters.orderLink !== 'all', demands && filters.priority !== 'all', demands && filters.queue !== 'all', demands && filters.overdue, demands && filters.dueToday].filter(Boolean).length;

  return <Dialog open onOpenChange={(open) => { if (!open && !exporting) onClose(); }}>
    <TaskDialogContent hideClose={exporting} className="flex max-h-[94dvh] flex-col gap-0 overflow-hidden p-0 [--task-dialog-width:68rem] sm:max-h-[88dvh] sm:w-[calc(100vw-4rem)] sm:rounded-xl">
      <DialogHeader className="task-dialog-heading shrink-0 border-b border-edge-subtle px-5 py-4 pr-14 text-left sm:px-6"><DialogTitle className="text-xl">Exportar {demands ? 'ordens de serviço' : 'solicitações'}</DialogTitle><DialogDescription className="mt-1 text-xs text-content-secondary">Escolha o arquivo, o período e os filtros. O resumo mostra quantos registros vão sair.</DialogDescription></DialogHeader>
      <form onSubmit={download} className="flex min-h-0 flex-1 flex-col overflow-hidden">
        {/* A rolagem fica numa div: fieldset não encolhe de forma consistente
            em contêineres flex e deixava os últimos filtros atrás do rodapé. */}
        <div role="region" aria-label="Filtros e resumo da exportação" tabIndex={0} className="min-h-0 flex-1 overflow-y-auto overscroll-contain focus-visible:outline-none">
        <fieldset disabled={exporting} className="grid min-w-0 gap-6 px-5 py-5 sm:px-6 md:grid-cols-[minmax(0,1fr)_280px] md:items-start">
          <div className="min-w-0 space-y-5">
            <Section title="Arquivo">
              <div className="grid min-w-0 gap-3 sm:grid-cols-2">
                <Segmented label="O que exportar" name="export-scope" value={scope} onChange={(value) => { setScope(value); setFeedback(''); }} options={[
                  { value: 'filtered', label: 'Todos', count: busy ? '…' : (result.total ?? 0).toLocaleString('pt-BR') },
                  { value: 'selected', label: 'Seleção', count: selectedIds.length.toLocaleString('pt-BR'), disabled: !selectedIds.length },
                ]} />
                <Segmented label="Formato" name="export-format" value={format} onChange={(value) => { setFormat(value); setFeedback(''); }} options={[
                  { value: 'pdf', label: 'PDF', icon: FileText },
                  { value: 'csv', label: 'Planilha', icon: Table2 },
                ]} />
              </div>
              <div className="grid min-w-0 gap-3 sm:grid-cols-3">
                {format === 'pdf' ? <SelectField label="Apresentação" value={layout} options={[['table', 'Tabela (visão geral)'], ['details', 'Fichas com descrição']]} onChange={(value) => { setLayout(value); setFeedback(''); }} /> : <div className={labelClass}>Apresentação<p className="flex !h-12 items-center rounded-lg border border-dashed border-edge-default px-3 text-[13px] text-content-tertiary md:!h-10">Uma linha por registro</p></div>}
                <SelectField label="Agrupamento" value={groupBy} options={GROUPS} onChange={(value) => { setGroupBy(value); setFeedback(''); }} />
                <SelectField label="Ordenação" value={filters.sort} options={sortOptions} onChange={(value) => update('sort', value)} />
              </div>
            </Section>

            <Section title="Período">
              <div className="grid min-w-0 gap-3 grid-cols-2">
                <label className={labelClass}>{demands ? 'Criada a partir de' : 'Registrada de'}<Input type="date" value={filters.dateFrom} onChange={(event) => update('dateFrom', event.target.value)} className={controlClass} /></label>
                <label className={labelClass}>{demands ? 'Criada até' : 'Registrada até'}<Input type="date" value={filters.dateTo} min={filters.dateFrom || undefined} onChange={(event) => update('dateTo', event.target.value)} className={controlClass} /></label>
              </div>
              {dateError && <p role="alert" className="text-xs text-danger">{dateError}</p>}
            </Section>

            <Section title="Filtros" action={<Button type="button" variant="ghost" size="sm" className="h-7 px-2 text-xs text-content-secondary" disabled={!activeFilters.length} onClick={() => { setFilters({ ...EXPORT_DEFAULT_FILTERS }); setFeedback(''); setDownloadError(''); }}>Limpar filtros</Button>}>
              {activeFilters.length > 0 && <div aria-label="Filtros ativos" className="flex flex-wrap gap-1.5">{activeFilters.map((filter) => <button key={filter.key} type="button" onClick={filter.remove} aria-label={'Remover filtro: ' + filter.label + ': ' + filter.value} className="inline-flex max-w-full items-center gap-1.5 rounded-full border border-edge-subtle bg-surface-subtle px-2.5 py-1 text-[11px] text-content-secondary hover:border-edge-strong focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"><span className="truncate">{filter.label}: {filter.value}</span><X className="h-3 w-3 shrink-0" /></button>)}</div>}
              <label className={labelClass}>Busca<Input value={filters.query} onChange={(event) => update('query', event.target.value)} placeholder={demands ? 'Título, protocolo ou local' : 'Título, descrição ou local'} className={controlClass} /></label>
              <div className="grid min-w-0 gap-3 sm:grid-cols-2">
                <div className={labelClass}><span id="export-status-label">Status</span><Popover><PopoverTrigger asChild><button type="button" aria-labelledby="export-status-label" className={controlClass + ' flex items-center justify-between gap-2 text-left'} title={statusText}><span className="truncate">{statusText}</span><ChevronDown className="h-4 w-4 shrink-0 text-content-tertiary" /></button></PopoverTrigger><PopoverContent align="start" className="max-h-80 w-[var(--radix-popover-trigger-width)] min-w-56 max-w-[calc(100vw-2rem)] space-y-1 overflow-y-auto rounded-lg border-edge-default bg-surface-raised p-2"><p className="px-2 py-1 text-[11px] text-content-secondary">Selecione um ou mais status</p><label className="flex cursor-pointer items-center gap-2 rounded-md px-2 py-2 text-xs hover:bg-surface-subtle"><input type="checkbox" checked={!filters.statuses.length} onChange={() => update('statuses', [])} disabled={exporting} className="accent-brand" />Todos os status</label>{statuses.map(([id, label]) => <label key={id} className="flex cursor-pointer items-center gap-2 rounded-md px-2 py-2 text-xs hover:bg-surface-subtle"><input type="checkbox" checked={filters.statuses.includes(id)} disabled={exporting} onChange={(event) => update('statuses', event.target.checked ? [...filters.statuses, id] : filters.statuses.filter((value) => value !== id))} className="accent-brand" />{label}</label>)}</PopoverContent></Popover></div>
                {!demands && <SelectField label="Visibilidade" value={filters.visibility} options={[['public', 'Públicas'], ['internal', 'Internas']]} onChange={(value) => update('visibility', value)} />}
                <SelectField label="Categoria" value={filters.category} allLabel="Todas as categorias" options={categories} onChange={(value) => update('category', value)} />
                {!demands && issueTypes.length > 0 && <SelectField label="Tipo de problema" value={filters.issueType} allLabel="Todos os tipos" options={issueTypes.map((item) => [item.value, item.label])} onChange={(value) => update('issueType', value)} />}
                <div className="min-w-0 space-y-1.5">
                  <SelectField label="Bairro" value={filters.neighborhood || 'all'} allLabel={neighborhoods.loading ? 'Carregando bairros…' : 'Todos os bairros'}
                    options={neighborhoodOptions} disabled={neighborhoods.loading} onChange={value => update('neighborhood', value === 'all' ? '' : value)} />
                  {neighborhoods.error && <p role="alert" className="text-[11px] text-danger">Não foi possível carregar os bairros. <button type="button" className="font-semibold underline" onClick={() => setNeighborhoodRevision(value => value + 1)}>Tentar novamente</button></p>}
                </div>
                <SelectField label="Responsável" value={filters.responsible} allLabel="Todos os responsáveis" options={[['unassigned', 'Sem responsável'], ...members]} onChange={(value) => update('responsible', value)} />
                <SelectField label="Secretaria" value={filters.channel} allLabel="Todas as secretarias" options={channels} onChange={(value) => update('channel', value)} />
              </div>
              <div className="rounded-lg border border-edge-subtle">
                <button type="button" aria-expanded={advancedOpen} aria-controls="export-advanced-filters" onClick={() => setAdvancedOpen((current) => !current)} className="flex min-h-11 w-full items-center justify-between gap-3 rounded-lg px-3 text-left text-xs font-semibold text-content-secondary hover:text-content-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"><span>Mais filtros{advancedFilterCount > 0 ? ` · ${advancedFilterCount} ativo${advancedFilterCount > 1 ? 's' : ''}` : ''}</span><ChevronDown className={'h-4 w-4 transition-transform ' + (advancedOpen ? 'rotate-180' : '')} /></button>
                {advancedOpen && <div id="export-advanced-filters" className="grid min-w-0 gap-3 border-t border-edge-subtle p-3 sm:grid-cols-2">
                  {demands ? <SelectField label="Prioridade" value={filters.priority} allLabel="Todas as prioridades" options={DEMAND_PRIORITIES} onChange={(value) => update('priority', value)} /> : <SelectField label="Idade da solicitação" value={filters.age} options={REPORT_AGES} onChange={(value) => update('age', value)} />}
                  <SelectField label={demands ? 'Vínculo com solicitação' : 'Ordem de serviço'} value={filters.orderLink} options={orderLinkOptions} onChange={(value) => update('orderLink', value)} />
                  {demands && <SelectField label="Fila de atendimento" value={filters.queue} options={EXPORT_QUEUES} onChange={(value) => update('queue', value)} />}
                  {demands && <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-content-secondary sm:col-span-2"><label className="flex min-h-10 items-center gap-2"><input type="checkbox" checked={filters.overdue} onChange={(event) => update('overdue', event.target.checked)} className="h-4 w-4 accent-brand" />Somente atrasadas</label><label className="flex min-h-10 items-center gap-2"><input type="checkbox" checked={filters.dueToday} onChange={(event) => update('dueToday', event.target.checked)} className="h-4 w-4 accent-brand" />Vencem hoje</label></div>}
                </div>}
              </div>
              <p className="text-[11px] leading-5 text-content-tertiary">{demands ? 'Os filtros se aplicam somente ao arquivo exportado.' : 'Responsável e secretaria correspondem à ordem vinculada à solicitação.'}</p>
            </Section>
          </div>

          <aside className="min-w-0 space-y-3 md:sticky md:top-0" aria-label="Resumo da exportação">
            <div className="rounded-xl border border-edge-subtle bg-surface-subtle/70 p-4" aria-live="polite" aria-atomic="true"><h3 className="text-sm font-semibold">Resumo da exportação</h3>
              {busy ? <div role="status" className="mt-4 flex items-center gap-2 text-xs text-content-secondary"><Loader2 className="h-4 w-4 animate-spin" />{result.progress ? `${result.progress.toLocaleString('pt-BR')} registros consultados…` : 'Preparando prévia…'}</div> : result.error ? <div className="mt-3"><p role="alert" className="text-xs text-danger">{result.error}</p><Button type="button" variant="outline" size="sm" className="mt-3" onClick={() => setRevision((value) => value + 1)}>Tentar novamente</Button></div> : <>
                <p className="mt-3 text-4xl font-semibold tabular-nums leading-none text-content-primary">{result.records.length.toLocaleString('pt-BR')}</p>
                <p className="mt-1.5 text-xs text-content-secondary">{demands ? 'ordens de serviço' : 'solicitações'} no arquivo · {format === 'pdf' ? `PDF, ${layout === 'table' ? 'tabela' : 'fichas'}` : 'planilha CSV'}</p>
                {result.records.length === 0 && <p className="mt-3 text-xs leading-5 text-content-secondary">Nenhum resultado. Ajuste os filtros ou sua seleção.</p>}
                {mainFilters.length > 0 && <div className="mt-4"><p className="mb-1.5 text-[11px] font-semibold text-content-secondary">Filtros principais</p><ul className="space-y-1 text-xs text-content-secondary">{mainFilters.map((filter) => <li key={filter.key} className="break-words">{filter.label}: {filter.value}</li>)}</ul></div>}
                {result.records.length > 0 && <div className="mt-4 space-y-1.5 border-t border-edge-default pt-3"><h4 className="mb-2 text-[11px] font-semibold text-content-secondary">Por status</h4>{groupExportRecords(result.records, 'status').map((group) => <p key={group.name} className="flex items-start justify-between gap-3 text-xs text-content-secondary"><span>{group.name}</span><span className="font-medium tabular-nums text-content-primary">{group.rows.length.toLocaleString('pt-BR')}</span></p>)}</div>}
              </>}
              <p className="mt-4 text-[11px] leading-5 text-content-tertiary">{scope === 'selected' ? 'Inclui sua seleção entre filtros e páginas.' : 'Inclui os resultados de todas as páginas.'}</p>
            </div>
            {showIluminaPe && <section aria-labelledby="export-ilumina-pe-title" className="rounded-xl border border-edge-subtle p-4">
              <h4 id="export-ilumina-pe-title" className="flex items-center gap-1.5 text-sm font-semibold text-content-primary"><Lightbulb className="h-4 w-4 text-brand" />Verificação Ilumina PE</h4>
              <p className="mt-1 text-xs leading-5 text-content-secondary">PDF à parte com os postes do programa: quais já estão com LED no inventário e quais não. {filters.dateFrom || filters.dateTo ? 'Usa o período escolhido.' : 'Sem período, inclui todas as licitações.'}</p>
              <Button type="button" variant="outline" size="sm" className="mt-3 h-10 w-full" disabled={iluminaState.loading || Boolean(dateError)} onClick={downloadIluminaPe}>{iluminaState.loading ? <Loader2 className="mr-1.5 h-4 w-4 animate-spin" /> : <Download className="mr-1.5 h-4 w-4" />}{iluminaState.loading ? 'Gerando…' : 'Baixar verificação dos postes'}</Button>
              {iluminaState.error && <p role="alert" className="mt-2 text-[11px] text-danger">{iluminaState.error}</p>}
              {iluminaState.message && <p role="status" className="mt-2 text-[11px] text-success-fg">{iluminaState.message}</p>}
            </section>}
          </aside>
        </fieldset>
        </div>
        {downloadError && <p role="alert" className="shrink-0 px-6 pb-3 text-xs text-danger">{downloadError}</p>}
        {feedback && <p role="status" className="flex shrink-0 items-center gap-2 px-6 pb-3 text-xs text-success-fg"><CheckCircle2 className="h-4 w-4" />{feedback}</p>}
        <TaskDialogFooter className="sm:justify-end sm:[&>button]:!flex-none sm:[&>button]:min-w-44"><Button type="button" variant="outline" disabled={exporting} onClick={onClose}>Cancelar</Button><Button type="submit" disabled={busy || exporting || Boolean(dateError || result.error) || !result.records.length}>{exporting ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Download className="mr-2 h-4 w-4" />}{exporting ? 'Gerando arquivo…' : `Baixar ${format === 'pdf' ? 'PDF' : 'planilha'} · ${busy ? '…' : result.records.length.toLocaleString('pt-BR')} ${result.records.length === 1 ? 'registro' : 'registros'}`}</Button></TaskDialogFooter>
      </form>
    </TaskDialogContent>
  </Dialog>;
}
