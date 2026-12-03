import { type Getter, type Setter } from "jotai";
import { snapshot } from "valtio";
import { IconPointer_1_2_Direct } from "@/ui/icons/normal/svg-led";
import { toast } from "sonner";

import {
    type Matrix, type Point, type ShapeNode, type SubPath, type SvgDoc, type SvgNode, applyMatrix, applyShapeHandle, applyToVector,
    constrain45, deleteAnchors, editableSubpaths, findNode, getAnchor, getShapeHandles, insertAnchor, isShapeNode, matrixScale, moveAnchor, nearestSegment,
    nodeCtm, parseAnchorKey, pullHandles, rectContainsPoint, rectFromCorners, setHandle, toggleAnchorKind, walkNodes, writeEditablePath,
} from "@/svg-core";
import { commitHistory, docPrecision, docState, getNodeProxy, replaceNode } from "@/store/3-document";
import { ToolId, anchorsOfNode, lassoAtom, marqueeAtom, nodeAnchorKey, pointFocusAtom, screenToDoc, selectedAnchorsAtom, selectionAtom, setActiveToolAtom, splitNodeAnchorKey, viewportAtom } from "@/store/4-editor";

import { getIsolationScope, isPickable } from "@/store/6-layers";
import { type ToolDef, type ToolPointerEvent } from "../9-types-tool-def";
import { MODIFIERS, isMod } from "../tool-2-select/8-definition-of-modifiers";
import { LASSO_STEP_PX, pointInPolygon, simplifyLasso } from "../tool-2-select/2-lasso";
import { docTolerance, hitTestOutlines, nodeMatrices, snapValue } from "../0-shared/2-tool-helpers";
import { modifierHint } from "../0-shared/5-hint";
import { type MoveGesture, beginMove, endMove, moveAltKey, pastThreshold, updateMove } from "../0-shared/3-move-gesture";
import { type SnapAxis, clearSnapGuides } from "@/tools/2-1-core-snapping";
import { type PointSnapSession, beginPointSnap, endPointSnap, handleTargetKey, updatePointSnap, updatePointSnapOverGrid } from "@/tools/2-2-core-snapping-points";
import { cancelCornerGesture, cornerCursorAtom, cornerHint, cornerPointerDown, cornerPointerMove, cornerPointerUp, setCornerHoverAtom } from "@/tools/4-core-corners";
import { pointsCursorAtom, pointsDraggingAtom, resolvePointsHover, setPointsHoverAtom } from "./2-points-cursor";

const M = MODIFIERS.points;

//---------------------------------------------------------------------------

