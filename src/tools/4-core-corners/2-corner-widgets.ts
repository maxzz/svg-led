import { type NodeCorner, type Point, applyMatrix, matrixScale, multiply } from "@/svg-core";
import { type Viewport } from "@/store/4-editor";
import { type PathCorners } from "./1-picked-corners";

/** Radius of the widget circle on screen */
export const WIDGET_RADIUS_PX = 4;
/** Invisible margin around the widget that still hits it */
export const WIDGET_HIT_PAD_PX = 3;
/** How far inside the corner the widget sits beyond the middle of the drawn arc (the corner point while it is sharp) */
const INSET_PX = 12;
/** A corner with a side shorter than this on screen shows no widget */
const MIN_SIDE_PX = 24;
/** More corners than this show no widgets at all */
const MAX_WIDGETS = 150;

export type CornerWidget = {
    nodeId: string;
    key: string;
    x: number;                   // center on screen
    y: number;
    picked: boolean;             // a drag or an Alt+click edits it together with the other picked corners
    limited: boolean;            // it asks for more radius than fits
};

/** sin of half the angle between the sides */
function halfSin(c: Pick<NodeCorner, 'cos'>): number {
    return Math.sqrt(Math.max(0, (1 - c.cos) / 2));
}

/** Unit vector from the corner point into the corner, between the sides */
export function cornerBisector(c: Pick<NodeCorner, 'u' | 'v'>): Point {
    const x = c.u.x + c.v.x;
    const y = c.u.y + c.v.y;
    const l = Math.hypot(x, y) || 1;
    return { x: x / l, y: y / l };
}

/** Distance along the bisector from the corner point to the middle of a round cut of radius `r` */
function arcMiddle(c: Pick<NodeCorner, 'cos'>, r: number): number {
    return r * (1 / halfSin(c) - 1);
}

/** Distance along the bisector from the corner point to the widget, in path units; `scale` is screen pixels per path unit */
export function widgetDistance(c: Pick<NodeCorner, 'cos' | 'drawn'>, scale: number): number {
    return INSET_PX / scale + arcMiddle(c, c.drawn);
}

/** The radius that puts the widget at distance `dist` along the bisector (the inverse of widgetDistance) */
export function radiusAtWidgetDistance(c: Pick<NodeCorner, 'cos'>, dist: number, scale: number): number {
    const k = 1 / halfSin(c) - 1;
    const mid = Math.max(0, dist - INSET_PX / scale);
    return k > 1e-9 ? mid / k : Infinity;
}

/** Screen pixels per path unit */
export function pathScale(ctm: PathCorners['ctm'], vp: Viewport): number {
    return vp.zoom * matrixScale(ctm);
}

/** Widgets of the corners of the selected paths, in screen coordinates. Corners too small on screen are left out. */
export function cornerWidgets(paths: readonly PathCorners[], vp: Viewport): CornerWidget[] {
    const rv: CornerWidget[] = [];
    for (const p of paths) {
        const scale = pathScale(p.ctm, vp);
        const toScreen = multiply([vp.zoom, 0, 0, vp.zoom, vp.x, vp.y], p.ctm);
        for (const c of p.corners) {
            if (Math.min(c.lu, c.lv) * scale < MIN_SIDE_PX) {
                continue;
            }
            const b = cornerBisector(c);
            const dist = widgetDistance(c, scale);
            const at = applyMatrix(toScreen, { x: c.at.x + b.x * dist, y: c.at.y + b.y * dist });
            rv.push({ nodeId: p.nodeId, key: c.key, x: at.x, y: at.y, picked: p.picked.has(c.key), limited: c.limited });
        }
    }
    return rv.length > MAX_WIDGETS ? [] : rv;
}
