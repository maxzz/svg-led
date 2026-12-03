import { atom } from "jotai";
import { type SvgDoc } from "@/svg-core";
import { activeToolIdAtom, selectedAnchorsAtom, selectionAtom, toolGestureActiveAtom, viewportAtom } from "@/store/4-editor";
import { docProxyAtom } from "@/store/6-layers";
import { type CanvasTarget } from "../9-types-tool-def";
import { type PathCorners, editsCorners, selectedPathCorners } from "./1-picked-corners";
import { type CornerWidget, cornerWidgets } from "./2-corner-widgets";

/** Corners of the selected paths for the active tool, and which of them are picked; empty for tools that do not edit corners */
export const selectedPathCornersAtom = atom(
    (get): PathCorners[] => {
        const tool = get(activeToolIdAtom);
        if (!editsCorners(tool)) {
            return [];
        }
        return selectedPathCorners(get(docProxyAtom).doc as SvgDoc, tool, get(selectionAtom), get(selectedAnchorsAtom));
    }
);

/** True while a corner widget is pressed or dragged */
export const cornerDraggingAtom = atom(false);

/** Widgets on screen; hidden while another gesture (moving points or elements, a marquee) is in progress */
export const cornerWidgetsAtom = atom(
    (get): CornerWidget[] => {
        if (get(toolGestureActiveAtom) && !get(cornerDraggingAtom)) {
            return [];
        }
        return cornerWidgets(get(selectedPathCornersAtom), get(viewportAtom));
    }
);

//---------------------------------------------------------------------------

export type CornerRef = { nodeId: string; key: string; };

/** The corner widget under the pointer */
export const cornerHoverAtom = atom<CornerRef | null>(null);

/** Sets the hovered widget from what is under the pointer; keeps the current value when it did not change */
export const setCornerHoverAtom = atom(
    null,
    (get, set, target: CanvasTarget | null) => {
        const next = target?.type === 'corner' ? { nodeId: target.nodeId, key: target.key } : null;
        const cur = get(cornerHoverAtom);
        if (cur?.nodeId !== next?.nodeId || cur?.key !== next?.key) {
            set(cornerHoverAtom, next);
        }
    }
);

/** Cursor over a widget or while dragging one; null elsewhere, so the tool's own cursor applies */
export const cornerCursorAtom = atom(
    (get): string | null => (get(cornerDraggingAtom) || get(cornerHoverAtom) ? 'pointer' : null)
);

/** The radius label next to the pointer while a widget is dragged, in screen coordinates */
export const cornerReadoutAtom = atom<{ x: number; y: number; label: string; } | null>(null);
