import { type Anchor, type Point, type SubPath } from "../1-model/1-types";
import { type Cubic, KAPPA, cubicPoint } from "../4-geometry/2-bezier";
import { inferAnchorKind, samePoint } from "../5-anchors/1-path-anchors";
import { type CornerAnchor, type CornerKind, type CornerSubPath } from "./1-corner-types";
import { cubicDerivative, cubicLength, cubicTAtLength, subCubic } from "./2-cubic-length";

/**
 * Live corners on any path, after vectorcraft (crates/geom/src/corners.rs): the anchors where two sides, straight or curved,
 * meet at an angle, and the path with those corners cut round, inverted round or chamfered. A curved side is trimmed
 * along its own length, so what the cut leaves of it still follows the original curve.
 */

const EPS = 1e-9;

/** Sides that meet straighter than this make no corner (Illustrator hides its corner widgets above 177°) */
export const MAX_CORNER_ANGLE_DEG = 177;
/** Sides folded back closer than this make no corner */
const MIN_CORNER_ANGLE_DEG = 0.5;

const COS_MAX = Math.cos((MAX_CORNER_ANGLE_DEG * Math.PI) / 180);
const COS_MIN = Math.cos((MIN_CORNER_ANGLE_DEG * Math.PI) / 180);

//---------------------------------------------------------------------------
// Sides

/** A side of a corner: the segment from the corner's anchor to its neighbor, as a cubic leaving the corner */
export type CornerSide = {
    curve: Cubic;
    straight: boolean;           // no handles: a line
    length: number;              // along the curve
};

function makeSide(a: Anchor, handle: Point | undefined, otherHandle: Point | undefined, other: Anchor): CornerSide {
    const p0 = { x: a.x, y: a.y };
    const p3 = { x: other.x, y: other.y };
    const straight = !handle && !otherHandle;
    const curve: Cubic = [p0, handle ?? p0, otherHandle ?? p3, p3];
    return { curve, straight, length: straight ? Math.hypot(p3.x - p0.x, p3.y - p0.y) : cubicLength(curve) };
}

/** Unit direction the side leaves the corner in: toward its first control point that is not on the corner */
function sideDirection(side: CornerSide): Point | null {
    const [p0, ...rest] = side.curve;
    for (const q of rest) {
        const d = unit({ x: q.x - p0.x, y: q.y - p0.y });
        if (d) {
            return d;
        }
    }
    return null;
}

/** The parameter `s` along the side from the corner, the point there, and the direction the side runs on in, away from the corner */
function sideAt(side: CornerSide, s: number, dir: Point): { t: number; p: Point; d: Point; } {
    const [p0, , , p3] = side.curve;
    if (side.straight) {
        const t = side.length > EPS ? Math.min(1, Math.max(0, s / side.length)) : 0;
        return { t, p: { x: p0.x + (p3.x - p0.x) * t, y: p0.y + (p3.y - p0.y) * t }, d: dir };
    }
    const t = cubicTAtLength(side.curve, s, side.length);
    return { t, p: cubicPoint(side.curve, t), d: unit(cubicDerivative(side.curve, t)) ?? dir };
}

//---------------------------------------------------------------------------
// Corners

/** An anchor that is not smooth where two sides with length meet at an angle; the end of an open subpath is no corner */
export type Corner = {
    key: string;                 // anchor key "si:ai"
    si: number;
    ai: number;
    at: Point;                   // where the sides meet
    u: Point;                    // unit direction the side toward the previous anchor leaves the corner in
    v: Point;                    // unit direction the side toward the next anchor leaves the corner in
    lu: number;                  // side lengths, along the curves
    lv: number;
    sideU: CornerSide;
    sideV: CornerSide;
    before: string;              // anchor keys at the other ends of the sides
    after: string;
    cos: number;                 // cosine and sine of the angle between the sides
    sin: number;
};

