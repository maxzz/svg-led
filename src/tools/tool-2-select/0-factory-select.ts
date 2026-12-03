import { snapshot } from "valtio";
import { type Getter, type Setter, atom } from "jotai";
import { IconPointer_1_1_Selection } from "@/ui/icons/normal/svg-led";

import { type ResizeHandle, type ToolDef, type ToolPointerEvent } from "../9-types-tool-def";
import { type Point, type Rect, type SvgDoc, applyMatrix, findNode, flattenSubpaths, nodeCtm, nodeOutline, rectContainsRect, rectFromCorners, rectsIntersect, rotateMatrix, scaleAround, walkNodes } from "@/svg-core";
import { type NodeOriginals, applyDocMatrix, captureOriginals, commitHistory, docState, duplicateNodes, nodeDocBBox, nodesDocBBox } from "@/store/3-document";
import { ToolId, docToScreen, heldKeysOf, hoverNodeIdAtom, lassoAtom, marqueeAtom, rectToScreen, screenToDoc, selectionAtom, setSelectionAtom, toolGestureActiveAtom, viewportAtom } from "@/store/4-editor";
import {
    formatRotation, inRotateBand, rotateCursorAtom, rotateCursorClass, rotateReadoutAtom, scaleReadoutAtom, selectionGripsHiddenAtom, snapRotation, unwrapAngle,
} from "./3-rotate";
import { enterIsolationAtom, exitIsolationToAtom, getIsolationScope, isHidden, isPickable, isolationRootChildren } from "@/store/6-layers";
import { appSettings, SelectionMode } from "@/store/1-ui-settings";
import { MODIFIERS, isMod } from "./8-definition-of-modifiers";
import { modifierHint } from "../0-shared/5-hint";
import { type MoveGesture, beginMove, endMove, moveAltKey, pastThreshold, updateMove } from "../0-shared/3-move-gesture";
import { hitTestOutlines, docTolerance } from "../0-shared/2-tool-helpers";
import { selectionUnitId } from "../0-shared/4-group-units";
import { clearSnapGuides, collectSnapTargets, setSnapGuides, snapActive, snapBox, snapThreshold } from "../2-1-core-snapping";
import { cancelCornerGesture, cornerCursorAtom, cornerHint, cornerPointerDown, cornerPointerMove, cornerPointerUp, setCornerHoverAtom } from "../4-core-corners";
import { LASSO_STEP_PX, type Polyline, lassoHits, simplifyLasso } from "./2-lasso";

/** True while a move gesture drags the selection. The hover state is cleared on pointer down, so the cursor needs this to keep the move icon during the drag. */
const movingSelectionAtom = atom(false);

/**
 * Tailwind cursor class for each resize handle. The selection grips use it, and the drag keeps it
 * while pointer capture is on the canvas.
 */
const resizeCursorAtom = atom<string | null>(null);

export const RESIZE_CURSOR: Record<ResizeHandle, string> = {
    nw: 'cursor-resize-nw', se: 'cursor-resize-se',
    ne: 'cursor-resize-ne', sw: 'cursor-resize-sw',
    n: 'cursor-resize-ns', s: 'cursor-resize-ns',
    e: 'cursor-resize-ew', w: 'cursor-resize-ew',
};

