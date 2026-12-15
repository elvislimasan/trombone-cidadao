import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Helmet } from 'react-helmet';
import jsPDF from 'jspdf';
import 'jspdf-autotable';
import { ArrowRight, Circle, Download, History, LampDesk, Lightbulb, Loader2, MoreHorizontal, Plus, RotateCcw, Search, SlidersHorizontal, Trash2, Wrench, X } from 'lucide-react';
import FullscreenMapPanel from '@/components/map/FullscreenMapPanel';
import MunicipalLightingMap, { lightingStatus } from '@/components/municipality/MunicipalLightingMap';
import MunicipalDrawer from '@/components/municipality/MunicipalDrawer';
import PoleDetailsDialog from '@/components/municipality/PoleDetailsDialog';
import MunicipalPoleFormSteps, { POLE_FORM_STEPS } from '@/components/municipality/MunicipalPoleFormSteps';
import LightingPendingPanel from '@/components/municipality/LightingPendingPanel';
import LightingCoordinateSearch from '@/components/municipality/LightingCoordinateSearch';
import BulkLampDialog from '@/components/municipality/BulkLampDialog';
import { Button } from '@/components/ui/button';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { MunicipalMobileDisclosure, MunicipalPageHeader } from '@/components/municipality/MunicipalPageUi';
import { Input } from '@/components/ui/input';
import { supabase } from '@/lib/customSupabaseClient';
import { showAppError, showAppNotice } from '@/lib/appError';
import { confirmApp } from '@/lib/appConfirm';
import { polePosition } from '@/lib/poleAddress';
import { poleCode, poleDisplayLabel } from '@/lib/poleDisplay';
import { reverseGeocodePin } from '@/lib/reverseGeocodePin';
import { emptyPoleTechnicalDetails, poleTechnicalDetailsFromRecord, poleTechnicalDetailsPayload, validatePoleTechnicalDetails } from '@/lib/poleTechnicalDetails';
import { normalizeLampType, isStandardLampType } from '@/lib/lightingCatalog';
import { OPEN_DEMAND_STATUSES } from '@/lib/municipalDemand';
import { filterLightingPoles as filterPoles } from '@/lib/lightingCoordinateSearch';
import useMunicipalityWorkspace from '@/hooks/useMunicipalityWorkspace';