export const pointsTool: ToolDef = {
    id: ToolId.points,
    label: 'Direct selection',
    shortcut: 'a',
    altShortcut: '2',
    icon: IconPointer_1_2_Direct,
    hint: ({ get, held, dragging }) => (
        cornerHint(get) ?? (dragging
            ? 'Release to finish'
            : modifierHint(held,
                'Drag points and handles · Drag a corner widget to round corners · [Shift] add · [Alt] break handle or suspend snap · [Ctrl] add/delete point', {
                shift: '[Shift] Click to add or remove · Drag a handle to snap to 45°',
                alt: '[Alt] Click a path to select all its points · Drag a point to pull out handles · Drag a handle to move it alone · Click a corner widget to change its type · While moving an element, turn snapping off · on empty canvas, drag to lasso',
                ctrl: '[Ctrl] Click a segment to add a point · Click a point to delete it',
            }))
    ),
    cursor: 'default', // fallback, the cursor classes below take precedence
    getCursor: (get) => get(cornerCursorAtom) ?? get(pointsCursorAtom),

    onPointerHover({ get, set }, e) {
        set(setCornerHoverAtom, e.target);
        const hover = resolvePointsHover(get, e);
        set(setPointsHoverAtom, hover);
        if (!hover.anchor && !hover.handle) {
            set(pointFocusAtom, null); // hovering something that is not a point ends the focus on the last grabbed point
        }
    },

    onPointerLeave({ set }) {
        set(setPointsHoverAtom, null);
        set(setCornerHoverAtom, null);
        set(pointFocusAtom, null);
    },

    onPointerDown({ get, set }, e) {
        set(pointsDraggingAtom, false);
        set(setPointsHoverAtom, null);
        set(pointFocusAtom, null);
        if (cornerPointerDown(get, set, e)) {
            return;
        }
        const selection = get(selectionAtom);
        const selectedAnchors = get(selectedAnchorsAtom);
        let target = e.target;

        if (target.type === 'none') {
            const hit = hitTestOutlines(e.doc, docTolerance(get, 4), getIsolationScope(get));
            if (hit) {
                target = { type: 'node', ...hit };
            }
        }

        if (isMod(e, M.addDeletePoint)) {
            if (target.type === 'anchor') {
                deletePathAnchors(target.nodeId, new Set([target.key]));
                set(selectedAnchorsAtom, []);
                commitHistory();
                return;
            }
            const candidates = new Set(selection);
            if (target.type === 'node') {
                candidates.add(target.leafId);
            }
            const added = addPointNear([...candidates], e.doc, docTolerance(get, 8));
            if (added) {
                set(selectionAtom, [...new Set([...selection, added.nodeId])]);
                set(selectedAnchorsAtom, [nodeAnchorKey(added.nodeId, added.key)]);
                commitHistory();
            } else if (target.type === 'node') {
                const node = getNodeProxy(target.leafId);
                node && isShapeNode(node) && toast.info('Use "Convert to path" to add points to this shape');
            }
            return;
        }

        if (target.type === 'handle') {
            const m = nodeMatrices(target.nodeId);
            const subs = pathSubpaths(target.nodeId);
            if (m && subs) {
                gesture = { type: 'handle', nodeId: target.nodeId, key: target.key, side: target.side, subs, inv: m.inv, moved: false, snap: beginHandleSnap(get, target.nodeId, target.key) };
                set(pointsDraggingAtom, true);
                set(pointFocusAtom, { nodeId: target.nodeId, key: target.key, side: target.side });
            }
            return;
        }

        if (target.type === 'anchor' && isMod(e, M.convertAnchor)) {
            const m = nodeMatrices(target.nodeId);
            const subs = pathSubpaths(target.nodeId);
            if (m && subs) {
                gesture = { type: 'alt-anchor', nodeId: target.nodeId, key: target.key, subs, inv: m.inv, startScreen: e.screen, moved: false, snap: beginHandleSnap(get, target.nodeId, target.key) };
                set(pointsDraggingAtom, true);
                set(pointFocusAtom, { nodeId: target.nodeId, key: target.key });
            }
            return;
        }

        if (target.type === 'anchor' || target.type === 'shape-handle') {
            const full = nodeAnchorKey(target.nodeId, target.type === 'anchor' ? target.key : `h:${target.key}`);
            let keys = selectedAnchors;
            if (isMod(e, M.toggleAnchor)) {
                if (keys.includes(full)) {
                    set(selectedAnchorsAtom, keys.filter((k) => k !== full));
                    return;
                }
                keys = [...keys, full];
            } else if (!keys.includes(full)) {
                keys = [full];
            }
            set(selectedAnchorsAtom, keys);
            gesture = beginAnchorsGesture(keys, e, { get, full });
            set(pointsDraggingAtom, true);
            focusAnchorKey(set, full);
            return;
        }

        if (target.type === 'node') {
            const id = target.leafId;
            let ids = selection;
            if (isMod(e, M.toggleAnchor)) {
                ids = selection.includes(id) ? selection.filter((s) => s !== id) : [...selection, id];
                set(selectionAtom, ids);
                return;
            }
            // Alt+click on a path selects all of its points
            if (isMod(e, M.convertAnchor) && selectWholePath(set, id)) {
                return;
            }
            // Points of this element are selected: dragging moves those points only, never the whole element
            if (selectedAnchors.some((full) => splitNodeAnchorKey(full)[0] === id)) {
                const grab = nearestSelectedAnchor(get, id, selectedAnchors, e.doc);
                gesture = beginAnchorsGesture(selectedAnchors, e, grab ? { get, full: grab } : undefined);
                set(pointsDraggingAtom, true);
                grab && focusAnchorKey(set, grab);
                return;
            }
            if (!selection.includes(id)) {
                ids = [id];
                set(selectionAtom, ids);
                set(selectedAnchorsAtom, []);
            }
            gesture = { type: 'node-move', move: beginMove(ids, e) };
            set(pointsDraggingAtom, true);
            return;
        }

        // empty canvas
        const additive = isMod(e, M.toggleAnchor);
        if (!additive) {
            if (selectedAnchors.length) {
                set(selectedAnchorsAtom, []);
            } else {
                set(selectionAtom, []);
            }
        }
        // Shift with shapes selected: the rubber band or lasso picks only the points of those shapes
        const scope = additive && selection.length ? selection : null;
        const candidates = collectAnchorCandidates(getIsolationScope(get)).filter((c) => !scope || scope.includes(c.nodeId));

        gesture = {
            type: 'marquee',
            origin: e.screen,
            startScreen: e.screen,
            baseAnchors: additive ? selectedAnchors : [],
            baseNodes: additive || selectedAnchors.length ? selection : [],
            candidates,
            picks: [],
            trail: isMod(e, M.lassoSelect) ? [e.screen] : null,
        };
    },

    onPointerMove({ get, set }, e) {
        if (cornerPointerMove(get, set, e) || !gesture) {
            return;
        }
        switch (gesture.type) {
            case 'anchors':
                moveAnchorsGesture(set, gesture, e);
                break;

            case 'handle': {
                gesture.moved = true;
                const subs = structuredClone(gesture.subs);
                const a = getAnchor(subs, gesture.key);
                if (a) {
                    let p = applyMatrix(gesture.inv, snapHandle(set, gesture.snap, e));
                    if (isMod(e, M.constrainAngle)) {
                        p = constrain45(a, p);
                    }
                    setHandle(a, gesture.side, p, isMod(e, M.breakHandle));
                    writePath(gesture.nodeId, subs);
                }
                break;
            }

            case 'alt-anchor': {
                if (!gesture.moved && !pastThreshold(gesture.startScreen, e.screen)) {
                    return;
                }
                gesture.moved = true;
                const subs = structuredClone(gesture.subs);
                const a = getAnchor(subs, gesture.key);
                if (a) {
                    let p = applyMatrix(gesture.inv, snapHandle(set, gesture.snap, e));
                    if (isMod(e, M.constrainAngle)) {
                        p = constrain45(a, p);
                    }
                    pullHandles(a, p);
                    writePath(gesture.nodeId, subs);
                }
                break;
            }

            case 'node-move':
                updateMove(gesture.move, e, e.shift, false);
                break;

            case 'marquee':
                updateMarquee(get, set, gesture, e);
                break;
        }
    },

    onPointerUp({ get, set }, e) {
        set(pointsDraggingAtom, false);
        clearSnapGuides();
        endPointSnap(set);
        if (cornerPointerUp(get, set)) {
            return;
        }
        if (gesture) {
            switch (gesture.type) {
                case 'anchors':
                case 'handle':
                    gesture.moved && commitHistory();
                    break;
                case 'alt-anchor': {
                    if (!gesture.moved) {
                        // Alt+click on a point selects all points of its path
                        selectWholePath(set, gesture.nodeId);
                    } else {
                        commitHistory();
                    }
                    break;
                }
                case 'node-move':
                    endMove(gesture.move);
                    break;
                case 'marquee':
                    set(marqueeAtom, null);
                    set(lassoAtom, null);
                    break;
            }
            gesture = null;
        }
        set(setPointsHoverAtom, resolvePointsHover(get, e));
    },

    onDeactivate({ set }) {
        cancelCornerGesture(set);
        set(pointsDraggingAtom, false);
        set(setPointsHoverAtom, null);
        set(setCornerHoverAtom, null);
        set(pointFocusAtom, null);
    },

    onKeyDown({ get, set }, e) {
        if (gesture?.type === 'node-move' && moveAltKey(gesture.move, e, true, false)) {
            return true;
        }
        const selectedAnchors = get(selectedAnchorsAtom);

        if (e.key === 'Escape') {
            set(setActiveToolAtom, ToolId.select);
            return true;
        }

        if ((e.key === 'Delete' || e.key === 'Backspace') && selectedAnchors.length) {
            deleteSelectedAnchors(selectedAnchors);
            set(selectedAnchorsAtom, []);
            return true;
        }

        const arrows: Record<string, Point> = { ArrowLeft: { x: -1, y: 0 }, ArrowRight: { x: 1, y: 0 }, ArrowUp: { x: 0, y: -1 }, ArrowDown: { x: 0, y: 1 } };
        const dir = arrows[e.key];
        if (dir && selectedAnchors.length) {
            const step = e.shiftKey ? 10 : 1;
            const g = beginAnchorsGesture(selectedAnchors, { doc: { x: 0, y: 0 }, screen: { x: 0, y: 0 } } as ToolPointerEvent);
            g.moved = true;
            applyAnchorsDelta(g, { x: dir.x * step, y: dir.y * step }, false);
            commitHistory({ mergeKey: 'nudge-anchors' });
            return true;
        }
        return false;
    },

    onKeyUp(_ctx, e) {
        return !!gesture && gesture.type === 'node-move' && moveAltKey(gesture.move, e, false, false);
    },
};

