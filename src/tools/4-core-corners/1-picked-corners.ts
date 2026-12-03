import { type Matrix, type NodeCorner, type PathNode, type SvgDoc, findNode, nodeCorners, nodeCtm } from "@/svg-core";
import { ToolId, anchorsOfNode } from "@/store/4-editor";

/** The corners of one selected path, and which of them an edit changes */
export type PathCorners = {
    nodeId: string;
    node: PathNode;              // snapshot
    ctm: Matrix;                 // path-local -> document
    corners: NodeCorner[];
    picked: ReadonlySet<string>; // corner keys
};

/** Corner keys an edit changes, by path id */
export type CornerTargets = Map<string, string[]>;

/** Tools that show corner widgets and edit corners */
export function editsCorners(tool: ToolId): boolean {
    return tool === ToolId.points || tool === ToolId.select;
}

/**
 * Corners of the selected paths. Direct selection picks the corners that hold a selected anchor,
 * and every corner of a path none of whose anchors is selected; the Selection tool picks every corner.
 */
export function selectedPathCorners(doc: SvgDoc, tool: ToolId, selection: readonly string[], selectedAnchors: readonly string[]): PathCorners[] {
    const rv: PathCorners[] = [];
    for (const nodeId of selection) {
        const loc = findNode(doc, nodeId);
        if (loc?.node.kind !== 'path') {
            continue;
        }
        const corners = nodeCorners(loc.node);
        if (!corners.length) {
            continue;
        }
        const anchors = tool === ToolId.points ? anchorsOfNode(selectedAnchors, nodeId) : new Set<string>();
        const picked = new Set(
            corners.filter((c) => !anchors.size || c.anchors.some((ai) => anchors.has(`${c.si}:${ai}`))).map((c) => c.key)
        );
        rv.push({ nodeId, node: loc.node, ctm: nodeCtm(loc), corners, picked });
    }
    return rv;
}

export function pickedTargets(paths: readonly PathCorners[]): CornerTargets {
    const rv: CornerTargets = new Map();
    for (const p of paths) {
        p.picked.size && rv.set(p.nodeId, [...p.picked]);
    }
    return rv;
}

/** The picked corners of the paths, flattened */
export function pickedCorners(paths: readonly PathCorners[]): NodeCorner[] {
    return paths.flatMap((p) => p.corners.filter((c) => p.picked.has(c.key)));
}

/** Anchor keys (see nodeAnchorKey) that make the corner: its own anchor, or the anchors of a baked arc */
export function cornerAnchorKeys(corner: NodeCorner): string[] {
    return corner.anchors.map((ai) => `${corner.si}:${ai}`);
}