export const selectTool: ToolDef = {
    id: ToolId.select,
    label: 'Selection',
    shortcut: 'v',
    altShortcut: '1',
    icon: IconPointer_1_1_Selection,
    hint: ({ get, held, dragging }) => (
        cornerHint(get) ?? (dragging
            ? '' //'Release to finish'
            : modifierHint(held,
                'Click to select, drag to move · Drag just outside the frame to rotate · Double-click an object to isolate it · [Shift] add · [Alt] copy, suspend snap, or lasso · [Ctrl] deep select', {
                shift: '[Shift] Click to add or remove · Drag along one axis · Rotate in 15° steps',
                alt: '[Alt] Drag an element to copy · While moving, turn snapping off (after a copy, release Alt and press it again) · Click a corner widget to change its type · on empty canvas, drag to lasso',
                ctrl: '[Ctrl] Click to select an element inside groups · Drag snaps to other elements',
            }))
    ),
    cursor: 'default', // fallback, the cursor classes below take precedence
    getCursor(get) {
        const corner = get(cornerCursorAtom);
        if (corner) {
            return corner;
        }
        const resizing = get(resizeCursorAtom);
        if (resizing) {
            return resizing;
        }
        const rotating = get(rotateCursorAtom);
        if (rotating) {
            return rotating;
        }
        if (get(movingSelectionAtom)) {
            return 'cursor-solid-move'; // dragging the selection
        }
        const hover = get(hoverNodeIdAtom);
        if (!hover) {
            return 'cursor-solid-ptr'; // not over any object
        }
        // the hover is the element under the pointer; a click on it selects its group, so the cursor follows that unit
        const unit = selectionUnitId(docState.doc, hover, getIsolationScope(get));
        return get(selectionAtom).includes(unit)
            ? 'cursor-solid-move' // over a selected object
            : 'cursor-solid-hover'; // over an object that is not selected yet
    },

    onPointerDown({ get, set }, e) {
        if (cornerPointerDown(get, set, e)) {
            set(rotateCursorAtom, null);
            return;
        }
        const selection = get(selectionAtom);
        let target = e.target;

        if (target.type === 'resize' && selection.length) {
            const bbox = nodesDocBBox(snapshot(docState).doc as SvgDoc, selection);
            if (bbox) {
                set(resizeCursorAtom, RESIZE_CURSOR[target.handle]);
                set(rotateCursorAtom, null);
                set(selectionGripsHiddenAtom, true);
                gesture = {
                    type: 'resize', originals: captureOriginals(selection), bbox, handle: target.handle, moved: false, startScreen: e.screen,
                    snapTargets: collectSnapTargets(docState.doc as SvgDoc, selection),
                };
            }
            return;
        }

        if (target.type === 'rotate' && selection.length) {
            const bbox = nodesDocBBox(snapshot(docState).doc as SvgDoc, selection);
            if (bbox) {
                const center = { x: bbox.x + bbox.width / 2, y: bbox.y + bbox.height / 2 };
                gesture = {
                    type: 'rotate', originals: captureOriginals(selection), center,
                    startAngle: Math.atan2(e.doc.y - center.y, e.doc.x - center.x),
                    radians: 0, appliedDeg: 0, moved: false, startScreen: e.screen, lastScreen: e.screen,
                };
                set(selectionGripsHiddenAtom, true);
                syncRotateCursor(get, set, e.screen, center);
            }
            return;
        }

        if (get(rotateCursorAtom)) {
            set(rotateCursorAtom, null);
        }

        const isolated = getIsolationScope(get);
        if (target.type === 'none') {
            const hit = hitTestOutlines(e.doc, docTolerance(get, 4), isolated);
            if (hit) {
                target = { type: 'node', ...hit };
            }
        }

        if (e.clickCount >= 2 && target.type === 'none' && isolated.length) {
            // Double-click outside the isolated objects leaves every isolation level
            set(exitIsolationToAtom, null);
            return;
        }

        if (target.type === 'node' && e.clickCount >= 2) {
            // Double-click isolates the object (a group, or any other element) and selects what is under the pointer inside it.
            const unit = selectionUnitId(docState.doc, target.leafId, isolated);
            if (findNode(docState.doc, unit)) {
                set(enterIsolationAtom, unit);
                set(setSelectionAtom, [selectionUnitId(docState.doc, target.leafId, unit)]);
                return;
            }
        }

        if (target.type === 'node' || target.type === 'anchor' || target.type === 'shape-handle' || target.type === 'handle') {
            let id: string;
            if (target.type !== 'node') {
                id = target.nodeId;
            } else if (isMod(e, M.deepSelect)) {
                id = target.leafId; // Ctrl+click selects the element itself, however deep it is inside groups
            } else {
                id = selectionUnitId(docState.doc, target.leafId, isolated); // a child of an isolated group, an isolated object, or a top-level element
            }

            let ids = selection;
            if (isMod(e, M.toggleSelection)) {
                if (selection.includes(id)) {
                    set(selectionAtom, selection.filter((s) => s !== id));
                    return;
                }
                ids = [...selection, id];
            } else if (!selection.includes(id)) {
                ids = [id];
            }

            const duplicate = isMod(e, M.duplicateDrag);
            if (duplicate) {
                ids = duplicateNodes(ids);
            }
            set(selectionAtom, ids);
            set(movingSelectionAtom, true);
            gesture = { type: 'move', move: beginMove(ids, e, duplicate) };
            return;
        }

        // empty canvas: rubber band, or a lasso while Alt is held
        const additive = isMod(e, M.toggleSelection);
        if (!additive) {
            set(setSelectionAtom, []);
        }
        const doc = snapshot(docState).doc as SvgDoc;
        const bboxes = new Map<string, Rect>();
        for (const node of isolationRootChildren(doc, isolated)) {
            const b = isPickable(doc, node.id, isolated) ? nodeDocBBox(doc, node.id) : null;
            b && bboxes.set(node.id, b);
        }
        const origin = e.screen;
        gesture = {
            type: 'marquee', origin, startScreen: origin, base: additive ? selection : [], bboxes, doc,
            trail: isMod(e, M.lassoSelect) ? [origin] : null,
            picks: [], outlines: new Map(), last: null,
        };
    },

    onPointerMove({ get, set }, e) {
        if (cornerPointerMove(get, set, e) || !gesture) {
            return;
        }
        switch (gesture.type) {
            case 'move':
                updateMove(gesture.move, e, isMod(e, M.constrainAxis), isMod(e, M.snapToObjects));
                break;
            case 'marquee':
                updateArea(get, set, gesture, e);
                break;
            case 'resize':
                if (!gesture.moved && !pastThreshold(gesture.startScreen, e.screen)) {
                    return;
                }
                gesture.moved = true;
                // the dragged point snaps to edges and centers of other elements, only along the axes the handle moves
                let point = e.doc;
                if (snapActive(isMod(e, M.snapToObjects))) {
                    const { dirX, dirY } = handleDirs(gesture.handle);
                    const axes: ('x' | 'y')[] = [...(dirX ? ['x' as const] : []), ...(dirY ? ['y' as const] : [])];
                    const off = snapBox({ x: e.doc.x, y: e.doc.y, width: 0, height: 0 }, gesture.snapTargets, { threshold: snapThreshold(), spacing: false, axes });
                    point = { x: e.doc.x + off.dx, y: e.doc.y + off.dy };
                    setSnapGuides(off.guides);
                } else {
                    clearSnapGuides();
                }
                const resize = resizeMatrix(gesture.bbox, gesture.handle, { ...e, doc: point });
                applyDocMatrix(gesture.originals, resize.matrix);
                set(scaleReadoutAtom, { x: e.screen.x, y: e.screen.y, label: formatScale(gesture.handle, resize.sx, resize.sy) });
                break;
            case 'rotate':
                gesture.lastScreen = e.screen;
                syncRotateCursor(get, set, e.screen, gesture.center);
                if (!gesture.moved && !pastThreshold(gesture.startScreen, e.screen)) {
                    return;
                }
                gesture.moved = true;
                // Measured from the pointer-down angle, so the object follows the pointer around the box center
                gesture.radians = unwrapAngle(gesture.startAngle, Math.atan2(e.doc.y - gesture.center.y, e.doc.x - gesture.center.x), gesture.radians);
                applyRotation(gesture, isMod(e, M.rotateSnap), set);
                break;
        }
    },

    onPointerHover({ get, set }, e) {
        set(setCornerHoverAtom, e.target);
        syncRotateCursor(get, set, e.screen, null);
    },

    onPointerLeave({ get, set }) {
        if (!get(toolGestureActiveAtom)) {
            set(rotateCursorAtom, null);
            set(setCornerHoverAtom, null);
        }
    },

    onPointerUp({ get, set }, e) {
        if (cornerPointerUp(get, set)) {
            return;
        }
        clearSnapGuides();
        set(movingSelectionAtom, false);
        set(resizeCursorAtom, null);
        set(selectionGripsHiddenAtom, false);
        set(rotateReadoutAtom, null);
        set(scaleReadoutAtom, null);

        if (gesture?.type === 'rotate') {
            gesture.moved && Math.abs(gesture.appliedDeg) > 1e-4 && commitHistory();
        }
        else if (gesture?.type === 'move') {
            endMove(gesture.move);
        }
        else if (gesture?.type === 'marquee') {
            set(marqueeAtom, null);
            set(lassoAtom, null);
        }
        else if (gesture?.type === 'resize') {
            gesture.moved && commitHistory();
        }

        gesture = null;
        syncRotateCursor(get, set, e.screen, null);
    },

    onKeyDown({ get, set }, e) {
        if (gesture?.type === 'move' && moveAltKey(gesture.move, e, true, e.ctrlKey || e.metaKey)) {
            return true;
        }
        refreshMarquee(get, set, e);
        return onRotateShift(set, e, true);
    },

    onKeyUp({ get, set }, e) {
        if (gesture?.type === 'move' && moveAltKey(gesture.move, e, false, e.ctrlKey || e.metaKey)) {
            return true;
        }
        refreshMarquee(get, set, e);
        return onRotateShift(set, e, false);
    },

    onDeactivate({ set }) {
        cancelCornerGesture(set);
        set(setCornerHoverAtom, null);
        const g = gesture;
        if (g && (g.type === 'rotate' || g.type === 'resize')) {
            clearSnapGuides();
            gesture = null;
            if (g.type === 'resize') {
                g.moved && commitHistory();
            } else if (g.moved && Math.abs(g.appliedDeg) > 1e-4) {
                commitHistory();
            }
        }
        set(selectionGripsHiddenAtom, false);
        set(rotateReadoutAtom, null);
        set(scaleReadoutAtom, null);
        set(rotateCursorAtom, null);
        set(resizeCursorAtom, null);
    },
};

