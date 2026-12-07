import { pinOrderKeyBetween } from "@t3tools/shared/pinOrderKey";

/**
 * How a thread list keeps each project's threads next to each other.
 * - `activity`: a project's group sits where its first thread already sits.
 * - `ranked`: groups follow a fixed project rank, such as the project list order.
 */
export type ProjectClusterOrder =
  | { readonly kind: "activity" }
  | { readonly kind: "ranked"; readonly rankOf: (projectKey: string) => number | undefined };

export interface ProjectClustering<T> {
  readonly projectKeyOf: (thread: T) => string;
  readonly order: ProjectClusterOrder;
}

/**
 * Moves each project's threads next to each other. Threads keep their relative
 * order within a project; groups follow `order`, and unranked projects follow
 * ranked ones in the order they first appear.
 */
export function clusterThreadsByProject<T>(
  threads: readonly T[],
  clustering: ProjectClustering<T>,
): T[] {
  if (threads.length < 2) return [...threads];
  const groups = new Map<string, T[]>();
  for (const thread of threads) {
    const key = clustering.projectKeyOf(thread);
    const group = groups.get(key);
    if (group) group.push(thread);
    else groups.set(key, [thread]);
  }
  const { order } = clustering;
  if (groups.size === threads.length && order.kind === "activity") return [...threads];
  const entries = [...groups];
  if (order.kind === "ranked") {
    const appearance = new Map(entries.map(([key], index) => [key, index]));
    const rank = (key: string) => order.rankOf(key) ?? Number.POSITIVE_INFINITY;
    entries.sort(
      ([left], [right]) =>
        rank(left) - rank(right) || appearance.get(left)! - appearance.get(right)!,
    );
  }
  return entries.flatMap(([, group]) => group);
}

/**
 * Where a drop into a clustered list lands. A thread dropped outside its own group
 * joins the group's nearest edge. With `moveGroup` under `activity`, the thread's
 * whole group (as in `previousOrder`) moves instead, to the nearest group boundary.
 */
export function resolveClusteredDropOrder(input: {
  readonly order: readonly string[];
  readonly previousOrder: readonly string[];
  readonly movedKey: string;
  readonly projectKeyOf: (threadKey: string) => string;
  readonly clusterOrder: ProjectClusterOrder;
  readonly moveGroup?: boolean | undefined;
}): string[] {
  const { order, previousOrder, movedKey, projectKeyOf, clusterOrder } = input;
  const moveGroup = input.moveGroup === true && clusterOrder.kind === "activity";
  const slot = order.indexOf(movedKey);
  if (slot === -1) return [...order];
  const project = projectKeyOf(movedKey);
  const others = order.filter((key) => key !== movedKey);
  const isOwn = (key: string) => projectKeyOf(key) === project;
  const first = others.findIndex(isOwn);
  const last = others.findLastIndex(isOwn);
  const clustering: ProjectClustering<string> = { projectKeyOf, order: clusterOrder };
  const fromThisList = previousOrder.includes(movedKey);
  if (first !== -1 && !moveGroup) {
    if (slot >= first && slot <= last + 1) return clusterThreadsByProject(order, clustering);
    const edge = slot < first ? first : last + 1;
    return clusterThreadsByProject(
      [...others.slice(0, edge), movedKey, ...others.slice(edge)],
      clustering,
    );
  }
  if (clusterOrder.kind === "ranked") {
    return clusterThreadsByProject(order, clustering);
  }
  const block = fromThisList && moveGroup ? previousOrder.filter(isOwn) : [movedKey];
  const rest = others.filter((key) => !isOwn(key));
  let gap = others.slice(0, slot).filter((key) => !isOwn(key)).length;
  const splitsGroup = () =>
    gap > 0 && gap < rest.length && projectKeyOf(rest[gap - 1]!) === projectKeyOf(rest[gap]!);
  if (splitsGroup()) {
    const movingDown = fromThisList
      ? previousOrder.indexOf(movedKey) < slot
      : nearerGroupEnd(rest, gap, projectKeyOf);
    while (splitsGroup()) gap += movingDown ? 1 : -1;
  }
  return [...rest.slice(0, gap), ...block, ...rest.slice(gap)];
}

function nearerGroupEnd(
  keys: readonly string[],
  gap: number,
  projectKeyOf: (threadKey: string) => string,
): boolean {
  const project = projectKeyOf(keys[gap]!);
  let start = gap - 1;
  while (start > 0 && projectKeyOf(keys[start - 1]!) === project) start--;
  let end = gap;
  while (end + 1 < keys.length && projectKeyOf(keys[end + 1]!) === project) end++;
  return end + 1 - gap < gap - start;
}

/**
 * Order keys that make a clustered list show `orderedIds`. Rewrites only the moved
 * thread's group when that is enough (always, for ranked groups, which never move),
 * and otherwise makes the whole list ascend.
 */
