import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { acceptsComebackEmail, comebackTransportEnabled } from "../_shared/comeback-delivery.mjs";
import nodemailer from "npm:nodemailer@6.9.15";

// Gentle comeback emails, sent once a day by the cron job
// plushlist-comeback-emails. Candidates come from
// public.plushlife_gmail_comeback_candidates(): one email after 2 days away
// and one after 7, never more. Explicit email opt-in is checked before sending.
//
// Needs the Vault secret plushlife_gmail_app_password (a Google app password
// for plushlife.app@gmail.com). Without it this answers "not configured"
// and sends nothing.
//
// Written in the plush's voice (Dec 2026). No task names, moods or anything
// private ever goes in an email.

const COMEBACK_EMAIL_TRANSPORT = Deno.env.get("COMEBACK_EMAIL_TRANSPORT") || "";
const SUPABASE_URL = Deno.env.get("SUPABASE_URL") || "";
const SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || "";
const CRON_SECRET = Deno.env.get("COMEBACK_EMAIL_CRON_SECRET") || Deno.env.get("CRON_SECRET") || "";
const GMAIL_USER = "plushlife.app@gmail.com";
const PLAY_STORE_URL = "https://play.google.com/store/apps/details?id=com.PlushLife&utm_source=comeback_email&utm_medium=email&utm_campaign=gentle_return";

if (!SUPABASE_URL || !SERVICE_ROLE_KEY) throw new Error("Supabase service credentials are missing.");

const admin = createClient(SUPABASE_URL, SERVICE_ROLE_KEY, {
  auth: { persistSession: false, autoRefreshToken: false },
});

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json", "Cache-Control": "no-store" },
  });
}

function esc(value: unknown) {
  return String(value ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c] || c));
}

const LATER = new Set(["7d", "10d"]);

function subjectFor(stage: string) {
  return LATER.has(stage) ? "Your plush saved your spot 💜" : "Your plush misses you 💜";
}

function linesFor(stage: string) {
  return LATER.has(stage)
    ? {
      heading: "No catching up. Just hi.",
      body: "It’s been a little while, and that’s okay. There’s no streak to fix and no pile of tasks waiting. If today is a low-energy day, make it Tiny: one small step counts.",
      cta: "Come back Tiny",
    }
    : {
      heading: "I kept your spot warm.",
      body: "Whenever you’re ready, we can do one little thing together. A glass of water counts. Opening the app counts. Your plan is right where you left it.",
      cta: "Say hi to your plush",
    };
}

function htmlFor(stage: string, unsubscribeUrl: string) {
  const l = linesFor(stage);
  const unsubscribe = unsubscribeUrl ? ` <a href="${esc(unsubscribeUrl)}" style="color:#9A4E48">Stop these emails</a>.` : "";
  return `<!doctype html><html><body style="margin:0;background:#FBF4EC;font-family:Arial,Helvetica,sans-serif;color:#3B2A25"><div style="max-width:560px;margin:0 auto;padding:28px 18px"><div style="background:#fff;border:1px solid #EFE2D6;border-radius:22px;padding:26px"><div style="font-size:13px;font-weight:800;letter-spacing:.06em;color:#9A4E48">PLUSHLIFE</div><h1 style="margin:8px 0 10px;font-size:24px;line-height:1.25;color:#3B2A25">${esc(l.heading)}</h1><p style="font-size:16px;line-height:1.6;margin:0 0 20px;color:#4A3730">${esc(l.body)}</p><a href="${PLAY_STORE_URL}" style="display:inline-block;padding:13px 20px;border-radius:14px;background:#9A4E48;color:#fff;text-decoration:none;font-weight:800">${esc(l.cta)}</a><p style="margin:22px 0 0;font-size:14px;line-height:1.55;color:#6E5A52">💜 Your plush</p><hr style="border:0;border-top:1px solid #F1E6DC;margin:22px 0 12px"><p style="margin:0;font-size:11px;line-height:1.5;color:#8C7A72">You got this because you have a PlushLife account. At most two of these, ever, each time you’re away.${unsubscribe}</p></div></div></body></html>`;
}