//---------------------------------------------------------------------------

const M = MODIFIERS.select;

type Gesture =
    | { type: 'move'; move: MoveGesture; }
    | AreaGesture
    | { type: 'resize'; originals: NodeOriginals; bbox: Rect; handle: ResizeHandle; moved: boolean; startScreen: Point; snapTargets: Rect[]; }
    | {
        type: 'rotate';
        originals: NodeOriginals;
        center: Point;       // document-space center of the box at pointer down; the drag rotates around it
        startAngle: number; // radians, pointer at pointer down
        radians: number;     // unwrapped delta from startAngle
        appliedDeg: number;  // last angle written to the document (snapped while Shift is held)
        moved: boolean;
        startScreen: Point;
        lastScreen: Point;
    };

type RotateGesture = Extract<Gesture, { type: 'rotate'; }>;

/** `center` is the original box center during a drag; otherwise the band is tested against the live selection. */
function rotateCursorForPointer(get: Getter, screen: Point, center: Point | null): string | null {
    const vp = get(viewportAtom);
    if (center) {
        return rotateCursorClass(docToScreen(vp, center), screen);
    }
    const ids = get(selectionAtom);
    if (!ids.length) {
        return null;
    }
    const bbox = nodesDocBBox(docState.doc as SvgDoc, ids);
    if (!bbox) {
        return null;
    }
    const box = rectToScreen(vp, bbox);
    if (!inRotateBand(box, screen)) {
        return null;
    }
    return rotateCursorClass({ x: box.x + box.width / 2, y: box.y + box.height / 2 }, screen);
}

