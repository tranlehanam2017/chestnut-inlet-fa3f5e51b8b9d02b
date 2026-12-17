import type { ItemStatus, LifeRecord, ThemeConfig } from "../types";

export function exportJson(records: readonly LifeRecord[]): string {
  return JSON.stringify({ schema: 1, exportedAt: new Date().toISOString(), records }, null, 2);
}

const STATUSES: readonly ItemStatus[] = ["planned", "active", "done"];

function isCalendarDay(value: unknown): value is string {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const parsed = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
}

function isTimestamp(value: unknown): value is string {
  if (typeof value !== "string" || value.length > 40 ||
      !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{3})?Z$/.test(value)) return false;
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return false;
  const canonical = value.includes(".") ? value : value.replace(/Z$/, ".000Z");
  return parsed.toISOString() === canonical;
}

function decodeDependencyList(value: unknown, index: number): string[] | undefined {
  if (value === undefined) return undefined;
  if (!Array.isArray(value)) throw new Error(`Record ${index + 1} has invalid dependencies.`);

  const dependencies: string[] = [];
  const seen = new Set<string>();
  for (const dependency of value) {
    if (typeof dependency !== "string" || dependency.length < 1 || dependency.length > 120) {
      throw new Error(`Record ${index + 1} has an invalid dependency.`);
    }
    if (seen.has(dependency)) throw new Error(`Record ${index + 1} has a duplicate dependency.`);
    seen.add(dependency);
    dependencies.push(dependency);
  }
  return dependencies;
}

function decodeRecord(value: unknown, index: number, theme: ThemeConfig): LifeRecord {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new Error(`Record ${index + 1} is not an object.`);
  }
  const raw = value as Record<string, unknown>;
  if (typeof raw.id !== "string" || raw.id.length < 1 || raw.id.length > 120) {
    throw new Error(`Record ${index + 1} has an invalid id.`);
  }
  if (typeof raw.title !== "string" || raw.title.trim().length < 1 || raw.title.length > 100) {
    throw new Error(`Record ${index + 1} has an invalid title.`);
  }
  if (typeof raw.category !== "string" || !theme.categories.includes(raw.category)) {
    throw new Error(`Record ${index + 1} has an unknown category.`);
  }
  if (!isCalendarDay(raw.dueDate)) throw new Error(`Record ${index + 1} has an invalid due date.`);
  if (typeof raw.effort !== "number" || !Number.isFinite(raw.effort) || raw.effort < 1 || raw.effort > 480) {
    throw new Error(`Record ${index + 1} has invalid effort.`);
  }
  if (typeof raw.impact !== "number" || !Number.isInteger(raw.impact) || raw.impact < 1 || raw.impact > 5) {
    throw new Error(`Record ${index + 1} has invalid impact.`);
  }
  if (typeof raw.status !== "string" || !STATUSES.includes(raw.status as ItemStatus)) {
    throw new Error(`Record ${index + 1} has an invalid status.`);
  }
  if (typeof raw.notes !== "string" || raw.notes.length > 600) {
    throw new Error(`Record ${index + 1} has invalid notes.`);
  }
  if (!isTimestamp(raw.createdAt) || !isTimestamp(raw.updatedAt)) {
    throw new Error(`Record ${index + 1} has invalid timestamps.`);
  }
  if (raw.pinned !== undefined && typeof raw.pinned !== "boolean") {
    throw new Error(`Record ${index + 1} has an invalid pinned flag.`);
  }
  const dependsOn = decodeDependencyList(raw.dependsOn, index);
  if (dependsOn?.includes(raw.id)) throw new Error(`Record ${index + 1} cannot depend on itself.`);
  return {
    id: raw.id,
    title: raw.title.trim(),
    category: raw.category,
    dueDate: raw.dueDate,
    effort: raw.effort,
    impact: raw.impact,
    status: raw.status as ItemStatus,
    notes: raw.notes,
    createdAt: raw.createdAt,
    updatedAt: raw.updatedAt,
    ...(raw.pinned !== undefined ? { pinned: raw.pinned as boolean } : {}),
    ...(dependsOn !== undefined ? { dependsOn } : {}),
  };
}