export function cornerAt(sub: SubPath, si: number, ai: number): Corner | null {
    const n = sub.anchors.length;
    if (n < 2 || (!sub.closed && (ai === 0 || ai === n - 1))) {
        return null;
    }
    const prevAi = (ai - 1 + n) % n;
    const nextAi = (ai + 1) % n;
    if (prevAi === ai || nextAi === ai) {
        return null;
    }
    const a = sub.anchors[ai];
    if (a.kind === 'smooth') {
        return null;
    }
    const prev = sub.anchors[prevAi];
    const next = sub.anchors[nextAi];
    const sideU = makeSide(a, a.in, prev.out, prev);
    const sideV = makeSide(a, a.out, next.in, next);
    const u = sideDirection(sideU);
    const v = sideDirection(sideV);
    if (!u || !v || !(sideU.length > EPS && sideV.length > EPS) || !Number.isFinite(sideU.length + sideV.length)) {
        return null;
    }
    const cos = u.x * v.x + u.y * v.y;
    const sin = Math.abs(u.x * v.y - u.y * v.x);
    if (cos < COS_MAX || cos > COS_MIN || sin < 1e-9) {
        return null;
    }
    return {
        key: `${si}:${ai}`, si, ai, at: { x: a.x, y: a.y }, u, v, lu: sideU.length, lv: sideV.length, sideU, sideV,
        before: `${si}:${prevAi}`, after: `${si}:${nextAi}`, cos, sin,
    };
}

/** The corners of the subpaths, in anchor order */
export function subpathCorners(subs: readonly SubPath[]): Corner[] {
    const rv: Corner[] = [];
    subs.forEach((sub, si) => sub.anchors.forEach((_, ai) => {
        const c = cornerAt(sub, si, ai);
        c && rv.push(c);
    }));
    return rv;
}

/** The angle between the sides of the corner, in degrees (90 at a rectangle's corners) */
/*for-test-only*/export function cornerAngleDeg(c: { cos: number; sin: number; }): number {
    return (Math.atan2(c.sin, c.cos) * 180) / Math.PI;
}

/** How far from the corner a round cut of radius `r` meets each side: r / tan(angle / 2) */
/*for-test-only*/export function setback(c: { cos: number; sin: number; }, r: number): number {
    return (r * (1 + c.cos)) / c.sin;
}

/** The radius of a round cut that meets each side `s` from the corner (the inverse of `setback`) */
export function radiusAtSetback(c: { cos: number; sin: number; }, s: number): number {
    return (s * c.sin) / (1 + c.cos);
}

/** The largest radius the corner draws whatever its neighbors do: its cut reaches halfway along the shorter side */
export function maxRadius(c: Corner): number {
    return radiusAtSetback(c, Math.min(c.lu, c.lv) / 2);
}

/**
 * The largest radius the corner draws when the cuts of the corners at the other ends of its sides reach `before` along side u
 * and `after` along side v: halfway along a side, or further, up to where the other end's cut begins.
 */
export function maxRadiusBeside(c: Corner, before: number, after: number): number {
    const room = (len: number, other: number) => Math.max(len - Math.max(0, other), len / 2);
    return radiusAtSetback(c, Math.min(room(c.lu, before), room(c.lv, after)));
}

export type CornerRadii = (key: string) => number;

/** How far along each side the cut of the corner at anchor `key` asks to reach (0 for an anchor that is no corner) */
function requestedSetback(byKey: ReadonlyMap<string, Corner>, radii: CornerRadii, key: string): number {
    const c = byKey.get(key);
    return c ? setback(c, Math.max(0, radii(key) || 0)) : 0;
}

export function cornersByKey(corners: readonly Corner[]): Map<string, Corner> {
    return new Map(corners.map((c) => [c.key, c]));
}

/**
 * The radius each corner is drawn with: its own, no larger than leaves room for the cuts of its neighbors,
 * so two neighbors never cut past each other, and a corner whose neighbors are sharp rounds until its cut reaches them.
 */
export function fittedRadii(corners: readonly Corner[], radii: CornerRadii): number[] {
    const byKey = cornersByKey(corners);
    return corners.map((c) => {
        const own = Math.max(0, radii(c.key) || 0);
        return Math.min(own, maxRadiusBeside(c, requestedSetback(byKey, radii, c.before), requestedSetback(byKey, radii, c.after)));
    });
}

/**
 * The largest radius `c` draws when it and the corners for which `edited` holds are set to one radius together,
 * the other corners keeping their radii. A side shared with an edited corner takes both cuts as far as they fit side by side,
 * or halfway each; on a side to any other corner the cut reaches up to where that corner's cut begins.
 */