function syncRotateCursor(get: Getter, set: Setter, screen: Point, center: Point | null) {
    const cls = rotateCursorForPointer(get, screen, center);
    if (get(rotateCursorAtom) !== cls) {
        set(rotateCursorAtom, cls);
    }
}

/** Writes the whole drag angle from the captured originals. Shift quantizes it; releasing Shift follows the pointer again. */
function applyRotation(g: RotateGesture, snap: boolean, set: Setter) {
    const degrees = snapRotation(g.radians * 180 / Math.PI, snap);
    g.appliedDeg = degrees;
    applyDocMatrix(g.originals, rotateMatrix(degrees, g.center.x, g.center.y));
    set(rotateReadoutAtom, { x: g.lastScreen.x, y: g.lastScreen.y, label: formatRotation(degrees, snap) });
}

/** Shift during a rotation drag snaps immediately, without waiting for the next pointer move. */
function onRotateShift(set: Setter, e: KeyboardEvent, snap: boolean): boolean {
    if (e.key !== 'Shift' || !gesture || gesture.type !== 'rotate') {
        return false;
    }
    if (!e.repeat && gesture.moved) {
        applyRotation(gesture, snap, set);
    }
    return true;
}

/**
 * Drag on empty canvas: a rubber band, or a lasso while `trail` is set. Both start from `origin`.
 * `startScreen` is the rubber band corner, which moves when the drag leaves the lasso. `base` is the selection
 * kept from before the drag (and from the lasso picks when the drag leaves it); `picks` is what the current shape selects.
 */
