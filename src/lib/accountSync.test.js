import { expect, it } from "vitest";
import { mergeAccountState, mergeWorkspace, sameData, syncAccountState } from "./accountSync";
it("merges independent edits, preserves remote additions and applies explicit local deletions", () => {
  const base = {
    tasks: [
      { id: 1, text: "Old" },
      { id: 2, text: "Delete" },
    ],
    settings: { alarmVolume: 50, focusDuration: 25 },
    pomodoro_history: {},
  };
  const local = {
    ...base,
    tasks: [{ id: 1, text: "Edited" }],
    settings: { ...base.settings, alarmVolume: 0 },
  };
  const remote = {
    ...base,
    tasks: [...base.tasks, { id: 3, text: "Other device" }],
    settings: { ...base.settings, focusDuration: 50 },
  };
  expect(mergeAccountState(base, local, remote)).toEqual({
    ...remote,
    tasks: [
      { id: 1, text: "Edited" },
      { id: 3, text: "Other device" },
    ],
    settings: { alarmVolume: 0, focusDuration: 50 },
  });
});
it("retries a revision conflict without dropping a concurrent edit", async () => {
  const rpc = async (_name, args) => ({
    data:
      args.expected_updated_at === "old"
        ? {
            conflict: true,
            row: { updated_at: "new", tasks: [{ id: 2, text: "remote" }] },
          }
        : { row: { ...args.next_state, updated_at: "saved" } },
    error: null,
  });
  const result = await syncAccountState(
    { rpc },
    "user",
    { tasks: [], updated_at: "old" },
    { tasks: [{ id: 1, text: "local" }] },
  );
  expect(result.tasks.map((t) => t.id)).toEqual([1, 2]);
});

const task = { id: "1", text: "Write", completed: false, subtasks: [] };
const reordered = { subtasks: [], completed: false, text: "Write", id: "1" };
it("ignores the key order Postgres jsonb returns", () => {
  expect(sameData(task, reordered)).toBe(true);
  expect(sameData({ a: 1, b: undefined }, { a: 1 })).toBe(true);
  expect(sameData([1, 2], [2, 1])).toBe(false);
});
it("keeps a task archived on another device out of the active list", () => {
  const merged = mergeWorkspace(
    { tasks: [reordered], archived_tasks: [] },
    { tasks: [task], archived_tasks: [] },
    { tasks: [], archived_tasks: [{ ...reordered, archivedAt: "now" }] },
  );
  expect(merged.tasks).toEqual([]);
  expect(merged.archived_tasks).toHaveLength(1);
});
it("never leaves a task in both lists when it is edited here and archived there", () => {
  const merged = mergeWorkspace(
    { tasks: [task], archived_tasks: [] },
    { tasks: [{ ...task, text: "Edited" }], archived_tasks: [] },
    { tasks: [], archived_tasks: [task] },
  );
  expect([merged.tasks.length, merged.archived_tasks.length]).toEqual([0, 1]);
  const restored = mergeWorkspace(
    { tasks: [], archived_tasks: [task] },
    { tasks: [task], archived_tasks: [] },
    { tasks: [], archived_tasks: [{ ...task, text: "Renamed" }] },
  );
  expect([restored.tasks.length, restored.archived_tasks.length]).toEqual([1, 0]);
});
