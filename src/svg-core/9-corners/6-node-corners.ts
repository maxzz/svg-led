import { type PathNode, type Point } from "../1-model/1-types";
import { type CornerKind, type CornerSpec, type CornerSubPath, CORNERS_ATTR, CORNERS_PATH_ATTR } from "./1-corner-types";
import { cornersByKey, fittedRadii, maxRadius, maxSharedRadius, subpathCorners } from "./3-corner-geometry";
import { type Fillet, liftFillets, recognizeFillets } from "./4-fillets";
import { editableSubpaths, liveCornerSubpaths } from "./5-live-corners";

/**
 * One corner of a path as the editor shows it: a corner anchor of the editable outline (sharp, or rounded live),
 * or a fillet already baked into the path data. Both have a sharp corner point and two sides.
 */
export type NodeCorner = {
    key: string;                 // "si:ai" for a corner anchor, "f:si:ai" for a baked fillet whose arc starts at anchor ai
    fillet: boolean;
    si: number;
    anchors: number[];           // anchors of the editable outline that make the corner: its own, or those of the arc
    at: Point;                   // the sharp corner point (path-local)
    u: Point;                    // unit directions of the sides, from `at` toward the previous and the next anchor
    v: Point;
    lu: number;                  // side lengths
    lv: number;
    cos: number;                 // cosine and sine of the angle between the sides
    sin: number;
    r: number;                   // radius set (a live corner) or measured (a fillet)
    drawn: number;               // radius drawn: no larger than the neighbors leave room for
    kind: CornerKind;
    limited: boolean;            // more radius was asked for than fits
    max: number;                 // largest radius the corner can draw on its own
};

export type CornerPatch = { r?: number; kind?: CornerKind; };

//---------------------------------------------------------------------------

/** Absolute tolerance for recognizing fillets in coordinates written at the precision of the path data */
function filletTolerance(d: string): number {
    let decimals = 0;
    for (const m of d.matchAll(/\.(\d+)/g)) {
        decimals = Math.max(decimals, m[1].length);
    }
    return 0.6 * 10 ** -Math.min(6, Math.max(1, decimals));
}

function editableSource(node: PathNode): string {
    return liveCornerSubpaths(node) ? node.attrs[CORNERS_PATH_ATTR] ?? node.d : node.d;
}

const cache = new Map<string, NodeCorner[]>();
const CACHE_LIMIT = 100;

/** The corners of a path, in anchor order */
export function nodeCorners(node: PathNode): NodeCorner[] {
    const key = `${node.d}\n${node.attrs[CORNERS_PATH_ATTR] ?? ''}\n${node.attrs[CORNERS_ATTR] ?? ''}`;
    let rv = cache.get(key);
    if (!rv) {
        rv = computeCorners(editableSubpaths(node), filletTolerance(editableSource(node)));
        if (cache.size >= CACHE_LIMIT) {
            cache.delete(cache.keys().next().value!);
        }
        cache.set(key, rv);
    }
    return rv;
}

function computeCorners(subs: CornerSubPath[], tol: number): NodeCorner[] {
    const corners = subpathCorners(subs);
    const radiusOf = specRadius(subs);
    const fitted = fittedRadii(corners, radiusOf);
    const rv: NodeCorner[] = corners.map((c, i) => {
        const spec = subs[c.si].anchors[c.ai].corner;
        const r = spec?.r ?? 0;
        return {
            key: c.key, fillet: false, si: c.si, anchors: [c.ai], at: c.at, u: c.u, v: c.v, lu: c.lu, lv: c.lv, cos: c.cos, sin: c.sin,
            r, drawn: fitted[i], kind: spec?.kind ?? 'round', limited: r - fitted[i] > 1e-6, max: maxRadius(c),
        };
    });
    for (const f of recognizeFillets(subs, tol)) {
        rv.push(filletCorner(f));
    }
    return rv.sort((a, b) => a.si - b.si || a.anchors[0] - b.anchors[0]);
}

function filletCorner(f: Fillet): NodeCorner {
    const max = (Math.min(f.lu, f.lv) / 2) * f.sin / (1 + f.cos);
    return {
        key: f.key, fillet: true, si: f.si, anchors: f.chain, at: f.at, u: f.u, v: f.v, lu: f.lu, lv: f.lv, cos: f.cos, sin: f.sin,
        r: f.r, drawn: f.r, kind: 'round', limited: false, max: Math.max(max, f.r),
    };
}

function specRadius(subs: readonly CornerSubPath[]): (key: string) => number {
    return (key) => {
        const [si, ai] = key.split(':').map(Number);
        return subs[si]?.anchors[ai]?.corner?.r ?? 0;
    };
}

//---------------------------------------------------------------------------

/**
 * The editable outline of a path ready for editing some of its corners: baked fillets among them become live corners
 * with their own radius, so the geometry does not change yet. `targets` are the anchor keys of the corners in `subs`,
 * `targetOf` maps each corner key asked for to its anchor key there, and `keyMap` tells where each old anchor key went.
 */
export type PreparedCorners = {
    subs: CornerSubPath[];
    targets: string[];
    targetOf: Map<string, string>;
    keyMap: Map<string, string>;
};

export function prepareCornerEdit(node: PathNode, keys: readonly string[]): PreparedCorners {
    const subs = editableSubpaths(node);
    const wanted = new Set(keys);
    const fillets = recognizeFillets(subs, filletTolerance(editableSource(node))).filter((f) => wanted.has(f.key));
    const lifted = liftFillets(subs, fillets.map((fillet) => ({ fillet, spec: { r: fillet.r, kind: 'round' } })));
    const targetOf = new Map(keys.map((k) => {
        const f = fillets.find((x) => x.key === k);
        return [k, f ? lifted.keyMap.get(`${f.si}:${f.start}`) ?? k : lifted.keyMap.get(k) ?? k];
    }));
    return { subs: lifted.subs, targets: [...new Set(targetOf.values())], targetOf, keyMap: lifted.keyMap };
}

/** Sets the radius and/or kind of the prepared corners; returns new subpaths */
export function patchCorners(prep: PreparedCorners, patch: CornerPatch, only?: readonly string[]): CornerSubPath[] {
    const subs = structuredClone(prep.subs);
    for (const key of only ?? prep.targets) {
        const [si, ai] = key.split(':').map(Number);
        const a = subs[si]?.anchors[ai];
        if (!a) {
            continue;
        }
        const spec: CornerSpec = { r: Math.max(0, patch.r ?? a.corner?.r ?? 0), kind: patch.kind ?? a.corner?.kind ?? 'round' };
        a.corner = spec;
    }
    return subs;
}

/** The largest radius corner `key` of the prepared outline draws while every target is set to the same radius */
export function preparedMaxRadius(prep: PreparedCorners, key: string): number {
    const corners = subpathCorners(prep.subs);
    const c = cornersByKey(corners).get(key);
    if (!c) {
        return 0;
    }
    const targets = new Set(prep.targets);
    return maxSharedRadius(c, corners, specRadius(prep.subs), (k) => targets.has(k));
}