type AreaGesture = {
    type: 'marquee';
    origin: Point;
    startScreen: Point;
    base: string[];
    bboxes: Map<string, Rect>;
    doc: SvgDoc;
    trail: Point[] | null;              // lasso points in screen coordinates; null while the rubber band is active
    picks: string[];
    outlines: Map<string, Polyline[]>;  // document-space outlines, computed when the lasso first reaches an element
    last: ToolPointerEvent | null;      // last pointer event, so a modifier key pressed or released without moving can re-run the selection
};

let gesture: Gesture | null = null;

//---------------------------------------------------------------------------

/**
 * Updates a rubber band or lasso drag. Holding Alt (or releasing it) switches between them for as long as the drag lasts,
 * and the selection carries over, as in Excalidraw.
 */
function updateArea(get: Getter, set: Setter, g: AreaGesture, e: ToolPointerEvent) {
    g.last = e;
    const lasso = isMod(e, M.lassoSelect);
    if (lasso !== (g.trail !== null)) {
        if (g.trail) {
            // leaving the lasso: what it selected stays selected, and the rubber band starts from the pointer
            g.base = [...new Set([...g.base, ...g.picks])];
            g.startScreen = e.screen;
            g.trail = null;
        } else {
            // entering the lasso: it draws again from the drag origin, so the rubber band's picks are dropped
            g.trail = [g.origin];
        }
        g.picks = [];
    }

    // Ctrl flips the configured mode for as long as it is held
    const mode = isMod(e, M.invertSelectionMode)
        ? (appSettings.prefs.selectionMode === SelectionMode.inclusive ? SelectionMode.exclusive : SelectionMode.inclusive)
        : appSettings.prefs.selectionMode;
    const inclusive = mode === SelectionMode.inclusive;

    if (g.trail) {
        const last = g.trail[g.trail.length - 1];
        if (Math.hypot(e.screen.x - last.x, e.screen.y - last.y) >= LASSO_STEP_PX) {
            g.trail.push(e.screen);
        }

        const vp = get(viewportAtom);
        const docPath = g.trail.map((p) => screenToDoc(vp, p));
        const polygon = simplifyLasso(docPath, docTolerance(get, 1));
        g.picks = lassoHits(polygon, g.bboxes, (id) => {
            let lines = g.outlines.get(id);
            if (!lines) {
                lines = elementPolylines(g.doc, id);
                g.outlines.set(id, lines);
            }
            return lines;
        }, inclusive);

        set(lassoAtom, [...g.trail]);
        set(marqueeAtom, null);
    } else {
        set(marqueeAtom, rectFromCorners(g.startScreen, e.screen));
        set(lassoAtom, null);

        const vp = get(viewportAtom);
        const docRect = rectFromCorners(screenToDoc(vp, g.startScreen), e.doc);
        const inside = inclusive
            ? (b: Rect) => rectContainsRect(docRect, b)
            : (b: Rect) => rectsIntersect(b, docRect);
        g.picks = [...g.bboxes].filter(([, b]) => inside(b)).map(([id]) => id);
    }

    set(selectionAtom, [...new Set([...g.base, ...g.picks])]);
}

/**
 * Ctrl, Alt or Shift pressed or released during a marquee or lasso drag changes what it selects (Ctrl flips the
 * selection mode, Alt switches to the lasso). Re-runs the selection from the last pointer position, so the change
 * shows without moving the mouse.
 */
function refreshMarquee(get: Getter, set: Setter, e: KeyboardEvent) {
    if (gesture?.type !== 'marquee' || !gesture.last) {
        return;
    }
    const held = heldKeysOf(e);
    updateArea(get, set, gesture, { ...gesture.last, shift: held.shift, alt: held.alt, ctrl: held.ctrl });
}

