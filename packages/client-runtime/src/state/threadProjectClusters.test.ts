import { describe, expect, it } from "vite-plus/test";

import {
  clusterThreadsByProject,
  planAscendingOrderKeys,
  resolveClusteredDropOrder,
  type ProjectClusterOrder,
} from "./threadProjectClusters.ts";

// Thread keys name their project by their first letter: "a1" belongs to project "a".
const projectKeyOf = (key: string) => key[0]!;
const activity: ProjectClusterOrder = { kind: "activity" };
const alphabetical: ProjectClusterOrder = {
  kind: "ranked",
  rankOf: (project) => (project === "z" ? undefined : project.charCodeAt(0)),
};

describe("clusterThreadsByProject", () => {
  it("pulls each project's threads up under its first thread", () => {
    expect(
      clusterThreadsByProject(["b1", "a1", "b2", "c1", "a2", "b3"], {
        projectKeyOf,
        order: activity,
      }),
    ).toEqual(["b1", "b2", "b3", "a1", "a2", "c1"]);
  });

  it("orders groups by rank and leaves unranked projects last in appearance order", () => {
    expect(
      clusterThreadsByProject(["z1", "c1", "a1", "c2", "a2"], {
        projectKeyOf,
        order: alphabetical,
      }),
    ).toEqual(["a1", "a2", "c1", "c2", "z1"]);
  });
});

describe("resolveClusteredDropOrder", () => {
  const drop = (
    order: string[],
    previousOrder: string[],
    movedKey: string,
    clusterOrder: ProjectClusterOrder = activity,
    moveGroup = false,
  ) =>
    resolveClusteredDropOrder({
      order,
      previousOrder,
      movedKey,
      projectKeyOf,
      clusterOrder,
      moveGroup,
    });

  it("reorders a thread within its own project", () => {
    expect(drop(["a2", "a1", "b1"], ["a1", "a2", "b1"], "a2")).toEqual(["a2", "a1", "b1"]);
    expect(drop(["a2", "a3", "a1", "b1"], ["a1", "a2", "a3", "b1"], "a1")).toEqual([
      "a2",
      "a3",
      "a1",
      "b1",
    ]);
  });

  it("keeps a single dragged thread inside its own project's group", () => {
    expect(drop(["a1", "b1", "b2", "a2", "c1"], ["a1", "a2", "b1", "b2", "c1"], "a2")).toEqual([
      "a1",
      "a2",
      "b1",
      "b2",
      "c1",
    ]);
    expect(drop(["a2", "b1", "b2", "c1", "a1"], ["a1", "a2", "b1", "b2", "c1"], "a1")).toEqual([
      "a2",
      "a1",
      "b1",
      "b2",
      "c1",
    ]);
  });

  it("carries a whole group past another group when the group is dragged", () => {
    expect(
      drop(["a2", "b1", "b2", "a1", "c1"], ["a1", "a2", "b1", "b2", "c1"], "a1", activity, true),
    ).toEqual(["b1", "b2", "a1", "a2", "c1"]);
    expect(
      drop(["c1", "a1", "a2", "b1", "b2"], ["a1", "a2", "b1", "b2", "c1"], "c1", activity, true),
    ).toEqual(["c1", "a1", "a2", "b1", "b2"]);
  });

  it("does not split another project's group", () => {
    // Dragged down into the middle of b: lands after b.
    expect(drop(["b1", "a1", "b2", "c1"], ["a1", "b1", "b2", "c1"], "a1", activity, true)).toEqual([
      "b1",
      "b2",
      "a1",
      "c1",
    ]);
    // Dragged up into the middle of b: lands before b.
    expect(drop(["a1", "b1", "c1", "b2"], ["a1", "b1", "b2", "c1"], "c1", activity, true)).toEqual([
      "a1",
      "c1",
      "b1",
      "b2",
    ]);
  });

  it("joins a thread entering the list to its project's nearest edge", () => {
    expect(drop(["a3", "b1", "a1", "a2"], ["b1", "a1", "a2"], "a3")).toEqual([
      "b1",
      "a3",
      "a1",
      "a2",
    ]);
    expect(
      drop(["b1", "c1", "c2", "a1", "a2", "b9"], ["b1", "c1", "c2", "a1", "a2"], "b9"),
    ).toEqual(["b1", "b9", "c1", "c2", "a1", "a2"]);
  });

  it("places a new project's first thread at the nearer group boundary", () => {
    expect(drop(["b1", "c9", "b2", "b3", "b4"], ["b1", "b2", "b3", "b4"], "c9")).toEqual([
      "c9",
      "b1",
      "b2",
      "b3",
      "b4",
    ]);
  });

  it("keeps ranked groups in place", () => {
    expect(drop(["b1", "a2", "a1", "c1"], ["a1", "a2", "b1", "c1"], "a2", alphabetical)).toEqual([
      "a2",
      "a1",
      "b1",
      "c1",
    ]);
    expect(drop(["a1", "b1", "c1", "a2"], ["a1", "a2", "b1", "c1"], "a2", alphabetical)).toEqual([
      "a1",
      "a2",
      "b1",
      "c1",
    ]);
  });
});

