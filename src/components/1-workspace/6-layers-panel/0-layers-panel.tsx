import { useAtomValue, useSetAtom } from "jotai";
import { useSnapshot } from "valtio";
import { AnimatePresence, motion } from "motion/react";
import { ScrollArea } from "radix-ui";
import { Button } from "@/ui/shadcn/button";
import { X as XIcon } from "lucide-react";
import { appSettings, LayersPanelTab } from "@/store/1-ui-settings";
import { cn } from "@/utils/classnames";
import { LayersPanelTabs, PropertiesTab, useActiveLayersPanelTab, useIsPropertiesInTab } from "../8-properties-placement";

import { LayersTree } from "./1-layers-tree";
import { LayersBottomBar } from "./2-layers-bottom-bar";
import { LayersDragGhost, LayersDropIndicator, rowDragCancelAtom, rowDragMoveAtom, rowDragUpAtom } from "./2-reorder";
import { LayersContextMenu } from "./5-context-menu";
import { isLayersPanelResizingAtom, layersResizeDownAtom, layersResizeMoveAtom, layersResizeUpAtom } from "./a-layer-atoms";

/** Layers of the document as a tree, slides out from the right edge */
export function LayersPanel() {
    const { layersPanel } = useSnapshot(appSettings);
    const resizing = useAtomValue(isLayersPanelResizingAtom);
    const showLayers = useActiveLayersPanelTab() === LayersPanelTab.layers;

    return (
        <AnimatePresence initial={false}>
            {layersPanel.open && (
                <motion.aside
                    className="relative shrink-0 h-full bg-background border-l overflow-hidden"
                    initial={{ width: 0 }}
                    animate={{ width: layersPanel.width }}
                    exit={{ width: 0 }}
                    transition={resizing ? { duration: 0 } : SLIDE}
                >
                    <div className="h-full flex flex-col" style={{ width: layersPanel.width }}>
                        <PanelHeader />

                        {/* The tree stays mounted under the Properties tab, so it keeps its scroll position */}
                        <div className={cn("grow min-h-0 flex flex-col", !showLayers && "hidden")}>
                            <TreeScroller />
                            <LayersBottomBar />
                        </div>

                        {!showLayers && <PropertiesTab />}
                    </div>
                    <ResizeHandle />
                </motion.aside>
            )}
        </AnimatePresence>
    );
}

const SLIDE = { type: 'spring', stiffness: 420, damping: 40 } as const;

//---------------------------------------------------------------------------

function PanelHeader() {
    const withTabs = useIsPropertiesInTab();

    return (
        <div className="shrink-0 px-3 h-7 border-b flex items-center gap-2">
            {withTabs
                ? <LayersPanelTabs />
                : (
                    <span className="text-xs font-bold">
                        Layers
                    </span>
                )
            }
            <Button className="ml-auto" variant="ghost" size="icon-xs" onClick={() => { appSettings.layersPanel.open = false; }} title="Close — Ctrl+Shift+L">
                <XIcon />
            </Button>
        </div>
    );
}

//---------------------------------------------------------------------------

/** Scrollable tree; rows start a reorder drag on pointer down, and this container follows it until the drop */
function TreeScroller() {
    const move = useSetAtom(rowDragMoveAtom);
    const up = useSetAtom(rowDragUpAtom);
    const cancel = useSetAtom(rowDragCancelAtom);

    return (
        <ScrollArea.Root
            className="relative grow min-h-0 overflow-hidden"
            type="always"
            onPointerMove={(e) => move({ pointerId: e.pointerId, buttons: e.buttons, clientX: e.clientX, clientY: e.clientY })}
            onPointerUp={() => up()}
            onPointerCancel={() => cancel()}
        >
            <ScrollArea.Viewport data-layers-scroll className="relative h-full w-full [&>div]:block!">
                <LayersContextMenu>
                    <LayersTree />
                </LayersContextMenu>

                <LayersDropIndicator />
                <LayersDragGhost />
            </ScrollArea.Viewport>

            {/* Overlay: absolutely positioned over the rows, so it never reflows the content. Widens only while hovered itself. */}
            <ScrollArea.Scrollbar className="absolute top-0 right-0 bottom-0 w-1.5 hover:w-1.75 p-px flex touch-none select-none transition-[width] duration-150 ease-out" orientation="vertical">
                <ScrollArea.Thumb className="relative flex-1 bg-muted-foreground/40 hover:bg-muted-foreground/70 transition-colors" />
            </ScrollArea.Scrollbar>

            <ScrollArea.Corner />
        </ScrollArea.Root>
    );
}

//---------------------------------------------------------------------------

function ResizeHandle() {
    const down = useSetAtom(layersResizeDownAtom);
    const move = useSetAtom(layersResizeMoveAtom);
    const up = useSetAtom(layersResizeUpAtom);

    return (
        <div
            className="absolute top-0 left-0 w-1.5 h-full hover:bg-(--editor-accent)/30 active:bg-(--editor-accent)/50 transition-colors cursor-col-resize touch-none"
            onPointerDown={(e) => down({ clientX: e.clientX, pointerId: e.pointerId, target: e.currentTarget })}
            onPointerMove={(e) => move({ clientX: e.clientX })}
            onPointerUp={() => up()}
            onPointerCancel={() => up()}
        />
    );
}