/**
 * Document-space polylines of one selectable element (top-level, or a child of the isolated group). Paths and shapes contribute
 * their flattened outline; elements without outline geometry (text, images, ...) contribute the outline of their bounding box.
 * Groups have no geometry of their own, so their members are walked instead.
 */
function elementPolylines(doc: SvgDoc, topId: string): Polyline[] {
    const top = findNode(doc, topId)?.node;
    if (!top) {
        return [];
    }

    const lines: Polyline[] = [];
    walkNodes([top], (node) => {
        if (isHidden(node)) {
            return false;
        }
        if (node.kind === 'g') {
            return;
        }

        const loc = findNode(doc, node.id);
        const outline = nodeOutline(node);
        const polys = loc && outline ? flattenSubpaths(outline) : [];
        if (loc && polys.length) {
            const ctm = nodeCtm(loc);
            for (const poly of polys) {
                lines.push(poly.map((p) => applyMatrix(ctm, p)));
            }
            return;
        }

        const box = nodeDocBBox(doc, node.id);
        if (box) {
            const { x, y, width, height } = box;
            lines.push([{ x, y }, { x: x + width, y }, { x: x + width, y: y + height }, { x, y: y + height }, { x, y }]);
        }
    });
    
    return lines;
}

//---------------------------------------------------------------------------

/** Which axes a handle moves: -1 for its left/top side, 1 for its right/bottom side, 0 when the axis is not resized */
function handleDirs(handle: ResizeHandle) {
    return {
        dirX: handle.includes('w') ? -1 : handle.includes('e') ? 1 : 0,
        dirY: handle.includes('n') ? -1 : handle.includes('s') ? 1 : 0,
    };
}

/**
 * Scale of one axis. The dragged side follows the pointer; the opposite side stays fixed,
 * or the center of the box is fixed when Alt is held. An axis that is not resized gets scale 1.
 */
function axisScale(pointer: number, start: number, size: number, dir: number, fromCenter: boolean) {
    if (!dir) {
        return { scale: 1, origin: start };
    }
    const side = dir < 0 ? start : start + size;
    const origin = fromCenter ? start + size / 2 : dir < 0 ? start + size : start;
    const span = side - origin;
    return { scale: span ? (pointer - origin) / span : 1, origin };
}

/**
 * Corners scale both axes (Shift keeps the aspect ratio); edge handles scale only the axis perpendicular to their edge,
 * so Shift has no effect on them. Returns the matrix and the per-axis scale factors that produced it.
 */
function resizeMatrix(bbox: Rect, handle: ResizeHandle, e: ToolPointerEvent) {
    const fromCenter = isMod(e, M.resizeFromCenter);
    const keepAspect = isMod(e, M.resizeKeepAspect);
    const { dirX, dirY } = handleDirs(handle);

    const x = axisScale(e.doc.x, bbox.x, bbox.width, dirX, fromCenter);
    const y = axisScale(e.doc.y, bbox.y, bbox.height, dirY, fromCenter);
    let sx = x.scale;
    let sy = y.scale;
    if (keepAspect && dirX && dirY) {
        const s = Math.max(Math.abs(sx), Math.abs(sy));
        sx = Math.sign(sx || 1) * s;
        sy = Math.sign(sy || 1) * s;
    }
    if (Math.abs(sx) < 1e-6) sx = 1e-6;
    if (Math.abs(sy) < 1e-6) sy = 1e-6;
    return { matrix: scaleAround(sx, sy, { x: x.origin, y: y.origin }), sx, sy };
}

/**
 * Size label for a resize drag, as a percentage of the original size. A corner shows one value when both axes
 * match (uniform or aspect-locked), otherwise both; an edge handle shows only the axis it changes.
 * Negative scale (the drag passed the opposite side) is shown as its magnitude.
 */
function formatScale(handle: ResizeHandle, sx: number, sy: number): string {
    const { dirX, dirY } = handleDirs(handle);
    const pct = (s: number) => `${Math.round(Math.abs(s) * 100)}%`;
    if (dirX && dirY) {
        return Math.abs(Math.abs(sx) - Math.abs(sy)) < 1e-9 ? pct(sx) : `W ${pct(sx)} · H ${pct(sy)}`;
    }
    return dirX ? `W ${pct(sx)}` : `H ${pct(sy)}`;
}

//---------------------------------------------------------------------------