export function planClusteredOrderKeys(input: {
  readonly orderedIds: readonly string[];
  readonly keysById: ReadonlyMap<string, string | null | undefined>;
  readonly writableIds: ReadonlySet<string>;
  readonly movedId: string;
  readonly topKey?: string | null;
  readonly projectKeyOf: (threadKey: string) => string;
  readonly clusterOrder: ProjectClusterOrder;
}): ReadonlyArray<{ readonly id: string; readonly orderKey: string }> | null {
  const { orderedIds, keysById, projectKeyOf, movedId } = input;
  const project = projectKeyOf(movedId);
  const ownGroup = orderedIds.filter((key) => projectKeyOf(key) === project);
  const groupPlan = planAscendingOrderKeys({ ...input, orderedIds: ownGroup });
  if (input.clusterOrder.kind === "ranked") return groupPlan;
  if (groupPlan !== null) {
    const keys = new Map(keysById);
    for (const { id, orderKey } of groupPlan) keys.set(id, orderKey);
    // Hermes lacks Array.prototype.toSorted.
    const sorted = [...orderedIds].sort((left, right) => {
      const leftKey = keys.get(left) ?? "";
      const rightKey = keys.get(right) ?? "";
      return leftKey < rightKey ? -1 : leftKey > rightKey ? 1 : 0;
    });
    const shown = clusterThreadsByProject(sorted, { projectKeyOf, order: input.clusterOrder });
    if (shown.every((key, index) => key === orderedIds[index])) return groupPlan;
  }
  return planAscendingOrderKeys(input);
}

/**
 * Order keys that make `orderedIds` sort in that order while rewriting as few
 * rows as possible: the rows whose keys already ascend stay, and the others get
 * keys between their kept neighbours. Rows outside `writableIds` must keep their
 * keys; null when they cannot.
 */
export function planAscendingOrderKeys(input: {
  readonly orderedIds: readonly string[];
  readonly keysById: ReadonlyMap<string, string | null | undefined>;
  readonly writableIds: ReadonlySet<string>;
  readonly movedId: string;
  /** Lower bound for keys written above the first kept row. */
  readonly topKey?: string | null;
}): ReadonlyArray<{ readonly id: string; readonly orderKey: string }> | null {
  const { orderedIds, keysById, writableIds, movedId, topKey = null } = input;
  const visibleIds = new Set(orderedIds);
  const reservedKeys = new Set(
    [...keysById].flatMap(([id, key]) => (!visibleIds.has(id) && key != null ? [key] : [])),
  );
  const kept = longestKeptRun(orderedIds, keysById, writableIds, movedId);
  if (kept === null) return null;
  const assignments: Array<{ id: string; orderKey: string }> = [];
  let lower: string | null = null;
  for (let index = 0; index < orderedIds.length; index += 1) {
    const id = orderedIds[index]!;
    if (kept.has(index)) {
      lower = keysById.get(id)!;
      continue;
    }
    if (!writableIds.has(id)) return null;
    let upper: string | null = null;
    for (let next = index + 1; next < orderedIds.length; next += 1) {
      if (kept.has(next)) {
        upper = keysById.get(orderedIds[next]!)!;
        break;
      }
    }
    const floor = lower === null && topKey !== null && (upper === null || topKey < upper);
    let key = pinOrderKeyBetween(floor ? topKey : lower, upper);
    while (key !== null && reservedKeys.has(key)) key = pinOrderKeyBetween(key, upper);
    if (key === null) return null;
    if (keysById.get(id) !== key) assignments.push({ id, orderKey: key });
    lower = key;
  }
  return assignments;
}

// Longest run of rows whose keys already ascend, weighted so rows that cannot be
// rewritten always stay and the moved row stays only when nothing else would.
function longestKeptRun(
  orderedIds: readonly string[],
  keysById: ReadonlyMap<string, string | null | undefined>,
  writableIds: ReadonlySet<string>,
  movedId: string,
): ReadonlySet<number> | null {
  const frozenWeight = orderedIds.length + 1;
  const weightOf = (id: string) => (!writableIds.has(id) ? frozenWeight : id === movedId ? 0.5 : 1);
  const best: number[] = [];
  const previous: number[] = [];
  let bestEnd = -1;
  for (let index = 0; index < orderedIds.length; index += 1) {
    const key = keysById.get(orderedIds[index]!);
    best.push(Number.NEGATIVE_INFINITY);
    previous.push(-1);
    if (key == null) continue;
    best[index] = weightOf(orderedIds[index]!);
    for (let before = 0; before < index; before += 1) {
      const beforeKey = keysById.get(orderedIds[before]!);
      if (beforeKey == null || beforeKey >= key) continue;
      const candidate = best[before]! + weightOf(orderedIds[index]!);
      if (candidate > best[index]!) {
        best[index] = candidate;
        previous[index] = before;
      }
    }
    if (bestEnd === -1 || best[index]! > best[bestEnd]!) bestEnd = index;
  }
  const kept = new Set<number>();
  for (let index = bestEnd; index !== -1; index = previous[index]!) kept.add(index);
  for (const [index, id] of orderedIds.entries()) {
    if (!writableIds.has(id) && !kept.has(index)) return null;
  }
  return kept;
}
