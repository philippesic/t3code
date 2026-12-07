import { SidebarProjectClustering } from "@t3tools/contracts/settings";
import { T, useGT, useMessages } from "gt-react";
import { Rows3Icon } from "lucide-react";

import { updateClientSettings, useClientSettings } from "../hooks/useSettings";
import {
  ADDON_ICON_CLASS,
  ITEM_ICON_CLASS,
  type CommandPaletteSubmenuItem,
} from "./CommandPalette.logic";
import {
  SIDEBAR_PROJECT_CLUSTERING_DESCRIPTIONS,
  SIDEBAR_PROJECT_CLUSTERING_LABELS,
} from "./sidebar/projectClusteringOptions";

export function useCommandPaletteProjectClusteringItem(): CommandPaletteSubmenuItem {
  const gt = useGT();
  const messages = useMessages();
  const current = useClientSettings((settings) => settings.sidebarProjectClustering);
  return {
    kind: "submenu",
    value: "action:keep-projects-together",
    searchTerms: ["keep projects together", "group", "sort", "cluster", "sidebar", "project"],
    title: gt`Keep projects together`,
    icon: <Rows3Icon className={ITEM_ICON_CLASS} />,
    addonIcon: <Rows3Icon className={ADDON_ICON_CLASS} />,
    groups: [
      {
        value: "keep-projects-together",
        label: gt`Keep projects together`,
        items: SidebarProjectClustering.literals.map((mode) => ({
          kind: "action",
          value: `keep-projects-together:${mode}`,
          title: messages(SIDEBAR_PROJECT_CLUSTERING_LABELS[mode]),
          description: messages(SIDEBAR_PROJECT_CLUSTERING_DESCRIPTIONS[mode]),
          searchTerms: [messages(SIDEBAR_PROJECT_CLUSTERING_LABELS[mode]), "projects", "sidebar"],
          icon: <Rows3Icon className={ITEM_ICON_CLASS} />,
          titleTrailingContent:
            current === mode ? (
              <span className="text-xs text-muted-foreground/70">
                <T context="the option in use now">Current</T>
              </span>
            ) : undefined,
          run: async () => {
            await updateClientSettings({ sidebarProjectClustering: mode });
          },
        })),
      },
    ],
  };
}
