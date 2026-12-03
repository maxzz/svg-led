import { type Getter, type Setter } from "jotai";
import { type Matrix, type NodeCorner, type PathNode, type Point, type PreparedCorners, applyMatrix, fmtNum, invert, nextCornerKind, preparedMaxRadius } from "@/svg-core";
import { commitHistory, docPrecision, restoreOriginals } from "@/store/3-document";
import { ToolId, activeToolIdAtom, nodeAnchorKey, selectedAnchorsAtom, viewportAtom } from "@/store/4-editor";
import { type ToolPointerEvent } from "../9-types-tool-def";
import { MODIFIERS, isMod } from "../tool-2-select/8-definition-of-modifiers";
import { pastThreshold } from "../0-shared/3-move-gesture";
import { type CornerTargets, cornerAnchorKeys, pickedTargets } from "./1-picked-corners";
import { cornerBisector, pathScale, radiusAtWidgetDistance, widgetDistance } from "./2-corner-widgets";
import { applyCornerPatch, captureCornerOriginals, prepareTargets, radiusInPath, writePreparedCorners } from "./3-corner-edits";
import { remapSelectedAnchorsAtom } from "./4-corner-actions";
import { openCornersDialogAtom } from "./5-corners-dialog-session";
import { cornerDraggingAtom, cornerReadoutAtom, selectedPathCornersAtom } from "./a-corner-atoms";

/**
 * Pressing a corner widget, shared by the Selection and Direct selection tools. Dragging moves the widget along the bisector of
 * its corner and sets the radius of the corners it edits: the picked corners, or the pressed one alone when it is not picked.
 * A click picks the pressed corner (Shift adds or removes it), Alt+click changes the kind, and a double-click opens the Corners dialog.
 */
type WidgetGesture = {
    nodeId: string;
    corner: NodeCorner;
    picked: boolean;
    targets: CornerTargets;
    originals: Map<string, PathNode>;
    preps: Map<string, PreparedCorners> | null;  // prepared on the first move
    inv: Matrix;                 // document -> path-local
    scale: number;               // screen pixels per path unit
    startScreen: Point;
    startAlong: number;          // pointer along the bisector at the press, path units
    startDist: number;           // widget along the bisector at the press
    max: number;                 // largest radius the pressed corner can draw with the others
    moved: boolean;
    toggle: boolean;             // Direct selection: a click adds the corner to the picks or removes it
    cycleKind: boolean;          // a click changes the kind
};

let gesture: WidgetGesture | null = null;
/** The press of a double-click opened the dialog; its release belongs to it too */
let dialogPress = false;

/** Starts a widget gesture when the press is on a corner widget; returns true when the press is taken */
export function cornerPointerDown(get: Getter, set: Setter, e: ToolPointerEvent): boolean {
    if (e.target.type !== 'corner') {
        return false;
    }
    const { nodeId, key } = e.target;
    const paths = get(selectedPathCornersAtom);
    const path = paths.find((p) => p.nodeId === nodeId);
    const corner = path?.corners.find((c) => c.key === key);
    if (!path || !corner) {
        return false;
    }

    const picked = path.picked.has(key);
    const targets: CornerTargets = picked ? pickedTargets(paths) : new Map([[nodeId, [key]]]);
    if (e.clickCount >= 2) {
        dialogPress = true;
        set(openCornersDialogAtom, targets);
        return true;
    }

    const inv = invert(path.ctm);
    const scale = pathScale(path.ctm, get(viewportAtom));
    const points = get(activeToolIdAtom) === ToolId.points;
    gesture = {
        nodeId, corner, picked, targets, originals: captureCornerOriginals(targets), preps: null, inv, scale,
        startScreen: e.screen, startAlong: along(corner, applyMatrix(inv, e.doc)), startDist: widgetDistance(corner, scale),
        max: corner.max, moved: false,
        toggle: points && isMod(e, MODIFIERS.points.toggleAnchor),
        cycleKind: isMod(e, points ? MODIFIERS.points.cornerKind : MODIFIERS.select.cornerKind),
    };
    set(cornerDraggingAtom, true);
    return true;
}