//---------------------------------------------------------------------------

type PathOriginal = { kind: 'path'; subs: SubPath[]; inv: Matrix; };
type ShapeOriginal = { kind: 'shape'; node: ShapeNode; inv: Matrix; ctm: Matrix; };

/** The point under the pointer when an anchor drag starts; it is the one that snaps */
type GrabbedPoint = { start: Point; snap: PointSnapSession; };

type Gesture =
    | { type: 'anchors'; startDoc: Point; startScreen: Point; moved: boolean; originals: Map<string, PathOriginal | ShapeOriginal>; keys: string[]; grabbed: GrabbedPoint | null; }
    | { type: 'handle'; nodeId: string; key: string; side: 'in' | 'out'; subs: SubPath[]; inv: Matrix; moved: boolean; snap: PointSnapSession; }
    | { type: 'alt-anchor'; nodeId: string; key: string; subs: SubPath[]; inv: Matrix; startScreen: Point; moved: boolean; snap: PointSnapSession; }
    | { type: 'node-move'; move: MoveGesture; }
    | { type: 'marquee'; origin: Point; startScreen: Point; baseAnchors: string[]; baseNodes: string[]; candidates: Candidate[]; picks: Candidate[]; trail: Point[] | null; };

/** An anchor or handle that a rubber band or lasso can pick */
type Candidate = { full: string; nodeId: string; doc: Point; };

