import { type DragEvent, type PointerEvent as ReactPointerEvent } from "react";
import { type Getter, type Setter, atom } from "jotai";
import { toast } from "sonner";
import { jotaiStore } from "@/store/8-jotai-store";
import { appSettings } from "@/store/1-ui-settings";
import { docState, loadSvgFile } from "@/store/3-document";
import { exitIsolationToAtom, filterTarget, getIsolationScope } from "@/store/6-layers";
import { doPasteMarkupAtom } from "@/transforms/1-paste";
import {
    ToolId, activeToolIdAtom, canvasSizeAtom, hoverNodeIdAtom, isPanningAtom, panByAtom, pointerDocAtom, pruneSelectionAtom,
    heldKeysOf, screenToDoc, setHeldKeysAtom, setSelectionAtom, spaceHeldAtom, toolGestureActiveAtom, viewportAtom, zoomByAtom, zoomToFitAtom,
} from "@/store/4-editor";
import { type Point } from "@/svg-core";
import { type ToolPointerEvent, getTool, resolveTarget } from "@/tools";
import { docTolerance, hitTestOutlines } from "@/tools/0-shared/2-tool-helpers";
import { toolSpringActiveAtom } from "@/tools/3-core-points-prev-tool-spring";
import { propertiesLeftInsetPx } from "@/components/1-workspace/8-panel-dock/a-dock-atoms/1-layout-actions";
import { canvasMenuOpenAtom } from "./4-context-menu/9-context-menu-atoms";

type CanvasPointerEvent = ReactPointerEvent<SVGSVGElement>;

let pan: { x: number; y: number; } | null = null;
let toolGesture = false;

/** Pointer-down click count: `detail` is 0 on pointerdown in some browsers, so the count is tracked here */
const DOUBLE_CLICK_MS = 500;
const DOUBLE_CLICK_PX = 5;
let lastDown = { time: -Infinity, x: 0, y: 0, count: 0 };

function nextClickCount(screen: Point): number {
    const now = performance.now();
    const near = Math.hypot(screen.x - lastDown.x, screen.y - lastDown.y) <= DOUBLE_CLICK_PX;
    const count = near && now - lastDown.time <= DOUBLE_CLICK_MS ? lastDown.count + 1 : 1;
    lastDown = { time: now, x: screen.x, y: screen.y, count };
    return count;
}

function canvasPoint(e: { clientX: number; clientY: number; currentTarget: Element; }) {
    const r = e.currentTarget.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
}

function toToolEvent(get: Getter, e: CanvasPointerEvent): ToolPointerEvent {
    const screen = canvasPoint(e);
    return {
        screen,
        doc: screenToDoc(get(viewportAtom), screen),
        button: e.button,
        shift: e.shiftKey,
        alt: e.altKey,
        ctrl: (e.ctrlKey || e.metaKey) && !get(toolSpringActiveAtom), // Ctrl held for the spring-loaded tool is not a modifier
        clickCount: 1,                  // set on pointer down, see nextClickCount
        target: pickableTarget(get, e.target as Element),
    };
}

/** What is under the pointer; hidden, locked and out-of-isolation elements count as empty canvas for every tool */
function pickableTarget(get: Getter, el: Element | null) {
    return filterTarget(docState.doc, resolveTarget(el), getIsolationScope(get));
}

//---------------------------------------------------------------------------

export const canvasPointerDownAtom = atom(
    null,
    (get, set, e: CanvasPointerEvent) => {
        set(setHeldKeysAtom, heldKeysOf(e));
        if (e.button === 2) {
            return;
        }
        e.currentTarget.setPointerCapture(e.pointerId);
        (document.activeElement as HTMLElement | null)?.blur?.(); // keyboard shortcuts go to the canvas, not to a focused input

        const toolId = get(activeToolIdAtom);
        if (e.button === 1 || get(spaceHeldAtom) || toolId === ToolId.hand) {
            e.preventDefault();
            pan = { x: e.clientX, y: e.clientY };
            set(isPanningAtom, true);
            return;
        }
        if (e.button !== 0) {
            return;
        }

        toolGesture = true;
        set(toolGestureActiveAtom, true);
        const ev = toToolEvent(get, e);
        ev.clickCount = nextClickCount(ev.screen);
        // The element under the pointer stays highlighted while the button is held; only the pointer position decides it
        updateHover(get, set, ev.target);
        // Double-click outside the isolated objects leaves every isolation level, whichever tool is active.
        // A thin stroke of an isolated object still counts as that object, so it does not leave.
        if (ev.clickCount >= 2 && ev.target.type === 'none' && getIsolationScope(get).length) {
            const hit = hitTestOutlines(ev.doc, docTolerance(get, 4), getIsolationScope(get));
            if (hit) {
                ev.target = { type: 'node', ...hit };
            } else {
                set(exitIsolationToAtom, null);
                toolGesture = false;
                set(toolGestureActiveAtom, false);
                return;
            }
        }
        getTool(toolId).onPointerDown?.({ get, set }, ev);
    }
);

/**
 * Sets the hovered element from what is under the pointer. The hover is the element itself, not the group it belongs to,
 * so only that element is highlighted; a click still selects the group (see the select tool).
 */
function updateHover(get: Getter, set: Setter, t: ToolPointerEvent['target']) {
    const hover = t.type === 'node' ? t.leafId : null;
    if (get(hoverNodeIdAtom) !== hover) {
        set(hoverNodeIdAtom, hover);
    }
}

