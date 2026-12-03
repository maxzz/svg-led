import { type Attrs, type Matrix, type PathNode, type SubPath } from "../1-model/1-types";
import { makeFmt } from "../3-serialize/1-format";
import { pathDataToSubpaths, subpathsToPathData } from "../5-anchors/1-path-anchors";
import { transformSubpaths } from "../5-anchors/2-anchor-ops";
import { transformPathData } from "../7-ops/1-transform-path";
import { type CornerAnchor, type CornerKind, type CornerSpec, type CornerSubPath, CORNERS_ATTR, CORNERS_PATH_ATTR, CORNER_ATTRS } from "./1-corner-types";
import { cutCorners, subpathCorners } from "./3-corner-geometry";

/**
 * A path with live corners keeps its rounded geometry in `d` and its sharp outline in editor-only attributes.
 * The attributes are trusted only while `d` is what they produce: anything that rewrites `d` without them
 * (the code editor, an older version, another tool) turns the path back into plain geometry.
 */

export function hasCornerAttrs(attrs: Attrs): boolean {
    return CORNERS_ATTR in attrs || CORNERS_PATH_ATTR in attrs;
}

/** Removes the live-corner attributes; the rounded `d` stays as plain geometry */
export function stripCornerAttrs(attrs: Attrs): void {
    for (const name of CORNER_ATTRS) {
        delete attrs[name];
    }
}

//---------------------------------------------------------------------------

const KIND_SUFFIX: Record<CornerKind, string> = { round: '', inverted: 'i', chamfer: 'c' };
const TOKEN = /^(\d*\.?\d+(?:e[-+]?\d+)?)([ic]?)$/i;

function parseCornerSpecs(text: string): (CornerSpec | undefined)[] | null {
    const tokens = text.trim().split(/[\s,]+/).filter(Boolean);
    const rv: (CornerSpec | undefined)[] = [];
    for (const token of tokens) {
        const m = TOKEN.exec(token);
        if (!m) {
            return null;
        }
        const r = Number(m[1]);
        const kind: CornerKind = m[2].toLowerCase() === 'i' ? 'inverted' : m[2].toLowerCase() === 'c' ? 'chamfer' : 'round';
        rv.push(r > 0 || kind !== 'round' ? { r, kind } : undefined);
    }
    return rv;
}

function formatCornerSpecs(specs: readonly (CornerSpec | undefined)[], fmt: (n: number) => string): string {
    return specs.map((s) => (s ? `${fmt(s.r)}${KIND_SUFFIX[s.kind]}` : '0')).join(' ');
}

function anchorCount(subs: readonly SubPath[]): number {
    return subs.reduce((n, s) => n + s.anchors.length, 0);
}

/** The most digits after the decimal point among the numbers of the path data; an exponent counts as many */
function maxDecimals(d: string): number {
    if (/\de/i.test(d)) {
        return 9;
    }
    let rv = 0;
    for (const m of d.matchAll(/\.(\d+)/g)) {
        rv = Math.max(rv, m[1].length);
    }
    return rv;
}

//---------------------------------------------------------------------------

const cache = new Map<string, CornerSubPath[] | null>();
const CACHE_LIMIT = 200;

/** The sharp outline of a path with live corners, each anchor with its rounding; null when the path has none or `d` no longer matches */
export function liveCornerSubpaths(node: PathNode): CornerSubPath[] | null {
    const radii = node.attrs[CORNERS_ATTR];
    const base = node.attrs[CORNERS_PATH_ATTR];
    if (radii === undefined || base === undefined) {
        return null;
    }
    const key = `${node.d}\n${base}\n${radii}`;
    let rv = cache.get(key);
    if (rv === undefined) {
        rv = validate(node.d, base, radii);
        if (cache.size >= CACHE_LIMIT) {
            cache.delete(cache.keys().next().value!);
        }
        cache.set(key, rv);
    }
    return rv && structuredClone(rv);
}

function validate(d: string, base: string, radii: string): CornerSubPath[] | null {
    const specs = parseCornerSpecs(radii);
    const subs = pathDataToSubpaths(base) as CornerSubPath[];
    if (!specs || !subs.length || anchorCount(subs) !== specs.length) {
        return null;
    }
    attachSpecs(subs, specs);
    // `d` was written from this outline at some precision; its own digits bound the rounding
    const expected = pathDataToSubpaths(subpathsToPathData(cutCorners(subs).subs, 9));
    const tol = 0.5 * 10 ** -maxDecimals(d) + 1e-6;
    return sameGeometry(expected, pathDataToSubpaths(d), tol) ? subs : null;
}

function attachSpecs(subs: CornerSubPath[], specs: readonly (CornerSpec | undefined)[]): void {
    let i = 0;
    for (const s of subs) {
        for (const a of s.anchors) {
            const spec = specs[i++];
            if (spec) {
                a.corner = { ...spec };
            } else {
                delete a.corner;
            }
        }
    }
}

