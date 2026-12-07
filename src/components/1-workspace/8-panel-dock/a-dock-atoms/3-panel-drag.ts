import { atom } from "jotai";
import { appSettings } from "@/store/1-ui-settings";
import { jotaiStore } from "@/store/8-jotai-store";
import { type FloatRect, PanelId, floatPanel, insertGroup, insertTab, isDocked } from "@/store/9-panel-layout";
import { type DropTarget, hitDropTarget } from "./2-hit-test";
import { DEFAULT_LAYERS_FLOAT_SIZE, PROPERTIES_FLOAT_WIDTH, setFloatRect } from "./1-layout-actions";

//---------------------------------------------------------------------------
// Dragging a panel by its dock tab or by its floating window header

export interface PanelDrag {
    id: PanelId;
    source: 'tab' | 'float';                // Started on a dock tab, or on a floating window header
    x: number;                              // Pointer, client px
    y: number;
    start: { x: number; y: number; };       // Pointer at pointer down
    grab: { x: number; y: number; };        // Pointer offset from the top-left corner of the (future) floating window
    host: { left: number; top: number; };   // Client origin of the canvas area that floating windows live in
    started: boolean;                       // The pointer moved past the threshold; until then a release is a click
    target: DropTarget | null;              // Dock spot under the pointer; null floats the panel
}

export const panelDragAtom = atom<PanelDrag | null>(null);

/** Pixels the pointer moves before a press becomes a drag */
const DRAG_THRESHOLD = 4;

/** Where the pointer holds a window that is torn out of a dock tab: on its header, near the title */
const TAB_GRAB = { x: 40, y: 14 };

/** Listeners live on the window, so the drag survives the handle unmounting when the panel moves */
let session: { onTap?: () => void; detach: () => void; } | null = null;

export const panelDragDownAtom = atom(
    null,
    (_get, set, e: { id: PanelId; source: PanelDrag['source']; clientX: number; clientY: number; handle: HTMLElement; onTap?: () => void; }) => {
        endSession();

        const host = document.querySelector('[data-float-host]')?.getBoundingClientRect();
        const win = e.handle.closest('[data-float-window]')?.getBoundingClientRect();

        const onMove = (ev: PointerEvent) => jotaiStore.set(panelDragMoveAtom, { clientX: ev.clientX, clientY: ev.clientY });
        const onUp = () => jotaiStore.set(panelDragUpAtom);
        const onCancel = () => jotaiStore.set(panelDragCancelAtom);
        const onKey = (ev: KeyboardEvent) => ev.key === 'Escape' && onCancel();
        window.addEventListener('pointermove', onMove);
        window.addEventListener('pointerup', onUp);
        window.addEventListener('pointercancel', onCancel);
        window.addEventListener('keydown', onKey);
        session = {
            onTap: e.onTap,
            detach: () => {
                window.removeEventListener('pointermove', onMove);
                window.removeEventListener('pointerup', onUp);
                window.removeEventListener('pointercancel', onCancel);
                window.removeEventListener('keydown', onKey);
            },
        };

        set(panelDragAtom, {
            id: e.id,
            source: e.source,
            x: e.clientX,
            y: e.clientY,
            start: { x: e.clientX, y: e.clientY },
            grab: win ? { x: e.clientX - win.left, y: e.clientY - win.top } : TAB_GRAB,
            host: { left: host?.left ?? 0, top: host?.top ?? 0 },
            started: false,
            target: null,
        });
    }
);

const panelDragMoveAtom = atom(
    null,
    (get, set, e: { clientX: number; clientY: number; }) => {
        const drag = get(panelDragAtom);
        if (!drag) {
            return;
        }
        const started = drag.started || Math.hypot(e.clientX - drag.start.x, e.clientY - drag.start.y) >= DRAG_THRESHOLD;
        if (started) {
            set(panelDragAtom, { ...drag, x: e.clientX, y: e.clientY, started, target: hitDropTarget(e.clientX, e.clientY, drag.id) });
        }
    }
);

const panelDragUpAtom = atom(
    null,
    (get, set) => {
        const drag = get(panelDragAtom);
        const onTap = session?.onTap;
        endSession();
        set(panelDragAtom, null);

        if (drag?.started) {
            dropPanel(drag);
        } else if (drag) {
            onTap?.();
        }
    }
);

const panelDragCancelAtom = atom(
    null,
    (_get, set) => {
        endSession();
        set(panelDragAtom, null);
    }
);

function endSession() {
    session?.detach();
    session = null;
}

//---------------------------------------------------------------------------

/** Top-left of the floating window in canvas px while the pointer is at `drag.x, drag.y` */
export function floatPosOf(drag: PanelDrag): { left: number; top: number; } {
    return {
        left: Math.max(0, Math.round(drag.x - drag.grab.x - drag.host.left)),
        top: Math.max(0, Math.round(drag.y - drag.grab.y - drag.host.top)),
    };
}

function dropPanel(drag: PanelDrag) {
    const layout = appSettings.panelLayout;
    const { target, id } = drag;

    if (target) {
        appSettings.panelLayout = target.kind === 'tab'
            ? insertTab(layout, id, target.group, target.index)
            : insertGroup(layout, id, target.kind === 'group' ? target.at : layout.dock.length);
        appSettings.layersPanel.open = true;
        return;
    }

    const { left, top } = floatPosOf(drag);
    const size = layout.floatRects[id] ?? (id === PanelId.layers ? DEFAULT_LAYERS_FLOAT_SIZE : { width: PROPERTIES_FLOAT_WIDTH, height: 0 });
    const rect: FloatRect = { x: left, y: top, width: size.width, height: size.height };

    if (isDocked(layout, id)) {
        appSettings.panelLayout = floatPanel(layout, id, rect);
    } else {
        setFloatRect(id, rect);
    }
}