export const canvasPointerMoveAtom = atom(
    null,
    (get, set, e: CanvasPointerEvent) => {
        set(setHeldKeysAtom, heldKeysOf(e));
        if (pan) {
            set(panByAtom, { dx: e.clientX - pan.x, dy: e.clientY - pan.y });
            pan = { x: e.clientX, y: e.clientY };
            return;
        }

        const ev = toToolEvent(get, e);
        set(pointerDocAtom, ev.doc);

        const tool = getTool(get(activeToolIdAtom));
        if (toolGesture) {
            tool.onPointerMove?.({ get, set }, ev);
            return;
        }

        updateHover(get, set, ev.target);
        tool.onPointerHover?.({ get, set }, ev);
    }
);

export const canvasPointerUpAtom = atom(
    null,
    (get, set, e: CanvasPointerEvent) => {
        if (e.currentTarget.hasPointerCapture(e.pointerId)) {
            e.currentTarget.releasePointerCapture(e.pointerId);
        }
        if (pan) {
            pan = null;
            set(isPanningAtom, false);
            return;
        }
        if (toolGesture) {
            toolGesture = false;
            set(toolGestureActiveAtom, false);
            getTool(get(activeToolIdAtom)).onPointerUp?.({ get, set }, toToolEvent(get, e));
            // The hover follows what is under the released pointer, which may differ from the one at press time
            updateHover(get, set, pickableTarget(get, document.elementFromPoint(e.clientX, e.clientY)));
        }
    }
);

export const canvasPointerLeaveAtom = atom(
    null,
    (get, set) => {
        // The open context menu covers the canvas; the pointer is not really gone, so the hover stays
        if (!get(canvasMenuOpenAtom)) {
            set(hoverNodeIdAtom, null);
        }
        set(pointerDocAtom, null);
        getTool(get(activeToolIdAtom)).onPointerLeave?.({ get, set });
    }
);

//---------------------------------------------------------------------------

/** Cursor of the canvas: a CSS cursor value, or a Tailwind class name when the tool supplies one (cursors plugin) */
export const canvasCursorAtom = atom(
    (get): { cursor?: string; className?: string; } => {
        if (get(isPanningAtom)) {
            return { cursor: 'grabbing' };
        }
        if (get(spaceHeldAtom)) {
            return { cursor: 'grab' };
        }
        const tool = getTool(get(activeToolIdAtom));
        if (!tool.getCursor) {
            return { cursor: tool.cursor };
        }
        const value = tool.getCursor(get);
        // Tailwind cursor utilities are class names; a raw CSS cursor (used while resizing) is a style.
        return value.startsWith('cursor-') ? { className: value } : { cursor: value };
    }
);

// Drag and drop of SVG files or markup

export function canvasDragOver(e: DragEvent) {
    e.preventDefault();
    e.dataTransfer.dropEffect = 'copy';
}

export const canvasDropAtom = atom(
    null,
    async (get, set, e: DragEvent) => {
        e.preventDefault();
        const file = Array.from(e.dataTransfer.files).find((f) => f.type === 'image/svg+xml' || f.name.toLowerCase().endsWith('.svg'));
        if (file) {
            const rv = await loadSvgFile(file);
            if (rv.ok) {
                set(setSelectionAtom, []);
                set(zoomToFitAtom);
            } else if ('error' in rv) {
                toast.error(`Cannot open ${file.name}: ${rv.error}`);
            }
            return;
        }
        const text = e.dataTransfer.getData('text/plain');
        if (text.includes('<')) {
            set(doPasteMarkupAtom, text) || toast.error('Dropped text is not SVG markup');
            set(pruneSelectionAtom);
        }
    }
);

// Mount: size tracking, initial fit, non-passive wheel listener

let fitted = false;

/** False until the first fit to the viewBox has set the viewport; the canvas stays transparent until then */
export const canvasReadyAtom = atom(false);

/** Stable ref callback (module-level, so React calls it only on mount and unmount) */
export function canvasRef(el: SVGSVGElement | null) {
    if (!el) {
        return;
    }

    const ro = new ResizeObserver(
        ([entry]) => {
            const { width, height } = entry.contentRect;
            jotaiStore.set(canvasSizeAtom, { width, height });
            if (!fitted && width > 0 && height > 0) {
                fitted = true;
                jotaiStore.set(zoomToFitAtom, { leftInset: propertiesLeftInsetPx() });
                jotaiStore.set(canvasReadyAtom, true);
            }
        }
    );
    ro.observe(el);

    const onWheel = (e: WheelEvent) => {
        e.preventDefault();
        const r = el.getBoundingClientRect();
        const at = { x: e.clientX - r.left, y: e.clientY - r.top };
        const unit = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? 400 : 1;

        if (e.shiftKey && !e.ctrlKey) {
            jotaiStore.set(panByAtom, { dx: -(e.deltaY || e.deltaX) * unit, dy: 0 });
            return;
        }
        
        const speed = e.ctrlKey ? 0.01 : 0.0015; // ctrl+wheel is a trackpad pinch
        jotaiStore.set(zoomByAtom, { factor: Math.exp(-e.deltaY * unit * speed), at });
    };
    el.addEventListener('wheel', onWheel, { passive: false });

    return () => {
        ro.disconnect();
        el.removeEventListener('wheel', onWheel);
    };
}