const STATUS = [['aceso', 'Aceso / funcionando'], ['apagado', 'Apagado ou com problema'], ['removido', 'Removido']];
const empty = { id: null, identifier: '', address: '', lamp_type: '', lamp_power_w: '', lighting_status: 'aceso', latitude: '', longitude: '', ...emptyPoleTechnicalDetails };
const EMPTY_FILTERS = { status: 'all', removed: false };
const POLE_FIELDS = 'id,identifier,previous_identifiers,plate,address,latitude,longitude,lamp_type,lamp_power_w,lighting_status,is_broken,updated_at,raw_properties';
const inputClass = 'mt-1 h-10 w-full rounded-lg border border-input bg-background px-3 text-sm';
const cleanTerm = (value) => value.trim().replace(/[%,()"'\\]/g, '');
const STATUS_STYLES = { aceso: 'bg-success-bg text-success-fg', apagado: 'bg-danger-subtleBg text-danger-subtleFg', removido: 'bg-surface-subtle text-content-secondary' };
const STATUS_DOTS = { aceso: 'bg-green-600', apagado: 'bg-red-600', removido: 'bg-slate-500' };
function PoleStatus({ pole }) {
  const status = lightingStatus(pole);
  return <span className={'inline-flex items-center gap-1.5 rounded-full px-2 py-1 text-[11px] font-semibold ' + STATUS_STYLES[status]}><span className={'h-2 w-2 shrink-0 rounded-full ' + STATUS_DOTS[status]} />{status === 'apagado' ? 'Apagado ou com problema' : statusName(status)}</span>;
}

function poleForm(pole) {
  return {
    id: pole.id, identifier: poleCode(pole.identifier || pole.plate || ''), address: pole.address || '',
    lamp_type: normalizeLampType(pole.lamp_type), lamp_power_w: pole.lamp_power_w ?? '',
    lighting_status: pole.lighting_status === 'manutencao' ? 'apagado' : pole.lighting_status === 'nao_informado' ? 'aceso' : pole.lighting_status || 'aceso',
    latitude: pole.latitude, longitude: pole.longitude,
    ...poleTechnicalDetailsFromRecord(pole),
  };
}

const statusName = (value) => value === 'nao_informado' ? 'Não informado (registro anterior)' : STATUS.find(([id]) => id === value)?.[1] || value;
const quoteCsv = (value) => {
  const text = String(value ?? '');
  const safe = /^[=+\-@\t\r]/.test(text) ? `'${text}` : text;
  return `"${safe.replace(/"/g, '""')}"`;
};

export default function MunicipalLightingPage() {
  const context = useMunicipalityWorkspace();
  const [center, setCenter] = useState(null);
  const [bounds, setBounds] = useState(null);
  const [mapItems, setMapItems] = useState([]);
  const [poleCount, setPoleCount] = useState(0);
  const [search, setSearch] = useState('');
  const [results, setResults] = useState([]);
  const [searchCount, setSearchCount] = useState(0);
  const [selected, setSelected] = useState(null);
  const [focus, setFocus] = useState(null);
  const [coordinateTarget, setCoordinateTarget] = useState(null);
  const [coordinateReset, setCoordinateReset] = useState(0);
  const [form, setForm] = useState(empty);
  const [formStep, setFormStep] = useState(0);
  const [creating, setCreating] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [pendingOpen, setPendingOpen] = useState(false);
  const [bulkOpen, setBulkOpen] = useState(false);
  const [detailsOpen, setDetailsOpen] = useState(false);
  const [filters, setFilters] = useState(EMPTY_FILTERS);
  const [draftFilters, setDraftFilters] = useState(EMPTY_FILTERS);
  const [panel, setPanel] = useState('filters');
  const [mapExpanded, setMapExpanded] = useState(false);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [summary, setSummary] = useState(null);
  const [summaryError, setSummaryError] = useState('');
  const [pendingCount, setPendingCount] = useState(null);
  const visibleGeneration = useRef(0);
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [saving, setSaving] = useState(false);
  const [locatingAddress, setLocatingAddress] = useState(false);
  const [coordinatesPending, setCoordinatesPending] = useState(false);
  const [addressLookupFailed, setAddressLookupFailed] = useState(false);
  const [editingLoading, setEditingLoading] = useState(false);
  const saveLock = useRef(false);
  const saveGeneration = useRef(0);
  const addressLookupGeneration = useRef(0);
  const addressEdited = useRef(false);
  const [exporting, setExporting] = useState(false);
  const [iluminaRange, setIluminaRange] = useState({ from: '', to: '' });
  const [exportingIlumina, setExportingIlumina] = useState(false);
  const [loading, setLoading] = useState(false);
  const [searching, setSearching] = useState(false);
  const [error, setError] = useState('');
  const [revision, setRevision] = useState(0);
  const [related, setRelated] = useState({ orders: [], reports: [], history: [], loading: false, error: '' });
  const cityId = context.municipality?.city_id;

  useEffect(() => { setCoordinateTarget(null); setFocus(null); }, [cityId]);

  useEffect(() => {
    if (!context.municipality?.id) return undefined;
    let active = true;
    supabase.from('demandas_municipais').select('id', { count: 'exact', head: true })
      .eq('prefeitura_id', context.municipality.id).eq('category_id', 'iluminacao')
      .not('pole_id', 'is', null).in('status', OPEN_DEMAND_STATUSES)
      .then(({ count, error: failure }) => { if (active) setPendingCount(failure ? null : count ?? 0); });
    return () => { active = false; };
  }, [context.municipality?.id, revision]);

  useEffect(() => {
    const generation = saveGeneration;
    return () => { generation.current++; };
  }, [cityId]);

  useEffect(() => {
    if (!selected?.id || !context.municipality?.id) { setRelated({ orders: [], reports: [], history: [], loading: false, error: '' }); return undefined; }
    let active = true;
    setRelated({ orders: [], reports: [], history: [], loading: true, error: '' });
    Promise.all([
      supabase.from('demandas_municipais').select('id,protocolo,titulo,status,prazo_em').eq('prefeitura_id', context.municipality.id).eq('pole_id', selected.id).order('created_at', { ascending: false }).limit(8),
      supabase.from('reports').select('id,title,status').eq('city_id', cityId).eq('pole_id', selected.id).or('moderation_status.eq.approved,moderation_status.is.null').or('is_petition.eq.false,is_petition.is.null').order('created_at', { ascending: false }).limit(8),
      supabase.from('pole_lighting_changes').select('id,changed_at,old_status,new_status,new_power_w,new_lamp_type,action,descricao_servico,old_latitude,old_longitude,new_latitude,new_longitude').eq('city_id', cityId).eq('pole_id', selected.id).order('changed_at', { ascending: false }).limit(5),
    ]).then(([orders, reports, history]) => {
      if (active) setRelated({ orders: orders.data || [], reports: reports.data || [], history: history.data || [], loading: false, error: orders.error?.message || reports.error?.message || history.error?.message || '' });
    });
    return () => { active = false; };
  }, [selected?.id, context.municipality?.id, cityId, revision]);

  useEffect(() => {
    if (!selected?.id || selected.raw_properties !== undefined || !cityId) return undefined;
    let active = true;
    supabase.from('poles').select('raw_properties').eq('id', selected.id).eq('city_id', cityId)
      .maybeSingle().then(({ data }) => {
        if (active) setSelected((current) => current?.id === selected.id
          ? { ...current, raw_properties: data?.raw_properties ?? null } : current);
      });
    return () => { active = false; };
  }, [selected?.id, selected?.raw_properties, cityId]);

  useEffect(() => {
    if (!cityId) return;
    let active = true;
    setSummary(null); setSummaryError('');
    (async () => {
      try {
        const counts = await Promise.all(['all', 'aceso', 'apagado'].map(async (status) => {
          const { count, error: failure } = await filterPoles(supabase.from('poles').select('id', { count: 'exact', head: true }).eq('city_id', cityId), { ...EMPTY_FILTERS, status });
          if (failure) throw failure;
          return [status, count ?? 0];
        }));
        if (active) setSummary(Object.fromEntries(counts));
      } catch (cause) { if (active) setSummaryError(cause.message); }
    })();
    return () => { active = false; };
  }, [cityId, revision]);

  useEffect(() => {
    if (!cityId) return;
    let active = true;
    (async () => {
      const { data } = await supabase.from('poles').select('latitude,longitude').eq('city_id', cityId)
        .not('latitude', 'is', null).not('longitude', 'is', null).limit(1).maybeSingle();
      if (data) { if (active) setCenter([data.latitude, data.longitude]); return; }
      const { data: report } = await supabase.from('reports').select('location').eq('city_id', cityId)
        .not('location', 'is', null).limit(1).maybeSingle();
      const [lng, lat] = report?.location?.coordinates || [];
      if (active) setCenter(Number.isFinite(lat) && Number.isFinite(lng) ? [lat, lng] : [-14.2, -51.9]);
    })();
    return () => { active = false; };
  }, [cityId]);

  const loadVisible = useCallback(async () => {
    if (!cityId || !bounds) return;
    const token = ++visibleGeneration.current;
    setLoading(true);
    setError('');
    const result = await supabase.rpc('municipal_lighting_map_clusters', {
      p_city_id: cityId,
      p_south: bounds.south,
      p_north: bounds.north,
      p_west: bounds.west,
      p_east: bounds.east,
      p_cell_lat: (bounds.north - bounds.south) * 184 / Math.max(bounds.height, 1),
      p_cell_lng: (bounds.east - bounds.west) * 184 / Math.max(bounds.width, 1),
      p_status: filters.status,
      p_street: '',
      p_include_removed: filters.removed,
      p_zoom: bounds.zoom,
      p_marker_limit: Math.min(800, Math.max(350, Math.floor(bounds.width * bounds.height / 1200))),
    });
    if (token !== visibleGeneration.current) return;
    if (result.error) setError(result.error.message);
    else {
      setMapItems(result.data || []);
      setPoleCount((result.data || []).reduce((sum, item) => sum + Number(item.item_count), 0));
    }
    setLoading(false);
  }, [cityId, bounds, filters]);
  useEffect(() => { const requestGeneration = visibleGeneration; loadVisible(); return () => { requestGeneration.current++; }; }, [loadVisible, revision]);

  useEffect(() => {
    if (!cityId || !search.trim()) { setResults([]); setSearchCount(0); setSearching(false); return; }
    let active = true;
    setSearching(true);
    const timer = window.setTimeout(async () => {
      const term = cleanTerm(search);
      if (!term) { if (active) { setResults([]); setSearchCount(0); setSearching(false); } return; }
      let request = supabase.from('poles')
        .select(POLE_FIELDS, { count: 'exact' })
        .eq('city_id', cityId).or(`identifier.ilike.%${term}%,plate.ilike.%${term}%,address.ilike.%${term}%,previous_identifiers.cs.{${JSON.stringify(term)}}`);
      request = filterPoles(request, filters);
      const { data, count, error: failure } = await request.order('id').limit(20);
      if (active && failure) setError(failure.message);
      if (active) { setResults(data || []); setSearchCount(count || 0); setSearching(false); }
    }, 300);
    return () => { active = false; window.clearTimeout(timer); };
  }, [cityId, search, revision, filters]);

  const editPole = (pole) => {
    if (saveLock.current) return;
    if (Number.isFinite(pole.latitude) && Number.isFinite(pole.longitude)) setFocus([pole.latitude, pole.longitude]);
    setSelected(pole);
    setCreating(false);
    setDetailsOpen(true);
    setDrawerOpen(false);
    setForm(poleForm(pole));
    if (!pole.raw_properties) {
      supabase.from('poles').select(POLE_FIELDS).eq('id', pole.id).eq('city_id', cityId).single()
        .then(({ data }) => { if (data) setSelected((current) => current?.id === pole.id ? data : current); });
    }
  };
  const beginEditPole = async (step = 0) => {
    if (!selected?.id || editingLoading || saveLock.current) return;
    setEditingLoading(true);
    try {
      const { data, error: fetchError } = await supabase.from('poles').select(POLE_FIELDS)
        .eq('id', selected.id).eq('city_id', cityId).single();
      if (fetchError) throw fetchError;
      setSelected(data);
      setForm(poleForm(data));
      addressLookupGeneration.current++;
      addressEdited.current = false;
      setLocatingAddress(false);
      setAddressLookupFailed(false);
      setFormStep(step);
      setDetailsOpen(false);
      setDrawerOpen(true);
    } catch (cause) {
      showAppError({ title: 'Não foi possível abrir a edição do poste', description: cause.message, variant: 'destructive' });
    } finally {
      setEditingLoading(false);
    }
  };
  const newPole = (point = null) => {
    if (saveLock.current) return;
    setCreating(true);
    setDetailsOpen(false);
    setDrawerOpen(true);
    setSelected(null);
    setForm({ ...empty, luminaires: [], latitude: point?.lat ?? '', longitude: point?.lng ?? '' });
    addressLookupGeneration.current++;
    addressEdited.current = false;
    setLocatingAddress(false);
    setAddressLookupFailed(false);
    setFormStep(0);
  };
  const updatePoleAddress = (value) => {
    if (saveLock.current) return;
    addressLookupGeneration.current++;
    setLocatingAddress(false);
    setAddressLookupFailed(false);
    addressEdited.current = true;
    setForm((current) => ({ ...current, address: value }));
  };
  const setPoleLocation = async (point) => {
    if (!context.canEditLighting || saveLock.current) return;
    const location = polePosition({ latitude: point?.lat, longitude: point?.lng });
    if (!location) return;
    const { lat, lng } = location;
    const generation = ++addressLookupGeneration.current;
    addressEdited.current = false;
    setAddressLookupFailed(false);
    setForm((current) => ({ ...current, latitude: lat, longitude: lng, address: '' }));
    setLocatingAddress(true);
    try {
      const mapped = await supabase.rpc('mapped_street_address', { p_city_id: cityId, p_lat: lat, p_lng: lng }).maybeSingle();
      let address = !mapped.error ? mapped.data?.address : null;
      if (!address) {
        const geocoded = await reverseGeocodePin({ lat, lng }, { invoke: supabase.functions.invoke.bind(supabase.functions), zoom: 17 });
        address = geocoded?.address;
      }
      if (generation !== addressLookupGeneration.current) return;
      setAddressLookupFailed(!address);
      if (address && !addressEdited.current) setForm((current) => Number(current.latitude) === lat && Number(current.longitude) === lng ? { ...current, address } : current);
    } catch {
      if (generation === addressLookupGeneration.current) setAddressLookupFailed(true);
    } finally {
      if (generation === addressLookupGeneration.current) setLocatingAddress(false);
    }
  };

  const continuePoleForm = () => {
    if (formStep === 1 && creating && (!form.identifier.trim() || !polePosition(form))) {
      showAppError({ title: 'Informe número e localização', description: 'Marque o pin no mapa e informe o número do poste.', variant: 'destructive' });
      return;
    }
    if (formStep === 0 && !isStandardLampType(form.lamp_type)) {
      showAppError({ title: 'Escolha um tipo de lâmpada padronizado', description: 'Selecione uma opção do catálogo ou “Não informado” antes de continuar.', variant: 'destructive' });
      return;
    }
    if (formStep === 0) {
      const detailsError = validatePoleTechnicalDetails({ ...poleTechnicalDetailsPayload(form), luminaires: [] });
      if (detailsError) {
        showAppError({ title: 'Confira os pontos de luz', description: detailsError, variant: 'destructive' });
        return;
      }
    }
    setFormStep((step) => Math.min(step + 1, POLE_FORM_STEPS.length - 1));
  };

  const closePoleForm = () => {
    addressLookupGeneration.current++;
    setLocatingAddress(false);
    setDrawerOpen(false);
    setCreating(false);
  };

  const save = async (action = 'updated') => {
    if (!context.canEditLighting || saveLock.current) return;
    if (action !== 'removed' && (locatingAddress || coordinatesPending)) return;
    if (action !== 'removed' && !isStandardLampType(form.lamp_type)) {
      setFormStep(0);
      showAppError({ title: 'Escolha um tipo de lâmpada padronizado', description: 'O valor antigo foi preservado para consulta. Selecione uma opção do catálogo ou “Não informado” antes de salvar.', variant: 'destructive' });
      return;
    }
    if (action !== 'removed' && (!form.identifier.trim() || !polePosition(form))) {
      setFormStep(1);
      showAppError({ title: 'Informe número e localização', description: 'Marque o pin no mapa e informe o número do poste.', variant: 'destructive' });
      return;
    }
    const details = poleTechnicalDetailsPayload(form);
    const detailsError = action === 'removed' ? null : validatePoleTechnicalDetails({ ...details, luminaires: [] });
    if (detailsError) {
      setFormStep(0);
      showAppError({ title: 'Confira os pontos de luz', description: detailsError, variant: 'destructive' });
      return;
    }
    saveLock.current = true;
    addressLookupGeneration.current++;
    const generation = ++saveGeneration.current;
    setSaving(true);
    try {
      const address = form.address.trim();
      const { error: saveError, data } = await supabase.rpc('gerir_iluminacao_municipal_detalhado', {
        p_city_id: cityId, p_action: action, p_pole_id: form.id,
        p_number: poleCode(form.identifier) || null, p_address: address || null,
        p_lat: action === 'removed' ? null : Number(form.latitude),
        p_lng: action === 'removed' ? null : Number(form.longitude),
        p_lamp_type: normalizeLampType(form.lamp_type) || null,
        p_power_w: form.lamp_power_w === '' ? null : Number(form.lamp_power_w),
        p_status: action === 'removed' ? 'removido' : form.lighting_status,
        p_details: action === 'removed' ? null : details,
      });
      if (generation !== saveGeneration.current) return;
      if (saveError) throw saveError;
      if (!data) throw new Error('O banco não confirmou a alteração do poste. Tente novamente ou avise o administrador.');
      if (action === 'updated') {
        const { data: savedPole, error: readError } = await supabase.from('poles')
          .select('identifier,latitude,longitude').eq('id', data).eq('city_id', cityId).single();
        if (generation !== saveGeneration.current) return;
        if (readError) throw readError;
        if (savedPole?.identifier !== poleCode(form.identifier)) {
          throw new Error('O código do poste não foi gravado no banco. Avise o administrador e tente novamente.');
        }
        const location = polePosition(savedPole);
        const requested = polePosition(form);
        if (!location || !requested || Math.abs(location.lat - requested.lat) > 0.0000001 || Math.abs(location.lng - requested.lng) > 0.0000001) {
          throw new Error('A localização não foi gravada no banco. Avise o administrador para atualizar a função de iluminação e tente novamente.');
        }
      }
      showAppNotice({ title: action === 'created' ? 'Poste cadastrado' : action === 'removed' ? 'Poste removido do mapa ativo' : 'Poste atualizado', description: `Registro ${data} salvo no histórico de iluminação.` });
      if (action !== 'removed') setFocus([Number(form.latitude), Number(form.longitude)]);
      setSelected(null);
      setCreating(false);
      setDrawerOpen(false);
      setRevision((value) => value + 1);
    } catch (cause) {
      if (generation === saveGeneration.current) showAppError({ title: 'Não foi possível atualizar o poste', description: cause.message, variant: 'destructive' });
    } finally {
      saveLock.current = false;
      setSaving(false);
      setLocatingAddress(false);
    }
  };

  const removePole = async () => {
    if (!context.canEditLighting || !selected?.id || selected.lighting_status === 'removido' || saveLock.current || editingLoading) return;
    const pole = selected;
    const generation = ++saveGeneration.current;
    saveLock.current = true;
    setSaving(true);
    try {
      const confirmed = await confirmApp({ title: `Remover ${poleDisplayLabel(pole)}?`, description: 'O poste sairá do mapa ativo. O cadastro e o histórico serão mantidos.', confirmLabel: 'Remover poste', destructive: true });
      if (!confirmed || generation !== saveGeneration.current) return;
      const { error: removeError, data } = await supabase.rpc('gerir_iluminacao_municipal_detalhado', {
        p_city_id: cityId, p_action: 'removed', p_pole_id: pole.id,
        p_number: null, p_address: null, p_lat: null, p_lng: null,
        p_lamp_type: null, p_power_w: null, p_status: 'removido', p_details: null,
      });
      if (generation !== saveGeneration.current) return;
      if (removeError) throw removeError;
      if (!data) throw new Error('O banco não confirmou a remoção do poste. Tente novamente ou avise o administrador.');
      showAppNotice({ title: 'Poste removido do mapa ativo', description: `Registro ${data} salvo no histórico de iluminação.` });
      setSelected(null);
      setDetailsOpen(false);
      setDrawerOpen(false);
      setRevision(value => value + 1);
    } catch (cause) {
      if (generation === saveGeneration.current) showAppError({ title: 'Não foi possível remover o poste', description: cause.message, variant: 'destructive' });
    } finally {
      saveLock.current = false;
      setSaving(false);
    }
  };

  const exportChanges = async (format) => {
    if (!cityId || exporting) return;
    if (fromDate && toDate && fromDate > toDate) {
      showAppError({ title: 'Período inválido', description: 'A data inicial deve ser anterior à data final.', variant: 'destructive' });
      return;
    }
    setExporting(true);
    try {
      const rows = [];
      for (let from = 0; ; from += 500) {
        let request = supabase.from('pole_lighting_changes')
          .select('changed_at,pole_number,address,old_power_w,new_power_w,old_lamp_type,new_lamp_type,old_status,new_status,action')
          .eq('city_id', cityId).order('changed_at', { ascending: false }).range(from, from + 499);
        if (fromDate) request = request.gte('changed_at', new Date(`${fromDate}T00:00:00`).toISOString());
        if (toDate) request = request.lt('changed_at', new Date(new Date(`${toDate}T00:00:00`).getTime() + 86400000).toISOString());
        const { data, error: queryError } = await request;
        if (queryError) throw queryError;
        rows.push(...(data || []));
        if ((data || []).length < 500) break;
      }
      const headers = ['Data', 'Número do poste', 'Endereço', 'Potência antiga', 'Nova potência', 'Lâmpada antiga', 'Nova lâmpada', 'Status anterior', 'Novo status', 'Ação'];
      const body = rows.map((row) => [new Date(row.changed_at).toLocaleString('pt-BR'), poleCode(row.pole_number), row.address || '', row.old_power_w == null ? '' : row.old_power_w, row.new_power_w == null ? '' : row.new_power_w, row.old_lamp_type || '', row.new_lamp_type || '', statusName(row.old_status || ''), statusName(row.new_status || ''), row.action]);
      const name = `iluminacao_${context.municipality.cidade?.name || 'municipio'}_${new Date().toISOString().slice(0, 10)}`.replace(/[^a-zA-Z0-9_-]/g, '_');
      if (format === 'pdf') {
        const pdf = new jsPDF({ orientation: 'landscape' });
        pdf.setFontSize(16);
        pdf.text('Relatório de iluminação pública', 14, 18);
        pdf.setFontSize(9);
        pdf.text(`${context.municipality.nome} · ${rows.length} alterações · Gerado em ${new Date().toLocaleDateString('pt-BR')}`, 14, 25);
        pdf.autoTable({ head: [headers], body, startY: 31, styles: { fontSize: 7 }, headStyles: { fillColor: [190, 36, 25] } });
        pdf.save(`${name}.pdf`);
      } else {
        const csv = `\uFEFF${[headers, ...body].map((row) => row.map(quoteCsv).join(';')).join('\r\n')}`;
        const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
        const anchor = document.createElement('a');
        anchor.href = url;
        anchor.download = `${name}.csv`;
        anchor.click();
        window.setTimeout(() => URL.revokeObjectURL(url), 1000);
      }
    } catch (cause) { showAppError({ title: 'Falha ao exportar relatório', description: cause.message, variant: 'destructive' }); }
    setExporting(false);
  };

  const exportIluminaPe = async () => {
    if (!cityId || exportingIlumina) return;
    if (iluminaRange.from && iluminaRange.to && iluminaRange.from > iluminaRange.to) {
      showAppError({ title: 'Período inválido', description: 'A data inicial deve ser anterior à data final.', variant: 'destructive' });
      return;
    }
    setExportingIlumina(true);
    try {
      const [{ loadIluminaPeReport }, { downloadIluminaPePdf }] = await Promise.all([import('@/lib/iluminaPeReport'), import('@/utils/iluminaPeReportPdf')]);
      const report = await loadIluminaPeReport(supabase, { cityId, dateFrom: iluminaRange.from, dateTo: iluminaRange.to });
      if (!report.requests) {
        showAppError({ title: 'Nenhuma solicitação do Ilumina PE', description: 'Não há solicitações de iluminação do tipo Ilumina PE neste período.', variant: 'destructive' });
        return;
      }
      await downloadIluminaPePdf({ report, municipality: context.municipality, dateFrom: iluminaRange.from, dateTo: iluminaRange.to });
      showAppNotice({ title: 'Relatório do Ilumina PE gerado', description: `${report.poles.toLocaleString('pt-BR')} postes verificados: ${report.led.length.toLocaleString('pt-BR')} com LED no inventário.` });
    } catch (cause) {
      showAppError({ title: 'Falha ao gerar o relatório do Ilumina PE', description: cause.message, variant: 'destructive' });
    } finally {
      setExportingIlumina(false);
    }
  };

  if (context.loading) return <div className="flex min-h-96 items-center justify-center"><Loader2 className="h-6 w-6 animate-spin" /></div>;
  if (!context.municipality) return <div className="page-shell-fluid py-10"><h1 className="text-2xl font-bold">Acesso institucional necessário</h1></div>;
  if (!context.enabledCategoryIds?.includes('iluminacao')) return <div className="page-shell-fluid py-10"><h1 className="text-2xl font-bold">Iluminação indisponível</h1><p className="mt-2 text-sm text-content-secondary">Esta categoria está desativada para a prefeitura.</p></div>;
  const updateFilters = (next) => { setFilters(next); setDraftFilters(next); setSelected(null); setDetailsOpen(false); };
  const clearFilters = () => { updateFilters(EMPTY_FILTERS); setSearch(''); setCoordinateTarget(null); setCoordinateReset((value) => value + 1); };
  const activeFilterCount = Number(filters.status !== 'all') + Number(filters.removed);
  const lightingMetrics = [
    ['all', 'Postes cadastrados', LampDesk, 'bg-surface-subtle text-content-primary', 'border-edge-default'],
    ['aceso', 'Sem problema registrado', Lightbulb, 'bg-success-bg text-success-fg', 'border-success-border'],
    ['apagado', 'Apagados / com problema', Circle, 'bg-danger-subtleBg text-danger-subtleFg', 'border-brand/20'],
  ];
  const changeMapExpanded = (next) => { setMapExpanded(next); setFiltersOpen(false); };
  const openFilters = () => {
    setPanel('filters');
    setFiltersOpen(true);
    window.setTimeout(() => document.getElementById('lighting-search')?.focus({ preventScroll: true }), 0);
  };
  const openIluminaPeReport = () => {
    setPanel('report');
    setFiltersOpen(true);
    window.setTimeout(() => {
      const section = document.getElementById('ilumina-pe-report-title');
      section?.scrollIntoView({ block: 'center', behavior: 'smooth' });
      section?.closest('section')?.querySelector('button')?.focus({ preventScroll: true });
    }, 50);
  };
  return <div className="municipal-lighting-page municipal-workspace-page page-shell-fluid min-w-0 pb-8 text-content-primary" style={{ paddingInline: 'clamp(1rem, 2vw, 2rem)' }}>
    <Helmet><title>Mapa de iluminação | Prefeitura</title><meta name="robots" content="noindex" /></Helmet>
    <MunicipalPageHeader eyebrow="Infraestrutura da cidade" title="Iluminação pública" description={context.canEditLighting ? 'Encontre um poste no mapa para consultar ou atualizar.' : 'Encontre um poste no mapa para consultar as informações.'} action={<>
      {context.canEditLighting && <Button onClick={() => newPole()}><Plus className="mr-2 h-4 w-4" />Adicionar poste</Button>}
      <DropdownMenu><DropdownMenuTrigger asChild><Button variant="outline" size="icon" aria-label="Mais ações da iluminação"><MoreHorizontal className="h-5 w-5" /></Button></DropdownMenuTrigger><DropdownMenuContent align="end">
        {context.canReadAttendance && <DropdownMenuItem onSelect={() => setPendingOpen(true)}><Wrench className="mr-2 h-4 w-4" />Pendências{pendingCount != null && <span className="ml-auto pl-3 tabular-nums">{pendingCount.toLocaleString('pt-BR')}</span>}</DropdownMenuItem>}
        {context.canEditLighting && <DropdownMenuItem onSelect={() => setBulkOpen(true)}>Alterar lâmpadas em massa</DropdownMenuItem>}
        <DropdownMenuItem onSelect={openIluminaPeReport}><Download className="mr-2 h-4 w-4" />Verificação Ilumina PE</DropdownMenuItem>
      </DropdownMenuContent></DropdownMenu>
    </>} />
    <MunicipalMobileDisclosure title="Resumo da iluminação" hint={summary ? `${summary.all.toLocaleString('pt-BR')} postes cadastrados` : summaryError ? 'Indicadores indisponíveis' : 'Carregando indicadores…'} className="municipal-lighting-summary">
    <section aria-label="Indicadores de iluminação da cidade" className="mt-5 grid grid-cols-2 gap-3 xl:grid-cols-3">{lightingMetrics.map(([status, label, Icon, tone, border]) => <button key={status} type="button" onClick={() => updateFilters({ ...filters, status })} aria-pressed={filters.status === status} className={'flex min-w-0 items-start gap-3 rounded-xl border bg-surface-raised p-4 text-left shadow-sm transition-all hover:-translate-y-0.5 hover:shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand ' + (filters.status === status && status !== 'all' ? border + ' ring-1 ring-inset ring-edge-default' : 'border-edge-subtle')}><span className={'flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ' + tone}><Icon className={'h-5 w-5 ' + (Icon === Circle ? 'fill-current' : '')} /></span><span className="min-w-0"><strong className="block text-2xl font-bold tabular-nums tracking-tight">{summary?.[status]?.toLocaleString('pt-BR') ?? '—'}</strong><span className="mt-0.5 block text-xs font-medium text-content-secondary">{label}</span><span className="mt-1 block text-[11px] tabular-nums text-content-secondary">{status === 'all' ? 'No cadastro ativo da cidade' : summary ? (summary.all ? (summary[status] / summary.all * 100) : 0).toLocaleString('pt-BR', { maximumFractionDigits: 1 }) + '% do total' : 'Carregando…'}</span></span></button>)}</section>
    <p className="mt-2 text-xs text-content-secondary">Indicadores de toda a cidade. “Sem problema registrado” não significa funcionamento verificado em campo.</p>
    {summaryError && <p role="status" className="mt-2 text-xs text-danger">Não foi possível carregar os indicadores. <button type="button" onClick={() => setRevision((value) => value + 1)} className="underline">Tentar novamente</button></p>}
    </MunicipalMobileDisclosure>
    <FullscreenMapPanel title="Mapa de iluminação pública" className="mt-5" open={mapExpanded} onOpenChange={changeMapExpanded} hideExpandButton>
    <section className={'relative min-w-0 ' + (mapExpanded ? 'h-full min-h-0 overflow-hidden' : '')}>
      <div className={'min-w-0 ' + (mapExpanded ? 'relative h-full min-h-0' : '')}><MunicipalLightingMap center={center} focus={focus} coordinateTarget={coordinateTarget} items={mapItems} selected={selected} loading={loading} count={poleCount} onBounds={setBounds} onSelect={editPole} onFilters={openFilters} fullscreen={mapExpanded} onFullscreenChange={changeMapExpanded} />{error && <p role="alert" className={'mt-2 text-sm text-danger ' + (mapExpanded ? 'absolute bottom-24 left-4 right-4 z-[600] rounded-lg bg-surface-raised p-3' : '')}>{error}<button type="button" onClick={loadVisible} className="ml-2 underline">Tentar novamente</button></p>}</div>
      <aside aria-label="Ferramentas do mapa de iluminação" className={'absolute inset-y-3 right-3 z-[700] min-w-0 w-[min(22rem,calc(100%_-_1.5rem))] content-start gap-2 overflow-y-auto rounded-2xl border border-edge-subtle bg-surface-raised shadow-lg ' + (filtersOpen ? 'grid' : 'hidden')}>
        <div className="flex items-center justify-between px-4 pt-3"><h2 className="text-sm font-semibold">Ferramentas do mapa</h2><Button type="button" variant="ghost" size="icon" aria-label="Fechar busca e filtros" onClick={() => setFiltersOpen(false)}><X className="h-4 w-4" /></Button></div>
        <section className="min-w-0 overflow-hidden rounded-2xl border border-edge-subtle bg-surface-raised shadow-sm">
          <div role="tablist" aria-label="Ferramentas de iluminação" className="flex border-b border-edge-subtle px-3">{[['filters', 'Busca e filtros', SlidersHorizontal], ['report', 'Relatório', Download]].map(([key, label, Icon]) => <button key={key} id={'lighting-tab-' + key} role="tab" aria-selected={panel === key} aria-controls={'lighting-panel-' + key} type="button" onClick={() => setPanel(key)} className={'flex min-h-12 items-center gap-1.5 border-b-2 px-3 text-xs font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand ' + (panel === key ? 'border-brand text-brand' : 'border-transparent text-content-secondary hover:text-content-primary')}><Icon className="h-3.5 w-3.5 shrink-0" />{label}{key === 'filters' && activeFilterCount > 0 && <span className="rounded bg-brand-subtleBg px-1.5 py-0.5 text-[10px]">{activeFilterCount}</span>}</button>)}</div>
          {panel === 'filters' ? <div id="lighting-panel-filters" role="tabpanel" aria-labelledby="lighting-tab-filters" className="space-y-4 p-4">
            <label className="block text-xs font-semibold" htmlFor="lighting-search">Buscar poste<div className="relative mt-1.5"><Search className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-content-secondary" /><Input id="lighting-search" value={search} onChange={(event) => { setSearch(event.target.value); if (coordinateTarget) { setCoordinateTarget(null); setCoordinateReset((value) => value + 1); } }} placeholder="Número do poste ou endereço" className="bg-surface-subtle pl-9 text-xs" /></div></label>
            <LightingCoordinateSearch cityId={cityId} filters={filters} revision={revision} resetKey={coordinateReset} onLocate={(point) => { setSearch(''); setCoordinateTarget(point); setFocus([point.lat, point.lng]); setSelected(null); setDetailsOpen(false); }} onSelect={editPole} renderStatus={(pole) => <PoleStatus pole={pole} />} />
            <label className="block text-xs font-semibold">Status<select id="lighting-status-filter" className={inputClass + ' text-xs'} value={draftFilters.status} onChange={(event) => setDraftFilters((current) => ({ ...current, status: event.target.value }))}><option value="all">Todos os status</option>{STATUS.map(([key, label]) => <option key={key} value={key}>{key === 'apagado' ? 'Apagado ou com problema' : label}</option>)}</select></label>
            <label className="flex items-center gap-2 text-xs text-content-secondary"><input type="checkbox" checked={draftFilters.removed} onChange={(event) => setDraftFilters((current) => ({ ...current, removed: event.target.checked }))} className="h-3.5 w-3.5 accent-brand" />Incluir postes removidos</label>
            <div className="grid grid-cols-2 gap-2"><Button size="sm" onClick={() => updateFilters(draftFilters)} className="text-xs"><Search className="mr-1.5 h-3.5 w-3.5" />Aplicar filtros</Button><Button size="sm" variant="outline" onClick={clearFilters} className="text-xs"><RotateCcw className="mr-1.5 h-3.5 w-3.5" />Limpar</Button></div>
            {search.trim() && <div aria-label="Resultados de postes" aria-live="polite" className="max-h-72 divide-y divide-edge-subtle overflow-y-auto border-t border-edge-subtle">{searching ? <p className="py-3 text-xs text-content-secondary">Buscando postes…</p> : results.length ? <><p className="py-2 text-[11px] text-content-secondary">{searchCount.toLocaleString('pt-BR')} encontrado(s){searchCount > results.length ? ` · exibindo os primeiros ${results.length}. Refine a busca para localizar o poste.` : ''}. A busca não altera o total do mapa.</p>{results.map((pole) => <button key={pole.id} type="button" onClick={() => editPole(pole)} className="block w-full rounded-lg px-1 py-3 text-left hover:bg-surface-subtle focus-visible:ring-2 focus-visible:ring-brand"><span className="flex items-center justify-between gap-2"><strong className="text-xs">{poleDisplayLabel(pole)}</strong><ArrowRight className="h-3.5 w-3.5 shrink-0 text-content-secondary" /></span><span className="mt-1 block text-xs text-content-secondary">{pole.address || 'Sem endereço'}</span><span className="mt-1.5 block"><PoleStatus pole={pole} /></span></button>)}</> : <p className="py-3 text-xs text-content-secondary">Nenhum poste encontrado. Tente outro número ou endereço.</p>}</div>}
          </div> : <div id="lighting-panel-report" role="tabpanel" aria-labelledby="lighting-tab-report" className="space-y-4 p-4"><div className="flex h-10 w-10 items-center justify-center rounded-xl bg-brand-subtleBg text-brand"><History className="h-5 w-5" /></div><div><h2 className="text-sm font-semibold">Histórico de iluminação</h2><p className="mt-1 text-xs leading-5 text-content-secondary">Exporte as alterações de status, lâmpada e potência registradas no período.</p></div><div className="grid grid-cols-2 gap-2"><label className="min-w-0 text-xs font-semibold">De<Input type="date" className="mt-1 w-full min-w-0 px-2 text-xs" value={fromDate} onChange={(event) => setFromDate(event.target.value)} /></label><label className="min-w-0 text-xs font-semibold">Até<Input type="date" className="mt-1 w-full min-w-0 px-2 text-xs" value={toDate} onChange={(event) => setToDate(event.target.value)} /></label></div><div className="grid grid-cols-2 gap-2"><Button size="sm" variant="outline" disabled={exporting} onClick={() => exportChanges('pdf')}><Download className="mr-1.5 h-3.5 w-3.5" />PDF</Button><Button size="sm" variant="outline" disabled={exporting} onClick={() => exportChanges('csv')} className="text-xs"><Download className="mr-1.5 h-3.5 w-3.5" />Planilha CSV</Button></div><p className="text-[11px] text-content-secondary">Relatório da cidade, independente dos filtros do mapa.</p>
            <section aria-labelledby="ilumina-pe-report-title" className="space-y-3 border-t border-edge-subtle pt-4"><div><h2 id="ilumina-pe-report-title" className="text-sm font-semibold">Verificação Ilumina PE</h2><p className="mt-1 text-xs leading-5 text-content-secondary">Confere no inventário se os postes das solicitações do Ilumina PE já estão com LED. Use o período de cadastro para separar cada licitação.</p></div>
              <div className="grid grid-cols-2 gap-2"><label className="min-w-0 text-xs font-semibold">Cadastradas de<Input type="date" className="mt-1 w-full min-w-0 px-2 text-xs" value={iluminaRange.from} onChange={(event) => setIluminaRange((current) => ({ ...current, from: event.target.value }))} /></label><label className="min-w-0 text-xs font-semibold">Até<Input type="date" className="mt-1 w-full min-w-0 px-2 text-xs" value={iluminaRange.to} min={iluminaRange.from || undefined} onChange={(event) => setIluminaRange((current) => ({ ...current, to: event.target.value }))} /></label></div>
              <Button size="sm" variant="outline" className="w-full" disabled={exportingIlumina} onClick={exportIluminaPe}>{exportingIlumina ? <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" /> : <Download className="mr-1.5 h-3.5 w-3.5" />}{exportingIlumina ? 'Gerando relatório…' : 'Baixar verificação em PDF'}</Button>
              <p className="text-[11px] text-content-secondary">Sem datas, inclui todas as solicitações do Ilumina PE da cidade.</p>
            </section></div>}
        </section>
      </aside>
    </section>
    </FullscreenMapPanel>
    <MunicipalDrawer open={pendingOpen && context.canReadAttendance} onClose={() => setPendingOpen(false)} title="Pendências de iluminação" description="Postes com problema e ordens de serviço em aberto na cidade.">
      <LightingPendingPanel municipalityId={context.municipality.id} cityId={cityId} revision={revision} showHeading={false} />
    </MunicipalDrawer>
    <BulkLampDialog open={bulkOpen} onClose={() => setBulkOpen(false)} cityId={cityId} onSaved={() => setRevision((value) => value + 1)} />
    <PoleDetailsDialog open={detailsOpen && Boolean(selected)} onOpenChange={setDetailsOpen} pole={selected} city={context.municipality.cidade} related={related} canEdit={context.canEdit} canEditLighting={context.canEditLighting} editingLoading={editingLoading} saving={saving} onEdit={beginEditPole} onRemove={removePole} />
    <MunicipalDrawer task open={drawerOpen} onClose={closePoleForm} busy={saving} variant="lighting" placement="center" bodyScroll={formStep !== 1}
      title={creating ? 'Novo poste' : selected ? poleDisplayLabel(selected) : 'Poste'}
      description={creating ? 'Cadastre a lâmpada e a localização.' : 'Atualize a lâmpada e a localização.'}
      activeSection={formStep}
      navigation={<div aria-label="Etapas do cadastro do poste"><div className="flex items-center justify-between gap-3 text-xs"><span className="font-semibold text-brand">Etapa {formStep + 1} de {POLE_FORM_STEPS.length}</span><span className="font-medium text-content-secondary">{POLE_FORM_STEPS[formStep]}</span></div><ol className="mt-2 grid grid-cols-2 gap-1.5">{POLE_FORM_STEPS.map((label, index) => <li key={label} aria-current={index === formStep ? 'step' : undefined} aria-label={`${index + 1}. ${label}`} className={'h-1.5 rounded-full ' + (index <= formStep ? 'bg-brand' : 'bg-surface-subtle')} />)}</ol></div>}
      footer={<div className="flex items-center justify-between gap-2"><Button type="button" variant="outline" disabled={saving} onClick={() => formStep === 0 ? closePoleForm() : setFormStep((step) => step - 1)}>{formStep === 0 ? 'Cancelar' : 'Voltar'}</Button><div className="flex items-center gap-2">{formStep === POLE_FORM_STEPS.length - 1 && selected && context.canEditLighting && selected.lighting_status !== 'removido' && <Button type="button" variant="outline" disabled={saving} onClick={removePole}><Trash2 className="mr-1.5 h-4 w-4" />Remover</Button>}{context.canEditLighting && <Button type="button" disabled={saving || (formStep === POLE_FORM_STEPS.length - 1 && (locatingAddress || coordinatesPending))} onClick={() => formStep === POLE_FORM_STEPS.length - 1 ? save(creating ? 'created' : 'updated') : continuePoleForm()}>{saving ? 'Salvando…' : formStep === POLE_FORM_STEPS.length - 1 ? 'Salvar poste' : 'Continuar'}</Button>}</div></div>}>
      <MunicipalPoleFormSteps key={form.id ?? 'new'} step={formStep} form={form} setForm={setForm} creating={creating} selected={selected} saving={saving} canEditLocation={context.canEditLighting} onCoordinatesPendingChange={setCoordinatesPending} locatingAddress={locatingAddress} addressLookupFailed={addressLookupFailed} center={center} city={context.municipality.cidade} onLocationChange={setPoleLocation} onAddressChange={updatePoleAddress} />
    </MunicipalDrawer>
  </div>;
}