describe("planAscendingOrderKeys", () => {
  const writable = (ids: string[]) => new Set(ids);

  it("rewrites only the moved row when its neighbours already ascend", () => {
    const keysById = new Map([
      ["a1", "c"],
      ["a2", "g"],
      ["b1", "n"],
    ]);
    expect(
      planAscendingOrderKeys({
        orderedIds: ["a2", "a1", "b1"],
        keysById,
        writableIds: writable(["a1", "a2", "b1"]),
        movedId: "a2",
      }),
    ).toEqual([{ id: "a2", orderKey: "b" }]);
  });

  it("rewrites the fewest rows to make a clustered order persist", () => {
    // Stored order a1 b1 a2 c1 shows as a1 a2 b1 c1. Moving b1 to the top
    // writes only b1, where rewriting the section would write all four.
    const keysById = new Map([
      ["a1", "d"],
      ["b1", "h"],
      ["a2", "m"],
      ["c1", "s"],
    ]);
    const assignments = planAscendingOrderKeys({
      orderedIds: ["b1", "a1", "a2", "c1"],
      keysById,
      writableIds: writable(["a1", "a2", "b1", "c1"]),
      movedId: "b1",
    });
    expect(assignments?.map(({ id }) => id)).toEqual(["b1"]);
    const keys = new Map(keysById);
    for (const { id, orderKey } of assignments ?? []) keys.set(id, orderKey);
    const sorted = [...keys].toSorted(([, left], [, right]) => (left < right ? -1 : 1));
    expect(sorted.map(([id]) => id)).toEqual(["b1", "a1", "a2", "c1"]);
  });

  it("refuses an order that would rewrite a row it cannot write", () => {
    expect(
      planAscendingOrderKeys({
        orderedIds: ["b1", "a1"],
        keysById: new Map([
          ["a1", "d"],
          ["b1", "h"],
        ]),
        writableIds: writable(["a1"]),
        movedId: "a1",
      }),
    ).toEqual([{ id: "a1", orderKey: "r" }]);
    expect(
      planAscendingOrderKeys({
        orderedIds: ["b1", "a1", "c1"],
        keysById: new Map([
          ["a1", "d"],
          ["b1", "h"],
          ["c1", "e"],
        ]),
        writableIds: writable(["a1"]),
        movedId: "a1",
      }),
    ).toBeNull();
  });

  it("writes above the first kept row no higher than topKey", () => {
    expect(
      planAscendingOrderKeys({
        orderedIds: ["b1", "a1"],
        keysById: new Map([
          ["a1", "m"],
          ["b1", "t"],
        ]),
        writableIds: writable(["a1", "b1"]),
        movedId: "b1",
        topKey: "k",
      }),
    ).toEqual([{ id: "b1", orderKey: "l" }]);
  });
});