export function maxSharedRadius(c: Corner, corners: readonly Corner[], radii: CornerRadii, edited: (key: string) => boolean): number {
    const byKey = cornersByKey(corners);
    const side = (len: number, other: string) => {
        const o = byKey.get(other);
        if (o && (other === c.key || edited(other))) {
            const both = setback(c, 1) + setback(o, 1);
            const apart = both > EPS ? len / both : Infinity;
            return Math.max(apart, radiusAtSetback(c, len / 2));
        }
        return radiusAtSetback(c, Math.max(len - requestedSetback(byKey, radii, other), len / 2));
    };
    return Math.min(side(c.lu, c.before), side(c.lv, c.after));
}

//---------------------------------------------------------------------------
// Cutting

/** A corner cut: parameters where it meets its sides (from the corner), its two new anchors and the handles between them */
type Cut = { tu: number; tv: number; start: Point; hOut: Point; hIn: Point; end: Point; };

function cutCorner(c: Corner, radius: number, kind: CornerKind): Cut {
    const s = setback(c, radius);
    const { t: tu, p: start, d: du } = sideAt(c.sideU, s, c.u);
    const { t: tv, p: end, d: dv } = sideAt(c.sideV, s, c.v);
    const cos = du.x * dv.x + du.y * dv.y;
    switch (kind) {
        case 'round': {
            // An arc tangent to both sides
            const [hu, hv] = roundHandles(c, radius, start, du, end, dv);
            return { tu, tv, start, end, hOut: { x: start.x - du.x * hu, y: start.y - du.y * hu }, hIn: { x: end.x - dv.x * hv, y: end.y - dv.y * hv } };
        }
        case 'inverted': {
            // An arc centered on the corner through both ends
            const h = s * arcHandle(cos);
            const a = squareTo(du, dv);
            const b = squareTo(dv, du);
            return { tu, tv, start, end, hOut: { x: start.x + a.x * h, y: start.y + a.y * h }, hIn: { x: end.x + b.x * h, y: end.y + b.y * h } };
        }
        case 'chamfer':
            return { tu, tv, start, end, hOut: start, hIn: end };
    }
}

/**
 * Handle lengths of a round cut between `start` and `end` (each with the direction its side runs on in there). Between straight
 * sides they are the arc's. A curved side has turned by the time the cut meets it, so each handle is the share an arc takes of
 * its tangent, up to where the tangents at the ends of the cut cross (a third of the way when they do not cross between them).
 */
function roundHandles(c: Corner, radius: number, start: Point, du: Point, end: Point, dv: Point): [number, number] {
    const cos = du.x * dv.x + du.y * dv.y;
    const arc = arcHandle(-cos);
    if (c.sideU.straight && c.sideV.straight) {
        return [radius * arc, radius * arc];
    }
    // start - du * a = end - dv * b is where the tangents cross
    const cross = du.x * dv.y - du.y * dv.x;
    const w = { x: start.x - end.x, y: start.y - end.y };
    const a = (w.x * dv.y - w.y * dv.x) / cross;
    const b = (w.x * du.y - w.y * du.x) / cross;
    if (Math.abs(cross) > 1e-6 && a > EPS && b > EPS && Number.isFinite(a) && Number.isFinite(b)) {
        const share = (arc * (1 - cos)) / Math.abs(cross);
        return [a * share, b * share];
    }
    const third = Math.hypot(start.x - end.x, start.y - end.y) / 3;
    return [third, third];
}

/** Handle length per unit of radius of a cubic drawing a circular arc that spans an angle whose cosine is `cos`: 4/3 · tan(angle / 4) */
export function arcHandle(cos: number): number {
    if (Math.abs(cos) < 1e-12) {
        return KAPPA;
    }
    const c = Math.min(1, Math.max(-1, cos));
    const sinHalf = Math.sqrt(Math.max(0, (1 - c) / 2));
    const cosHalf = Math.sqrt(Math.max(0, (1 + c) / 2));
    return ((4 / 3) * sinHalf) / (1 + cosHalf);
}

/** The unit direction square to unit `a`, on `b`'s side */
function squareTo(a: Point, b: Point): Point {
    const dot = a.x * b.x + a.y * b.y;
    return unit({ x: b.x - a.x * dot, y: b.y - a.y * dot }) ?? { x: 0, y: 0 };
}