let gesture: Gesture | null = null;

/** Focuses the grabbed path anchor; shape handles (`h:` keys) have no path point to show */
function focusAnchorKey(set: Setter, full: string) {
    const [nodeId, key] = splitNodeAnchorKey(full);
    if (!key.startsWith('h:')) {
        set(pointFocusAtom, { nodeId, key });
    }
}

//---------------------------------------------------------------------------

/**
 * Updates an empty-canvas drag: a rubber band, or a lasso while Alt is held. Pressing or releasing Alt
 * mid-drag switches between them, and the selection carries over (same rules as the Selection tool).
 */
function updateMarquee(get: Getter, set: Setter, g: Extract<Gesture, { type: 'marquee'; }>, e: ToolPointerEvent) {
    const lasso = isMod(e, M.lassoSelect);
    if (lasso !== (g.trail !== null)) {
        if (g.trail) {
            // leaving the lasso: its picks stay selected, and the rubber band starts from the pointer
            g.baseAnchors = [...new Set([...g.baseAnchors, ...g.picks.map((c) => c.full)])];
            g.baseNodes = [...new Set([...g.baseNodes, ...g.picks.map((c) => c.nodeId)])];
            g.startScreen = e.screen;
            g.trail = null;
        } else {
            // entering the lasso: it draws again from the drag origin
            g.trail = [g.origin];
        }
        g.picks = [];
    }

    if (g.trail) {
        const last = g.trail[g.trail.length - 1];
        if (Math.hypot(e.screen.x - last.x, e.screen.y - last.y) >= LASSO_STEP_PX) {
            g.trail.push(e.screen);
        }

        const vp = get(viewportAtom);
        const polygon = simplifyLasso(g.trail.map((p) => screenToDoc(vp, p)), docTolerance(get, 1));
        g.picks = g.candidates.filter((c) => pointInPolygon(c.doc, polygon));

        set(lassoAtom, [...g.trail]);
        set(marqueeAtom, null);
    } else {
        set(marqueeAtom, rectFromCorners(g.startScreen, e.screen));
        set(lassoAtom, null);

        const docRect = rectFromCorners(screenToDoc(get(viewportAtom), g.startScreen), e.doc);
        g.picks = g.candidates.filter((c) => rectContainsPoint(docRect, c.doc));
    }

    set(selectedAnchorsAtom, [...new Set([...g.baseAnchors, ...g.picks.map((c) => c.full)])]);
    set(selectionAtom, [...new Set([...g.baseNodes, ...g.picks.map((c) => c.nodeId)])]);
}

