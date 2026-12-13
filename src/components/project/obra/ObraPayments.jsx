import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp, ArrowUpDown, ChevronDown, ExternalLink, LayoutGrid, Loader2, Lock, Search, Settings2, Table2, Trash2 } from "lucide-react";
import { Fragment, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Progress } from "@/components/ui/progress";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { supabase } from "@/lib/customSupabaseClient";
import { PaymentMeasurementDetails } from './PaymentMeasurementDetails';

function formatCurrency(value) {
  return new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(Number(value) || 0);
}

export function ObraPaymentsSummary({
  phaseName,
  totalPaid,
  expectedValue = 0,
  totalPaidAllPhases = 0,
  totalExpectedAllPhases = 0,
  onConsult,
}) {
  const phasePct = expectedValue ? Math.min((Number(totalPaid) / Number(expectedValue)) * 100, 100) : 0;
  const totalPct = totalExpectedAllPhases ? Math.min((Number(totalPaidAllPhases) / Number(totalExpectedAllPhases)) * 100, 100) : 0;

  return (
    <div className="px-4 sm:px-6 py-6 sm:py-7 lg:px-4 lg:py-6 2xl:px-6 2xl:py-7">
      <div className="flex items-center justify-between gap-3 mb-6">
        <div className="flex items-center gap-2 min-w-0">
          <span className="h-1.5 w-1.5 rounded-full bg-red-500" />
          <div className="min-w-0 text-[14px] font-semibold uppercase tracking-wider text-muted-foreground truncate">
            Pagamentos{phaseName ? ` — ${phaseName}` : ""}
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-3 mb-4">
        <div className="bg-background border border-border rounded-2xl p-4 shadow-sm">
          <div className="flex items-start gap-3">
            <span className="inline-flex h-9 w-9 items-center justify-center rounded-full bg-blue-100 text-blue-700 shrink-0">
              <Lock className="h-4 w-4" />
            </span>
            <div className="min-w-0 flex-1">
              <div className="text-xs font-medium text-muted-foreground">Pago na Fase Atual</div>
              <div className="text-xl font-bold text-foreground mt-1">{formatCurrency(totalPaid)}</div>
              <div className="mt-3">
                <div className="text-xs text-blue-700 mb-2">{Math.round(phasePct)}% do previsto</div>
                <Progress value={phasePct} className="h-1.5 bg-muted" indicatorClassName="bg-blue-600" />
              </div>
            </div>
          </div>
        </div>

        <div className="bg-background border border-border rounded-2xl p-4 shadow-sm">
          <div className="flex items-start gap-3">
            <span className="inline-flex h-9 w-9 items-center justify-center rounded-full bg-emerald-100 text-emerald-700 shrink-0">
              <Lock className="h-4 w-4" />
            </span>
            <div className="min-w-0 flex-1">
              <div className="text-xs font-medium text-muted-foreground">Total Pago (Todas as Fases)</div>
              <div className="text-xl font-bold text-foreground mt-1">{formatCurrency(totalPaidAllPhases)}</div>
              <div className="mt-3">
                <div className="text-xs text-emerald-700 mb-2">{Math.round(totalPct)}% do contrato</div>
                <Progress value={totalPct} className="h-1.5 bg-muted" indicatorClassName="bg-emerald-600" />
              </div>
            </div>
          </div>
        </div>
      </div>

      <div className="mt-6 rounded-2xl border border-red-100 bg-background p-5 shadow-sm sm:p-6">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div className="min-w-0">
            <button type="button" className="text-left" onClick={onConsult}>
              <div className="text-xl font-semibold text-foreground mb-2">Ver todos os pagamentos</div>
              <div className="text-md text-muted-foreground">Acesse a lista completa organizada por empenho, credor e tipo.</div>
            </button>
            <div className="text-[14px] text-muted-foreground mt-2">
              Para consultar valores das fases anteriores <br /> vá até{" "}
              <a href="#historico-licitacoes" className="text-red-600 underline underline-offset-2">
                Histórico de Licitações
              </a>
              .
            </div>
          </div>

          <Button
            type="button"
            onClick={onConsult}
            className="sm:ml-8 sm:px-12 sm:py-6 bg-red-500 hover:bg-red-600 text-white w-full sm:w-auto shadow-md hover:shadow-lg"
          >
            Consultar pagamentos
            <ArrowRight className="h-4 w-4 ml-2" />
          </Button>
        </div>
      </div>

      
    </div>
  );
}