/** The cut outline: each anchor of the drawn path, and the index (in its subpath of the sharp outline) of the anchor it comes from */
export type CutResult = { subs: SubPath[]; sources: number[][]; };

/**
 * The subpaths with each corner cut by the radius and kind of its anchor's `corner`, each radius no larger than fits.
 * A cut corner becomes two anchors, and a curved side between corners is trimmed to what is left of it; a closed subpath
 * whose first corner is cut starts where that cut ends, so the cut closes it.
 */
export function cutCorners(subs: readonly CornerSubPath[]): CutResult {
    const corners = subpathCorners(subs);
    const radiusOf: CornerRadii = (key) => {
        const [si, ai] = key.split(':').map(Number);
        return subs[si]?.anchors[ai]?.corner?.r ?? 0;
    };
    const fitted = fittedRadii(corners, radiusOf);
    const cutByKey = new Map<string, Cut>();
    corners.forEach((c, i) => {
        const r = fitted[i];
        if (r > EPS) {
            cutByKey.set(c.key, cutCorner(c, r, subs[c.si].anchors[c.ai].corner?.kind ?? 'round'));
        }
    });

    const rv: CutResult = { subs: [], sources: [] };
    subs.forEach((sub, si) => {
        const n = sub.anchors.length;
        const cuts = sub.anchors.map((_, ai) => cutByKey.get(`${si}:${ai}`));

        // Each segment from anchor j, trimmed to the part the cuts at its ends leave: the handles out of its first anchor
        // and into its last; null when it is untouched, 'line' for a straight one
        const trimmed = sub.anchors.map((a, j): { out?: Point; in?: Point; } | 'line' | null => {
            const k = (j + 1) % n;
            const from = cuts[j];
            const to = cuts[k];
            if ((!from && !to) || (k === 0 && !sub.closed) || n < 2) {
                return null;
            }
            const b = sub.anchors[k];
            if (!a.out && !b.in) {
                return 'line';
            }
            const s0 = from ? from.tv : 0;
            const s1 = to ? 1 - to.tu : 1;
            const part = subCubic([a, a.out ?? a, b.in ?? b, b], s0, Math.max(s0, s1));
            return { out: part[1], in: part[2] };
        });

        const anchors: Anchor[] = [];
        const from: number[] = [];
        let closing: Anchor | undefined;
        sub.anchors.forEach((a, ai) => {
            const before = trimmed[(ai - 1 + n) % n];
            const after = trimmed[ai];
            const hIn = before === 'line' ? undefined : before ? before.in : a.in;
            const hOut = after === 'line' ? undefined : after ? after.out : a.out;
            const cut = cuts[ai];
            if (!cut) {
                anchors.push(makeAnchor(a, hIn, hOut));
                from.push(ai);
                return;
            }
            const start = makeAnchor(cut.start, hIn, cut.hOut);
            const end = makeAnchor(cut.end, cut.hIn, hOut);
            if (ai === 0 && sub.closed) {
                closing = start;
            } else {
                anchors.push(start);
                from.push(ai);
            }
            anchors.push(end);
            from.push(ai);
        });
        if (closing) {
            anchors.push(closing);
            from.push(0);
        }
        rv.subs.push({ anchors, closed: sub.closed });
        rv.sources.push(from);
    });
    return rv;
}

function makeAnchor(p: Point, hIn: Point | undefined, hOut: Point | undefined): Anchor {
    const rv: Anchor = { x: p.x, y: p.y, kind: 'corner' };
    if (hIn && !samePoint(hIn, p)) {
        rv.in = { x: hIn.x, y: hIn.y };
    }
    if (hOut && !samePoint(hOut, p)) {
        rv.out = { x: hOut.x, y: hOut.y };
    }
    rv.kind = inferAnchorKind(rv);
    return rv;
}

/** Corner anchors carry their rounding in `corner`; plain anchors from path data carry none */
export function cornerOf(a: Anchor): CornerAnchor['corner'] {
    return (a as CornerAnchor).corner;
}

//---------------------------------------------------------------------------

export function unit(p: Point): Point | null {
    const l = Math.hypot(p.x, p.y);
    return l > EPS && Number.isFinite(l) ? { x: p.x / l, y: p.y / l } : null;
}
