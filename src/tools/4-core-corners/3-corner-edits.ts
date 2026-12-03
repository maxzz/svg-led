import { snapshot } from "valtio";
import { type CornerPatch, type PathNode, type PreparedCorners, expandLiveCorners, findNode, hasCornerAttrs, matrixScale, nodeCtm, patchCorners, prepareCornerEdit, writeEditablePath } from "@/svg-core";
import { cloneNode, docPrecision, docState } from "@/store/3-document";
import { nodeAnchorKey, splitNodeAnchorKey } from "@/store/4-editor";
import { type CornerTargets } from "./1-picked-corners";

/** Where the anchor keys of each edited path went: baked fillets turned into live corners become one anchor, expanded corners two */
export type AnchorKeyMaps = Map<string, ReadonlyMap<string, string | readonly string[]>>;

/** Copies of the target paths as they are now, for gestures and the dialog that rewrite them from the start on every change */
export function captureCornerOriginals(targets: CornerTargets): Map<string, PathNode> {
    const rv = new Map<string, PathNode>();
    for (const nodeId of targets.keys()) {
        const node = cloneNode(nodeId);
        node?.kind === 'path' && rv.set(nodeId, node);
    }
    return rv;
}

/** Prepares each target path for editing its corners (see prepareCornerEdit) */
export function prepareTargets(targets: CornerTargets, originals?: ReadonlyMap<string, PathNode>): Map<string, PreparedCorners> {
    const rv = new Map<string, PreparedCorners>();
    for (const [nodeId, keys] of targets) {
        const node = originals?.get(nodeId) ?? currentPath(nodeId);
        node && rv.set(nodeId, prepareCornerEdit(node, keys));
    }
    return rv;
}

/**
 * Writes the patch to the prepared corners of each path. `radiusOf` gives a path its own radius when the patch radius is in
 * another path's units. No history commit. Returns where the anchor keys went.
 */
export function writePreparedCorners(preps: ReadonlyMap<string, PreparedCorners>, patch: CornerPatch, radiusOf?: (nodeId: string) => number): AnchorKeyMaps {
    const precision = docPrecision();
    const rv: AnchorKeyMaps = new Map();
    for (const [nodeId, prep] of preps) {
        const loc = findNode(docState.doc, nodeId);
        if (loc?.node.kind !== 'path') {
            continue;
        }
        const r = radiusOf ? radiusOf(nodeId) : patch.r;
        writeEditablePath(loc.node, patchCorners(prep, { ...patch, r }), precision);
        rv.set(nodeId, prep.keyMap);
    }
    return rv;
}

/** Sets the radius and/or kind of the target corners from the document as it is now. No history commit. */
export function applyCornerPatch(targets: CornerTargets, patch: CornerPatch): AnchorKeyMaps {
    return writePreparedCorners(prepareTargets(targets), patch);
}

/** Path-local radius of `nodeId` for a radius given in the units of `fromNodeId`, so paths with different transforms round alike */
export function radiusInPath(r: number, fromNodeId: string, nodeId: string): number {
    if (fromNodeId === nodeId) {
        return r;
    }
    const from = findNode(docState.doc, fromNodeId);
    const to = findNode(docState.doc, nodeId);
    return from && to ? (r * matrixScale(nodeCtm(from))) / matrixScale(nodeCtm(to)) : r;
}

/** Turns the live corners of the paths into plain geometry. No history commit. */
export function expandPathCorners(nodeIds: readonly string[]): AnchorKeyMaps {
    const rv: AnchorKeyMaps = new Map();
    for (const nodeId of nodeIds) {
        const loc = findNode(docState.doc, nodeId);
        if (loc?.node.kind !== 'path' || !hasCornerAttrs(loc.node.attrs)) {
            continue;
        }
        const keyMap = expandLiveCorners(loc.node);
        keyMap && rv.set(nodeId, keyMap);
    }
    return rv;
}

/** Selected anchor keys (see nodeAnchorKey) after corner edits moved the anchors of some paths */
export function remapAnchorKeys(selected: readonly string[], maps: AnchorKeyMaps): string[] {
    const rv = new Set<string>();
    for (const full of selected) {
        const [nodeId, key] = splitNodeAnchorKey(full);
        const to = maps.get(nodeId)?.get(key);
        if (to === undefined) {
            rv.add(full);
        } else {
            for (const k of typeof to === 'string' ? [to] : to) {
                rv.add(nodeAnchorKey(nodeId, k));
            }
        }
    }
    return [...rv];
}

function currentPath(nodeId: string): PathNode | undefined {
    const loc = findNode(docState.doc, nodeId);
    return loc?.node.kind === 'path' ? structuredClone(snapshot(loc.node) as PathNode) : undefined;
}
