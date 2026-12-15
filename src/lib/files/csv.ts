/**
 * CSV UTF-8 BOM + chống formula injection — isomorphic
 * (dùng được cả server lẫn browser, 0 dependency).
 */

/** Tách BOM nếu có, chuẩn hóa xuống dòng về \n. */
function normalize(text: string): string {
  return text.replace(/^\uFEFF/, "").replace(/\r\n/g, "\n").replace(/\r/g, "\n");
}

export function parseCsv(text: string): {
  headers: string[];
  rows: Array<Record<string, string>>;
} {
  const src = normalize(text);
  const cells: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let inQuotes = false;

  for (let i = 0; i < src.length; i++) {
    const ch = src[i];
    if (inQuotes) {
      if (ch === '"') {
        if (src[i + 1] === '"') {
          cell += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        cell += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ",") {
      row.push(cell);
      cell = "";
    } else if (ch === "\n") {
      row.push(cell);
      cell = "";
      // Bỏ dòng hoàn toàn trống.
      if (!(row.length === 1 && row[0] === "")) cells.push(row);
      row = [];
    } else {
      cell += ch;
    }
  }
  // Dòng cuối không xuống dòng.
  if (inQuotes || cell !== "" || row.length > 0) {
    row.push(cell);
    if (!(row.length === 1 && row[0] === "")) cells.push(row);
  }

  if (cells.length === 0) return { headers: [], rows: [] };
  const headers = cells[0];
  const rows = cells.slice(1).map((r) => {
    const obj: Record<string, string> = {};
    headers.forEach((h, idx) => {
      obj[h] = r[idx] ?? "";
    });
    return obj;
  });
  return { headers, rows };
}

const INJECTION_RE = /^[=+\-@\t\r]/;

function escapeCell(value: unknown, preventFormulaInjection: boolean): string {
  let s = value === null || value === undefined ? "" : String(value);
  if (preventFormulaInjection && INJECTION_RE.test(s)) s = `'${s}`;
  if (/[",\n\r]/.test(s)) return `"${s.replace(/"/g, '""')}"`;
  return s;
}

/**
 * Xuất CSV: mặc định thêm BOM (Excel mở tiếng Việt đúng font) và chặn
 * formula injection (`=CMD()` → `'=CMD()`).
 */
export function serializeCsv(
  headers: string[],
  rows: Array<Record<string, unknown>>,
  opts?: { bom?: boolean; preventFormulaInjection?: boolean }
): string {
  const bom = opts?.bom !== false;
  const prevent = opts?.preventFormulaInjection !== false;
  const lines = [
    headers.map((h) => escapeCell(h, false)).join(","),
    ...rows.map((r) =>
      headers.map((h) => escapeCell(r[h], prevent)).join(",")
    ),
  ];
  return (bom ? "\uFEFF" : "") + lines.join("\n");
}

/** Kích tải CSV trên trình duyệt. */
export function downloadCsvInBrowser(
  filename: string,
  csvContent: string
): void {
  const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename.endsWith(".csv") ? filename : `${filename}.csv`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}