/** Returns true while a widget gesture owns the pointer */
export function cornerPointerMove(get: Getter, set: Setter, e: ToolPointerEvent): boolean {
    const g = gesture;
    if (!g) {
        return false;
    }
    if (!g.moved && !pastThreshold(g.startScreen, e.screen)) {
        return true;
    }
    if (!g.preps) {
        g.preps = prepareTargets(g.targets, g.originals);
        const prep = g.preps.get(g.nodeId);
        const key = prep?.targetOf.get(g.corner.key);
        g.max = prep && key ? preparedMaxRadius(prep, key) : g.corner.max;
    }
    g.moved = true;

    const dist = g.startDist + along(g.corner, applyMatrix(g.inv, e.doc)) - g.startAlong;
    const raw = Math.min(g.max, Math.max(0, radiusAtWidgetDistance(g.corner, dist, g.scale)));
    const precision = docPrecision();
    const r = Number(fmtNum(raw, precision));
    writePreparedCorners(g.preps, {}, (nodeId) => Number(fmtNum(radiusInPath(r, g.nodeId, nodeId), precision)));

    const limited = g.max - raw < 1e-6 && g.max > 0;
    set(cornerReadoutAtom, { x: e.screen.x, y: e.screen.y, label: `R ${fmtNum(r, precision)}${limited ? ' (max)' : ''}` });
    return true;
}

/** Ends a widget gesture; returns true when there was one */
export function cornerPointerUp(get: Getter, set: Setter): boolean {
    if (dialogPress) {
        dialogPress = false;
        return true;
    }
    const g = gesture;
    if (!g) {
        return false;
    }
    gesture = null;
    set(cornerDraggingAtom, false);
    set(cornerReadoutAtom, null);

    if (g.moved && g.preps) {
        const maps = new Map([...g.preps].map(([nodeId, prep]) => [nodeId, prep.keyMap]));
        set(remapSelectedAnchorsAtom, maps);
        if (!g.picked) {
            const key = g.preps.get(g.nodeId)?.targetOf.get(g.corner.key);
            key && selectCornerAnchors(get, set, g.nodeId, [key], false);
        }
        commitHistory();
        return true;
    }

    if (g.cycleKind) {
        set(remapSelectedAnchorsAtom, applyCornerPatch(g.targets, { kind: nextCornerKind(g.corner.kind) }));
        commitHistory();
        return true;
    }

    // A plain click on a picked widget keeps the picks, so a double-click opens the dialog on all of them
    if (get(activeToolIdAtom) === ToolId.points && (!g.picked || g.toggle)) {
        selectCornerAnchors(get, set, g.nodeId, cornerAnchorKeys(g.corner), g.toggle);
    }
    return true;
}

/** Drops a gesture that did not finish (the tool changed mid-drag): the paths go back to how they were */
export function cancelCornerGesture(set: Setter): void {
    dialogPress = false;
    if (!gesture) {
        return;
    }
    gesture.moved && restoreOriginals(gesture.originals);
    gesture = null;
    set(cornerDraggingAtom, false);
    set(cornerReadoutAtom, null);
}

//---------------------------------------------------------------------------

/** Distance of a path-local point along the bisector of the corner, from its corner point */
function along(c: NodeCorner, p: Point): number {
    const b = cornerBisector(c);
    return (p.x - c.at.x) * b.x + (p.y - c.at.y) * b.y;
}

/** Selects the anchors of a corner; `toggle` adds them, or removes them when they are all selected */
function selectCornerAnchors(get: Getter, set: Setter, nodeId: string, keys: readonly string[], toggle: boolean): void {
    const full = keys.map((k) => nodeAnchorKey(nodeId, k));
    const cur = get(selectedAnchorsAtom);
    if (!toggle) {
        set(selectedAnchorsAtom, full);
        return;
    }
    const all = full.every((k) => cur.includes(k));
    set(selectedAnchorsAtom, all ? cur.filter((k) => !full.includes(k)) : [...new Set([...cur, ...full])]);
}