export function ObraPayments({
  payments,
  phaseName,
  embedded = false,
  measurementId = null,
  defaultCreditorName = "",
  defaultContractorId = null,
  canAdd = false,
  onAddPayment,
  onEditPayment,
  onDeletePayment,
  onBack,
  onRefresh,
}) {
  const Container = embedded ? "div" : "section";
  const containerClassName = embedded ? "p-4 sm:p-6 lg:p-4 2xl:p-6" : "bg-card rounded-lg border p-4 sm:p-6 lg:p-4 2xl:p-6";
  const list = Array.isArray(payments) ? payments : [];

  const PAGE_SIZE = 5;
  const [query, setQuery] = useState("");
  const [yearFilter, setYearFilter] = useState("all");
  const [commitmentFilter, setCommitmentFilter] = useState("all");
  const [typeFilter, setTypeFilter] = useState("all");
  const [sortKey, setSortKey] = useState("payment_date");
  const [sortDir, setSortDir] = useState("desc");
  const [page, setPage] = useState(1);
  const [desktopView, setDesktopView] = useState("table");
  const [isManageOpen, setIsManageOpen] = useState(false);
  const [openGroupKeys, setOpenGroupKeys] = useState(() => new Set());
  const [openDescription, setOpenDescription] = useState({ isOpen: false, text: "" });
  const [manageQuery, setManageQuery] = useState("");
  const [manageYearFilter, setManageYearFilter] = useState("all");
  const [manageCommitmentFilter, setManageCommitmentFilter] = useState("all");
  const [manageTypeFilter, setManageTypeFilter] = useState("all");
  const [manageSortKey, setManageSortKey] = useState("payment_date");
  const [manageSortDir, setManageSortDir] = useState("desc");
  const [managePage, setManagePage] = useState(1);
  const [isImportOpen, setIsImportOpen] = useState(false);
  const [importPortal, setImportPortal] = useState("floresta");
  const [importUrl, setImportUrl] = useState("");
  const [importHistory, setImportHistory] = useState("");
  const [importNumber, setImportNumber] = useState("");
  const [importPaidOnly, setImportPaidOnly] = useState(true);
  const [importLoading, setImportLoading] = useState(false);
  const [importError, setImportError] = useState("");
  const [importPayload, setImportPayload] = useState(null);
  const [importSupplierResult, setImportSupplierResult] = useState(null);
  const [importSelected, setImportSelected] = useState(() => new Set());
  const [importEdits, setImportEdits] = useState({});
  const [importCommitmentType, setImportCommitmentType] = useState("");
  const importBodyRef = useRef(null);
  const importListRef = useRef(null);
  const importListPosition = useRef(null);
  const importDetailRef = useRef(null);
  const isTomeContaSupplierLink = /\btomeconta\.tcepe\.tc\.br\/fornecedor(?:[/?#]|$)/i.test(importUrl);
  const importHasPayments = Boolean(importPayload?.payments.length);
  const orderedCommitments = useMemo(() => {
    const commitments = importSupplierResult?.commitments ?? [];
    return [...commitments].sort((first, second) => Number(second.paid_amount > 0) - Number(first.paid_amount > 0));
  }, [importSupplierResult]);

  useEffect(() => {
    if (importPayload) {
      if (importBodyRef.current) importBodyRef.current.scrollTop = 0;
      importDetailRef.current?.focus({ preventScroll: true });
    }
  }, [importPayload]);

  useEffect(() => {
    if (importPayload || importLoading || !importListPosition.current || !importListRef.current) return;
    const { index, listScroll, bodyScroll } = importListPosition.current;
    importListPosition.current = null;
    const list = importListRef.current;
    list.scrollTop = listScroll;
    if (importBodyRef.current) importBodyRef.current.scrollTop = bodyScroll;
    list.querySelectorAll("button")[index]?.focus({ preventScroll: true });
  }, [importPayload, importLoading]);

  const parsePtBrDate = useCallback((value) => {
    const str = String(value || "").trim();
    if (!str) return null;
    const parts = str.split("/");
    if (parts.length !== 3) return null;
    const [dd, mm, yyyy] = parts;
    const d = new Date(`${yyyy}-${mm}-${dd}T00:00:00Z`);
    return Number.isNaN(d.getTime()) ? null : d;
  }, []);

  const parseDashDateToIso = useCallback((value) => {
    const str = String(value || "").trim();
    if (!str) return null;
    const parts = str.split("-");
    if (parts.length !== 3) return null;
    const [dd, mm, yyyy] = parts;
    if (!dd || !mm || !yyyy) return null;
    return `${yyyy}-${mm}-${dd}`;
  }, []);

  const canImportPortal = Boolean(canAdd && measurementId);

  const openImport = useCallback(() => {
    importListPosition.current = null;
    setImportError("");
    setImportPayload(null);
    setImportSupplierResult(null);
    setImportSelected(new Set());
    setImportEdits({});
    setImportCommitmentType("");
    setImportUrl("");
    setImportHistory("");
    setImportNumber("");
    setImportPaidOnly(true);
    setIsImportOpen(true);
  }, []);

  const getInvokeErrorMessage = useCallback(async (err, fallback) => {
    const status = err?.context?.status;
    const rawBody = err?.context?.body;
    let body = rawBody;
    if (typeof err?.context?.json === "function") {
      body = await err.context.json().catch(() => null);
    } else if (typeof rawBody === "string") {
      try {
        body = JSON.parse(rawBody);
      } catch {
        body = { message: rawBody };
      }
    }

    const bodyError = typeof body?.error === "string" ? body.error : "";
    const bodyMessage = typeof body?.message === "string" ? body.message : "";
    const rawSnippet = typeof rawBody === "string" ? rawBody.slice(0, 280) : "";
    if (bodyError === "supplier_not_found") return "Fornecedor não encontrado. Confira o link do Tome Conta.";
    if (bodyError === "supplier_page_unavailable") return "O Tome Conta não retornou essa página. Tente buscar novamente ou refine o histórico.";
    if (bodyError.startsWith("portal_request_failed_")) return "O portal não respondeu à consulta. Tente novamente em instantes.";
    const message = bodyError || bodyMessage || err?.message || (rawSnippet ? `Erro: ${rawSnippet}` : fallback);
    if (typeof message === "string" && message.toLowerCase().includes("no api key found")) {
      const enriched = "Sem apikey (VITE_SUPABASE_ANON_KEY ausente/invalidada no front). Verifique seu .env e reinicie o dev server.";
      return status ? `${enriched} (HTTP ${status})` : enriched;
    }
    return status ? `${message} (HTTP ${status})` : message;
  }, []);

  const fetchFromPortal = useCallback(async ({
    url: targetUrl = importUrl,
    history = importHistory,
    number = importNumber,
    paidOnly = importPaidOnly,
    page = 1,
    keepSupplierResult = false,
    commitment = null,
  } = {}) => {
    const rawUrl = targetUrl.trim();
    // Links copied de mensagens/Markdown podem conter quebras de linha, <> ou o escape \\&.
    const cleanedUrl = rawUrl
      .replace(/^<|>$/g, "")
      .replace(/^\[([^\]]+)\]\([^)]*\)$/, "$1")
      .replace(/\\&/g, "&")
      .replace(/[\u200B-\u200D\uFEFF]/g, "")
      .replace(/\s+/g, "");
    const url = cleanedUrl.match(/https?:\/\/[^\s<>"']+/i)?.[0] || cleanedUrl;
    if (!url) {
      setImportError("Cole o link do portal para buscar os pagamentos.");
      return;
    }

    let parsed;
    try {
      parsed = new URL(url);
      if (!["https:", "http:"].includes(parsed.protocol)) throw new Error();
    } catch {
      setImportError("Link inválido. Cole somente a URL completa do portal (incluindo https://), sem texto antes ou depois.");
      return;
    }

    const isTomeConta = parsed.hostname === "tomeconta.tcepe.tc.br";
    if (!isTomeConta && parsed.hostname !== "floresta.pe.gov.br") {
      setImportError("Cole um link do Tome Conta ou do Portal de Floresta.");
      return;
    }

    const isSupplier = isTomeConta && parsed.pathname.replace(/\/+$/, "") === "/fornecedor";
    setImportPortal(isTomeConta ? "tomeconta" : "floresta");
    setImportLoading(true);
    setImportError("");
    setImportPayload(null);
    if (!keepSupplierResult) {
      importListPosition.current = null;
      setImportSupplierResult(null);
    }
    setImportSelected(new Set());
    try {
      const fnName = isTomeConta ? "scrape-tomeconta-empenho" : "scrape-floresta-empenho";
      const { data, error } = await supabase.functions.invoke(fnName, {
        body: isSupplier ? { url, history, commitment_number: number.trim(), paid_only: paidOnly, page } : { url },
      });
      if (error) {
        setImportError(await getInvokeErrorMessage(error, "Falha ao buscar dados do portal."));
        return;
      }
      if (Array.isArray(data?.commitments)) {
        setImportSupplierResult({ url, history, number, paidOnly, page, commitments: data.commitments, hasMore: Boolean(data.has_more) });
        if (!data.commitments.length) {
          setImportError(paidOnly
            ? "Nenhum empenho com valor pago encontrado. Confira o número ou desmarque “Somente com valor pago”."
            : "Nenhum empenho encontrado. Confira o link, o número ou o histórico.");
        }
        return;
      }
      const paymentsRaw = Array.isArray(data?.payments) ? data.payments : [];
      const payments = paymentsRaw.map((p, idx) => ({ ...p, _row_key: String(idx) }));
      const listedTotal = commitment?.paid_amount;
      const reportedTotal = data?.reported_paid_amount;
      const payload = {
        portal_link: data?.portal_link || url,
        portal_auth_code: data?.portal_auth_code || "",
        commitment_number: data?.commitment_number || commitment?.commitment_number || "",
        commitment_type: data?.commitment_type || "",
        commitment_date: data?.commitment_date || "",
        creditor_name: data?.creditor_name || "",
        jurisdiction: commitment?.jurisdiction || "",
        commitment_history: commitment?.commitment_history || "",
        reported_paid_amount: reportedTotal === 0 && listedTotal > 0 ? listedTotal : reportedTotal ?? listedTotal ?? null,
        payments,
      };
      setImportPayload(payload);
      setImportCommitmentType(String(payload.commitment_type || "").trim());
      setImportSelected(new Set(payments.filter((p) => !p.payment_date_inferred).map((p) => p._row_key)));
      setImportEdits(
        Object.fromEntries(
          payments.map((p) => {
            const key = String(p?._row_key);
            return [
              key,
              {
                installment: String(p?.installment || "").trim(),
                payment_date: p.payment_date_inferred ? "" : parseDashDateToIso(p.opened_at) || "",
                value: p?.value != null ? String(p.value) : "",
                history: String(p?.history || "").trim(),
                kind: String(p?.kind || "").trim(),
              },
            ];
          })
        )
      );
    } catch (e) {
      setImportError(await getInvokeErrorMessage(e, "Não foi possível buscar os dados do portal."));
    } finally {
      setImportLoading(false);
    }
  }, [importUrl, importHistory, importNumber, importPaidOnly, parseDashDateToIso, getInvokeErrorMessage]);

  const changeSupplierPage = (page) => {
    const { url, history, number, paidOnly } = importSupplierResult;
    fetchFromPortal({ url, history, number, paidOnly, page, keepSupplierResult: true });
  };

  const openSupplierCommitment = (commitment, index) => {
    importListPosition.current = {
      index,
      listScroll: importListRef.current?.scrollTop ?? 0,
      bodyScroll: importBodyRef.current?.scrollTop ?? 0,
    };
    fetchFromPortal({ url: commitment.portal_link, keepSupplierResult: true, commitment });
  };

  const returnToCommitments = () => {
    setImportPayload(null);
    setImportError("");
  };

  const toggleImportRow = useCallback((key) => {
    setImportSelected((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  }, []);

  const updateImportEdit = useCallback((key, patch) => {
    setImportEdits((prev) => ({
      ...prev,
      [key]: {
        ...(prev[key] || {}),
        ...patch,
      },
    }));
  }, []);

  const saveImportedPayments = useCallback(async () => {
    if (!importPayload) return;
    if (!measurementId) return;

    const commitmentNumber = String(importPayload.commitment_number || "").trim() || null;
    const commitmentType = String(importCommitmentType || importPayload.commitment_type || "").trim() || null;
    const commitmentDate = String(importPayload.commitment_date || "").trim() || null;
    const portalAuthCode = String(importPayload.portal_auth_code || "").trim() || null;
    const creditorName =
      String(defaultCreditorName || "").trim() ||
      String(importPayload.creditor_name || "").trim() ||
      null;
    const portalLink = String(importPayload.portal_link || "").trim() || null;
    const rows = (importPayload.payments || [])
      .map((p, idx) => ({ p, key: String(p?._row_key ?? idx) }))
      .filter((x) => importSelected.has(x.key))
      .map(({ p, key }) => {
        const edit = importEdits[key] || {};
        const paymentDate = String(edit.payment_date || "").trim() || null;
        const value = Number(edit.value);
        return {
          measurement_id: measurementId,
          payment_date: paymentDate,
          value: Number.isFinite(value) ? value : null,
          commitment_number: commitmentNumber,
          commitment_type: commitmentType,
          commitment_date: commitmentDate,
          installment: String(edit.installment || "").trim() || null,
          payment_description: String(edit.history || "").trim() || null,
          creditor_name: creditorName,
          contractor_id: defaultContractorId,
          portal_link: portalLink,
          portal_auth_code: portalAuthCode,
        };
      });

    if (!rows.length) {
      setImportError("Selecione pelo menos um pagamento válido para salvar.");
      return;
    }

    if (rows.some((row) => !row.payment_date || !row.value)) {
      setImportError("Preencha a data e o valor de cada pagamento selecionado.");
      return;
    }

    setImportLoading(true);
    setImportError("");
    try {
      const installments = rows.map((r) => r.installment).filter(Boolean);
      const installmentKeys = installments.map((v) => String(v || "").trim()).filter(Boolean);
      const uniqueInstallments = new Set(installmentKeys);
      const hasRepeatedInstallments = uniqueInstallments.size && uniqueInstallments.size < installmentKeys.length;
      let toInsert = rows;
      if (portalAuthCode && installments.length) {
        if (!hasRepeatedInstallments && !portalAuthCode.startsWith("TOMECONTA_")) {
          let query = supabase
            .from("public_work_payments")
            .select("installment")
            .eq("measurement_id", measurementId)
            .eq("portal_auth_code", portalAuthCode)
            .in("installment", installments);
          const { data: existing, error } = await query;
          if (!error && Array.isArray(existing)) {
            const existingInstallments = new Set(existing.map((x) => String(x?.installment || "").trim()).filter(Boolean));
            if (existingInstallments.size) {
              toInsert = rows.filter((r) => !existingInstallments.has(String(r.installment || "").trim()));
            }
          }
        } else {
          const { data: existing, error } = await supabase
            .from("public_work_payments")
            .select("installment,payment_date,value")
            .eq("measurement_id", measurementId)
            .eq("portal_auth_code", portalAuthCode);
          if (!error && Array.isArray(existing)) {
            const makeKey = (r) => `${String(r?.installment || "").trim()}|${String(r?.payment_date || "").trim()}|${Number(r?.value || 0).toFixed(2)}`;
            const existingKeys = new Set(existing.map((x) => makeKey(x)).filter(Boolean));
            toInsert = rows.filter((r) => !existingKeys.has(makeKey(r)));
          }
        }
      }

      if (!toInsert.length) {
        setImportError("Esses pagamentos já parecem cadastrados para esta fase.");
        return;
      }

      const { error } = await supabase.from("public_work_payments").insert(toInsert);
      if (error) throw error;

      setIsImportOpen(false);
      setImportPayload(null);
      setImportSelected(new Set());
      setImportUrl("");
      if (onRefresh) await onRefresh();
    } catch (e) {
      setImportError(e?.message || "Erro ao salvar pagamentos importados.");
    } finally {
      setImportLoading(false);
    }
  }, [importPayload, importSelected, importEdits, measurementId, onRefresh, importCommitmentType, defaultCreditorName, defaultContractorId]);

  const getPaymentDate = useCallback(
    (p) => {
      const raw =
        p?.payment_date ||
        p?.paymentDate ||
        p?.paid_at ||
        p?.paidAt ||
        p?.created_at;
      if (raw) {
        const d = new Date(raw);
        if (!Number.isNaN(d.getTime())) return d;
      }
      const br = p?.payment_date_br || p?.paymentDateBr || p?.paymentDateBR;
      return parsePtBrDate(br);
    },
    [parsePtBrDate]
  );

  const getCommitmentDate = useCallback((p) => {
    const raw = p?.commitment_date || p?.commitmentDate;
    if (raw) {
      const d = new Date(raw);
      if (!Number.isNaN(d.getTime())) return d;
    }
    return null;
  }, []);

  const formatDateLabel = useCallback((d) => {
    if (!d) return "N/A";
    return d.toLocaleDateString("pt-BR", { timeZone: "UTC" });
  }, []);

  const normalizeText = useCallback((value) => {
    return String(value || "")
      .trim()
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase();
  }, []);

  const normalizeTypeKey = useCallback(
    (value) => {
      const t = normalizeText(value);
      if (!t) return "sem_tipo";
      if (t.includes("extra") && t.includes("orc")) return "extra_orc";
      if (t.includes("estim")) return "estimativo";
      if (t.includes("global")) return "global";
      if (t.includes("ordin")) return "ordinario";
      return t.replace(/\s+/g, "_");
    },
    [normalizeText]
  );

  const formatTypeLabel = useCallback(
    (value) => {
      const key = normalizeTypeKey(value);
      if (key === "sem_tipo") return "Sem tipo";
      if (key === "extra_orc") return "Extra Orç.";
      if (key === "estimativo") return "Estimativo";
      if (key === "global") return "Global";
      if (key === "ordinario") return "Ordinário";
      const raw = String(value || "").trim();
      if (raw) return raw;
      return "Sem tipo";
    },
    [normalizeTypeKey]
  );

  const yearOptions = useMemo(() => {
    const years = new Set();
    list.forEach((p) => {
      const d = getPaymentDate(p);
      if (d) years.add(String(d.getUTCFullYear()));
    });
    return [...years].sort((a, b) => Number(b) - Number(a));
  }, [getPaymentDate, list]);

  const commitmentOptions = useMemo(() => {
    const keys = new Set();
    list.forEach((p) => {
      const key = String(p?.orderNumber || "").trim() || "SEM_EMPENHO";
      keys.add(key);
    });
    return [...keys].sort((a, b) => a.localeCompare(b));
  }, [list]);

  const typeOptions = useMemo(() => {
    const keys = new Map();
    list.forEach((p) => {
      const raw = String(p?.commitmentType || "").trim();
      const key = normalizeTypeKey(raw);
      keys.set(key, formatTypeLabel(raw));
    });
    const arr = [...keys.entries()]
      .filter(([k]) => k && k !== "all")
      .map(([key, label]) => ({ key, label }));
    arr.sort((a, b) => a.label.localeCompare(b.label));
    return [{ key: "all", label: "Todos" }, ...arr];
  }, [formatTypeLabel, list, normalizeTypeKey]);

  const filtered = useMemo(() => {
    let items = list;

    if (yearFilter !== "all") {
      items = items.filter((p) => {
        const d = getPaymentDate(p);
        if (!d) return false;
        return String(d.getUTCFullYear()) === String(yearFilter);
      });
    }

    if (commitmentFilter !== "all") {
      items = items.filter((p) => (String(p?.orderNumber || "").trim() || "SEM_EMPENHO") === commitmentFilter);
    }

    if (typeFilter !== "all") {
      items = items.filter((p) => normalizeTypeKey(p?.commitmentType) === typeFilter);
    }

    const q = normalizeText(query);
    if (!q) return items;

    return items.filter((p) => {
      const hay = [p?.date, p?.orderNumber, p?.commitmentType, p?.description, p?.installment, p?.contractor, p?.value]
        .filter(Boolean)
        .map((x) => normalizeText(x))
        .join(" ");
      return hay.includes(q);
    });
  }, [commitmentFilter, getPaymentDate, list, normalizeText, normalizeTypeKey, query, typeFilter, yearFilter]);

  const sortedPayments = useMemo(() => {
    const arr = filtered.map((p, idx) => ({ p, idx }));
    arr.sort((a, b) => {
      const pa = a.p;
      const pb = b.p;
      const da = getPaymentDate(pa)?.getTime() ?? 0;
      const db = getPaymentDate(pb)?.getTime() ?? 0;
      if (da !== db) return db - da;
      const oa = String(pa?.orderNumber || "");
      const ob = String(pb?.orderNumber || "");
      const cmp = oa.localeCompare(ob);
      if (cmp !== 0) return cmp;
      return a.idx - b.idx;
    });
    return arr.map((x) => x.p);
  }, [filtered, getPaymentDate]);

  const totalFilteredValue = useMemo(() => {
    return (sortedPayments || []).reduce((acc, p) => acc + (Number(p?.value) || 0), 0);
  }, [sortedPayments]);

  const groups = useMemo(() => {
    const map = new Map();
    (sortedPayments || []).forEach((p) => {
      const orderKey = String(p?.orderNumber || "").trim() || "SEM_EMPENHO";
      const typeKey = normalizeTypeKey(p?.commitmentType) || "SEM_TIPO";
      const groupKey = `${orderKey}__${typeKey}`;
      if (!map.has(groupKey)) map.set(groupKey, []);
      map.get(groupKey).push(p);
    });

    const list = [];
    map.forEach((items, groupKey) => {
      const orderKey = String(items?.[0]?.orderNumber || "").trim() || "SEM_EMPENHO";
      const itemsSorted = [...items].sort((a, b) => (getPaymentDate(b)?.getTime() ?? 0) - (getPaymentDate(a)?.getTime() ?? 0));
      const latestDate = getPaymentDate(itemsSorted[0]) || null;
      const latestDateLabel = formatDateLabel(latestDate);

      // Label para data do pagamento
      let paymentDateLabel = latestDateLabel;
      if (itemsSorted.length > 1) {
        const dates = itemsSorted.map(getPaymentDate).filter(Boolean).sort((a, b) => a.getTime() - b.getTime());
        if (dates.length > 1) {
          const first = formatDateLabel(dates[0]);
          const last = formatDateLabel(dates[dates.length - 1]);
          paymentDateLabel = `${first}\naté ${last}`;
        }
      }

      const commitmentLabels = new Set(itemsSorted.map((x) => formatDateLabel(getCommitmentDate(x))).filter((x) => x && x !== "N/A"));
      const commitmentDateLabel =
        commitmentLabels.size === 1 ? [...commitmentLabels][0] : commitmentLabels.size > 1 ? "Vários" : "N/A";

      const total = itemsSorted.reduce((acc, x) => acc + (Number(x?.value) || 0), 0);
      const contractorSet = new Set(itemsSorted.map((x) => String(x?.contractor || "").trim()).filter(Boolean));
      const contractorLabel = contractorSet.size === 1 ? [...contractorSet][0] : contractorSet.size > 1 ? "--" : "—";

      const typeSet = new Set(itemsSorted.map((x) => normalizeTypeKey(x?.commitmentType)));
      const typeLabel = typeSet.size === 1 ? formatTypeLabel(itemsSorted[0]?.commitmentType) : "Vários";

      const descriptionPreview =
        itemsSorted.length > 1
          ? orderKey === "SEM_EMPENHO"
            ? "Pagamentos sem nº de empenho. Expanda para conferir os pagamentos.".toLocaleUpperCase()
            : `Pagamentos referentes ao empenho nº ${orderKey}. Expanda para conferir os pagamentos detalhados.`.toLocaleUpperCase()
          : String(itemsSorted[0]?.description || "").trim() || "—";
      const installmentPreview = itemsSorted.length === 1 ? String(itemsSorted[0]?.installment || "").trim() || "—" : "—";
      const hasPortal = itemsSorted.some((x) => Boolean(x?.url));

      list.push({
        key: groupKey,
        orderNumber: orderKey === "SEM_EMPENHO" ? "" : orderKey,
        items: itemsSorted,
        count: itemsSorted.length,
        total,
        contractorLabel,
        typeLabel,
        latestDate,
        paymentDateLabel,
        commitmentDateLabel,
        hasPortal,
        descriptionPreview,
        installmentPreview,
      });
    });

    return list;
  }, [formatDateLabel, formatTypeLabel, getCommitmentDate, getPaymentDate, normalizeTypeKey, sortedPayments]);

  const sortedGroups = useMemo(() => {
    const dir = sortDir === "asc" ? 1 : -1;
    const getStr = (v) => normalizeText(v);
    const getNum = (v) => {
      const n = Number(v);
      return Number.isFinite(n) ? n : 0;
    };

    const arr = groups.map((g, idx) => ({ g, idx }));
    arr.sort((a, b) => {
      const ga = a.g;
      const gb = b.g;
      let cmp = 0;

      if (sortKey === "payment_date") {
        cmp = (ga.latestDate?.getTime() ?? 0) - (gb.latestDate?.getTime() ?? 0);
      } else if (sortKey === "orderNumber") {
        cmp = getStr(ga.orderNumber).localeCompare(getStr(gb.orderNumber));
      } else if (sortKey === "type") {
        cmp = getStr(ga.typeLabel).localeCompare(getStr(gb.typeLabel));
      } else if (sortKey === "contractor") {
        cmp = getStr(ga.contractorLabel).localeCompare(getStr(gb.contractorLabel));
      } else if (sortKey === "value") {
        cmp = getNum(ga.total) - getNum(gb.total);
      } else if (sortKey === "portal") {
        cmp = Number(Boolean(ga.hasPortal)) - Number(Boolean(gb.hasPortal));
      }

      if (cmp === 0) cmp = a.idx - b.idx;
      return cmp * dir;
    });

    return arr.map((x) => x.g);
  }, [groups, normalizeText, sortDir, sortKey]);

  const manageFilteredPayments = useMemo(() => {
    let items = list;

    if (manageYearFilter !== "all") {
      items = items.filter((p) => {
        const d = getPaymentDate(p);
        if (!d) return false;
        return String(d.getUTCFullYear()) === String(manageYearFilter);
      });
    }

    if (manageCommitmentFilter !== "all") {
      items = items.filter((p) => (String(p?.orderNumber || "").trim() || "SEM_EMPENHO") === manageCommitmentFilter);
    }

    if (manageTypeFilter !== "all") {
      items = items.filter((p) => normalizeTypeKey(p?.commitmentType) === manageTypeFilter);
    }

    const q = normalizeText(manageQuery);
    if (!q) return items;

    return items.filter((p) => {
      const hay = [p?.date, p?.orderNumber, p?.commitmentType, p?.description, p?.installment, p?.contractor, p?.value]
        .filter(Boolean)
        .map((x) => normalizeText(x))
        .join(" ");
      return hay.includes(q);
    });
  }, [getPaymentDate, list, manageCommitmentFilter, manageQuery, manageTypeFilter, manageYearFilter, normalizeText, normalizeTypeKey]);

  const manageSortedPayments = useMemo(() => {
    const dir = manageSortDir === "asc" ? 1 : -1;
    const getStr = (v) => normalizeText(v);
    const getNum = (v) => {
      const n = Number(v);
      return Number.isFinite(n) ? n : 0;
    };

    const arr = manageFilteredPayments.map((p, idx) => ({ p, idx }));
    arr.sort((a, b) => {
      const pa = a.p;
      const pb = b.p;
      let cmp = 0;

      if (manageSortKey === "payment_date") {
        cmp = (getPaymentDate(pa)?.getTime() ?? 0) - (getPaymentDate(pb)?.getTime() ?? 0);
      } else if (manageSortKey === "orderNumber") {
        cmp = getStr(pa.orderNumber).localeCompare(getStr(pb.orderNumber));
      } else if (manageSortKey === "type") {
        cmp = getStr(formatTypeLabel(pa.commitmentType)).localeCompare(getStr(formatTypeLabel(pb.commitmentType)));
      } else if (manageSortKey === "contractor") {
        cmp = getStr(pa.contractor).localeCompare(getStr(pb.contractor));
      } else if (manageSortKey === "value") {
        cmp = getNum(pa.value) - getNum(pb.value);
      } else if (manageSortKey === "portal") {
        cmp = Number(Boolean(pa.url)) - Number(Boolean(pb.url));
      } else if (manageSortKey === "description") {
        cmp = getStr(pa.description).localeCompare(getStr(pb.description));
      }

      if (cmp === 0) cmp = a.idx - b.idx;
      return cmp * dir;
    });

    return arr.map((x) => x.p);
  }, [formatTypeLabel, getPaymentDate, manageFilteredPayments, manageSortDir, manageSortKey, normalizeText]);

  const manageTotalPages = useMemo(() => {
    return Math.max(1, Math.ceil(manageSortedPayments.length / PAGE_SIZE));
  }, [manageSortedPayments.length]);

  const managePageSafe = useMemo(() => {
    const p = Number(managePage) || 1;
    return Math.max(1, Math.min(manageTotalPages, p));
  }, [managePage, manageTotalPages]);

  useEffect(() => {
    if (!isManageOpen) return;
    setManagePage(1);
  }, [isManageOpen, manageCommitmentFilter, manageQuery, manageSortDir, manageSortKey, manageTypeFilter, manageYearFilter]);

  const managePageItems = useMemo(() => {
    const start = (managePageSafe - 1) * PAGE_SIZE;
    return manageSortedPayments.slice(start, start + PAGE_SIZE);
  }, [managePageSafe, manageSortedPayments]);

  const managePageNumbers = useMemo(() => {
    const total = manageTotalPages;
    const current = managePageSafe;
    const to = Math.min(total, Math.max(1, current - 2) + 4);
    const from = Math.max(1, to - 4);
    const pages = [];
    for (let i = from; i <= to; i += 1) pages.push(i);
    return pages;
  }, [managePageSafe, manageTotalPages]);

  const totalPages = useMemo(() => {
    return Math.max(1, Math.ceil(sortedGroups.length / PAGE_SIZE));
  }, [sortedGroups.length]);

  const pageSafe = useMemo(() => {
    const p = Number(page) || 1;
    return Math.max(1, Math.min(totalPages, p));
  }, [page, totalPages]);

  useEffect(() => {
    setPage(1);
    setOpenGroupKeys(new Set());
  }, [commitmentFilter, query, sortDir, sortKey, typeFilter, yearFilter]);

  const pageGroups = useMemo(() => {
    const start = (pageSafe - 1) * PAGE_SIZE;
    return sortedGroups.slice(start, start + PAGE_SIZE);
  }, [pageSafe, sortedGroups]);

  const pageNumbers = useMemo(() => {
    const total = totalPages;
    const current = pageSafe;
    const to = Math.min(total, Math.max(1, current - 2) + 4);
    const from = Math.max(1, to - 4);
    const pages = [];
    for (let i = from; i <= to; i += 1) pages.push(i);
    return pages;
  }, [pageSafe, totalPages]);

  const toggleGroupOpen = useCallback((key) => {
    setOpenGroupKeys((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  }, []);

  const toggleGroupOpenSingle = useCallback((key) => {
    setOpenGroupKeys((prev) => {
      if (prev.has(key)) return new Set();
      return new Set([key]);
    });
  }, []);

  const PaymentGroupCard = useCallback(
    ({ g }) => {
      const isExpandable = g.count > 1;
      const isOpen = isExpandable && openGroupKeys.has(g.key);
      const portalUrl = g.count === 1 ? g.items[0]?.url : "";
      const descriptionText = g.count === 1 ? String(g.items?.[0]?.description || "").trim() : "";
      const countLabel = `${g.count} pagamento${g.count === 1 ? "" : "s"}`;

      return (
        <div
          key={g.key}
          className={`relative rounded-2xl border overflow-hidden shadow-sm transition-all ring-1 ring-black/5 ${
            isOpen ? "border-red-200 ring-red-500/10 shadow-md" : "border-border/70"
          } ${isExpandable ? "hover:shadow-md hover:border-red-200" : "hover:shadow-md"}`}
        >
          <div
            className={`h-1 w-full bg-gradient-to-r ${
              isOpen ? "from-red-500/80 via-red-500/30 to-transparent" : "from-red-500/40 via-red-500/15 to-transparent"
            }`}
          />
          <div className="w-full text-left p-4 bg-gradient-to-b from-red-50/40 via-background to-muted/10">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <div className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider">Nº Empenho</div>
                <div className="mt-1 text-red-600 font-semibold break-words text-lg leading-tight">{g.orderNumber || "—"}</div>
              </div>

              {isExpandable ? (
                <div
                  className={`inline-flex items-center gap-1.5 h-7 px-2.5 rounded-full border text-xs font-semibold whitespace-nowrap ${
                    isOpen ? "bg-red-50 text-red-700 border-red-200" : "bg-muted/20 text-foreground border-border/70"
                  }`}
                >
                  <span>{countLabel}</span>
                  <ChevronDown className={`h-4 w-4 transition-transform ${isOpen ? "rotate-180" : ""}`} />
                </div>
              ) : (
                <div className="text-xs text-muted-foreground whitespace-nowrap mt-1">{countLabel}</div>
              )}
            </div>

            <div className="mt-3 grid grid-cols-2 gap-4">
              <div>
                <div className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider">Data do empenho</div>
                <div className="mt-1 text-foreground">{g.commitmentDateLabel}</div>
                <div className="mt-1 text-xs text-muted-foreground">
                  Data do pagamento: <span className="text-foreground whitespace-pre-line">{g.paymentDateLabel}</span>
                </div>
              </div>
              <div className="text-right">
                <div className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider">Tipo</div>
                <div className="mt-1 inline-flex items-center h-6 px-2.5 rounded-full bg-muted/20 border border-border/70 text-xs text-foreground">
                  {g.typeLabel}
                </div>
              </div>
            </div>

            {String(g.descriptionPreview || "").trim().length > 0 ? (
              <div className="mt-3 text-xs text-muted-foreground leading-relaxed line-clamp-2">
                {g.descriptionPreview}
                {g.count > 1 ? <span className="text-muted-foreground"> (+{g.count - 1})</span> : null}
              </div>
            ) : null}

            <div className="mt-3 flex items-end justify-between gap-3">
              <div className="text-xs text-muted-foreground">{isExpandable ? "Total do empenho" : "Valor"}</div>
              <div className="text-base font-bold text-foreground whitespace-nowrap">{formatCurrency(g.total)}</div>
            </div>

            {g.count === 1 && <PaymentMeasurementDetails payment={g.items[0]} showNumber />}

            {portalUrl || descriptionText ? (
              <div className="mt-3 flex flex-wrap items-center gap-2">
                {portalUrl ? (
                  <a
                    href={portalUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center h-8 px-3 rounded-lg border border-border/70 bg-background text-xs font-semibold text-red-600 hover:bg-muted/20 shadow-sm"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <ExternalLink className="h-3.5 w-3.5 mr-1.5" />
                    Ver no portal
                  </a>
                ) : null}
                {descriptionText ? (
                  <button
                    type="button"
                    className="inline-flex items-center h-8 px-3 rounded-lg border border-border/70 bg-background text-xs font-semibold text-red-600 hover:bg-muted/20 shadow-sm"
                    onClick={(e) => {
                      e.preventDefault();
                      e.stopPropagation();
                      setOpenDescription({ isOpen: true, text: descriptionText });
                    }}
                  >
                    Ver descrição
                  </button>
                ) : null}
              </div>
            ) : null}
          </div>

          {isExpandable ? (
            <button
              type="button"
              className="w-full border-t border-border/60 bg-gradient-to-r from-red-50/80 via-background to-background px-4 py-4 text-sm font-semibold text-foreground flex items-center justify-between hover:from-red-50 hover:via-muted/10 hover:to-muted/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-500/40 cursor-pointer"
              onClick={() => toggleGroupOpenSingle(g.key)}
              aria-expanded={isOpen}
            >
              <span>{isOpen ? "Ocultar pagamentos desse empenho" : "Ver pagamentos desse empenho"}</span>
              <ChevronDown className={`h-4 w-4 transition-transform ${isOpen ? "rotate-180" : ""}`} />
            </button>
          ) : null}

          {isOpen ? (
            <div className="border-t border-border/60 bg-muted/5 p-4 space-y-3">
              {g.items.map((p) => (
                <div key={p.id} className="rounded-xl border border-border/70 bg-background p-3 shadow-sm">
                  <div className="flex items-center justify-between gap-3">
                    <div className="min-w-0 flex-1">
                      <div className="text-sm font-medium text-foreground line-clamp-2">{p.description || "—"}</div>
                    </div>
                    <div className="text-sm font-semibold text-foreground whitespace-nowrap">{formatCurrency(p.value)}</div>
                  </div>
                  <div className="mt-2 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                    <span>{formatDateLabel(getPaymentDate(p))}</span>
                    <span>•</span>
                    <span>{formatTypeLabel(p.commitmentType)}</span>
                    {p.installment ? (
                      <>
                        <span>•</span>
                        <span>Boletim nº {p.installment}</span>
                      </>
                    ) : null}
                  </div>
                  <div className="mt-2 flex flex-wrap items-center gap-2">
                    <PaymentMeasurementDetails payment={p} />
                    {String(p.description || "").trim().length > 120 ? (
                      <button
                        type="button"
                        className="inline-flex items-center h-8 px-3 rounded-lg border border-border/70 bg-background text-xs font-semibold text-red-600 hover:bg-muted/20 shadow-sm"
                        onClick={(e) => {
                          e.preventDefault();
                          e.stopPropagation();
                          setOpenDescription({ isOpen: true, text: String(p.description || "") });
                        }}
                      >
                        Ler descrição
                      </button>
                    ) : null}
                    {p.url ? (
                      <a
                        href={p.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center h-8 px-3 rounded-lg border border-border/70 bg-background text-xs font-semibold text-red-600 hover:bg-muted/20 shadow-sm"
                      >
                        <ExternalLink className="h-3.5 w-3.5 mr-1.5" />
                        Portal
                      </a>
                    ) : null}
                  </div>
                </div>
              ))}
            </div>
          ) : null}
        </div>
      );
    },
    [formatTypeLabel, openGroupKeys, toggleGroupOpenSingle]
  );

  return (
    <Container className={containerClassName}>
      <div className="flex items-center justify-between gap-3 mb-4">
        <div className="flex items-center gap-3 min-w-0">
          {onBack ? (
            <Button type="button" variant="outline" size="sm" onClick={onBack} className="shrink-0">
              <ArrowLeft className="h-4 w-4 mr-1.5" />
              Voltar
            </Button>
          ) : null}
        
        </div>
        {canAdd ? (
          <div className="flex items-center gap-2 shrink-0">
            {canImportPortal ? (
              <Button type="button" size="sm" variant="outline" onClick={openImport} className="rounded-xl">
                Importar
              </Button>
            ) : null}
            <Button type="button" size="sm" onClick={() => setIsManageOpen(true)} className="bg-red-500 hover:bg-red-700 text-white">
              <Settings2 className="h-4 w-4 mr-2" />
              Gerenciar
            </Button>
          </div>
        ) : null}
      </div>

        <div className="flex items-center gap-2 min-w-0 mb-6">
            <span className="h-1.5 w-1.5 rounded-full bg-red-500" />
            <div className="min-w-0 text-[14px] font-semibold uppercase tracking-wider text-muted-foreground truncate">
              Pagamentos{phaseName ? ` — ${phaseName}` : ""}
            </div>
          </div>

    
      <div className={list.length > 0 ? "" : ""}>
        {list.length > 0 ? (
          <div>
            
            <div className="grid grid-cols-1 md:grid-cols-12 gap-2 items-center mb-3">
              <div className="order-4 md:order-1 md:col-span-6">
                <div className="relative">
                  <Search className="h-4 w-4 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2" />
                  <Input
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder="Buscar por descrição, empenho ou credor..."
                    className="bg-muted/20 rounded-xl pl-9"
                  />
                </div>
              </div>
              <div className="order-1 md:order-2 md:col-span-2">
                <select
                  className="h-10 w-full rounded-xl border border-input bg-muted/20 px-3 py-2 text-sm"
                  value={yearFilter}
                  onChange={(e) => setYearFilter(e.target.value)}
                >
                  <option value="all">Todos os anos</option>
                  {yearOptions.map((y) => (
                    <option key={y} value={y}>
                      {y}
                    </option>
                  ))}
                </select>
              </div>
              <div className="order-2 md:order-3 md:col-span-4">
                <select
                  className="h-10 w-full rounded-xl border border-input bg-muted/20 px-3 py-2 text-sm"
                  value={commitmentFilter}
                  onChange={(e) => setCommitmentFilter(e.target.value)}
                >
                  <option value="all">Todos os empenhos</option>
                  {commitmentOptions.map((k) => (
                    <option key={k} value={k}>
                      {k === "SEM_EMPENHO" ? "Sem empenho" : k}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 mb-3">
              <div className="flex items-center gap-2">
                <div className="text-xs text-muted-foreground whitespace-nowrap">Ordenar por:</div>
                <select
                  className="h-9 rounded-xl border border-input bg-muted/20 px-3 py-2 text-sm"
                  value={sortKey}
                  onChange={(e) => setSortKey(e.target.value)}
                >
                  <option value="payment_date">Data</option>
                  <option value="orderNumber">Nº Empenho</option>
                  <option value="type">Tipo</option>
                  <option value="contractor">Credor</option>
                  <option value="value">Valor</option>
                  <option value="portal">Portal</option>
                </select>
                <Button
                  type="button"
                  variant="outline"
                  size="icon"
                  className="h-9 w-9 rounded-xl"
                  onClick={() => setSortDir((d) => (d === "asc" ? "desc" : "asc"))}
                  aria-label="Alternar direção de ordenação"
                >
                  {sortDir === "asc" ? <ArrowUp className="h-4 w-4" /> : <ArrowDown className="h-4 w-4" />}
                </Button>
              </div>

              <div className="flex items-center justify-between sm:justify-end gap-3">
                <div className="hidden md:flex items-center gap-1 rounded-xl border border-border bg-muted/20 p-1">
                  <button
                    type="button"
                    onClick={() => setDesktopView("table")}
                    className={`h-7 px-3 rounded-lg text-xs font-semibold inline-flex items-center gap-2 transition-colors ${
                      desktopView === "table" ? "bg-background text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground hover:bg-muted/30"
                    }`}
                    aria-pressed={desktopView === "table"}
                  >
                    <Table2 className="h-4 w-4" />
                    Tabela
                  </button>
                  <button
                    type="button"
                    onClick={() => setDesktopView("cards")}
                    className={`h-7 px-3 rounded-lg text-xs font-semibold inline-flex items-center gap-2 transition-colors ${
                      desktopView === "cards" ? "bg-background text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground hover:bg-muted/30"
                    }`}
                    aria-pressed={desktopView === "cards"}
                  >
                    <LayoutGrid className="h-4 w-4" />
                    Cards
                  </button>
                </div>
                {(query || yearFilter !== "all" || commitmentFilter !== "all" || typeFilter !== "all" || sortKey !== "payment_date" || sortDir !== "desc") ? (
                  <Button
                    type="button"
                    variant="ghost"
                    className="text-muted-foreground"
                    onClick={() => {
                      setQuery("");
                      setYearFilter("all");
                      setCommitmentFilter("all");
                      setTypeFilter("all");
                      setSortKey("payment_date");
                      setSortDir("desc");
                    }}
                  >
                    Limpar
                  </Button>
                ) : null}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 mb-3">
              <div className="text-xs text-muted-foreground">Tipo:</div>
              {typeOptions.map((t) => {
                const active = typeFilter === t.key;
                return (
                  <button
                    key={t.key}
                    type="button"
                    onClick={() => setTypeFilter(t.key)}
                    className={`h-7 px-3 rounded-full text-xs font-medium border transition-colors ${
                      active
                        ? "bg-red-500 border-red-600 text-white"
                        : "bg-muted/20 border-border text-foreground hover:bg-muted/30"
                    }`}
                  >
                    {t.label}
                  </button>
                );
              })}
            </div>

            {desktopView === "table" ? (
              <div className="hidden md:block rounded-2xl border border-border overflow-hidden bg-background">
                <div className="overflow-x-auto">
                  <div className="min-w-[980px]">
                    <Table>
                      <TableHeader className="bg-muted/20">
                        <TableRow className="border-b border-border/60 hover:bg-transparent">
                          <TableHead className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider">
                            Nº Empenho
                          </TableHead>
                          <TableHead className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider">
                            Data do empenho
                          </TableHead>
                          <TableHead className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider">
                            Data do Pagamento
                          </TableHead>
                          <TableHead className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider">Tipo</TableHead>
                          <TableHead className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider">Descrição</TableHead>
                          <TableHead className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider text-center">Boletim nº</TableHead>
                          <TableHead className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider">Credor</TableHead>
                          <TableHead className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider text-right">
                            Valor
                          </TableHead>
                          <TableHead className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider text-center">Portal</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {pageGroups.map((g, idx) => {
                          const isExpandable = g.count > 1;
                          const isOpen = isExpandable && openGroupKeys.has(g.key);
                          const portalUrl = g.count === 1 ? g.items[0]?.url : "";
                          const zebraClassName = idx % 2 === 0 ? "bg-surface-subtle" : "bg-slate-100/50";
                          return (
                            <Fragment key={g.key}>
                              <TableRow
                                className={`${zebraClassName} ${isExpandable ? "cursor-pointer" : ""} hover:bg-slate-200/70`}
                                onClick={isExpandable ? () => toggleGroupOpen(g.key) : undefined}
                              >
                                <TableCell className="whitespace-nowrap">
                                  <div className="flex items-center gap-2">
                                    {isExpandable ? (
                                      <span
                                        className={`inline-flex h-7 w-7 items-center justify-center rounded-lg border border-border bg-muted/10 text-muted-foreground transition-transform ${
                                          isOpen ? "rotate-180" : ""
                                        }`}
                                      >
                                        <ChevronDown className="h-4 w-4" />
                                      </span>
                                    ) : (
                                      <span className="inline-flex h-7 w-7" />
                                    )}
                                    <span className="text-red-600 font-semibold">{g.orderNumber || "—"}</span>
                                  </div>
                                </TableCell>
                                <TableCell className="whitespace-nowrap text-foreground">{g.commitmentDateLabel}</TableCell>
                                <TableCell className="whitespace-pre-line text-foreground">{g.paymentDateLabel}</TableCell>
                                <TableCell className="whitespace-nowrap">
                                  <span className="inline-flex items-center h-6 px-2.5 rounded-full bg-muted/20 border border-border text-xs text-foreground">
                                    {g.typeLabel}
                                  </span>
                                </TableCell>
                                <TableCell className="whitespace-normal break-words text-foreground text-[11px]">
                                  {g.descriptionPreview}
                                </TableCell>
                                <TableCell className="text-center whitespace-nowrap text-muted-foreground">
                                  {g.installmentPreview}
                                  {g.count === 1 && <PaymentMeasurementDetails payment={g.items[0]} />}
                                </TableCell>
                                <TableCell className="whitespace-normal break-words text-foreground">{g.contractorLabel}</TableCell>
                                <TableCell className="text-right font-semibold text-foreground whitespace-nowrap">{formatCurrency(g.total)}</TableCell>
                                <TableCell className="text-center">
                                  <div className="flex flex-col items-center gap-1.5">
                                    {portalUrl ? (
                                      <a href={portalUrl} target="_blank" rel="noopener noreferrer" className="inline-flex items-center text-red-600 font-medium hover:underline text-xs">
                                        <ExternalLink className="h-3 w-3 mr-1" />
                                        Ver
                                      </a>
                                    ) : (
                                      <span className="text-muted-foreground">—</span>
                                    )}
                                    {canAdd && !isExpandable && (
                                      <button
                                        type="button"
                                        onClick={(e) => {
                                          e.stopPropagation();
                                          onEditPayment?.(g.items[0]);
                                        }}
                                        className="text-[10px] font-semibold text-blue-600 hover:text-blue-700 hover:underline uppercase tracking-tight"
                                      >
                                        Editar
                                      </button>
                                    )}
                                    {canAdd && isExpandable && (
                                      <button
                                        type="button"
                                        onClick={(e) => {
                                          e.stopPropagation();
                                          toggleGroupOpen(g.key);
                                        }}
                                        className="text-[10px] font-semibold text-red-600 hover:text-red-700 hover:underline uppercase tracking-tight"
                                      >
                                        {isOpen ? "Fechar" : ""}
                                      </button>
                                    )}
                                  </div>
                                </TableCell>
                              </TableRow>

                              {isOpen ? (
                                <TableRow className="bg-muted/5">
                                  <TableCell colSpan={9} className="p-0">
                                    <div className="border-t border-border/60 px-3 py-3">
                                      <div className="text-xs text-muted-foreground mb-2">
                                        {g.orderNumber
                                          ? `PAGAMENTOS REFERENTES AO EMPENHO Nº ${g.orderNumber}.`
                                          : "PAGAMENTOS SEM NUMEROS DE EMPENHO."}{" "}
                                        EXPANDA PARA CONFERIR OS PAGAMENTOS DETALHADOS.
                                      </div>
                                      <div className="rounded-xl border border-border overflow-hidden bg-background">
                                        <Table>
                                          <TableHeader className="bg-muted/20">
                                            <TableRow className="hover:bg-transparent">
                                              <TableHead className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider">Data do pagamento</TableHead>
                                              <TableHead className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider text-center">Tipo</TableHead>
                                              <TableHead className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider">Descrição</TableHead>
                                              <TableHead className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider text-center">Boletim nº</TableHead>
                                              <TableHead className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider">Credor</TableHead>
                                              <TableHead className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider text-right">Valor</TableHead>
                                              <TableHead className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider text-center">Portal</TableHead>
                                            </TableRow>
                                          </TableHeader>
                                          <TableBody>
                                            {g.items.map((p) => {
                                              const paymentDateLabel = formatDateLabel(getPaymentDate(p));
                                              return (
                                                <TableRow key={p.id} className="odd:bg-surface-subtle even:bg-slate-100/50 hover:bg-slate-200/70">
                                                  <TableCell className="whitespace-nowrap text-foreground">{paymentDateLabel}</TableCell>
                                                  <TableCell className="text-center whitespace-nowrap">
                                                    <span className="inline-flex items-center h-6 px-2.5 rounded-full bg-muted/20 border border-border text-xs text-foreground">
                                                      {formatTypeLabel(p.commitmentType)}
                                                    </span>
                                                  </TableCell>
                                                  <TableCell className="whitespace-normal break-words text-foreground text-[11px]">{p.description || "—"}</TableCell>
                                                <TableCell className="text-center whitespace-nowrap text-muted-foreground">
                                                  {p.installment || "—"}
                                                  <PaymentMeasurementDetails payment={p} />
                                                </TableCell>
                                                <TableCell className="whitespace-normal break-words text-foreground">{p.contractor || "—"}</TableCell>
                                                <TableCell className="text-right font-semibold text-foreground whitespace-nowrap">{formatCurrency(p.value)}</TableCell>
                                                <TableCell className="text-center">
                                                    <div className="flex flex-col items-center gap-1.5">
                                                      {p.url ? (
                                                        <a href={p.url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center text-red-600 font-medium hover:underline text-xs">
                                                          <ExternalLink className="h-3 w-3 mr-1" />
                                                          Ver
                                                        </a>
                                                      ) : (
                                                        <span className="text-muted-foreground">—</span>
                                                      )}
                                                      {canAdd && (
                                                        <button
                                                          type="button"
                                                          onClick={() => onEditPayment?.(p)}
                                                          className="text-[10px] font-semibold text-blue-600 hover:text-blue-700 hover:underline uppercase tracking-tight"
                                                        >
                                                          Editar
                                                        </button>
                                                      )}
                                                    </div>
                                                  </TableCell>
                                                </TableRow>
                                              );
                                            })}
                                          </TableBody>
                                        </Table>
                                      </div>
                                    </div>
                                  </TableCell>
                                </TableRow>
                              ) : null}
                            </Fragment>
                          );
                        })}
                      </TableBody>
                    </Table>
                  </div>
                </div>
              </div>
            ) : (
              <div className="hidden md:grid grid-cols-1 lg:grid-cols-2 2xl:grid-cols-3 gap-3">
                {pageGroups.map((g) => (
                  <PaymentGroupCard key={g.key} g={g} />
                ))}
              </div>
            )}

            <div className="md:hidden space-y-3">
              {pageGroups.map((g) => (
                <PaymentGroupCard key={g.key} g={g} />
              ))}
            </div>

            {groups.length === 0 ? <div className="text-center py-8 text-muted-foreground">Nenhum pagamento encontrado.</div> : null}

            {groups.length > 0 ? (
              <div className="mt-4 rounded-2xl border border-border bg-muted/10 px-4 py-3 text-sm flex items-center justify-between gap-3">
                <div className="text-muted-foreground">Somatório (filtros atuais)</div>
                <div className="font-semibold text-foreground">{formatCurrency(totalFilteredValue)}</div>
              </div>
            ) : null}

            {groups.length > 0 ? (
              <div className="mt-4 flex flex-col sm:flex-row sm:items-center sm:justify-end gap-3">
               
                <div className="flex items-center justify-between sm:justify-end gap-2">
                  <Button type="button" variant="outline" size="sm" disabled={pageSafe <= 1} onClick={() => setPage((p) => Math.max(1, (Number(p) || 1) - 1))}>
                    ‹
                  </Button>
                  <div className="flex items-center gap-1">
                    {pageNumbers.map((n) => (
                      <Button
                        key={n}
                        type="button"
                        variant={n === pageSafe ? "default" : "outline"}
                        size="sm"
                        className={n === pageSafe ? "bg-red-500 hover:bg-red-500 text-white" : ""}
                        onClick={() => setPage(n)}
                      >
                        {n}
                      </Button>
                    ))}
                  </div>
                  <Button type="button" variant="outline" size="sm" disabled={pageSafe >= totalPages} onClick={() => setPage((p) => Math.min(totalPages, (Number(p) || 1) + 1))}>
                    ›
                  </Button>
                </div>
              </div>
            ) : null}
          </div>
        ) : (
          <div className="text-center py-8 text-muted-foreground">
            <div className="text-sm">Nenhum pagamento registrado {phaseName ? `para ${phaseName}` : ""}</div>
          </div>
        )}
      </div>

      <Dialog
        open={openDescription.isOpen}
        onOpenChange={(open) => setOpenDescription({ isOpen: open, text: open ? openDescription.text : "" })}
      >
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle className="text-base font-bold">Descrição</DialogTitle>
          </DialogHeader>
          <div className="text-sm text-foreground whitespace-pre-line">{openDescription.text || "—"}</div>
        </DialogContent>
      </Dialog>

      <Dialog open={isManageOpen} onOpenChange={setIsManageOpen}>
        <DialogContent className="w-[calc(100vw-2rem)] sm:max-w-5xl lg:max-w-6xl max-h-[calc(100dvh-2rem)] overflow-hidden flex flex-col">
          <DialogHeader>
            <DialogTitle className="text-base font-bold">Gerenciar pagamentos</DialogTitle>
          </DialogHeader>
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div className="text-sm text-muted-foreground">Selecione um pagamento para editar ou excluir.</div>
            <div className="flex items-center gap-2">
              <Button
                type="button"
                onClick={() => {
                  setIsManageOpen(false);
                  onAddPayment?.();
                }}
                className="bg-red-500 hover:bg-red-600 text-white rounded-xl"
              >
                Adicionar
              </Button>
            </div>
          </div>

          <div className="mt-3 grid grid-cols-1 sm:grid-cols-12 gap-2 items-center">
            <div className="sm:col-span-6">
              <div className="relative">
                <Search className="h-4 w-4 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2" />
                <Input
                  value={manageQuery}
                  onChange={(e) => setManageQuery(e.target.value)}
                  placeholder="Buscar por descrição, empenho ou credor..."
                  className="bg-muted/20 rounded-xl pl-9"
                />
              </div>
            </div>
            <div className="sm:col-span-2">
              <select
                className="h-10 w-full rounded-xl border border-input bg-muted/20 px-3 py-2 text-sm"
                value={manageYearFilter}
                onChange={(e) => setManageYearFilter(e.target.value)}
              >
                <option value="all">Todos os anos</option>
                {yearOptions.map((y) => (
                  <option key={y} value={y}>
                    {y}
                  </option>
                ))}
              </select>
            </div>
            <div className="sm:col-span-4">
              <select
                className="h-10 w-full rounded-xl border border-input bg-muted/20 px-3 py-2 text-sm"
                value={manageCommitmentFilter}
                onChange={(e) => setManageCommitmentFilter(e.target.value)}
              >
                <option value="all">Todos os empenhos</option>
                {commitmentOptions.map((k) => (
                  <option key={k} value={k}>
                    {k === "SEM_EMPENHO" ? "Sem empenho" : k}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="mt-2 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
            <div className="flex items-center gap-2">
              <div className="text-xs text-muted-foreground whitespace-nowrap">Ordenar por:</div>
              <select
                className="h-9 rounded-xl border border-input bg-muted/20 px-3 py-2 text-sm"
                value={manageSortKey}
                onChange={(e) => setManageSortKey(e.target.value)}
              >
                <option value="payment_date">Data</option>
                <option value="orderNumber">Nº Empenho</option>
                <option value="type">Tipo</option>
                <option value="contractor">Credor</option>
                <option value="value">Valor</option>
                <option value="portal">Portal</option>
                <option value="description">Descrição</option>
              </select>
              <Button
                type="button"
                variant="outline"
                size="icon"
                className="h-9 w-9 rounded-xl"
                onClick={() => setManageSortDir((d) => (d === "asc" ? "desc" : "asc"))}
                aria-label="Alternar direção de ordenação"
              >
                {manageSortDir === "asc" ? <ArrowUp className="h-4 w-4" /> : <ArrowDown className="h-4 w-4" />}
              </Button>
            </div>

            <div className="flex items-center justify-between sm:justify-end gap-3">
              <div className="text-xs text-muted-foreground whitespace-nowrap">
                {manageSortedPayments.length} registro{manageSortedPayments.length === 1 ? "" : "s"}
              </div>
              {(manageQuery ||
                manageYearFilter !== "all" ||
                manageCommitmentFilter !== "all" ||
                manageTypeFilter !== "all" ||
                manageSortKey !== "payment_date" ||
                manageSortDir !== "desc") ? (
                <Button
                  type="button"
                  variant="ghost"
                  className="text-muted-foreground"
                  onClick={() => {
                    setManageQuery("");
                    setManageYearFilter("all");
                    setManageCommitmentFilter("all");
                    setManageTypeFilter("all");
                    setManageSortKey("payment_date");
                    setManageSortDir("desc");
                  }}
                >
                  Limpar
                </Button>
              ) : null}
            </div>
          </div>

          <div className="mt-2 flex flex-wrap items-center gap-2">
            <div className="text-xs text-muted-foreground">Tipo:</div>
            {typeOptions.map((t) => {
              const active = manageTypeFilter === t.key;
              return (
                <button
                  key={t.key}
                  type="button"
                  onClick={() => setManageTypeFilter(t.key)}
                  className={`h-7 px-3 rounded-full text-xs font-medium border transition-colors ${
                    active ? "bg-red-500 border-red-600 text-white" : "bg-muted/20 border-border text-foreground hover:bg-muted/30"
                  }`}
                >
                  {t.label}
                </button>
              );
            })}
          </div>
          <div className="mt-4 rounded-2xl border border-border overflow-hidden flex-1 min-h-0 flex flex-col">
            <div className="flex-1 overflow-x-auto overflow-y-auto min-h-0">
              <div className="hidden md:block min-w-[1100px]">
                <Table>
                  <TableHeader className="bg-muted/20 sticky top-0 z-10">
                    <TableRow className="border-b border-border/60 hover:bg-transparent">
                      <TableHead className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider">Nº Empenho</TableHead>
                      <TableHead className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider">Data do pagamento</TableHead>
                      <TableHead className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider">Tipo</TableHead>
                      <TableHead className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider">Descrição</TableHead>
                      <TableHead className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider text-right">Valor</TableHead>
                      <TableHead className="sticky right-0 bg-muted/20 text-[11px] font-semibold text-muted-foreground uppercase tracking-wider text-right min-w-[220px] border-l border-border/60">
                        Ação
                      </TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {managePageItems.map((p) => {
                      const paymentDateLabel = formatDateLabel(getPaymentDate(p));
                      return (
                        <TableRow key={p.id} className="odd:bg-surface-subtle even:bg-slate-100/50 hover:bg-slate-200/70">
                          <TableCell className="whitespace-nowrap text-red-600 font-semibold">{p.orderNumber || "—"}</TableCell>
                          <TableCell className="whitespace-nowrap">{paymentDateLabel}</TableCell>
                          <TableCell className="whitespace-nowrap">{formatTypeLabel(p.commitmentType)}</TableCell>
                          <TableCell className="whitespace-normal break-words text-[11px]">
                            {p.description || "—"}
                            <PaymentMeasurementDetails payment={p} showNumber />
                          </TableCell>
                          <TableCell className="text-right font-semibold whitespace-nowrap">{formatCurrency(p.value)}</TableCell>
                          <TableCell className="sticky right-0 bg-inherit text-right whitespace-nowrap min-w-[220px] border-l border-border/60">
                            <div className="flex justify-end gap-2">
                              <Button
                                type="button"
                                size="sm"
                                variant="outline"
                                className="min-w-[104px]"
                                onClick={() => {
                                  setIsManageOpen(false);
                                  onEditPayment?.(p);
                                }}
                              >
                                Editar
                              </Button>
                              {canAdd && onDeletePayment ? (
                                <Button
                                  type="button"
                                  size="sm"
                                  variant="destructive"
                                  className="min-w-[104px]"
                                  onClick={() => onDeletePayment(p)}
                                >
                                  <Trash2 className="h-4 w-4 mr-1.5" />
                                  Excluir
                                </Button>
                              ) : null}
                            </div>
                          </TableCell>
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>
              </div>

              <div className="md:hidden p-3 space-y-3 overflow-y-auto flex-1">
                {managePageItems.map((p) => (
                  <div key={p.id} className="rounded-2xl border border-border bg-surface-subtle p-4">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <div className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider">Nº Empenho</div>
                        <div className="mt-1 text-red-600 font-semibold">{p.orderNumber || "—"}</div>
                      </div>
                      <div className="flex items-center gap-2">
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          onClick={() => {
                            setIsManageOpen(false);
                            onEditPayment?.(p);
                          }}
                        >
                          Editar
                        </Button>
                        {canAdd && onDeletePayment ? (
                          <Button type="button" size="sm" variant="destructive" onClick={() => onDeletePayment(p)}>
                            <Trash2 className="h-4 w-4" />
                          </Button>
                        ) : null}
                      </div>
                    </div>

                    <div className="mt-3 grid grid-cols-2 gap-4">
                      <div>
                        <div className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider">Data do pagamento</div>
                        <div className="mt-1 text-foreground">{formatDateLabel(getPaymentDate(p))}</div>
                      </div>
                      <div>
                        <div className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider">Tipo</div>
                        <div className="mt-1 inline-flex items-center h-6 px-2.5 rounded-full bg-muted/20 border border-border text-xs text-foreground">
                          {formatTypeLabel(p.commitmentType)}
                        </div>
                      </div>
                    </div>

                    <div className="mt-3 flex items-center justify-between gap-3">
                      <PaymentMeasurementDetails payment={p} showNumber />
                      <div className="text-xs text-muted-foreground">Valor</div>
                      <div className="text-sm font-semibold text-foreground">{formatCurrency(p.value)}</div>
                    </div>

                    {String(p.description || "").trim().length > 0 ? (
                      <button
                        type="button"
                        className="mt-3 text-xs font-medium text-red-600 hover:underline"
                        onClick={() => setOpenDescription({ isOpen: true, text: String(p.description || "") })}
                      >
                        Ver descrição
                      </button>
                    ) : null}
                  </div>
                ))}
              </div>
            </div>
          </div>

          {manageSortedPayments.length > 0 ? (
            <div className="mt-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
              <div className="text-xs text-muted-foreground">
                Exibindo {(managePageSafe - 1) * PAGE_SIZE + 1}–{Math.min(manageSortedPayments.length, managePageSafe * PAGE_SIZE)} de {manageSortedPayments.length} registros
              </div>
              <div className="flex items-center justify-between sm:justify-end gap-2">
                <Button type="button" variant="outline" size="sm" disabled={managePageSafe <= 1} onClick={() => setManagePage((p) => Math.max(1, (Number(p) || 1) - 1))}>
                  ‹
                </Button>
                <div className="flex items-center gap-1">
                  {managePageNumbers.map((n) => (
                    <Button
                      key={n}
                      type="button"
                      variant={n === managePageSafe ? "default" : "outline"}
                      size="sm"
                      className={n === managePageSafe ? "bg-red-500 hover:bg-red-500 text-white" : ""}
                      onClick={() => setManagePage(n)}
                    >
                      {n}
                    </Button>
                  ))}
                </div>
                <Button type="button" variant="outline" size="sm" disabled={managePageSafe >= manageTotalPages} onClick={() => setManagePage((p) => Math.min(manageTotalPages, (Number(p) || 1) + 1))}>
                  ›
                </Button>
              </div>
            </div>
          ) : (
            <div className="mt-3 text-center text-sm text-muted-foreground">Nenhum pagamento encontrado.</div>
          )}
        </DialogContent>
      </Dialog>

      <Dialog open={isImportOpen} onOpenChange={setIsImportOpen}>
        <DialogContent className="w-[calc(100vw-2rem)] sm:max-w-4xl max-h-[calc(100dvh-2rem)] overflow-hidden flex flex-col">
          <DialogHeader>
            <DialogTitle className="text-base font-bold">Importar pagamentos do portal</DialogTitle>
            <DialogDescription className="sr-only">Busque um empenho e selecione os pagamentos para salvar nesta fase.</DialogDescription>
            {importPayload ? (
              <Button type="button" variant="outline" size="sm" className="self-start" onClick={returnToCommitments} disabled={importLoading}>
                <ArrowLeft className="mr-2 h-4 w-4" aria-hidden="true" /> {importSupplierResult ? "Voltar aos empenhos" : "Voltar à busca"}
              </Button>
            ) : null}
          </DialogHeader>

          <div ref={importBodyRef} className="flex-1 min-h-0 overflow-y-auto overscroll-contain">
            <div className="flex flex-col gap-3 pb-4">
              {!importPayload ? (
                <form
                  noValidate
                  onSubmit={(event) => { event.preventDefault(); if (!importLoading) fetchFromPortal(); }}
                  className="space-y-3"
                >
                  <div className="flex flex-col gap-2 sm:flex-row sm:items-end">
                    <label className="flex shrink-0 flex-col gap-1 text-sm font-medium">
                      Portal
                      <select
                        value={isTomeContaSupplierLink ? "tomeconta" : importPortal}
                        onChange={(e) => { setImportPortal(e.target.value); openImport(); }}
                        disabled={importLoading}
                        className="h-10 rounded-xl border border-input bg-background px-3 text-sm text-foreground"
                      >
                        <option value="floresta">Portal de Floresta</option>
                        <option value="tomeconta">Tome Conta (TCE-PE)</option>
                      </select>
                    </label>
                    <label className="flex min-w-0 flex-1 flex-col gap-1 text-sm font-medium">
                      Link do portal
                      <Input
                        type="url"
                        name="portalUrl"
                        autoComplete="off"
                        spellCheck={false}
                        disabled={importLoading}
                        value={importUrl}
                        onChange={(e) => setImportUrl(e.target.value)}
                        placeholder={importPortal === "tomeconta" ? "https://tomeconta.tcepe.tc.br/…" : "https://floresta.pe.gov.br/…"}
                        className="bg-muted/20 rounded-xl"
                      />
                    </label>
                    {!isTomeContaSupplierLink ? (
                      <Button type="submit" disabled={importLoading} className="shrink-0 rounded-xl bg-red-600 text-white hover:bg-red-700">
                        {importLoading ? "Buscando…" : "Buscar"}
                      </Button>
                    ) : null}
                  </div>
                  {isTomeContaSupplierLink ? (
                    <div className="grid gap-x-3 gap-y-2 sm:grid-cols-2">
                      <label className="flex min-w-0 flex-col gap-1 text-sm font-medium">
                        Número do empenho
                        <Input
                          type="search"
                          name="commitmentNumber"
                          autoComplete="off"
                          spellCheck={false}
                          maxLength={40}
                          disabled={importLoading}
                          value={importNumber}
                          onChange={(e) => setImportNumber(e.target.value)}
                          placeholder="Ex. 2020NE000095"
                          className="rounded-xl bg-muted/20"
                        />
                      </label>
                      <label className="flex min-w-0 flex-col gap-1 text-sm font-medium">
                        Buscar no histórico
                        <Input
                          type="search"
                          name="commitmentHistory"
                          autoComplete="off"
                          maxLength={200}
                          disabled={importLoading}
                          value={importHistory}
                          onChange={(e) => setImportHistory(e.target.value)}
                          placeholder="Ex. nome da obra…"
                          className="bg-muted/20 rounded-xl"
                        />
                      </label>
                      <div className="flex flex-wrap items-center justify-between gap-2 sm:col-span-2">
                        <label className="flex min-h-10 cursor-pointer items-center gap-2 text-sm font-medium">
                          <input type="checkbox" checked={importPaidOnly} onChange={(e) => setImportPaidOnly(e.target.checked)} disabled={importLoading} />
                          Somente com valor pago
                        </label>
                        <Button type="submit" disabled={importLoading} className="ml-auto shrink-0 rounded-xl bg-red-600 text-white hover:bg-red-700">
                          {importLoading ? "Buscando…" : "Buscar empenhos"}
                        </Button>
                      </div>
                    </div>
                  ) : null}
                </form>
              ) : null}

              <div aria-live="polite" className={importError ? "text-sm text-red-600" : "sr-only"}>{importError}</div>

              {orderedCommitments.length > 0 && !importPayload ? (
                <div className="rounded-2xl border border-border overflow-hidden">
                  <div className="px-4 py-3 bg-muted/20 border-b border-border text-sm">
                    <h3 className="font-semibold text-foreground">Selecione o empenho</h3>
                  </div>
                  <div ref={importListRef} className="max-h-80 overflow-y-auto overscroll-contain divide-y divide-border">
                    {orderedCommitments.map((commitment, index) => (
                      <button
                        key={commitment.portal_link}
                        type="button"
                        onClick={() => openSupplierCommitment(commitment, index)}
                        disabled={importLoading}
                        className="w-full space-y-1 px-4 py-3 text-left hover:bg-muted/30 focus-visible:outline focus-visible:-outline-offset-2 focus-visible:outline-ring disabled:opacity-60"
                      >
                        <span className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
                          <span className="text-sm font-semibold text-foreground">Empenho {commitment.commitment_number || "—"}</span>
                          <span className={`text-xs font-medium tabular-nums ${commitment.paid_amount > 0 ? "text-emerald-700 dark:text-emerald-300" : "text-muted-foreground"}`}>
                            {commitment.paid_amount == null ? null : `${formatCurrency(commitment.paid_amount)} pagos`}
                          </span>
                        </span>
                        <span className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-xs text-muted-foreground">
                          <span>{commitment.jurisdiction}</span>
                          <span className="tabular-nums">{commitment.commitment_date || commitment.commitment_year || "Sem data"}</span>
                        </span>
                        {commitment.commitment_history ? (
                          <span className="block break-words text-xs text-foreground">{commitment.commitment_history}</span>
                        ) : null}
                      </button>
                    ))}
                  </div>
                  {importSupplierResult.hasMore || importSupplierResult.page > 1 ? (
                    <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border px-3 py-2">
                      <Button type="button" variant="outline" size="sm" disabled={importLoading || importSupplierResult.page === 1} onClick={() => changeSupplierPage(importSupplierResult.page - 1)}>Anterior</Button>
                      <span aria-live="polite" className="text-xs tabular-nums text-muted-foreground">Página {importSupplierResult.page}</span>
                      <Button type="button" variant="outline" size="sm" disabled={importLoading || !importSupplierResult.hasMore} onClick={() => changeSupplierPage(importSupplierResult.page + 1)}>Próxima</Button>
                    </div>
                  ) : null}
                </div>
              ) : null}

              {importPayload ? (
                <section aria-labelledby="import-commitment-heading" className="overflow-hidden rounded-2xl border border-border">
                  <div className="flex flex-wrap items-start justify-between gap-3 bg-muted/20 px-4 py-3">
                    <div className="min-w-0 space-y-1">
                      <h3 id="import-commitment-heading" ref={importDetailRef} tabIndex={-1} className="text-sm font-semibold text-foreground">
                        {importPayload.commitment_number ? `Empenho ${importPayload.commitment_number}` : "Empenho"}
                      </h3>
                      {importPayload.jurisdiction ? <p className="text-xs text-muted-foreground">{importPayload.jurisdiction}</p> : null}
                      {importPayload.commitment_date ? <p className="text-xs text-muted-foreground">{formatDateLabel(new Date(`${importPayload.commitment_date}T00:00:00Z`))}</p> : null}
                    </div>
                    {importPayload.portal_link ? (
                      <a
                        href={importPayload.portal_link}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex shrink-0 items-center gap-1 text-xs text-red-600 hover:underline"
                      >
                        Abrir no portal <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                      </a>
                    ) : null}
                  </div>

                  {importPayload.commitment_history ? <p className="border-t border-border px-4 py-3 text-sm [overflow-wrap:anywhere]">{importPayload.commitment_history}</p> : null}
                  {!importHasPayments ? (
                    <p role="status" className="border-t border-border px-4 py-4 text-sm text-muted-foreground">
                      {importPayload.reported_paid_amount === 0
                        ? "O portal informa R$ 0,00 pagos para este empenho."
                        : importPayload.reported_paid_amount != null
                          ? `O portal informa ${formatCurrency(importPayload.reported_paid_amount)} no total pago, mas a consulta não retornou os lançamentos. Confira os detalhes no portal.`
                          : "A consulta não retornou lançamentos de pagamento. Confira os detalhes no portal."}
                    </p>
                  ) : null}

                  {importHasPayments ? (
                    <>
                      <label className="flex flex-col gap-2 border-y border-border px-4 py-3 text-sm font-medium sm:flex-row sm:items-center">
                        Tipo de empenho
                        <select
                          value={importCommitmentType}
                          onChange={(e) => setImportCommitmentType(e.target.value)}
                          className="h-9 w-full rounded-xl border border-input bg-background px-3 text-sm text-foreground sm:max-w-56"
                        >
                          <option value="">Não informado</option>
                          <option value="Ordinário">Ordinário</option>
                          <option value="Estimativo">Estimativo</option>
                          <option value="Extra Orçamentário">Extra Orçamentário</option>
                          <option value="Global">Global</option>
                        </select>
                      </label>

                      <ul className="divide-y divide-border">
                        {importPayload.payments.map((payment, index) => {
                          const key = payment._row_key;
                          const edit = importEdits[key] || {};
                          const item = index + 1;
                          return (
                            <li key={key} className="space-y-3 px-4 py-3">
                              <label className="flex min-h-9 cursor-pointer flex-wrap items-center gap-x-3 gap-y-1 text-sm font-medium">
                                <input
                                  type="checkbox"
                                  aria-label={`Selecionar ${payment.kind || "pagamento"}, item ${item}`}
                                  checked={importSelected.has(key)}
                                  onChange={() => toggleImportRow(key)}
                                />
                                <span>{payment.kind || "Pagamento"}</span>
                                {edit.value && Number.isFinite(Number(edit.value)) ? (
                                  <span className="ml-auto tabular-nums">{formatCurrency(edit.value)}</span>
                                ) : null}
                              </label>
                              <div className="grid min-w-0 grid-cols-2 gap-2 sm:grid-cols-3 sm:gap-3">
                                <label className="col-span-2 min-w-0 space-y-1 text-xs font-medium sm:col-span-1">
                                  <span>Data do pagamento</span>
                                  <Input
                                    type="date"
                                    aria-label={`Data do item ${item}`}
                                    aria-describedby={payment.payment_date_inferred ? `import-date-note-${key}` : undefined}
                                    value={edit.payment_date ?? ""}
                                    onChange={(e) => updateImportEdit(key, { payment_date: e.target.value })}
                                    className="min-w-0"
                                  />
                                  {payment.payment_date_inferred ? (
                                    <span id={`import-date-note-${key}`} className="block text-muted-foreground">Data ausente no portal</span>
                                  ) : null}
                                </label>
                                <label className="min-w-0 space-y-1 text-xs font-medium">
                                  <span>Valor (R$)</span>
                                  <Input
                                    type="number"
                                    step="0.01"
                                    aria-label={`Valor do item ${item}`}
                                    value={edit.value ?? ""}
                                    onChange={(e) => updateImportEdit(key, { value: e.target.value })}
                                    className="tabular-nums"
                                  />
                                </label>
                                <label className="min-w-0 space-y-1 text-xs font-medium">
                                  <span>Boletim nº</span>
                                  <Input
                                    aria-label={`Boletim do item ${item}`}
                                    value={edit.installment ?? ""}
                                    onChange={(e) => updateImportEdit(key, { installment: e.target.value })}
                                  />
                                </label>
                              </div>
                              <details>
                                <summary className="w-fit cursor-pointer rounded text-xs font-medium text-muted-foreground hover:text-foreground focus-visible:outline focus-visible:outline-ring">
                                  Histórico do pagamento
                                </summary>
                                <textarea
                                  aria-label={`Histórico do item ${item}`}
                                  value={edit.history ?? ""}
                                  onChange={(e) => updateImportEdit(key, { history: e.target.value })}
                                  className="mt-2 min-h-20 w-full rounded-lg border border-input bg-background px-3 py-2 text-sm"
                                />
                              </details>
                            </li>
                          );
                        })}
                      </ul>
                    </>
                  ) : null}
                </section>
              ) : null}
            </div>
          </div>

          <div
            className="flex flex-wrap items-center justify-end gap-3 border-t border-border pt-3"
            style={{ paddingBottom: "max(env(safe-area-inset-bottom), 16px)" }}
          >
            {importHasPayments ? (
              <div aria-live="polite" className="mr-auto text-xs tabular-nums text-muted-foreground">
                Selecionados {importSelected.size} de {importPayload.payments.length}
              </div>
            ) : null}
            <div className="flex items-center gap-2 justify-end">
              <Button type="button" variant="outline" onClick={() => setIsImportOpen(false)} disabled={importLoading} className="rounded-xl">
                Fechar
              </Button>
              {importHasPayments ? <Button
                type="button"
                onClick={saveImportedPayments}
                disabled={importLoading || !measurementId || importSelected.size === 0}
                className="rounded-xl bg-red-600 text-white hover:bg-red-700"
              >
                {importLoading ? "Salvando…" : "Salvar selecionados"}
              </Button> : null}
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </Container>
  );
}