//---------------------------------------------------------------------------

// Anchor drag

/** The selected point of one element nearest to the pointer, if it is within reach (a press can miss the small point box) */
function nearestSelectedAnchor(get: Getter, nodeId: string, selected: readonly string[], p: Point): string | undefined {
    const tolerance = docTolerance(get, 6);
    let best: { full: string; dist: number; } | undefined;
    for (const c of collectAnchorCandidates()) {
        if (c.nodeId !== nodeId || !selected.includes(c.full)) {
            continue;
        }
        const dist = Math.hypot(c.doc.x - p.x, c.doc.y - p.y);
        if (dist <= tolerance && (!best || dist < best.dist)) {
            best = { full: c.full, dist };
        }
    }
    return best?.full;
}

/** `grab` is the anchor or shape handle under the pointer; the drag snaps it to other points (keyboard nudges pass none) */
function beginAnchorsGesture(keys: string[], e: ToolPointerEvent, grab?: { get: Getter; full: string; }): Extract<Gesture, { type: 'anchors'; }> {
    const originals = new Map<string, PathOriginal | ShapeOriginal>();

    for (const full of keys) {
        const [nodeId] = splitNodeAnchorKey(full);
        if (originals.has(nodeId)) {
            continue;
        }
        const node = cloneNodeSnapshot(nodeId);
        const m = nodeMatrices(nodeId);
        if (!node || !m) {
            continue;
        }
        if (node.kind === 'path') {
            originals.set(nodeId, { kind: 'path', subs: editableSubpaths(node), inv: m.inv });
        } else if (isShapeNode(node)) {
            originals.set(nodeId, { kind: 'shape', node, inv: m.inv, ctm: m.ctm });
        }
    }

    return {
        type: 'anchors',
        startDoc: e.doc,
        startScreen: e.screen,
        moved: false,
        originals,
        keys,
        grabbed: grab ? grabbedPoint(grab.get, grab.full, keys, originals) : null,
    };
}

/** Moving anchors and every handle of a reshaped shape move with the drag, so they are not snap targets */
function grabbedPoint(get: Getter, full: string, keys: string[], originals: Map<string, PathOriginal | ShapeOriginal>): GrabbedPoint | null {
    const start = collectAnchorCandidates().find((c) => c.full === full)?.doc;
    if (!start) {
        return null;
    }
    const moving = new Set(keys);

    for (const [nodeId, orig] of originals) {
        orig.kind === 'shape' && getShapeHandles(orig.node).forEach((h) => moving.add(nodeAnchorKey(nodeId, `h:${h.key}`)));
    }

    return { start, snap: beginPointSnap(get, { nodeIds: [...originals.keys()], anchors: moving }) };
}

//---------------------------------------------------------------------------

/** A dragged handle snaps to anything but the handles of its own anchor (a smooth anchor turns both) */
function beginHandleSnap(get: Getter, nodeId: string, key: string): PointSnapSession {
    const full = nodeAnchorKey(nodeId, key);
    return beginPointSnap(get, { nodeIds: [nodeId], handles: new Set([handleTargetKey(full, 'in'), handleTargetKey(full, 'out')]) });
}

