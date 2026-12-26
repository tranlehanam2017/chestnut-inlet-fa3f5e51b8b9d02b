import "./style.css";

import { theme } from "./theme";
import type { LifeRecord } from "./types";
import { RecordStore } from "./core/store";
import {
  buildPlan,
  findBlockingRoot,
  findBlockingRoots,
  findBottleneck,
  localDay,
  suggestDailyLoad,
  summarize,
  validateRecord,
} from "./core/planner";
import { download, exportCsv, exportJson, importCsv, importJson } from "./core/exchange";
import { revisionLedger } from "./generated/revision-ledger";

let selectedId: string | null = null;
let editingId: string | null = null;
let filter: "all" | "active" | "blocked" | "ready" = "all";
let query = "";
let message = "";

function seedRecords(): LifeRecord[] {
  const today = new Date();
  return theme.seeds.map((seed, index) => {
    const due = new Date(today);
    due.setDate(due.getDate() + index + 2);
    return {
      id: `seed-${index + 1}`,
      title: seed[0],
      category: seed[1],
      dueDate: localDay(due),
      effort: seed[2],
      impact: seed[3],
      status: "planned",
      notes: "",
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
  });
}

const store = new RecordStore("departure-canvas", seedRecords());

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function focusSelector(element: HTMLElement): string | null {
  for (const attribute of ["data-edit", "data-delete", "data-pin", "data-record", "data-status"]) {
    const value = element.getAttribute(attribute);
    if (value !== null) {
      return `[${attribute}="${CSS.escape(value)}"]`;
    }
  }
  return null;
}

function onSubmit(event: Event): void {
  event.preventDefault();
  const form = event.target as HTMLFormElement;
  const data = new FormData(form);
  const now = new Date().toISOString();
  const existing = editingId ? store.all().find((record) => record.id === editingId) : undefined;
  const id = editingId ?? crypto.randomUUID();
  const dependsOnRaw = String(data.get("dependsOn") ?? "");

  const record: LifeRecord = {
    id,
    title: String(data.get("title") ?? "").trim(),
    category: String(data.get("category") ?? theme.categories[0]),
    dueDate: String(data.get("dueDate") ?? localDay()),
    effort: Number(data.get("effort")),
    impact: Number(data.get("impact")),
    status: String(data.get("status") ?? "planned") as LifeRecord["status"],
    notes: String(data.get("notes") ?? ""),
    createdAt: existing?.createdAt ?? now,
    updatedAt: now,
    pinned: data.get("pinned") === "on",
    dependsOn: dependsOnRaw
      .split(",")
      .map((value) => value.trim())
      .filter(Boolean),
  };

  const errors = validateRecord(record, theme);
  if (errors.length > 0) {
    message = errors.join(" ");
    render();
    return;
  }

  store.upsert(record);
  editingId = null;
  form.reset();
  message = `Saved ${record.title}.`;
  render();
}

async function handleImport(event: Event): Promise<void> {
  const input = event.target as HTMLInputElement;
  const file = input.files?.[0];
  if (!file) return;

  try {
    const text = await file.text();
    const imported = file.name.toLowerCase().endsWith(".csv")
      ? importCsv(text, theme)
      : importJson(text, theme);
    store.replace(imported);
    const importedIds = new Set(imported.map((record) => record.id));
    if (selectedId !== null && !importedIds.has(selectedId)) selectedId = null;
    if (editingId !== null && !importedIds.has(editingId)) editingId = null;
    message = `Imported ${imported.length} task(s).`;
  } catch (error) {
    message = error instanceof Error ? error.message : "Import failed.";
  }

  input.value = "";
  render();
}

function handleFilter(event: Event): void {
  filter = (event.target as HTMLSelectElement).value as "all" | "active" | "blocked" | "ready";
  render();
}

function handleSearch(event: Event): void {
  query = (event.target as HTMLInputElement).value.trim().toLowerCase();
  render();
}

function handleStatusChange(event: Event): void {
  const select = event.target as HTMLSelectElement;
  const id = select.dataset.status;
  if (!id) return;

  const record = store.all().find((item) => item.id === id);
  if (!record) return;

  store.upsert({
    ...record,
    status: select.value as LifeRecord["status"],
    updatedAt: new Date().toISOString(),
  });
  render();
}

function handlePin(id: string): void {
  const record = store.all().find((item) => item.id === id);
  if (!record) return;

  store.upsert({
    ...record,
    pinned: !record.pinned,
    updatedAt: new Date().toISOString(),
  });
  render();
}

function handleEdit(id: string): void {
  editingId = id;
  render();
}

function handleDelete(id: string): void {
  store.remove(id);
  if (selectedId === id) selectedId = null;
  if (editingId === id) editingId = null;
  render();
}

function handleClearCompleted(): void {
  const completedCount = store.all().filter((record) => record.status === "done").length;
  if (completedCount === 0) {
    message = "No completed tasks to clear.";
    render();
    return;
  }

  store.clearCompleted();
  const remainingIds = new Set(store.all().map((record) => record.id));
  if (selectedId !== null && !remainingIds.has(selectedId)) selectedId = null;
  if (editingId !== null && !remainingIds.has(editingId)) editingId = null;
  message = `Cleared ${completedCount} completed task(s).`;
  render();
}

function handleSelect(id: string): void {
  selectedId = selectedId === id ? null : id;
  render();
}

function bind(): void {
  document.querySelector<HTMLFormElement>("#task-form")?.addEventListener("submit", onSubmit);
  document.querySelector<HTMLInputElement>("#search")?.addEventListener("input", handleSearch);
  document.querySelector<HTMLSelectElement>("#filter")?.addEventListener("change", handleFilter);
  document.querySelector<HTMLInputElement>("#import-file")?.addEventListener("change", handleImport);

  document.querySelector<HTMLButtonElement>("#cancel-edit")?.addEventListener("click", () => {
    editingId = null;
    render();
  });

  document.querySelector<HTMLButtonElement>("#export-json")?.addEventListener("click", () => {
    download("departure-canvas.json", exportJson(store.all()), "application/json");
  });
  document.querySelector<HTMLButtonElement>("#export-csv")?.addEventListener("click", () => {
    download("departure-canvas.csv", exportCsv(store.all()), "text/csv");
  });
  document.querySelector<HTMLButtonElement>("#clear-completed")?.addEventListener("click", handleClearCompleted);

  document.querySelectorAll<HTMLButtonElement>("[data-edit]").forEach((button) => {
    button.addEventListener("click", () => handleEdit(button.dataset.edit ?? ""));
  });
  document.querySelectorAll<HTMLButtonElement>("[data-delete]").forEach((button) => {
    button.addEventListener("click", () => handleDelete(button.dataset.delete ?? ""));
  });
  document.querySelectorAll<HTMLButtonElement>("[data-pin]").forEach((button) => {
    button.addEventListener("click", () => handlePin(button.dataset.pin ?? ""));
  });
  document.querySelectorAll<HTMLSelectElement>("[data-status]").forEach((select) => {
    select.addEventListener("change", handleStatusChange);
  });
  document.querySelectorAll<HTMLElement>("[data-record]").forEach((element) => {
    element.addEventListener("click", (event) => {
      const target = event.target as HTMLElement;
      if (target.closest("button, select, input, textarea")) return;
      handleSelect(element.dataset.record ?? "");
    });
  });
}

function render(): void {
  const app = document.getElementById("app") as HTMLDivElement | null;
  if (!app) return;

  const previousActiveElement = document.activeElement instanceof HTMLElement ? document.activeElement : null;
  const previousFocusId = previousActiveElement?.id ?? "";
  const previousFocusSelector =
    previousActiveElement && !previousActiveElement.id ? focusSelector(previousActiveElement) : null;
  const previousSelectionStart =
    previousActiveElement instanceof HTMLInputElement || previousActiveElement instanceof HTMLTextAreaElement
      ? previousActiveElement.selectionStart
      : null;
  const previousSelectionEnd =
    previousActiveElement instanceof HTMLInputElement || previousActiveElement instanceof HTMLTextAreaElement
      ? previousActiveElement.selectionEnd
      : null;
  const previousScrollX = window.scrollX;
  const previousScrollY = window.scrollY;

  const records = store.all();
  const today = localDay();
  const active = records.filter((record) => record.status !== "done");
  const activeItemMap = new Map(active.map((record) => [record.id, record]));
  const plan = buildPlan(records, today);
  const summary = summarize(records, today);
  const bottleneck = findBottleneck(records, today);
  const load = suggestDailyLoad(active, 480, today, plan);
  const editingRecord = editingId ? records.find((record) => record.id === editingId) : undefined;

  const visiblePlan = plan.filter((entry) => {
    if (filter === "blocked" && !entry.isBlocked) return false;
    if (filter === "ready" && entry.isBlocked) return false;
    if (filter === "active" && entry.item.status !== "active") return false;
    if (!query) return true;
    const haystack = `${entry.item.title} ${entry.item.category} ${entry.item.notes}`.toLowerCase();
    return haystack.includes(query);
  });

  const categoryEntries = Object.entries(summary.byCategory).sort((a, b) => b[1] - a[1]);
  const categoryMax = Math.max(1, ...categoryEntries.map(([, effort]) => effort));

  app.innerHTML = `
    <section class="hero">
      <div>
        <p class="eyebrow">Local-first trip planning</p>
        <h1>${escapeHtml(theme.product)}</h1>
        <p>${escapeHtml(theme.tagline)}</p>
      </div>
      <div class="revision">
        <span>Revision</span>
        <strong>${revisionLedger.ordinal}</strong>
        <small>${escapeHtml(revisionLedger.revision.slice(0, 8))}</small>
      </div>
    </section>

    <section class="summary">
      <article><span>Total</span><strong>${summary.total}</strong></article>
      <article><span>Completed</span><strong>${summary.completed}</strong></article>
      <article><span>Overdue</span><strong>${summary.overdue}</strong></article>
      <article><span>Due soon</span><strong>${summary.dueSoon}</strong></article>
      <article><span>Ready</span><strong>${summary.ready}</strong></article>
      <article><span>Blocked</span><strong>${summary.blocked}</strong></article>
    </section>

    <section class="layout">
      <div class="panel">
        <div class="panel-title">
          <h2>${editingRecord ? "Edit" : "New"} ${escapeHtml(theme.itemLabel)}</h2>
          ${editingRecord ? `<button type="button" class="ghost" id="cancel-edit">Cancel</button>` : ""}
        </div>
        <form id="task-form">
          <div class="form-grid">
            <label>Title<input id="title" name="title" required maxlength="100" value="${escapeHtml(editingRecord?.title ?? "")}"></label>
            <label>${escapeHtml(theme.dateLabel)}<input id="dueDate" name="dueDate" type="date" required value="${escapeHtml(editingRecord?.dueDate ?? localDay())}"></label>
            <label>Category<select id="category" name="category">${theme.categories
              .map(
                (category) =>
                  `<option value="${escapeHtml(category)}" ${editingRecord?.category === category ? "selected" : ""}>${escapeHtml(category)}</option>`,
              )
              .join("")}</select></label>
            <label>Status<select id="status" name="status">${["planned", "active", "done"]
              .map(
                (status) =>
                  `<option value="${status}" ${editingRecord?.status === status ? "selected" : ""}>${status}</option>`,
              )
              .join("")}</select></label>
            <label>${escapeHtml(theme.effortLabel)}<input id="effort" name="effort" type="number" min="1" max="480" required value="${editingRecord?.effort ?? 30}"></label>
            <label>${escapeHtml(theme.impactLabel)}<input id="impact" name="impact" type="number" min="1" max="5" required value="${editingRecord?.impact ?? 3}"></label>
          </div>
          <label>Notes<textarea id="notes" name="notes" maxlength="600">${escapeHtml(editingRecord?.notes ?? "")}</textarea></label>
          <label>Dependencies (comma separated)<input id="dependsOn" name="dependsOn" value="${escapeHtml(editingRecord?.dependsOn?.join(", ") ?? "")}"></label>
          <label><input id="pinned" name="pinned" type="checkbox" ${editingRecord?.pinned ? "checked" : ""}> Pinned</label>
          <div class="form-actions">
            <button type="submit">${editingRecord ? "Update" : "Add"} task</button>
          </div>
        </form>
        <p class="errors">${escapeHtml(message)}</p>
        <div class="exchange">
          <label class="file">Import<input id="import-file" type="file" accept=".json,.csv"></label>
          <button type="button" id="export-json" class="ghost">Export JSON</button>
          <button type="button" id="export-csv" class="ghost">Export CSV</button>
          <button type="button" id="clear-completed" class="ghost">Clear completed</button>
        </div>
      </div>

      <div class="panel">
        <div class="panel-title">
          <h2>Dependency-aware plan</h2>
          <div class="filter-group">
            <input id="search" placeholder="Search tasks" value="${escapeHtml(query)}" style="margin-right:.5rem">
            <select id="filter">
              <option value="all" ${filter === "all" ? "selected" : ""}>All active</option>
              <option value="active" ${filter === "active" ? "selected" : ""}>Active only</option>
              <option value="ready" ${filter === "ready" ? "selected" : ""}>Ready to start</option>
              <option value="blocked" ${filter === "blocked" ? "selected" : ""}>Blocked only</option>
            </select>
          </div>
        </div>
        ${
          visiblePlan.length === 0
            ? `<p class="empty">No matching tasks.</p>`
            : visiblePlan
                .map(
                  (entry) => `
                    <article class="record ${entry.item.pinned ? "pinned" : ""} ${entry.isCritical ? "critical" : ""} ${entry.isBlocked ? "blocked" : ""} ${entry.daysUntilDue < 0 ? "overdue" : ""} ${selectedId === entry.item.id ? "selected" : ""}" data-record="${escapeHtml(entry.item.id)}" tabindex="0">
                      <div>
                        <span class="badge">${escapeHtml(entry.item.category)}</span>
                        <h3>${escapeHtml(entry.item.title)}</h3>
                        <p>${entry.reasons.map(escapeHtml).join(" · ")}</p>
                        ${entry.isBlocked ? `<p class="blocked-by">Blocked by ${escapeHtml(findBlockingRoots(entry.item, activeItemMap).map((root) => root.title).join(", ") || "a dependency cycle")}</p>` : ""}
                        <p>Due ${escapeHtml(entry.item.dueDate)} · ${entry.item.effort} min · impact ${entry.item.impact}${entry.estimatedCompletionDate ? ` · completes ${escapeHtml(entry.estimatedCompletionDate)}` : ""}</p>
                      </div>
                      <div class="record-actions">
                        <select id="status-${escapeHtml(entry.item.id)}" data-status="${escapeHtml(entry.item.id)}">
                          ${["planned", "active", "done"]
                            .map(
                              (status) =>
                                `<option value="${status}" ${entry.item.status === status ? "selected" : ""}>${status}</option>`,
                            )
                            .join("")}
                        </select>
                        <strong>${Math.round(entry.score)}</strong>
                        <div>
                          <button type="button" data-edit="${escapeHtml(entry.item.id)}" class="ghost">Edit</button>
                          <button type="button" data-delete="${escapeHtml(entry.item.id)}" class="danger ghost">Delete</button>
                          <button type="button" data-pin="${escapeHtml(entry.item.id)}" class="ghost">${entry.item.pinned ? "Unpin" : "Pin"}</button>
                        </div>
                      </div>
                    </article>
                  `,
                )
                .join("")
        }
        <p class="empty">Bottleneck: ${bottleneck ? escapeHtml(bottleneck.title) : "none"}</p>
      </div>
    </section>

    <section class="panel week-panel">
      <div class="panel-title"><h2>Seven-day workload</h2></div>
      <div class="week">
        ${load
          .map(
            (day) => `
              <div class="day ${day.overloaded ? "over" : ""}">
                <span>${escapeHtml(day.date)}</span>
                <strong>${day.used}/${day.capacity} min</strong>
                <small>${day.entries.map((entry) => `${escapeHtml(entry.item.title)} (${entry.minutes})`).join(", ")}</small>
              </div>
            `,
          )
          .join("")}
      </div>
    </section>

    <section class="panel category-panel">
      <div class="panel-title"><h2>Category workload</h2></div>
      ${
        categoryEntries.length === 0
          ? `<p class="empty">No active workload.</p>`
          : categoryEntries
              .map(
                ([category, effort]) => `
                  <div class="category-row">
                    <span>${escapeHtml(category)}</span>
                    <div class="category-bar"><span style="width:${Math.round((effort / categoryMax) * 100)}%"></span></div>
                    <strong>${effort} min</strong>
                  </div>
                `,
              )
              .join("")
      }
    </section>
  `;

  bind();

  let nextActiveElement: HTMLElement | null = null;
  if (previousFocusId) {
    nextActiveElement = document.getElementById(previousFocusId);
  } else if (previousFocusSelector) {
    nextActiveElement = document.querySelector<HTMLElement>(previousFocusSelector);
  }

  if (nextActiveElement) {
    nextActiveElement.focus();
    if (
      (nextActiveElement instanceof HTMLInputElement ||
        nextActiveElement instanceof HTMLTextAreaElement) &&
      previousSelectionStart !== null &&
      previousSelectionEnd !== null
    ) {
      try {
        nextActiveElement.setSelectionRange(previousSelectionStart, previousSelectionEnd);
      } catch {
        // Some input types do not support text selection ranges.
      }
    }
  }

  window.scrollTo(previousScrollX, previousScrollY);
}

render();
