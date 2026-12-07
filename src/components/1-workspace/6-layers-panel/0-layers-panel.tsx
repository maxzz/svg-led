import { useSetAtom } from "jotai";
import { ScrollArea } from "radix-ui";

import { LayersTree } from "./1-layers-tree";
import { LayersBottomBar } from "./2-layers-bottom-bar";
import { LayersDragGhost, LayersDropIndicator, rowDragCancelAtom, rowDragMoveAtom, rowDragUpAtom } from "./2-reorder";
import { LayersContextMenu } from "./5-context-menu";

/** Layers of the document as a tree with the operations bar; hosted by the dock or by a floating window */
export function LayersPanelContent() {
    return (<>
        <TreeScroller />
        <LayersBottomBar />
    </>);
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
