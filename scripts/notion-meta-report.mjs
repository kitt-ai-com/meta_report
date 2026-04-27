#!/usr/bin/env node
import "dotenv/config";
import { listAdAccounts, accountInsights, pickPurchase, pickValue, pickRoas } from "./lib/meta-client.mjs";
import { appendChildren, createPageUnderParent, createDatabaseRow, block } from "./lib/notion-client.mjs";

const REPORT_TYPE = process.argv[2] || "daily"; // daily | weekly
const EXCLUDED_NAME_KEYWORDS = ["에어로웨이", "aeroway"];

function requireEnv(name) {
  const v = process.env[name];
  if (!v) throw new Error(`Missing required env: ${name}`);
  return v;
}

function fmtKRW(n) {
  return new Intl.NumberFormat("ko-KR", { maximumFractionDigits: 0 }).format(n) + "원";
}
function fmtNum(n, frac = 2) {
  return Number(n || 0).toLocaleString("ko-KR", { maximumFractionDigits: frac });
}

function isExcluded(name = "") {
  const lower = name.toLowerCase();
  return EXCLUDED_NAME_KEYWORDS.some((kw) => lower.includes(kw.toLowerCase()));
}

function aggregate(rows) {
  let spend = 0, impressions = 0, clicks = 0, purchases = 0, value = 0;
  for (const r of rows) {
    spend += Number(r.spend || 0);
    impressions += Number(r.impressions || 0);
    clicks += Number(r.clicks || 0);
    purchases += pickPurchase(r.actions);
    value += pickValue(r.action_values);
  }
  const ctr = impressions > 0 ? (clicks / impressions) * 100 : 0;
  const cpc = clicks > 0 ? spend / clicks : 0;
  const roas = spend > 0 ? value / spend : 0;
  return { spend, impressions, clicks, ctr, cpc, purchases, value, roas };
}

async function main() {
  const ACCESS_TOKEN = requireEnv("META_ACCESS_TOKEN");
  const APP_SECRET = requireEnv("META_APP_SECRET");
  const NOTION_TOKEN = requireEnv("NOTION_TOKEN");
  const NOTION_PARENT = requireEnv("NOTION_PARENT_ID"); // database_id 또는 page_id
  const PARENT_KIND = process.env.NOTION_PARENT_KIND || "page"; // "page" | "database"

  const datePreset = REPORT_TYPE === "weekly" ? "last_7d" : "yesterday";
  const today = new Date();
  const dateStr = today.toISOString().slice(0, 10);
  const title = REPORT_TYPE === "weekly"
    ? `[주간] 메타광고 리포트 ${dateStr}`
    : `[일간] 메타광고 리포트 ${dateStr}`;

  console.log(`[report] type=${REPORT_TYPE} datePreset=${datePreset}`);

  const accounts = await listAdAccounts({ accessToken: ACCESS_TOKEN, appSecret: APP_SECRET });
  const filtered = accounts.filter((a) => !isExcluded(a.name));
  console.log(`[report] accounts total=${accounts.length} kept=${filtered.length} excluded=${accounts.length - filtered.length}`);

  const sections = [];
  const summaryRows = [];
  let grand = { spend: 0, impressions: 0, clicks: 0, purchases: 0, value: 0 };

  for (const acc of filtered) {
    console.log(`[report] fetching insights for ${acc.name} (${acc.id})`);
    let rows = [];
    try {
      rows = await accountInsights(acc.id, datePreset, { accessToken: ACCESS_TOKEN, appSecret: APP_SECRET });
    } catch (e) {
      console.error(`[report] FAILED ${acc.name}: ${e.message}`);
      sections.push(block.heading3(`${acc.name} (조회 실패)`));
      sections.push(block.paragraph(e.message));
      continue;
    }

    const agg = aggregate(rows);
    grand.spend += agg.spend;
    grand.impressions += agg.impressions;
    grand.clicks += agg.clicks;
    grand.purchases += agg.purchases;
    grand.value += agg.value;

    summaryRows.push([
      acc.name,
      fmtKRW(agg.spend),
      fmtNum(agg.impressions, 0),
      fmtNum(agg.clicks, 0),
      `${fmtNum(agg.ctr)}%`,
      fmtNum(agg.purchases, 0),
      fmtNum(agg.roas),
    ]);

    sections.push(block.heading3(acc.name));

    if (rows.length === 0) {
      sections.push(block.paragraph("해당 기간 인사이트 데이터 없음"));
      continue;
    }

    const sorted = [...rows].sort((a, b) => Number(b.spend || 0) - Number(a.spend || 0));
    const campaignRows = sorted.map((r) => {
      const purchases = pickPurchase(r.actions);
      const roasVal = pickRoas(r.purchase_roas);
      return [
        r.campaign_name || r.campaign_id,
        fmtKRW(Number(r.spend || 0)),
        fmtNum(Number(r.impressions || 0), 0),
        fmtNum(Number(r.clicks || 0), 0),
        `${fmtNum(Number(r.ctr || 0))}%`,
        fmtNum(purchases, 0),
        fmtNum(roasVal),
      ];
    });

    sections.push(
      block.table(
        ["캠페인", "지출", "노출", "클릭", "CTR", "구매", "ROAS"],
        campaignRows
      )
    );

    const lowRoas = sorted.filter((r) => {
      const spent = Number(r.spend || 0);
      const roas = pickRoas(r.purchase_roas);
      return spent >= 50000 && roas > 0 && roas < 1;
    });
    if (lowRoas.length > 0) {
      sections.push(block.paragraph(`⚠️ ROAS < 1 캠페인 ${lowRoas.length}건 — 종료 검토`));
      lowRoas.forEach((r) => {
        sections.push(block.paragraph(`• ${r.campaign_name}: 지출 ${fmtKRW(Number(r.spend || 0))} / ROAS ${fmtNum(pickRoas(r.purchase_roas))}`));
      });
    }
  }

  const grandCtr = grand.impressions > 0 ? (grand.clicks / grand.impressions) * 100 : 0;
  const grandRoas = grand.spend > 0 ? grand.value / grand.spend : 0;

  const children = [
    block.heading2(`기간: ${datePreset}  /  생성: ${dateStr}`),
    block.paragraph(
      `총 지출 ${fmtKRW(grand.spend)} · 노출 ${fmtNum(grand.impressions, 0)} · 클릭 ${fmtNum(grand.clicks, 0)} · CTR ${fmtNum(grandCtr)}% · 구매 ${fmtNum(grand.purchases, 0)} · 통합 ROAS ${fmtNum(grandRoas)}`
    ),
    block.heading2("계정별 요약"),
    block.table(
      ["계정", "지출", "노출", "클릭", "CTR", "구매", "ROAS"],
      summaryRows
    ),
    block.divider(),
    block.heading2("계정별 상세"),
    ...sections,
  ];

  let result;
  if (PARENT_KIND === "database") {
    result = await createDatabaseRow(
      NOTION_PARENT,
      {
        Name: { title: [{ text: { content: title } }] },
      },
      children,
      NOTION_TOKEN
    );
  } else {
    result = await createPageUnderParent(NOTION_PARENT, title, children, NOTION_TOKEN);
  }

  console.log(`[report] DONE → ${result.url || result.id}`);
}

main().catch((e) => {
  console.error("[report] FATAL", e);
  process.exit(1);
});