/** Where a dragged handle goes, in document coordinates; the 45° constraint turns snapping off */
function snapHandle(set: Setter, snap: PointSnapSession, e: ToolPointerEvent): Point {
    return updatePointSnap(set, snap, e.doc, { axes: isMod(e, M.constrainAngle) ? [] : undefined });
}

//---------------------------------------------------------------------------

function moveAnchorsGesture(set: Setter, g: Extract<Gesture, { type: 'anchors'; }>, e: ToolPointerEvent): void {
    if (!g.moved && !pastThreshold(g.startScreen, e.screen)) {
        return;
    }
    g.moved = true;
    let dx = snapValue(e.doc.x - g.startDoc.x);
    let dy = snapValue(e.doc.y - g.startDoc.y);
    let axes: SnapAxis[] = ['x', 'y'];
    if (e.shift) {
        if (Math.abs(dx) > Math.abs(dy)) {
            dy = 0;
            axes = ['x'];
        } else {
            dx = 0;
            axes = ['y'];
        }
    }

    if (g.grabbed) {
        // The grabbed point snaps from where the pointer is, so a target near the pointer is hit even when the grid would miss it
        const raw = { x: g.grabbed.start.x + (e.doc.x - g.startDoc.x), y: g.grabbed.start.y + (e.doc.y - g.startDoc.y) };
        const p = { x: g.grabbed.start.x + dx, y: g.grabbed.start.y + dy };
        const snapped = updatePointSnapOverGrid(set, g.grabbed.snap, raw, p, { axes });
        dx += snapped.x - p.x;
        dy += snapped.y - p.y;
    }
    applyAnchorsDelta(g, { x: dx, y: dy }, e.shift);
}

function applyAnchorsDelta(g: Extract<Gesture, { type: 'anchors'; }>, delta: Point, constrain: boolean): void {
    for (const [nodeId, orig] of g.originals) {
        const keys = anchorsOfNode(g.keys, nodeId);
        if (orig.kind === 'path') {
            const subs = structuredClone(orig.subs);
            const local = applyToVector(orig.inv, delta);
            for (const key of keys) {
                const a = getAnchor(subs, key);
                a && moveAnchor(a, local.x, local.y);
            }
            writePath(nodeId, subs);
        } else {
            const node = structuredClone(orig.node);
            for (const handle of getShapeHandles(orig.node)) {
                if (keys.has(`h:${handle.key}`)) {
                    const docPos = applyMatrix(orig.ctm, handle);
                    const local = applyMatrix(orig.inv, { x: docPos.x + delta.x, y: docPos.y + delta.y });
                    applyShapeHandle(node, handle.key, local, constrain);
                }
            }
            replaceNode(nodeId, node);
        }
    }
}

// Path editing helpers

function cloneNodeSnapshot(id: string): SvgNode | undefined {
    const loc = findNode(docState.doc, id);
    return loc && structuredClone(snapshot(loc.node) as SvgNode);
}

/** Anchors Direct selection edits: the sharp outline of a path with live corners, otherwise the anchors of its `d` */
function pathSubpaths(id: string): SubPath[] | undefined {
    const node = getNodeProxy(id);
    return node?.kind === 'path' ? editableSubpaths(node) : undefined;
}

function writePath(id: string, subs: SubPath[]): void {
    const loc = findNode(docState.doc, id);
    if (!loc || loc.node.kind !== 'path') {
        return;
    }
    if (!subs.length) {
        loc.siblings.splice(loc.index, 1);
        return;
    }
    writeEditablePath(loc.node, subs, docPrecision());
}

/** Selects every point of a path element (and the element itself); false if it has no points */
function selectWholePath(set: Setter, nodeId: string): boolean {
    const subs = pathSubpaths(nodeId);
    const keys = subs?.flatMap((s, si) => s.anchors.map((_, ai) => nodeAnchorKey(nodeId, `${si}:${ai}`))) ?? [];
    if (!keys.length) {
        return false;
    }
    set(selectionAtom, [nodeId]);
    set(selectedAnchorsAtom, keys);
    return true;
}