function sameGeometry(a: readonly SubPath[], b: readonly SubPath[], tol: number): boolean {
    if (a.length !== b.length) {
        return false;
    }
    const near = (p: { x: number; y: number; }, q: { x: number; y: number; }) => Math.abs(p.x - q.x) <= tol && Math.abs(p.y - q.y) <= tol;
    return a.every((sa, i) => {
        const sb = b[i];
        return sa.closed === sb.closed && sa.anchors.length === sb.anchors.length && sa.anchors.every((pa, j) => {
            const pb = sb.anchors[j];
            return near(pa, pb) && near(pa.in ?? pa, pb.in ?? pb) && near(pa.out ?? pa, pb.out ?? pb);
        });
    });
}

//---------------------------------------------------------------------------

/** What Direct selection edits: the sharp outline of a path with live corners, otherwise the anchors of `d` */
export function editableSubpaths(node: PathNode): CornerSubPath[] {
    return liveCornerSubpaths(node) ?? pathDataToSubpaths(node.d);
}

/** True when the path has live corners that match its geometry */
export function hasLiveCorners(node: PathNode): boolean {
    return liveCornerSubpaths(node) !== null;
}

/**
 * Writes edited anchors back to the path (a Valtio proxy or a plain node). Anchors that carry a rounding make it a path with
 * live corners: `d` gets the rounded geometry and the attributes the sharp outline; without any, the anchors become `d` itself.
 * A rounding left on an anchor that is no longer a corner (made smooth, or straightened) is dropped.
 */
export function writeEditablePath(node: PathNode, subs: readonly SubPath[], precision: number): void {
    const fmt = makeFmt(precision);
    const corners = new Set(subpathCorners(subs).map((c) => c.key));
    const specs: (CornerSpec | undefined)[] = [];
    subs.forEach((s, si) => s.anchors.forEach((a, ai) => {
        const spec = (a as CornerAnchor).corner;
        const r = spec ? Math.max(0, Number(fmt(spec.r))) : 0;
        specs.push(spec && corners.has(`${si}:${ai}`) && (r > 0 || spec.kind !== 'round') ? { r, kind: spec.kind } : undefined);
    }));

    const sharp = subpathsToPathData(subs, precision);
    if (!specs.some(Boolean)) {
        node.d = sharp;
        stripCornerAttrs(node.attrs);
        return;
    }

    // The rounded geometry is cut from the outline as written, so reading the attributes back gives the same `d`
    let outline = pathDataToSubpaths(sharp) as CornerSubPath[];
    if (anchorCount(outline) !== specs.length) {
        outline = structuredClone(subs) as CornerSubPath[];
    }
    attachSpecs(outline, specs);
    node.d = subpathsToPathData(cutCorners(outline).subs, precision);
    node.attrs[CORNERS_ATTR] = formatCornerSpecs(specs, fmt);
    node.attrs[CORNERS_PATH_ATTR] = sharp;
}

/**
 * Turns live corners into plain geometry: `d` keeps the rounded shape and the attributes go.
 * Returns where each anchor of the sharp outline went (a cut corner becomes two anchors), or null when the path had no live corners.
 */
export function expandLiveCorners(node: PathNode): Map<string, string[]> | null {
    const live = liveCornerSubpaths(node);
    const hadAttrs = hasCornerAttrs(node.attrs);
    stripCornerAttrs(node.attrs);
    if (!live) {
        return hadAttrs ? new Map() : null;
    }
    const keyMap = new Map<string, string[]>();
    cutCorners(live).sources.forEach((from, si) => from.forEach((ai, drawnAi) => {
        const key = `${si}:${ai}`;
        keyMap.set(key, [...(keyMap.get(key) ?? []), `${si}:${drawnAi}`]);
    }));
    return keyMap;
}

/**
 * A path with live corner attributes transformed by `m`: the sharp outline moves, the radii scale by the mean scale and the corners
 * are cut again, so they stay circular under any scale. Stale attributes are dropped. Undefined for a path without the attributes.
 */
export function transformLiveCornersPath(node: PathNode, m: Matrix, precision: number): PathNode | undefined {
    if (!hasCornerAttrs(node.attrs)) {
        return;
    }
    const rv = structuredClone(node);
    const live = liveCornerSubpaths(node);
    if (!live) {
        stripCornerAttrs(rv.attrs);
        rv.d = transformPathData(node.d, m, precision);
        return rv;
    }
    transformSubpaths(live, m);
    const scale = Math.sqrt(Math.abs(m[0] * m[3] - m[1] * m[2]));
    for (const s of live) {
        for (const a of s.anchors) {
            a.corner && (a.corner.r *= scale);
        }
    }
    writeEditablePath(rv, live, precision);
    return rv;
}
