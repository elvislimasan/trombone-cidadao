import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.42.0";
import { resolveRegisteredNeighborhood } from "../_shared/reportNeighborhoods.js";
import { issueAnonymousReportTracking, issueReportMediaAccess } from "../_shared/reportMediaAccess.js";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

const verifyRecaptcha = async (token: string, siteKey?: string | null) => {
  const apiKey = Deno.env.get("RECAPTCHA_ENTERPRISE_API_KEY");
  const projectId = Deno.env.get("RECAPTCHA_ENTERPRISE_PROJECT_ID");
  const defaultSiteKey = Deno.env.get("RECAPTCHA_ENTERPRISE_SITE_KEY");

  if (!apiKey || !projectId) {
    throw new Error("reCAPTCHA Enterprise environment not configured");
  }

  const assessmentUrl = `https://recaptchaenterprise.googleapis.com/v1/projects/${projectId}/assessments?key=${apiKey}`;

  const payload: Record<string, unknown> = {
    event: {
      token,
      siteKey: siteKey || defaultSiteKey,
    },
  };

  const googleResponse = await fetch(assessmentUrl, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });

  const data = await googleResponse.json();
  if (!googleResponse.ok) {
    return { success: false, details: data };
  }

  const valid = Boolean((data as Record<string, unknown>)?.tokenProperties?.valid);
  const score = (data as Record<string, unknown>)?.riskAnalysis?.score ?? null;
  const scoreOk = typeof score === "number" ? score >= 0.5 : true;
  return { success: valid && scoreOk, score, details: data };
};

const formatPoleLabel = (raw: unknown) => {
  const s = String(raw ?? "").trim();
  if (!s) return "";
  return s.replace(/^\s*\d+\s*[-–—]\s*/u, "").trim();
};

const sanitizeFileName = (raw: unknown) => {
  const name = String(raw ?? "").trim();
  if (!name) return `arquivo_${Date.now()}`;
  return name.replace(/[^a-zA-Z0-9._-]/g, "_");
};

serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  if (req.method !== "POST") {
    return new Response(JSON.stringify({ error: "method_not_allowed" }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
      status: 405,
    });
  }

  try {
    const { token, siteKey, report, media, deferMedia = false } = await req.json();

    const tokenStr = String(token ?? "").trim();
    if (!tokenStr) {
      return new Response(JSON.stringify({ error: "missing_recaptcha_token" }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
        status: 400,
      });
    }

    const captcha = await verifyRecaptcha(tokenStr, siteKey ? String(siteKey) : null);
    if (!captcha.success) {
      return new Response(JSON.stringify({ error: "recaptcha_failed", details: captcha.details }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
        status: 400,
      });
    }

    const title = String(report?.title ?? "").trim();
    const description = String(report?.description ?? "").trim();
    const category = String(report?.category ?? "").trim();
    const address = String(report?.address ?? "").trim();
    const lat = Number(report?.location?.lat);
    const lng = Number(report?.location?.lng);

    if (!title || !category || !address || !Number.isFinite(lat) || !Number.isFinite(lng)) {
      return new Response(JSON.stringify({ error: "invalid_payload" }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
        status: 400,
      });
    }

    const supabaseAdmin = createClient(
      Deno.env.get("SUPABASE_URL") ?? "",
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "",
    );

    // Normaliza o retorno de match_city: o PostgREST pode devolver o bigint
    // como number OU string ("159"). Aceita ambos; rejeita null/NaN/<=0.
    const parseCityId = (raw: unknown): number | null => {
      if (raw === null || raw === undefined) return null;
      const n = typeof raw === "number" ? raw : Number(raw);
      return Number.isFinite(n) && n > 0 ? n : null;
    };

    // O app já envia o bairro do marcador. Preserve-o caso a consulta no servidor
    // falhe; a resolução detalhada pode preenchê-lo também para versões antigas.
    let neighborhood: string | null = String(report?.neighborhood ?? "").trim() || null;
    const matchCityAtZoom = async (zoom: number): Promise<number | null> => {
      try {
        // Usa o mesmo geocodificador do formulário. A chamada direta anterior ao
        // Nominatim tentava ler como JSON a resposta "Access denied" e encerrava
        // o envio anônimo com HTTP 400 antes de chegar ao city_id do cliente.
        const { data: g, error: geoError } = await supabaseAdmin.functions.invoke(
          "reverse-geocode", { body: { lat, lng, zoom } },
        );
        if (geoError) return null;
        if (zoom === 18) {
          neighborhood = String(g?.suburb ?? "").trim() || neighborhood;
        }
        if (!g?.city || !g?.state_uf) return null;
        const { data } = await supabaseAdmin.rpc("match_city", {
          p_name: g.city,
          p_uf: g.state_uf,
        });
        return parseCityId(data);
      } catch {
        return null;
      }
    };

    // Resolve city_id SEMPRE a partir das coordenadas do marcador.
    // 1) zoom 18 (endereço), 2) zoom 10 (município), 3) city_id enviado pelo cliente.
    let cityId: number | null = await matchCityAtZoom(18);
    if (cityId === null) cityId = await matchCityAtZoom(10);
    if (cityId === null) cityId = parseCityId(report?.city_id);

    // Nunca persistir bronca sem cidade — o city_id deve refletir o marcador.
    if (cityId === null) {
      return new Response(JSON.stringify({ error: "city_unresolved" }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
        status: 422,
      });
    }

    // Usa o cadastro da cidade resolvida, sem depender do id de Floresta em
    // um ambiente específico. Também recupera bairro explícito no endereço.
    const { data: neighborhoods, error: neighborhoodsError } = await supabaseAdmin
      .from("bairros").select("name").eq("city_id", cityId);
    if (!neighborhoodsError && neighborhoods) {
      neighborhood = resolveRegisteredNeighborhood({ neighborhood, address }, neighborhoods);
    }

    const isLighting = category === "iluminacao";
    const isBuracos = category === "buracos";

    const poleNumber = isLighting ? String(report?.pole_number ?? "").trim() : "";
    const poleId = isLighting ? (report?.pole_id ?? null) : null;
    const issueType = (isLighting || category === "esgoto") ? String(report?.issue_type ?? "").trim() : "";
    const reportedPostIdentifier = isLighting
      ? (formatPoleLabel(report?.reported_post_identifier) || formatPoleLabel(poleNumber) || null)
      : null;
    const reportedPlate = isLighting
      ? (formatPoleLabel(report?.reported_plate) || formatPoleLabel(poleNumber) || null)
      : null;
    const reportedPoleDistanceM = isLighting
      ? (Number.isFinite(Number(report?.reported_pole_distance_m)) ? Number(report?.reported_pole_distance_m) : null)
      : null;

    if (isLighting && reportedPostIdentifier) {
      const { data: dupData, error: dupError } = await supabaseAdmin
        .from("reports")
        .select("id")
        .eq("category_id", "iluminacao")
        .eq("reported_post_identifier", reportedPostIdentifier)
        .neq("status", "duplicate")
        .in("status", ["pending", "in-progress"])
        .limit(1);

      if (!dupError && Array.isArray(dupData) && dupData.length > 0) {
        return new Response(JSON.stringify({ error: "duplicate_pole_report", report_id: dupData[0]?.id || null }), {
          headers: { ...corsHeaders, "Content-Type": "application/json" },
          status: 409,
        });
      }
    }

    const mediaList: Array<Record<string, unknown>> = Array.isArray(media) ? media : [];
    if (mediaList.length === 0 && !deferMedia) {
      return new Response(JSON.stringify({ error: "missing_media" }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
        status: 400,
      });
    }

    const normalizedMedia = mediaList.map((item) => ({
      clientId: String(item?.clientId ?? "").trim(),
      type: String(item?.type ?? "").trim(),
      contentType: String(item?.contentType ?? "").trim(),
      originalName: String(item?.name ?? "").trim(),
    }));
    const hasInvalidMedia = normalizedMedia.some((item) => (
      !item.clientId || (item.type !== "photo" && item.type !== "video")
    ));
    const hasDuplicateClientId = new Set(
      normalizedMedia.map((item) => item.clientId)
    ).size !== normalizedMedia.length;
    if (hasInvalidMedia || hasDuplicateClientId) {
      return new Response(JSON.stringify({ error: "invalid_media" }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
        status: 400,
      });
    }

    const insertPayload: Record<string, unknown> = {
      title,
      description,
      category_id: category,
      address,
      reference_point: String(report?.reference_point || '').trim().slice(0, 240) || null,
      location: `POINT(${lng} ${lat})`,
      author_id: null,
      protocol: `TROMB-${Date.now()}`,
      status: "pending",
      moderation_status: "pending_approval",
      is_anonymous: true,
      pole_number: isLighting ? (poleNumber || null) : null,
      pole_id: isLighting ? poleId : null,
      ...(category === 'poda' ? {
        tree_id: report?.tree_id || null,
        tree_service: report?.tree_service || 'poda',
      } : {}),
      reported_post_identifier: isLighting ? reportedPostIdentifier : null,
      reported_plate: isLighting ? reportedPlate : null,
      reported_pole_distance_m: isLighting ? reportedPoleDistanceM : null,
      issue_type: (isLighting || category === "esgoto") ? (issueType || null) : null,
      is_from_water_utility: isBuracos ? Boolean(report?.is_from_water_utility) : null,
      city_id: cityId,
      neighborhood,
    };

    const { data, error } = await supabaseAdmin
      .from("reports")
      .insert(insertPayload)
      .select("id,protocol")
      .single();

    if (error) {
      return new Response(JSON.stringify({ error: error.message || "insert_failed" }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
        status: 400,
      });
    }

    const reportId = data?.id ? String(data.id) : null;
    if (!reportId) {
      return new Response(JSON.stringify({ error: "insert_failed" }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
        status: 400,
      });
    }

    // Clientes atuais salvam primeiro a bronca e enviam os anexos separadamente.
    // A resposta antiga é mantida para versões já publicadas do aplicativo.
    if (deferMedia) {
      const secret = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
      const [recoveryToken, trackingToken] = await Promise.all([
        issueReportMediaAccess(reportId, secret),
        issueAnonymousReportTracking(reportId, secret),
      ]);
      return new Response(JSON.stringify({ id: reportId, protocol: data.protocol, recoveryToken, trackingToken, uploads: [] }), {
        headers: { ...corsHeaders, 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }, status: 200,
      });
    }

    const uploads: Array<Record<string, unknown>> = [];
    const mediaRows: Array<Record<string, unknown>> = [];

    for (const { clientId, type, contentType, originalName } of normalizedMedia) {
      const safeName = sanitizeFileName(originalName);
      const filePath = `anonymous/${reportId}/${crypto.randomUUID()}-${safeName}`;
      const { data: { publicUrl } } = supabaseAdmin.storage.from("reports-media").getPublicUrl(filePath);

      const { data: signed, error: signedErr } = await supabaseAdmin.storage
        .from("reports-media")
        .createSignedUploadUrl(filePath, 3600);

      if (signedErr || !signed?.signedUrl) {
        await supabaseAdmin.from("reports").delete().eq("id", reportId);
        return new Response(JSON.stringify({ error: "signed_upload_failed" }), {
          headers: { ...corsHeaders, "Content-Type": "application/json" },
          status: 400,
        });
      }

      uploads.push({
        clientId,
        type,
        contentType: contentType || null,
        filePath,
        publicUrl,
        signedUrl: signed.signedUrl,
      });

      mediaRows.push({
        report_id: reportId,
        url: publicUrl,
        type,
        name: originalName || safeName,
      });
    }

    if (uploads.length !== normalizedMedia.length) {
      await supabaseAdmin.from("reports").delete().eq("id", reportId);
      return new Response(JSON.stringify({ error: "signed_upload_failed" }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
        status: 400,
      });
    }

    const { error: mediaInsertError } = await supabaseAdmin.from("report_media").insert(mediaRows);
    if (mediaInsertError) {
      await supabaseAdmin.from("reports").delete().eq("id", reportId);
      return new Response(JSON.stringify({ error: mediaInsertError.message || "media_insert_failed" }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
        status: 400,
      });
    }

    return new Response(JSON.stringify({ id: reportId, uploads }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
      status: 200,
    });
  } catch (error) {
    return new Response(JSON.stringify({ error: error?.message || "unknown_error" }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
      status: 400,
    });
  }
});