function textFor(stage: string, unsubscribeUrl: string) {
  const l = linesFor(stage);
  return [
    l.heading, "", l.body, "", `${l.cta}: ${PLAY_STORE_URL}`, "", "💜 Your plush", "",
    unsubscribeUrl ? `Stop these emails: ${unsubscribeUrl}` : "",
  ].filter(Boolean).join("\n");
}

Deno.serve(async (req) => {
  if (req.method !== "POST") return json({ error: "POST required" }, 405);
  if (!CRON_SECRET || req.headers.get("x-cron-secret") !== CRON_SECRET) return json({ error: "Unauthorized" }, 401);
  if (!comebackTransportEnabled(COMEBACK_EMAIL_TRANSPORT, "gmail")) {
    return json({ ok: true, paused: true, processed: 0 });
  }

  const dryRun = new URL(req.url).searchParams.get("dry_run") === "1";
  if (dryRun) return json({ ok: true, dry_run: true, processed: 0 });

  const { data: rawPassword, error: passError } = await admin.rpc("plushlife_get_gmail_app_password");
  const appPassword = String(rawPassword || "").replace(/\s+/g, "");
  if (passError || !appPassword) {
    return json({ ok: true, configured: false, processed: 0, message: "Gmail app password is not configured yet." });
  }

  const transporter = nodemailer.createTransport({ service: "gmail", auth: { user: GMAIL_USER, pass: appPassword } });
  try {
    await transporter.verify();
  } catch (error) {
    return json({ ok: false, configured: true, processed: 0, error: `Gmail SMTP verification failed: ${String((error as Error)?.message || error)}` }, 500);
  }

  const { data: candidates, error: candidateError } = await admin.rpc("plushlife_gmail_comeback_candidates");
  if (candidateError) return json({ ok: false, error: candidateError.message }, 500);

  const rows = Array.isArray(candidates) ? candidates : [];
  const results: Array<Record<string, unknown>> = [];
  for (const row of rows) {
    try {
      // The candidate snapshot may be old. Respect a consent withdrawal or
      // address change before delivering to the selected address.
      const { data: fresh, error: lookupError } = await admin.auth.admin.getUserById(row.user_id);
      if (lookupError || !acceptsComebackEmail(fresh?.user) || fresh.user.email !== row.email) continue;
      const stage = String(row.stage);
      const unsubscribeUrl = String(row.unsubscribe_url || "");
      if (!unsubscribeUrl) continue;
      const freshState = fresh.user.app_metadata?.comeback_email_state || {};
      if (freshState.activity_key === row.activity_key && freshState[`sent_${stage}`]) continue;
      const info = await transporter.sendMail({
        from: `PlushLife <${GMAIL_USER}>`,
        to: String(row.email),
        subject: subjectFor(stage),
        text: textFor(stage, unsubscribeUrl),
        html: htmlFor(stage, unsubscribeUrl),
        headers: unsubscribeUrl ? { "List-Unsubscribe": `<${unsubscribeUrl}>`, "List-Unsubscribe-Post": "List-Unsubscribe=One-Click" } : undefined,
      });
      const messageId = String(info?.messageId || "");
      const { error: markError } = await admin.rpc("plushlife_mark_gmail_comeback_sent", {
        p_user_id: row.user_id, p_stage: stage, p_activity_key: row.activity_key, p_message_id: messageId || null,
      });
      if (markError) throw new Error(`Sent but failed to mark state: ${markError.message}`);
      results.push({ stage, sent: true });
    } catch (error) {
      results.push({ stage: row.stage, sent: false, error: "Processing failed." });
    }
  }
  const sent = results.filter((r) => r.sent).length;
  return json({ ok: true, configured: true, processed: results.length, sent, failed: results.length - sent });
});
