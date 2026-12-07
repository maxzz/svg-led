import { atom } from "jotai";
import { appSettings } from "@/store/1-ui-settings";
import { type FloatRect, PanelId } from "@/store/9-panel-layout";
import { setFloatRect } from "./1-layout-actions";

//---------------------------------------------------------------------------
// Splitter between two stacked dock groups

/** Smallest height of a stacked dock group in px */
const MIN_GROUP_HEIGHT = 80;

let split: { startY: number; index: number; weight: number; heights: [number, number]; } | null = null;

/** `index` is the group above the splitter; the splitter element sits between the two group sections */
export const dockSplitDownAtom = atom(
    null,
    (_get, _set, e: { index: number; clientY: number; pointerId: number; target: HTMLElement; }) => {
        const dock = appSettings.panelLayout.dock;
        const above = e.target.previousElementSibling?.getBoundingClientRect().height ?? 0;
        const below = e.target.nextElementSibling?.getBoundingClientRect().height ?? 0;
        if (!dock[e.index + 1] || !above || !below) {
            return;
        }
        e.target.setPointerCapture(e.pointerId);
        split = { startY: e.clientY, index: e.index, weight: dock[e.index].size + dock[e.index + 1].size, heights: [above, below] };
    }
);

export const dockSplitMoveAtom = atom(
    null,
    (_get, _set, e: { clientY: number; }) => {
        if (!split) {
            return;
        }
        const total = split.heights[0] + split.heights[1];
        const above = Math.min(total - MIN_GROUP_HEIGHT, Math.max(MIN_GROUP_HEIGHT, split.heights[0] + e.clientY - split.startY));
        const dock = appSettings.panelLayout.dock;
        dock[split.index].size = split.weight * above / total;
        dock[split.index + 1].size = split.weight * (total - above) / total;
    }
);

export const dockSplitUpAtom = atom(
    null,
    () => { split = null; }
);

//---------------------------------------------------------------------------
// Resizing the floating Layers window by its right edge, bottom edge, or corner

const MIN_FLOAT_SIZE = { width: 200, height: 160 };

let resize: { startX: number; startY: number; rect: FloatRect; dx: boolean; dy: boolean; } | null = null;

export const floatResizeDownAtom = atom(
    null,
    (_get, _set, e: { rect: FloatRect; dx: boolean; dy: boolean; clientX: number; clientY: number; pointerId: number; target: Element; }) => {
        e.target.setPointerCapture(e.pointerId);
        resize = { startX: e.clientX, startY: e.clientY, rect: e.rect, dx: e.dx, dy: e.dy };
    }
);

export const floatResizeMoveAtom = atom(
    null,
    (_get, _set, e: { clientX: number; clientY: number; }) => {
        if (!resize) {
            return;
        }
        const { rect, dx, dy } = resize;
        setFloatRect(PanelId.layers, {
            ...rect,
            width: dx ? Math.max(MIN_FLOAT_SIZE.width, Math.round(rect.width + e.clientX - resize.startX)) : rect.width,
            height: dy ? Math.max(MIN_FLOAT_SIZE.height, Math.round(rect.height + e.clientY - resize.startY)) : rect.height,
        });
    }
);

export const floatResizeUpAtom = atom(
    null,
    () => { resize = null; }
);