function deletePathAnchors(nodeId: string, keys: Set<string>): void {
    const subs = pathSubpaths(nodeId);
    subs && writePath(nodeId, deleteAnchors(subs, keys));
}

/** Anchor keys of path elements grouped by node id (shape handles are skipped) */
function pathAnchorKeysByNode(keys: readonly string[]): Map<string, Set<string>> {
    const byNode = new Map<string, Set<string>>();
    for (const full of keys) {
        const [nodeId, key] = splitNodeAnchorKey(full);
        if (!key.startsWith('h:')) {
            byNode.set(nodeId, (byNode.get(nodeId) ?? new Set()).add(key));
        }
    }
    return byNode;
}

/** Deletes the selected anchors of path elements (Delete key and the canvas context menu) */
export function deleteSelectedAnchors(keys: readonly string[]): void {
    const byNode = pathAnchorKeysByNode(keys);
    for (const [nodeId, anchorKeys] of byNode) {
        deletePathAnchors(nodeId, anchorKeys);
    }
    byNode.size && commitHistory();
}

/** Switches the selected anchors of path elements between smooth and corner */
export function toggleSelectedAnchors(keys: readonly string[]): void {
    const byNode = pathAnchorKeysByNode(keys);
    for (const [nodeId, anchorKeys] of byNode) {
        const subs = pathSubpaths(nodeId);
        if (!subs) {
            continue;
        }
        for (const key of anchorKeys) {
            const [si, ai] = parseAnchorKey(key);
            subs[si] && toggleAnchorKind(subs[si], ai);
        }
        writePath(nodeId, subs);
    }
    byNode.size && commitHistory();
}

/** Ctrl+click near a segment of one of the candidate paths inserts an anchor there */
function addPointNear(nodeIds: string[], p: Point, tolerance: number): { nodeId: string; key: string; } | undefined {
    let best: { nodeId: string; dist: number; si: number; seg: number; t: number; subs: SubPath[]; } | undefined;
    for (const nodeId of nodeIds) {
        const subs = pathSubpaths(nodeId);
        const m = nodeMatrices(nodeId);
        if (!subs || !m) {
            continue;
        }
        const hit = nearestSegment(subs, applyMatrix(m.inv, p));
        if (!hit) {
            continue;
        }
        const dist = hit.dist * matrixScale(m.ctm);
        if (dist <= tolerance && (!best || dist < best.dist)) {
            best = { nodeId, dist, si: hit.si, seg: hit.seg, t: hit.t, subs };
        }
    }
    if (!best) {
        return;
    }
    const key = insertAnchor(best.subs, best.si, best.seg, best.t);
    writePath(best.nodeId, best.subs);
    return { nodeId: best.nodeId, key };
}

/**
 * Every anchor and shape handle of editable elements, in document coordinates (for the rubber band).
 * With `isolatedId` given (null included), only elements that can be picked on the canvas contribute.
 */
function collectAnchorCandidates(isolated?: string | readonly string[] | null): { full: string; nodeId: string; doc: Point; }[] {
    const doc = snapshot(docState).doc as SvgDoc;
    const rv: { full: string; nodeId: string; doc: Point; }[] = [];
    walkNodes(
        doc.children,
        (node) => {
            const loc = findNode(doc, node.id);
            if (!loc || (isolated !== undefined && node.kind !== 'g' && !isPickable(doc, node.id, isolated))) {
                return;
            }
            const ctm = nodeCtm(loc);
            if (node.kind === 'path') {
                editableSubpaths(node).forEach(
                    (s, si) => s.anchors.forEach((a, ai) => rv.push({ full: nodeAnchorKey(node.id, `${si}:${ai}`), nodeId: node.id, doc: applyMatrix(ctm, a) }))
                );
            } else if (isShapeNode(node)) {
                for (const h of getShapeHandles(node)) {
                    rv.push({ full: nodeAnchorKey(node.id, `h:${h.key}`), nodeId: node.id, doc: applyMatrix(ctm, h) });
                }
            }
        }
    );
    return rv;
}
