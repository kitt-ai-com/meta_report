import crypto from "node:crypto";

const META_API_BASE = "https://graph.facebook.com";
const API_VERSION = process.env.META_API_VERSION || "v21.0";

function appsecretProof(accessToken, appSecret) {
  return crypto.createHmac("sha256", appSecret).update(accessToken).digest("hex");
}

export async function metaGet(endpoint, { accessToken, appSecret, params = {} } = {}) {
  const url = new URL(`${META_API_BASE}/${API_VERSION}/${endpoint}`);
  url.searchParams.set("access_token", accessToken);
  url.searchParams.set("appsecret_proof", appsecretProof(accessToken, appSecret));
  for (const [k, v] of Object.entries(params)) url.searchParams.set(k, v);

  const res = await fetch(url.toString());
  const data = await res.json();
  if (data.error) {
    throw new Error(`Meta API ${endpoint} → ${data.error.code}: ${data.error.message}`);
  }
  return data;
}

export async function listAdAccounts({ accessToken, appSecret }) {
  const data = await metaGet("me/adaccounts", {
    accessToken,
    appSecret,
    params: { fields: "id,account_id,name,currency,account_status", limit: "100" },
  });
  return data.data || [];
}

export async function accountInsights(adAccountId, datePreset, { accessToken, appSecret }) {
  const id = adAccountId.startsWith("act_") ? adAccountId : `act_${adAccountId}`;
  const data = await metaGet(`${id}/insights`, {
    accessToken,
    appSecret,
    params: {
      level: "campaign",
      date_preset: datePreset,
      fields:
        "campaign_id,campaign_name,spend,impressions,reach,clicks,ctr,cpc,cpm,actions,action_values,purchase_roas",
      limit: "100",
    },
  });
  return data.data || [];
}

export function pickPurchase(actions = []) {
  const row = actions.find((a) => a.action_type === "offsite_conversion.fb_pixel_purchase")
    || actions.find((a) => a.action_type === "purchase");
  return row ? Number(row.value || 0) : 0;
}

export function pickValue(values = [], type = "offsite_conversion.fb_pixel_purchase") {
  const row = values.find((a) => a.action_type === type);
  return row ? Number(row.value || 0) : 0;
}

export function pickRoas(roasArr = []) {
  const row = roasArr.find((a) => a.action_type === "offsite_conversion.fb_pixel_purchase")
    || roasArr.find((a) => a.action_type === "purchase")
    || roasArr[0];
  return row ? Number(row.value || 0) : 0;
}
