import { type Point, type SubPath } from "../1-model/1-types";
import { type Cubic, cubicPoint } from "../4-geometry/2-bezier";
import { type CornerAnchor, type CornerSpec, type CornerSubPath } from "./1-corner-types";
import { MAX_CORNER_ANGLE_DEG, unit } from "./3-corner-geometry";

/**
 * Rounded corners that are already part of the path data (drawn by another editor, an icon set, or expanded here):
 * a circular arc, of one or more cubic segments, between two straight sides that run into it smoothly.
 * The sharp corner is where the two sides would meet, so a fillet can be turned back into a live corner.
 */
export type Fillet = {
    key: string;                 // "f:si:start"
    si: number;
    start: number;               // first anchor of the arc, the end of the straight side before it
    end: number;                 // last anchor of the arc, the start of the straight side after it
    chain: number[];             // anchor indices from `start` to `end`
    at: Point;                   // where the straight sides would meet
    u: Point;                    // unit direction from `at` back along the side before the arc
    v: Point;                    // unit direction from `at` along the side after the arc
    lu: number;                  // from `at` to the anchors before and after the arc
    lv: number;
    r: number;                   // radius of the arc
    cos: number;                 // cosine and sine of the angle between the sides
    sin: number;
};

/** An arc of a corner turns less than 180°, so a few cubics are enough (arcs from path data are split at 90°) */
const MAX_ARC_SEGMENTS = 3;
/** Relative tolerance on the radius and the setbacks */
const REL_TOL = 0.02;

const COS_MAX = Math.cos((MAX_CORNER_ANGLE_DEG * Math.PI) / 180);

/**
 * The fillets of the subpaths, in anchor order. `absTol` is the absolute tolerance in path units,
 * so coordinates rounded to the document precision still match.
 */
export function recognizeFillets(subs: readonly SubPath[], absTol: number): Fillet[] {
    const rv: Fillet[] = [];
    subs.forEach((sub, si) => {
        const used = new Set<number>();
        for (let i = 0; i < sub.anchors.length; i++) {
            if (used.has(i)) {
                continue;
            }
            const f = filletFrom(sub, si, i, absTol);
            if (f) {
                rv.push(f);
                f.chain.forEach((k) => used.add(k));
            }
        }
    });
    return rv;
}

function filletFrom(sub: SubPath, si: number, i: number, absTol: number): Fillet | null {
    const n = sub.anchors.length;
    const { closed, anchors } = sub;
    if (n < (closed ? 3 : 4) || (!closed && i < 1)) {
        return null;
    }
    const at = (k: number) => (closed ? ((k % n) + n) % n : k);

    const pi = at(i - 1);
    const A = anchors[i];
    const P = anchors[pi];
    if (A.in || P.out || !A.out) {
        return null; // a straight side runs into a curve here
    }

    const chain = [i];
    let j = i;
    for (let seg = 0; seg < MAX_ARC_SEGMENTS; seg++) {
        const k = at(j + 1);
        if (k >= n || k === i || k === pi) {
            return null;
        }
        const B = anchors[k];
        if (!B.in) {
            return null;
        }
        chain.push(k);
        if (B.out) {
            j = k; // the arc goes on through a smooth anchor
            continue;
        }
        const ni = at(k + 1);
        if (ni >= n || chain.includes(ni)) {
            return null;
        }
        const N = anchors[ni];
        return N.in ? null : measureArc(sub, si, chain, P, N, absTol);
    }
    return null;
}

