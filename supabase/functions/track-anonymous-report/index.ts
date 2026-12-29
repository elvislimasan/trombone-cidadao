import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.42.0";
import { verifyAnonymousReportTracking } from "../_shared/reportMediaAccess.js";

const headers = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Cache-Control": "no-store",
};
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const tokenPattern = /^\d{13}\.[0-9a-f]{64}$/;

serve(async (request) => {
  if (request.method === "OPTIONS") return new Response(null, { status: 204, headers });
  if (request.method !== "POST") return Response.json({ error: "method_not_allowed" }, { status: 405, headers });
  const unavailable = () => Response.json({ error: "tracking_unavailable" }, { status: 404, headers });

  try {
    const { reportId, token } = await request.json().catch(() => ({})) || {};
    if (typeof reportId !== "string" || typeof token !== "string" || !uuid.test(reportId) || !tokenPattern.test(token)) {
      return unavailable();
    }
    const secret = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    if (!await verifyAnonymousReportTracking(reportId, token, secret)) return unavailable();

    const db = createClient(Deno.env.get("SUPABASE_URL")!, secret, { auth: { persistSession: false } });
    const { data, error } = await db.from("reports")
      .select("title,protocol,created_at,status,moderation_status,is_public")
      .eq("id", reportId).eq("is_anonymous", true).is("author_id", null).maybeSingle();
    if (error) throw error;
    if (!data) return unavailable();
    return Response.json({
      title: data.title,
      protocol: data.protocol,
      createdAt: data.created_at,
      status: data.status,
      moderationStatus: data.moderation_status,
      published: data.is_public && data.moderation_status === "approved" && data.status !== "duplicate",
    }, { headers });
  } catch {
    return Response.json({ error: "tracking_unavailable" }, { status: 503, headers });
  }
});
