import { cn } from "@/utils/classnames";
import { LayersPanelTab } from "@/store/1-ui-settings";
import { setLayersPanelTab, useActiveLayersPanelTab } from "./9-placement-actions";

/** Tab headers in the Layers panel header, shown when the Properties panel is placed as a tab */
export function LayersPanelTabs() {
    const active = useActiveLayersPanelTab();

    return (
        <div className="h-full flex items-stretch gap-3" role="tablist">
            {TABS.map(
                ([tab, label]) => (
                    <button
                        className={cn(
                            "text-xs font-bold border-b-2 transition-colors",
                            active === tab ? "text-foreground border-(--editor-accent)" : "text-muted-foreground hover:text-foreground border-transparent",
                        )}
                        role="tab"
                        aria-selected={active === tab}
                        onClick={() => setLayersPanelTab(tab)}
                        type="button"
                        key={tab}
                    >
                        {label}
                    </button>
                )
            )}
        </div>
    );
}

const TABS: readonly (readonly [tab: LayersPanelTab, label: string])[] = [
    [LayersPanelTab.layers, "Layers"],
    [LayersPanelTab.properties, "Properties"],
];
