import { useSetAtom } from "jotai";
import { X as XIcon } from "lucide-react";
import { appSettings } from "@/store/1-ui-settings";
import { type Snapshot } from "valtio";
import { type DockGroup, type PanelId } from "@/store/9-panel-layout";
import { Button } from "@/ui/shadcn/button";
import { cn } from "@/utils/classnames";
import { activateTab, dockSplitDownAtom, dockSplitMoveAtom, dockSplitUpAtom, panelDragDownAtom } from "./a-dock-atoms";
import { PANELS } from "./4-panel-registry";

type DockGroupSnapshot = Snapshot<DockGroup>;

/** One dock group: tab headers and the active panel. The header and the content are drop zones for dragged panels. */
export function DockGroupView({ group, index }: { group: DockGroupSnapshot; index: number; }) {
    const single = group.tabs.length === 1;

    return (
        <section data-dock-section className="min-h-0 flex flex-col" style={{ flex: `${group.size} 1 0px` }}>
            <div data-dock-zone="tabs" data-dock-group={index} className="shrink-0 select-none px-3 h-7 border-b flex items-stretch gap-3" role="tablist">
                {group.tabs.map(
                    (id) => <DockTab id={id} active={id === group.active} single={single} key={id} />
                )}

                {index === 0 && (
                    <Button className="self-center ml-auto" variant="ghost" size="icon-xs" onClick={() => { appSettings.layersPanel.open = false; }} title="Close — Ctrl+Shift+L">
                        <XIcon />
                    </Button>
                )}
            </div>

            <div data-dock-zone="body" data-dock-group={index} className="relative grow min-h-0 flex flex-col">
                {group.tabs.map(
                    (id) => <PanelBody id={id} active={id === group.active} key={id} />
                )}
            </div>
        </section>
    );
}

function DockTab({ id, active, single }: { id: PanelId; active: boolean; single: boolean; }) {
    const down = useSetAtom(panelDragDownAtom);

    return (
        <button
            className={cn(
                "text-xs font-bold border-b-2 border-transparent transition-colors",
                active || single ? "text-foreground" : "text-muted-foreground hover:text-foreground",
                active && !single && "border-(--editor-accent)",
            )}
            data-dock-tab={id}
            role="tab"
            aria-selected={active}
            title="Drag to stack, reorder, or float the panel"
            onPointerDown={(e) => e.button === 0 && down({ id, source: 'tab', clientX: e.clientX, clientY: e.clientY, handle: e.currentTarget })}
            onClick={() => activateTab(id)}
            type="button"
        >
            {PANELS[id].label}
        </button>
    );
}

function PanelBody({ id, active }: { id: PanelId; active: boolean; }) {
    const { Content, keepMounted } = PANELS[id];
    if (!active && !keepMounted) {
        return null;
    }
    return (
        <div className={cn("grow min-h-0 flex flex-col", !active && "hidden")}>
            <Content />
        </div>
    );
}

//---------------------------------------------------------------------------

/** Between stacked groups `index` and `index + 1` */
export function DockSplitter({ index }: { index: number; }) {
    const down = useSetAtom(dockSplitDownAtom);
    const move = useSetAtom(dockSplitMoveAtom);
    const up = useSetAtom(dockSplitUpAtom);

    return (
        <div
            className="shrink-0 h-1 bg-border hover:bg-(--editor-accent)/40 active:bg-(--editor-accent)/60 transition-colors cursor-row-resize touch-none"
            onPointerDown={(e) => down({ index, clientY: e.clientY, pointerId: e.pointerId, target: e.currentTarget })}
            onPointerMove={(e) => move({ clientY: e.clientY })}
            onPointerUp={() => up()}
            onPointerCancel={() => up()}
        />
    );
}
