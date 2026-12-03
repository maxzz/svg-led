import { type Point } from "../1-model/1-types";
import { type Cubic, splitCubic } from "../4-geometry/2-bezier";

// 8-point Gauss-Legendre rule on [-1, 1], applied on PIECES equal parts of the interval
const GL_X = [-0.9602898564975363, -0.7966664774136267, -0.5255324099163290, -0.1834346424956498, 0.1834346424956498, 0.5255324099163290, 0.7966664774136267, 0.9602898564975363];
const GL_W = [0.1012285362903763, 0.2223810344533745, 0.3137066458778873, 0.3626837833783620, 0.3626837833783620, 0.3137066458778873, 0.2223810344533745, 0.1012285362903763];
const PIECES = 4;

/** B'(t) */
export function cubicDerivative([p0, p1, p2, p3]: Cubic, t: number): Point {
    const mt = 1 - t;
    const a = 3 * mt * mt;
    const b = 6 * mt * t;
    const c = 3 * t * t;
    return {
        x: a * (p1.x - p0.x) + b * (p2.x - p1.x) + c * (p3.x - p2.x),
        y: a * (p1.y - p0.y) + b * (p2.y - p1.y) + c * (p3.y - p2.y),
    };
}

function speed(c: Cubic, t: number): number {
    const d = cubicDerivative(c, t);
    return Math.hypot(d.x, d.y);
}

/** Arc length of the curve between `t0` and `t1` */
export function cubicLength(c: Cubic, t0 = 0, t1 = 1): number {
    if (t1 <= t0) {
        return 0;
    }
    const step = (t1 - t0) / PIECES;
    let sum = 0;
    for (let k = 0; k < PIECES; k++) {
        const mid = t0 + step * (k + 0.5);
        const half = step / 2;
        for (let i = 0; i < GL_X.length; i++) {
            sum += GL_W[i] * speed(c, mid + half * GL_X[i]) * half;
        }
    }
    return sum;
}

/** Parameter where the arc length from the start reaches `s` (clamped to the curve) */
export function cubicTAtLength(c: Cubic, s: number, total = cubicLength(c)): number {
    if (s <= 0 || total <= 0) {
        return 0;
    }
    if (s >= total) {
        return 1;
    }
    let lo = 0;
    let hi = 1;
    let t = s / total;
    for (let i = 0; i < 30; i++) {
        const f = cubicLength(c, 0, t) - s;
        if (Math.abs(f) < 1e-9 * Math.max(1, total)) {
            break;
        }
        if (f > 0) {
            hi = t;
        } else {
            lo = t;
        }
        const v = speed(c, t);
        const next = v > 1e-12 ? t - f / v : NaN;
        t = next > lo && next < hi ? next : (lo + hi) / 2;
    }
    return t;
}

/** The part of the curve between `t0` and `t1` */
export function subCubic(c: Cubic, t0: number, t1: number): Cubic {
    if (t0 <= 0 && t1 >= 1) {
        return c;
    }
    const right = t0 > 0 ? splitCubic(c, t0)[1] : c;
    if (t1 >= 1) {
        return right;
    }
    const u = t0 > 0 ? (t1 - t0) / (1 - t0) : t1;
    return splitCubic(right, Math.min(1, Math.max(0, u)))[0];
}
