import { useAtomValue } from "jotai";
import { useSnapshot } from "valtio";
import { appSettings } from "@/store/1-ui-settings";
import { canvasSizeAtom } from "@/store/4-editor";
import { type FloatRect, type PanelId } from "@/store/9-panel-layout";
import { floatPosOf, panelDragAtom } from "./3-panel-drag";

/** Header part of a floating window that must stay inside the canvas, so it can always be grabbed */
const KEEP_VISIBLE = { width: 48, height: 28 };

/**
 * Top-left of a floating window in canvas px: follows the pointer while the window is dragged, otherwise its stored rect kept inside the canvas.
 * `null` when the panel has no stored rect and no `fallback`, i.e. it sits at its default spot in the layout flow.
 */
export function useFloatPosition(id: PanelId, fallback: FloatRect | null = null): { left: number; top: number; } | null {
    const drag = useAtomValue(panelDragAtom);
    const canvas = useAtomValue(canvasSizeAtom);
    const { panelLayout } = useSnapshot(appSettings);

    if (drag?.id === id && drag.source === 'float' && drag.started) {
        return floatPosOf(drag);
    }

    const rect = panelLayout.floatRects[id] ?? fallback;
    if (!rect) {
        return null;
    }
    return {
        left: Math.min(Math.max(0, rect.x), Math.max(0, canvas.width - KEEP_VISIBLE.width)),
        top: Math.min(Math.max(0, rect.y), Math.max(0, canvas.height - KEEP_VISIBLE.height)),
    };
}

/** The window is dragged over a dock spot, so it is shown faded while the drop indicator shows where it goes */
export function useIsWindowOverDock(id: PanelId): boolean {
    const drag = useAtomValue(panelDragAtom);
    return drag?.id === id && drag.source === 'float' && drag.started && !!drag.target;
}
