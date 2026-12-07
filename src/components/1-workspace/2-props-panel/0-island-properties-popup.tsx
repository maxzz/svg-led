import { useAtomValue, useSetAtom } from "jotai";
import { useSnapshot } from "valtio";
import { cn } from "@/utils/classnames";
import { ScrollArea } from "@/ui/shadcn/scroll-area";
import { appSettings } from "@/store/1-ui-settings";
import { PanelId } from "@/store/9-panel-layout";
import { canvasSizeAtom } from "@/store/4-editor";
import { ChevronDown, ChevronUp, Pin, X as XIcon } from "lucide-react";
import { closeFloatingPanel, panelDragDownAtom, useFloatPosition, useIsPropertiesFloating, useIsWindowOverDock } from "../8-panel-dock/a-dock-atoms";
import { SelectionProperties, selectionTitle, useSelectedNodes } from "./3-selection-properties";
import { ToolProperties } from "./4-tool-properties";
import { isPropertiesCollapsedAtom, propertiesModeAtom, togglePropertiesCollapsedAtom } from "./9-atoms-properties-popup";

/** A dragged window keeps its content above the canvas bottom: header (32px) plus a 12px margin */
const HEADER_AND_MARGIN = 44;
const MIN_BODY_HEIGHT = 120;

/**
 * Floating Properties window; content depends on the selection and the active tool. Hidden when there is nothing to show, unless pinned.
 * `flow` renders it at its default spot under the main menu, `absolute` wherever it was dragged to; only one of the two shows it.
 */
export function Island_PropertiesPopup({ placement }: { placement: 'flow' | 'absolute'; }) {
    const mode = useAtomValue(propertiesModeAtom);
    const collapsed = useAtomValue(isPropertiesCollapsedAtom);
    const toggle = useSetAtom(togglePropertiesCollapsedAtom);
    const drag = useSetAtom(panelDragDownAtom);
    const floating = useIsPropertiesFloating();
    const pos = useFloatPosition(PanelId.properties);
    const faded = useIsWindowOverDock(PanelId.properties);
    const canvas = useAtomValue(canvasSizeAtom);
    const { prefs } = useSnapshot(appSettings);
    const pinned = prefs.pinProperties;
    const { nodes } = useSelectedNodes();

    if (!floating || (!mode && !pinned) || (placement === 'flow') !== !pos) {
        return null;
    }

    const title = mode === 'tool'
        ? 'Tool style'
        : (mode === 'selection' && selectionTitle(nodes)) || 'Properties';

    return (
        <div
            className={cn(
                "w-50 max-h-[calc(100dvh-8rem)] text-xs text-foreground bg-background ring-1 ring-foreground/10 rounded-lg shadow-md overflow-hidden flex flex-col pointer-events-auto",
                pos && "absolute z-10",
                faded && "opacity-50",
            )}
            style={pos ? { left: pos.left, top: pos.top } : undefined}
            data-float-window={PanelId.properties}
        >
            <div
                className="shrink-0 select-none h-8 flex items-center"
                title="Drag to move; drop on the dock to dock the panel"
                onPointerDown={(e) => e.button === 0 && drag({ id: PanelId.properties, source: 'float', clientX: e.clientX, clientY: e.clientY, handle: e.currentTarget, onTap: toggle })}
            >
                {/* A mouse click is a tap of the drag handle; Enter and Space still toggle from the keyboard */}
                <button className="grow min-w-0 px-3 h-8 font-medium text-ui text-muted-foreground hover:text-foreground flex items-center justify-between" onClick={(e) => e.detail === 0 && toggle()} type="button">
                    <span className="truncate">{title}</span>
                    {collapsed ? <ChevronDown className="size-3.5" /> : <ChevronUp className="size-3.5" />}
                </button>

                <button
                    className={cn("shrink-0 size-5 flex items-center justify-center rounded", pinned ? "text-(--editor-accent) bg-muted" : "text-muted-foreground hover:text-foreground")}
                    title={pinned ? "Unpin panel" : "Pin panel on screen"}
                    aria-pressed={pinned}
                    onPointerDown={(e) => e.stopPropagation()}
                    onClick={() => { appSettings.prefs.pinProperties = !pinned; }}
                    type="button"
                >
                    <Pin className={cn("size-3", pinned && "fill-current")} />
                </button>

                <button
                    className="shrink-0 mx-1 size-5 text-muted-foreground hover:text-foreground rounded flex items-center justify-center"
                    title="Dock back into the panel"
                    onPointerDown={(e) => e.stopPropagation()}
                    onClick={() => closeFloatingPanel(PanelId.properties)}
                    type="button"
                >
                    <XIcon className="size-3.5" />
                </button>
            </div>

            <ScrollArea
                fixedWidth
                viewportClassName="max-h-[calc(100dvh-10rem)]"
                viewportProps={pos ? { style: { maxHeight: Math.max(MIN_BODY_HEIGHT, canvas.height - pos.top - HEADER_AND_MARGIN) } } : undefined}
                className={cn(collapsed && "hidden")}
            >
                <div className="pl-2 pr-2 pt-1 pb-3 flex flex-col gap-3">
                    {mode === 'selection' && <SelectionProperties />}
                    {mode === 'tool' && <ToolProperties />}
                    {!mode && <div className="pl-4 select-none text-muted-foreground">Nothing selected</div>}
                </div>
            </ScrollArea>
        </div>
    );
}
