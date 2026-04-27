const NOTION_BASE = "https://api.notion.com/v1";
const NOTION_VERSION = "2022-06-28";

async function notionRequest(path, { token, method = "GET", body } = {}) {
  const res = await fetch(`${NOTION_BASE}${path}`, {
    method,
    headers: {
      Authorization: `Bearer ${token}`,
      "Notion-Version": NOTION_VERSION,
      "Content-Type": "application/json",
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await res.json();
  if (!res.ok) {
    throw new Error(`Notion ${method} ${path} → ${res.status}: ${data.message || JSON.stringify(data)}`);
  }
  return data;
}

export async function appendChildren(blockId, children, token) {
  return notionRequest(`/blocks/${blockId}/children`, {
    token,
    method: "PATCH",
    body: { children },
  });
}

export async function createDatabaseRow(databaseId, properties, children, token) {
  return notionRequest("/pages", {
    token,
    method: "POST",
    body: {
      parent: { database_id: databaseId },
      properties,
      children: children || [],
    },
  });
}

export async function createPageUnderParent(parentPageId, title, children, token) {
  return notionRequest("/pages", {
    token,
    method: "POST",
    body: {
      parent: { page_id: parentPageId },
      properties: {
        title: {
          title: [{ type: "text", text: { content: title } }],
        },
      },
      children: children || [],
    },
  });
}

export const block = {
  heading2: (text) => ({
    object: "block",
    type: "heading_2",
    heading_2: { rich_text: [{ type: "text", text: { content: text } }] },
  }),
  heading3: (text) => ({
    object: "block",
    type: "heading_3",
    heading_3: { rich_text: [{ type: "text", text: { content: text } }] },
  }),
  paragraph: (text) => ({
    object: "block",
    type: "paragraph",
    paragraph: { rich_text: [{ type: "text", text: { content: text } }] },
  }),
  divider: () => ({ object: "block", type: "divider", divider: {} }),
  table: (headers, rows) => {
    const tableWidth = headers.length;
    const headerRow = {
      object: "block",
      type: "table_row",
      table_row: {
        cells: headers.map((h) => [{ type: "text", text: { content: String(h) } }]),
      },
    };
    const dataRows = rows.map((r) => ({
      object: "block",
      type: "table_row",
      table_row: {
        cells: r.map((c) => [{ type: "text", text: { content: String(c) } }]),
      },
    }));
    return {
      object: "block",
      type: "table",
      table: {
        table_width: tableWidth,
        has_column_header: true,
        has_row_header: false,
        children: [headerRow, ...dataRows],
      },
    };
  },
};
