import { describe, expect, it } from "vitest";
import type { LifeRecord } from "../src/types";
import { isPersistedRecord, normalizeDependencies, RecordStore } from "../src/core/store";

const record = (overrides: Partial<LifeRecord> = {}): LifeRecord => ({
  id: "one",
  title: "Example",
  category: "Documents",
  dueDate: "2026-08-20",
  effort: 30,
  impact: 3,
  status: "planned",
  notes: "",
  createdAt: "2026-08-01T00:00:00Z",
  updatedAt: "2026-08-01T00:00:00Z",
  ...overrides,
});

describe("record store dependency normalization", () => {
  it("removes dangling, self, and duplicate references", () => {
    const records = [
      record({ id: "parent" }),
      record({ id: "child", dependsOn: ["parent", "parent", "child", "missing"] }),
    ];

    const normalized = normalizeDependencies(records);
    expect(normalized.find((item) => item.id === "child")?.dependsOn).toEqual(["parent"]);
  });

  it("preserves an empty dependency list when every reference is invalid", () => {
    const records = [record({ id: "item", dependsOn: ["missing"] })];

    expect(normalizeDependencies(records)[0]?.dependsOn).toEqual([]);
  });

  it("filters non-string dependency values", () => {
    const records = [
      record({ id: "parent" }),
      record({ id: "child", dependsOn: ["parent", 42 as unknown as string, ""] }),
    ];

    expect(normalizeDependencies(records).find((item) => item.id === "child")?.dependsOn).toEqual(["parent"]);
  });

  it("drops a non-array dependency value", () => {
    const records = [record({ id: "item", dependsOn: "parent" as unknown as string[] })];

    expect(normalizeDependencies(records)[0]?.dependsOn).toBeUndefined();
  });
});

describe("persisted record validation", () => {
  it("accepts a valid persisted record", () => {
    expect(isPersistedRecord(record())).toBe(true);
    expect(isPersistedRecord(record({ dependsOn: ["parent"] }))).toBe(true);
  });

  it("rejects malformed persisted records", () => {
    expect(isPersistedRecord(null)).toBe(false);
    expect(isPersistedRecord(record({ status: "paused" as LifeRecord["status"] }))).toBe(false);
    expect(isPersistedRecord(record({ impact: 9 }))).toBe(false);
    expect(isPersistedRecord(record({ dueDate: "2026-02-30" }))).toBe(false);
    expect(isPersistedRecord(record({ dependsOn: ["missing", 42] as unknown as string[] }))).toBe(false);
  });
});

describe("clearing completed tasks", () => {
  it("removes completed records and their dependency references", () => {
    const testStore = new RecordStore("clear-completed-test", [
      record({ id: "done-task", status: "done" }),
      record({ id: "active-task", dependsOn: ["done-task", "missing"] }),
    ]);

    testStore.clearCompleted();

    expect(testStore.all()).toHaveLength(1);
    expect(testStore.all()[0]?.id).toBe("active-task");
    expect(testStore.all()[0]?.dependsOn).toEqual([]);
  });

  it("leaves active records unchanged when nothing is completed", () => {
    const testStore = new RecordStore("clear-completed-test-2", [record()]);

    testStore.clearCompleted();

    expect(testStore.all()).toHaveLength(1);
    expect(testStore.all()[0]?.id).toBe("one");
  });
});