/** The fillet when the chain of segments is an arc of a circle tangent to the straight sides around it */
function measureArc(sub: SubPath, si: number, chain: number[], P: Point, N: Point, absTol: number): Fillet | null {
    const A = sub.anchors[chain[0]];
    const B = sub.anchors[chain[chain.length - 1]];
    const tA = unit({ x: A.out!.x - A.x, y: A.out!.y - A.y });
    const tB = unit({ x: B.x - B.in!.x, y: B.y - B.in!.y });
    if (!tA || !tB || !runsInto(P, A, tA, absTol) || !runsInto(B, N, tB, absTol)) {
        return null;
    }

    // The tangent lines meet ahead of both ends: A + tA * s1 = B - tB * s2
    const cross = tA.x * tB.y - tA.y * tB.x;
    if (Math.abs(cross) < 1e-6) {
        return null;
    }
    const w = { x: B.x - A.x, y: B.y - A.y };
    const s1 = (w.x * tB.y - w.y * tB.x) / cross;
    const s2 = (tA.x * w.y - tA.y * w.x) / cross;
    if (!(s1 > absTol && s2 > absTol) || Math.abs(s1 - s2) > REL_TOL * Math.max(s1, s2) + absTol) {
        return null;
    }

    const u = { x: -tA.x, y: -tA.y };
    const v = tB;
    const cos = u.x * v.x + u.y * v.y;
    const sin = Math.abs(cross);
    if (cos < COS_MAX) {
        return null;
    }
    const s = (s1 + s2) / 2;
    const corner = { x: (A.x + tA.x * s1 + B.x - tB.x * s2) / 2, y: (A.y + tA.y * s1 + B.y - tB.y * s2) / 2 };
    const r = (s * sin) / (1 + cos);

    // The arc's center is on the bisector, r / sin(angle / 2) from the corner
    const bis = unit({ x: u.x + v.x, y: u.y + v.y });
    if (!bis || !(r > absTol)) {
        return null;
    }
    const halfSin = Math.sqrt(Math.max(0, (1 - cos) / 2));
    const center = { x: corner.x + (bis.x * r) / halfSin, y: corner.y + (bis.y * r) / halfSin };
    const tol = REL_TOL * r + absTol;
    for (let k = 0; k + 1 < chain.length; k++) {
        const a = sub.anchors[chain[k]];
        const b = sub.anchors[chain[k + 1]];
        const c: Cubic = [a, a.out ?? a, b.in ?? b, b];
        for (const t of [0, 0.25, 0.5, 0.75, 1]) {
            const p = cubicPoint(c, t);
            if (Math.abs(Math.hypot(p.x - center.x, p.y - center.y) - r) > tol) {
                return null;
            }
        }
    }

    return {
        key: `f:${si}:${chain[0]}`, si, start: chain[0], end: chain[chain.length - 1], chain, at: corner, u, v,
        lu: Math.hypot(P.x - corner.x, P.y - corner.y), lv: Math.hypot(N.x - corner.x, N.y - corner.y), r, cos, sin,
    };
}

/** A straight side from `p` to `q` arrives at `q` heading along `t` (a side shorter than the tolerance has no direction to check) */
function runsInto(p: Point, q: Point, t: Point, absTol: number): boolean {
    const len = Math.hypot(q.x - p.x, q.y - p.y);
    if (len <= absTol) {
        return true;
    }
    const dx = (q.x - p.x) / len;
    const dy = (q.y - p.y) / len;
    return dx * t.x + dy * t.y > 0 && Math.abs(dx * t.y - dy * t.x) <= 0.02 + absTol / len;
}

//---------------------------------------------------------------------------

/**
 * Replaces each fillet by one anchor at its sharp corner, rounded with `spec`; the geometry is unchanged when `spec` has the arc's radius.
 * Returns the new subpaths and where each old anchor key went (the anchors of an arc all go to its corner).
 */
export function liftFillets(subs: readonly CornerSubPath[], lifts: readonly { fillet: Fillet; spec: CornerSpec; }[]): { subs: CornerSubPath[]; keyMap: Map<string, string>; } {
    const keyMap = new Map<string, string>();
    const rv = subs.map((sub, si) => {
        const mine = lifts.filter((l) => l.fillet.si === si);
        if (!mine.length) {
            return structuredClone(sub);
        }
        const starts = new Map(mine.map((l) => [l.fillet.start, l]));
        const inside = new Map<number, number>(); // anchor of an arc -> its start
        for (const { fillet } of mine) {
            fillet.chain.forEach((k) => inside.set(k, fillet.start));
        }

        const anchors: CornerAnchor[] = [];
        const placed = new Map<number, number>(); // old index -> new index
        sub.anchors.forEach((a, ai) => {
            const lift = starts.get(ai);
            if (lift) {
                placed.set(ai, anchors.length);
                anchors.push({ x: lift.fillet.at.x, y: lift.fillet.at.y, kind: 'corner', corner: { ...lift.spec } });
            } else if (!inside.has(ai)) {
                placed.set(ai, anchors.length);
                anchors.push(structuredClone(a));
            }
        });
        sub.anchors.forEach((_, ai) => {
            const to = placed.get(inside.get(ai) ?? ai);
            to !== undefined && keyMap.set(`${si}:${ai}`, `${si}:${to}`);
        });
        return { anchors, closed: sub.closed };
    });
    return { subs: rv, keyMap };
}
