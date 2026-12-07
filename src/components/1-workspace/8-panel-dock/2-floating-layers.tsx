import { useAtomValue, useSetAtom } from "jotai";
import { useSnapshot } from "valtio";
import { X as XIcon } from "lucide-react";
import { appSettings } from "@/store/1-ui-settings";
import { canvasSizeAtom } from "@/store/4-editor";
import { type FloatRect, type PanelLayout, PanelId, isDocked } from "@/store/9-panel-layout";
import { Button } from "@/ui/shadcn/button";
import { cn } from "@/utils/classnames";
import { LayersPanelContent } from "../6-layers-panel";
import {
    DEFAULT_LAYERS_FLOAT_SIZE, closeFloatingPanel, floatResizeDownAtom, floatResizeMoveAtom, floatResizeUpAtom,
    panelDragDownAtom, useFloatPosition, useIsWindowOverDock,
} from "./a-dock-atoms";

/** Layers panel dragged out of the dock: a movable, resizable window over the canvas */
export function FloatingLayersWindow() {
    const { panelLayout } = useSnapshot(appSettings);
    const canvas = useAtomValue(canvasSizeAtom);
    const rect = panelLayout.floatRects.layers ?? defaultRect(canvas.width);
    const pos = useFloatPosition(PanelId.layers, rect);
    const faded = useIsWindowOverDock(PanelId.layers);

    if (isDocked(panelLayout as PanelLayout, PanelId.layers) || !panelLayout.layersFloatingOpen || !pos) {
        return null;
    }

    return (
        <div
            className={cn(
                "absolute text-xs text-foreground bg-background ring-1 ring-foreground/10 rounded-lg shadow-md overflow-hidden flex flex-col pointer-events-auto z-10",
                faded && "opacity-50",
            )}
            style={{ left: pos.left, top: pos.top, width: rect.width, height: rect.height }}
            data-float-window={PanelId.layers}
        >
            <WindowHeader />
            <LayersPanelContent />

            <ResizeEdge rect={rect} dx className="absolute top-0 right-0 w-1.5 h-full cursor-ew-resize" />
            <ResizeEdge rect={rect} dy className="absolute left-0 bottom-0 w-full h-1.5 cursor-ns-resize" />
            <ResizeEdge rect={rect} dx dy className="absolute right-0 bottom-0 size-3 cursor-nwse-resize" />
        </div>
    );
}

/** Top-right corner of the canvas, under the main toolbar row */
function defaultRect(canvasWidth: number): FloatRect {
    const { width, height } = DEFAULT_LAYERS_FLOAT_SIZE;
    return { x: Math.max(0, canvasWidth - width - 12), y: 56, width, height };
}

function WindowHeader() {
    const down = useSetAtom(panelDragDownAtom);

    return (
        <div
            className="shrink-0 select-none px-3 h-7 border-b flex items-center gap-2"
            title="Drag onto the dock to dock the panel"
            onPointerDown={(e) => e.button === 0 && down({ id: PanelId.layers, source: 'float', clientX: e.clientX, clientY: e.clientY, handle: e.currentTarget })}
        >
            <span className="text-xs font-bold">
                Layers
            </span>

            <Button
                className="ml-auto"
                variant="ghost"
                size="icon-xs"
                title="Close — Ctrl+Shift+L"
                onPointerDown={(e) => e.stopPropagation()}
                onClick={() => closeFloatingPanel(PanelId.layers)}
            >
                <XIcon />
            </Button>
        </div>
    );
}

function ResizeEdge({ rect, dx = false, dy = false, className }: { rect: FloatRect; dx?: boolean; dy?: boolean; className: string; }) {
    const down = useSetAtom(floatResizeDownAtom);
    const move = useSetAtom(floatResizeMoveAtom);
    const up = useSetAtom(floatResizeUpAtom);

    return (
        <div
            className={cn("touch-none", className)}
            onPointerDown={(e) => down({ rect: { ...rect }, dx, dy, clientX: e.clientX, clientY: e.clientY, pointerId: e.pointerId, target: e.currentTarget })}
            onPointerMove={(e) => move({ clientX: e.clientX, clientY: e.clientY })}
            onPointerUp={() => up()}
            onPointerCancel={() => up()}
        />
    );
}
