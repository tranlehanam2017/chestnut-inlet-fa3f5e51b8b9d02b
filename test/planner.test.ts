import { describe, expect, it } from "vitest";
import { importJson } from "../src/core/exchange";
import { buildPlan, daysBetween, findBlockingRoot, findBlockingRoots, findBottleneck, priorityFor, suggestDailyLoad, summarize } from "../src/core/planner";
import { theme } from "../src/theme";
import type { LifeRecord } from "../types";

const item = (overrides: Partial<LifeRecord> = {}): LifeRecord => ({
  id: "one", title: "Example", category: "General", dueDate: "2026-08-20", effort: 30,
  impact: 3, status: "planned", notes: "", createdAt: "2026-08-01T00:00:00Z",
  updatedAt: "2026-08-01T00:00:00Z", ...overrides,
});

describe("planning engine", () => {
  it("calculates calendar-day distance without local time drift", () => expect(daysBetween("2026-08-19", "2026-08-20")).toBe(1));
  it("ranks overdue high-impact work above distant work", () => {
    const overdue = item({ id: "late", dueDate: "2026-08-18", impact: 5 });
    const distant = item({ id: "later", dueDate: "2026-09-20", impact: 2 });
    expect(buildPlan([distant, overdue], "2026-08-20")[0]!.item.id).toBe("late");
  });
  it("removes completed work from the active plan", () => expect(buildPlan([item({ status: "done" })], "2026-08-19")).toHaveLength(0));
  it("explains the score", () => expect(priorityFor(item(), "2026-08-19", new Map()).reasons.join(" ")).toContain("due in 1 day"));
  it("estimates completion for a task absent from the supplied item map", () => {
    expect(priorityFor(item(), "2026-08-19", new Map()).estimatedCompletionDate).toBe("2026-08-20");
  });
  it("summarizes status and workload", () => {
    const result = summarize([item(), item({ id: "two", status: "done", category: "Other" })], "2026-08-19");
    expect(result).toMatchObject({ total: 2, completed: 1, dueSoon: 1, effort: 30 });
  });
  it("counts ready tasks in a summary", () => {
    const parent = item({ id: "parent", status: "planned" });
    const child = item({ id: "child", dependsOn: ["parent"] });
    const result = summarize([parent, child], "2026-08-19");
    expect(result.ready).toBe(1);
  });
  it("counts blocked tasks in a summary", () => {
    const parent = item({ id: "parent", status: "planned" });
    const child = item({ id: "child", dependsOn: ["parent"] });
    const result = summarize([parent, child], "2026-08-19");
    expect(result.blocked).toBe(1);
  });
  it("flags a day whose assigned effort exceeds capacity", () => {
    const week = suggestDailyLoad([item({ effort: 120, dueDate: "2026-08-19" })], 60, "2026-08-19");
    expect(week.some((day) => day.overloaded)).toBe(true);
  });
  it("penalizes blocked tasks in priority", () => {
    const parent = item({ id: "parent", status: "planned" });
    const child = item({ id: "child", dependsOn: ["parent"], impact: 5 });
    const plan = buildPlan([parent, child], "2026-08-19");
    expect(plan.find(e => e.item.id === "child")?.isBlocked).toBe(true);
    expect(plan[0].item.id).toBe("parent");
  });
  it("unblocks tasks when dependencies are done", () => {
    const parent = item({ id: "parent", status: "done" });
    const child = item({ id: "child", dependsOn: ["parent"] });
    const plan = buildPlan([parent, child], "2026-08-19");
    expect(plan[0].item.id).toBe("child");
    expect(plan[0].isBlocked).toBe(false);
  });
  it("detects circular dependencies and penalizes score", () => {
    const a = item({ id: "a", dependsOn: ["b"] });
    const b = item({ id: "b", dependsOn: ["a"] });
    const plan = buildPlan([a, b], "2026-08-19");
    expect(plan.every(e => e.reasons.some(r => r.includes("circular")))).toBe(true);
    expect(plan.every(e => e.isBlocked)).toBe(true);
  });
  it("does not report a blocking root for a dependency cycle", () => {
    const a = item({ id: "a", dependsOn: ["b"] });
    const b = item({ id: "b", dependsOn: ["a"] });
    const itemMap = new Map([a, b].map((record) => [record.id, record]));
    expect(findBlockingRoot(a, itemMap)).toBeNull();
    expect(findBlockingRoots(a, itemMap)).toHaveLength(0);
  });
  it("searches every dependency path for a blocking root", () => {
    const root = item({ id: "root" });
    const cyclicA = item({ id: "cyclicA", dependsOn: ["cyclicB"] });
    const cyclicB = item({ id: "cyclicB", dependsOn: ["cyclicA"] });
    const blocked = item({ id: "blocked", dependsOn: ["cyclicA", "root"] });
    const itemMap = new Map([root, cyclicA, cyclicB, blocked].map((record) => [record.id, record]));
    expect(findBlockingRoot(blocked, itemMap)?.id).toBe("root");
  });
  it("lists every ready blocking root", () => {
    const root1 = item({ id: "root1" });
    const root2 = item({ id: "root2" });
    const blocked = item({ id: "blocked", dependsOn: ["root1", "root2"] });
    const itemMap = new Map([root1, root2, blocked].map((record) => [record.id, record]));
    expect(findBlockingRoots(blocked, itemMap).map((root) => root.id)).toEqual(["root1", "root2"]);
  });
  it("boosts priority of tasks with high blocking power", () => {
    const root = item({ id: "root", impact: 1 });
    const child1 = item({ id: "c1", dependsOn: ["root"] });
    const child2 = item({ id: "c2", dependsOn: ["root"] });
    const child3 = item({ id: "c3", dependsOn: ["root"] });
    const standalone = item({ id: "standalone", impact: 2 });
    
    const plan = buildPlan([root, child1, child2, child3, standalone], "2026-08-19");
    const rootEntry = plan.find(e => e.item.id === "root");
    expect(rootEntry?.reasons.some(r => r.includes("unblocks 3 task(s)")).toBe(true);
    const standaloneIdx = plan.findIndex(e => e.item.id === "standalone");
    const rootIdx = plan.findIndex(e => e.item.id === "root");
    expect(rootIdx).toBeLessThan(standaloneIdx);
  });
  it("correctly identifies the bottleneck task", () => {
    const root = item({ id: "root" });
    const leaf1 = item({ id: "l1", dependsOn: ["root"] });
    const leaf2 = item({ id: "l2", dependsOn: ["root"] });
    const other = item({ id: "other" });
    const leaf3 = item({ id: "l3", dependsOn: ["other"] });
    
    expect(findBottleneck([root, leaf1, leaf2, other, leaf3], "2026-08-19")?.id).toBe("root");
  });
  it("does not let dependency cycles inflate bottleneck counts", () => {
    const cyclic = item({ id: "a", dependsOn: ["b"] });
    const cyclicDependent = item({ id: "b", dependsOn: ["a"] });
    const root = item({ id: "root" });
    const leaf1 = item({ id: "leaf1", dependsOn: ["root"] });
    const leaf2 = item({ id: "leaf2", dependsOn: ["root"] });

    expect(findBottleneck([cyclic, cyclicDependent, root, leaf1, leaf2], "2026-08-19")?.id).toBe("root");
  });
  it("distributes normal load across days to avoid spikes", () => {
    const tasks = [
      item({ id: "t1", effort: 30, dueDate: "2026-08-30" }),
      item({ id: "t2", effort: 30, dueDate: "2026-08-30" }),
      item({ id: "t3", effort: 30, dueDate: "2026-08-30" }),
    ];
    const week = suggestDailyLoad(tasks, 60, "2026-08-19");
    const daysWithTasks = week.filter(d => d.entries.length > 0);
    expect(daysWithTasks.length).toBeGreaterThan(1);
  });
  it("identifies and boosts quick wins", () => {
    const quickWin = item({ id: "qw", effort: 15, impact: 5 });
    const slowWin = item({ id: "sw", effort: 120, impact: 5 });
    const plan = buildPlan([quickWin, slowWin], "2026-08-19");
    const qwEntry = plan.find(e => e.item.id === "qw");
    expect(qwEntry?.reasons.some(r => r.includes("quick win"))).toBe(true);
    expect(plan[0].item.id).toBe("qw");
  });
  it("boosts priority when slack is zero or negative for high-impact tasks", () => {
    const highImpact = item({ id: "hi", impact: 5, dueDate: "2026-08-21", effort: 480 }); // 1 day slack
    const lowImpact = item({ id: "li", impact: 2, dueDate: "2026-08-21", effort: 480 });
    const plan = buildPlan([highImpact, lowImpact], "2026-08-19");
    const hiEntry = plan.find(e => e.item.id === "hi");
    expect(hiEntry?.reasons.some(r => r.includes("critical path urgency"))).toBe(true);
  });
  it("boosts pinned tasks to the top of the plan", () => {
    const pinned = item({ id: "pinned", impact: 1, pinned: true });
    const urgent = item({ id: "urgent", impact: 5, dueDate: "2026-08-18" });
    const plan = buildPlan([pinned, urgent], "2026-08-19");
    expect(plan[0].item.id).toBe("pinned");
    expect(plan[0].reasons).toContain("pinned");
    expect(plan[0].isCritical).toBe(true);
  });
  it("schedules dependent tasks after their dependencies", () => {
    const parent = item({ id: "parent", effort: 40, dueDate: "2026-08-21" });
    const child = item({ id: "child", dependsOn: ["parent"], effort: 20, dueDate: "2026-08-22" });
    const week = suggestDailyLoad([child, parent], 40, "2026-08-19");
    const parentDay = week.findIndex((day) => day.entries.some((entry) => entry.item.id === "parent"));
    const childDay = week.findIndex((day) => day.entries.some((entry) => entry.item.id === "child"));
    expect(childDay).toBeGreaterThan(parentDay);
  });
  it("uses a supplied plan to order daily load scheduling", () => {
    const a = item({ id: "a", effort: 30, dueDate: "2026-08-30" });
    const b = item({ id: "b", effort: 30, dueDate: "2026-08-30" });
    const aEntry = priorityFor(a, "2026-08-19", new Map());
    const bEntry = priorityFor(b, "2026-08-19", new Map());
    const week = suggestDailyLoad([a, b], 30, "2026-08-19", [bEntry, aEntry]);
    const aDay = week.findIndex((day) => day.entries.some((entry) => entry.item.id === "a"));
    const bDay = week.findIndex((day) => day.entries.some((entry) => entry.item.id === "b"));
    expect(bDay).toBeGreaterThan(aDay);
  });
});

describe("bottleneck cycle handling", () => {
  it("does not let larger dependency cycles inflate bottleneck counts", () => {
    const a = item({ id: "a", dependsOn: ["b"] });
    const b = item({ id: "b", dependsOn: ["c"] });
    const c = item({ id: "c", dependsOn: ["a"] });
    const root = item({ id: "root" });
    const leaf1 = item({ id: "leaf1", dependsOn: ["root"] });
    const leaf2 = item({ id: "leaf2", dependsOn: ["root"] });

    expect(findBottleneck([a, b, c, root, leaf1, leaf2], "2026-08-19")?.id).toBe("root");
  });
});

describe("blocking counts", () => {
  it("does not count cyclic dependents as unblocked tasks", () => {
    const root = item({ id: "root", impact: 1 });
    const normal = item({ id: "normal", dependsOn: ["root"] });
    const cyclic = item({ id: "cyclic", dependsOn: ["root", "cyclic"] });
    const plan = buildPlan([root, normal, cyclic], "2026-08-19");
    const rootEntry = plan.find((entry) => entry.item.id === "root");
    expect(rootEntry?.reasons).toContain("unblocks 1 task(s)");
  });
});

describe("JSON exchange boundary", () => {
  const valid = () => item({ category: theme.categories[0] });
  const backup = (record: unknown) => JSON.stringify({ schema: 1, records: [record] });

  it("accepts a fully valid record", () => {
    expect(importJson(backup(valid()), theme)).toHaveLength(1);
  });

  it("accepts a pinned flag", () => {
    expect(importJson(backup({ ...valid(), pinned: true }), theme)).toHaveLength(1);
    expect(importJson(backup({ ...valid(), pinned: true }), theme)[0]?.pinned).toBe(true);
  });

  it("rejects a non-boolean pinned flag", () => {
    expect(() => importJson(backup({ ...valid(), pinned: "yes" }), theme)).toThrow(/pinned/);
  });

  it.each([
    ["string effort", { effort: "30" }],
    ["out-of-range impact", { impact: 9 }],
    ["unknown status", { status: "paused" }],
    ["impossible calendar date", { dueDate: "2026-02-30" }],
    ["empty title", { title: "" }],
    ["unknown category", { category: "Not in this project" }],
    ["non-string notes", { notes: 42 }],
    ["invalid timestamp", { updatedAt: "yesterday" }],
    ["numeric-looking loose timestamp", { createdAt: "0" }],
    ["normalized impossible timestamp", { updatedAt: "2026-02-30T00:00:00Z" }],
  ])("rejects %s", (_label, patch) => {
    expect(() => importJson(backup({ ...valid(), ...patch }), theme)).toThrow();
  });

  it("rejects duplicate ids instead of silently merging records", () => {
    const record = valid();
    expect(() => importJson(JSON.stringify({ schema: 1, records: [record, record] }), theme)).toThrow(/duplicate id/);
  });
});
