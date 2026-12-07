import { useAtomValue } from "jotai";
import { cn } from "@/utils/classnames";
import { panelDragAtom, useIsDockVisible } from "./a-dock-atoms";
import { PANELS } from "./4-panel-registry";

/** While a panel is dragged: the drop indicator and, for a torn-out tab, a label that follows the pointer */
export function PanelDragOverlay() {
    const drag = useAtomValue(panelDragAtom);
    if (!drag?.started) {
        return null;
    }

    const { target } = drag;
    const ghost = drag.source === 'tab' || target;

    return (<>
        {target && (
            <div
                className={cn("fixed pointer-events-none z-50", target.kind === 'edge' ? "bg-(--editor-accent)/25" : "bg-(--editor-accent) rounded-full")}
                style={{ ...target.indicator }}
            />
        )}

        {ghost && (
            <div
                className="fixed px-2 h-6 text-xs font-bold text-foreground bg-background ring-1 ring-foreground/15 rounded shadow-md flex items-center pointer-events-none z-50"
                style={{ left: drag.x + 10, top: drag.y + 10 }}
            >
                {PANELS[drag.id].label}
            </div>
        )}
    </>);
}

/** Drop zone along the right edge of the canvas while a panel is dragged and the dock is hidden; dropping there creates the dock */
export function DockEdgeZone() {
    const drag = useAtomValue(panelDragAtom);
    const dockVisible = useIsDockVisible();
    if (!drag?.started || dockVisible) {
        return null;
    }
    return (
        <div
            className="absolute top-0 right-0 bottom-0 w-10 bg-(--editor-accent)/10 border-l-2 border-dashed border-(--editor-accent)/50 z-20"
            data-dock-zone="edge"
        />
    );
}