export function importJson(source: string, theme: ThemeConfig): LifeRecord[] {
  const parsed = JSON.parse(source) as unknown;
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    throw new Error("Unsupported backup format.");
  }
  const backup = parsed as { schema?: unknown; records?: unknown };
  if (backup.schema !== 1 || !Array.isArray(backup.records)) throw new Error("Unsupported backup format.");
  const ids = new Set<string>();
  const records = backup.records.map((value, index) => {
    const item = decodeRecord(value, index, theme);
    if (ids.has(item.id)) throw new Error(`Record ${index + 1} has a duplicate id.`);
    ids.add(item.id);
    return item;
  });
  const idSet = new Set(records.map((record) => record.id));
  return records.map((record) =>
    record.dependsOn
      ? { ...record, dependsOn: record.dependsOn.filter((dependency) => idSet.has(dependency)) }
      : record,
  );
}

const CSV_HEADER = ["id", "title", "category", "dueDate", "effort", "impact", "status", "notes"] as const;

function parseCsvRows(source: string): string[][] {
  const text = source.replace(/^\ufeff/, "");
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let inQuotes = false;
  let atCellStart = true;

  for (let i = 0; i < text.length; i++) {
    const char = text[i]!;
    if (inQuotes) {
      if (char === '"') {
        if (text[i + 1] === '"') {
          cell += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        cell += char;
      }
      continue;
    }

    if (char === '"' && atCellStart) {
      inQuotes = true;
      atCellStart = false;
      continue;
    }
    if (char === ',') {
      row.push(cell);
      cell = "";
      atCellStart = true;
      continue;
    }
    if (char === '\n') {
      row.push(cell);
      rows.push(row);
      row = [];
      cell = "";
      atCellStart = true;
      continue;
    }
    if (char === '\r') {
      if (text[i + 1] === '\n') continue;
      row.push(cell);
      rows.push(row);
      row = [];
      cell = "";
      atCellStart = true;
      continue;
    }
    cell += char;
    atCellStart = false;
  }

  if (row.length > 0 || cell !== "" || atCellStart === false) {
    row.push(cell);
    rows.push(row);
  }

  return rows.filter((candidate) => candidate.some((value) => value.trim() !== ""));
}

export function importCsv(source: string, theme: ThemeConfig): LifeRecord[] {
  const rows = parseCsvRows(source);
  if (rows.length === 0) throw new Error("CSV file is empty.");

  const header = rows[0]!;
  if (
    header.length !== CSV_HEADER.length ||
    !header.every((cell, index) => cell === CSV_HEADER[index])
  ) {
    throw new Error("Unsupported CSV header.");
  }

  const now = new Date().toISOString();
  const ids = new Set<string>();
  const records: LifeRecord[] = [];

  rows.slice(1).forEach((row, index) => {
    if (row.length !== CSV_HEADER.length) {
      throw new Error(`Record ${index + 1} has an invalid column count.`);
    }

    const [id, title, category, dueDate, effort, impact, status, notes] = row;
    const record = decodeRecord(
      {
        id,
        title,
        category,
        dueDate,
        effort: Number(effort),
        impact: Number(impact),
        status,
        notes,
        createdAt: now,
        updatedAt: now,
      },
      index,
      theme,
    );

    if (ids.has(record.id)) throw new Error(`Record ${index + 1} has a duplicate id.`);
    ids.add(record.id);
    records.push(record);
  });

  return records;
}

function csvCell(value: unknown): string { return `"${String(value ?? "").replaceAll("\"", "\"\"")}"`; }

export function exportCsv(records: readonly LifeRecord[]): string {
  const fields: (keyof LifeRecord)[] = ["id", "title", "category", "dueDate", "effort", "impact", "status", "notes"];
  return [fields.join(","), ...records.map((item) => fields.map((field) => csvCell(item[field])).join(","))].join("\n");
}

export function download(name: string, contents: string, type: string): void {
  const url = URL.createObjectURL(new Blob([contents], { type }));
  const anchor = Object.assign(document.createElement("a"), { href: url, download: name });
  anchor.click();
  URL.revokeObjectURL(url);
}
