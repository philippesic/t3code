import type { SidebarProjectClustering } from "@t3tools/contracts/settings";
import { msg } from "gt-react";

export const SIDEBAR_PROJECT_CLUSTERING_LABELS: Record<SidebarProjectClustering, string> = {
  off: msg("Off"),
  activity: msg("Follow thread order"),
  "project-order": msg("Project order"),
  alphabetical: msg("A to Z"),
};

export const SIDEBAR_PROJECT_CLUSTERING_DESCRIPTIONS: Record<SidebarProjectClustering, string> = {
  off: msg("Threads from different projects mix in each section."),
  activity: msg(
    "Each project's threads sit together where its top thread is. Drag the top edge of a project's group to move the whole group.",
  ),
  "project-order": msg(
    "Groups follow Project order, so every section lists projects in the same order.",
  ),
  alphabetical: msg("Projects are listed by name, so groups never move."),
};
