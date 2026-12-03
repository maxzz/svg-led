import { describe, expect, it } from "vitest";
import {
    type CornerSubPath, type PathNode, type Point, type SubPath, CORNERS_ATTR, CORNERS_PATH_ATTR, cornerAngleDeg, cubicPoint, cutCorners,
    editableSubpaths, expandLiveCorners, fittedRadii, liftFillets, liveCornerSubpaths, nodeCorners, pathDataToSubpaths, patchCorners,
    prepareCornerEdit, preparedMaxRadius, recognizeFillets, scaleMatrix, setback, shapeToPath, subpathCorners, transformNode, translateMatrix,
    writeEditablePath,
} from "../index";

function path(d: string, attrs: Record<string, string> = {}): PathNode {
    return { id: 'p', kind: 'path', d, attrs };
}

function square(size = 100): CornerSubPath[] {
    return pathDataToSubpaths(`M0 0 L${size} 0 L${size} ${size} L0 ${size} Z`);
}

function withRadius(subs: CornerSubPath[], radii: Record<string, number>, kind: 'round' | 'inverted' | 'chamfer' = 'round'): CornerSubPath[] {
    for (const [key, r] of Object.entries(radii)) {
        const [si, ai] = key.split(':').map(Number);
        subs[si].anchors[ai].corner = { r, kind };
    }
    return subs;
}

function near(a: Point, b: Point, tol = 1e-6): boolean {
    return Math.abs(a.x - b.x) <= tol && Math.abs(a.y - b.y) <= tol;
}

function anchorsOf(subs: readonly SubPath[]): Point[] {
    return subs.flatMap((s) => s.anchors.map((a) => ({ x: a.x, y: a.y })));
}

//---------------------------------------------------------------------------

describe("corner detection", () => {
    it("finds the four right angles of a square", () => {
        const corners = subpathCorners(square());
        expect(corners.map((c) => c.key)).toEqual(['0:0', '0:1', '0:2', '0:3']);
        corners.forEach((c) => expect(cornerAngleDeg(c)).toBeCloseTo(90));
    });

    it("skips the ends of open paths, smooth anchors and nearly straight anchors", () => {
        const open = pathDataToSubpaths("M0 0 L50 0 L100 0.5 L100 50 L150 80");
        expect(subpathCorners(open).map((c) => c.key)).toEqual(['0:2', '0:3']);
        const circle = pathDataToSubpaths(shapeToPath({ id: 'c', kind: 'circle', cx: 0, cy: 0, r: 10, attrs: {} }, 3).d);
        expect(subpathCorners(circle)).toEqual([]);
    });
});

describe("cutting corners", () => {
    it("cuts a round corner tangent to both sides", () => {
        const { subs, sources } = cutCorners(withRadius(square(), { '0:1': 10 }));
        expect(sources).toEqual([[0, 1, 1, 2, 3]]);
        const [, start, end] = subs[0].anchors;
        expect(near(start, { x: 90, y: 0 })).toBe(true);
        expect(near(end, { x: 100, y: 10 })).toBe(true);
        // handles leave along the sides, and the middle of the arc is on the circle around (90, 10)
        expect(start.out!.y).toBeCloseTo(0);
        expect(end.in!.x).toBeCloseTo(100);
        const mid = cubicPoint([start, start.out!, end.in!, end], 0.5);
        expect(Math.hypot(mid.x - 90, mid.y - 10)).toBeCloseTo(10, 3);
    });

    it("starts a closed subpath where the cut of its first corner ends", () => {
        const { subs, sources } = cutCorners(withRadius(square(), { '0:0': 10 }));
        expect(sources).toEqual([[0, 1, 2, 3, 0]]);
        expect(near(subs[0].anchors[0], { x: 10, y: 0 })).toBe(true);
        expect(near(subs[0].anchors[4], { x: 0, y: 10 })).toBe(true);
    });

    it("limits a radius to what the neighbors leave room for", () => {
        const corners = subpathCorners(square());
        const radii = (values: number[]) => (key: string) => values[Number(key.split(':')[1])];
        expect(fittedRadii(corners, radii([0, 500, 0, 0]))).toEqual([0, 100, 0, 0]);
        expect(fittedRadii(corners, radii([30, 500, 0, 0]))).toEqual([30, 70, 0, 0]);
        expect(fittedRadii(corners, radii([500, 500, 500, 500]))).toEqual([50, 50, 50, 50]);
    });

    it("gives every kind the same ends; a chamfer is straight and an inverted arc is centered on the corner", () => {
        const ends = (kind: 'round' | 'inverted' | 'chamfer') => anchorsOf(cutCorners(withRadius(square(), { '0:1': 10 }, kind)).subs);
        expect(ends('inverted')).toEqual(ends('round'));
        expect(ends('chamfer')).toEqual(ends('round'));

        const chamfer = cutCorners(withRadius(square(), { '0:1': 10 }, 'chamfer')).subs[0].anchors;
        expect(chamfer[1].out).toBeUndefined();
        expect(chamfer[2].in).toBeUndefined();

        const inv = cutCorners(withRadius(square(), { '0:1': 10 }, 'inverted')).subs[0].anchors;
        const mid = cubicPoint([inv[1], inv[1].out!, inv[2].in!, inv[2]], 0.5);
        expect(Math.hypot(mid.x - 100, mid.y)).toBeCloseTo(setback({ cos: 0, sin: 1 }, 10), 2);
    });

    it("trims a curved side along the curve", () => {
        const subs = pathDataToSubpaths("M0 0 L100 0 C140 30 140 70 100 100 L0 100 Z");
        const { subs: cut } = cutCorners(withRadius(subs, { '0:1': 10, '0:2': 10 }));
        const side = [{ x: 100, y: 0 }, { x: 140, y: 30 }, { x: 140, y: 70 }, { x: 100, y: 100 }] as const;
        const onSide = (p: Point) => Math.min(...Array.from({ length: 1001 }, (_, i) => {
            const q = cubicPoint(side, i / 1000);
            return Math.hypot(q.x - p.x, q.y - p.y);
        }));
        const a = cut[0].anchors;
        expect(onSide(a[2])).toBeLessThan(0.1);
        expect(onSide(a[3])).toBeLessThan(0.1);
        for (const t of [0.25, 0.5, 0.75]) {
            expect(onSide(cubicPoint([a[2], a[2].out!, a[3].in!, a[3]], t))).toBeLessThan(0.1);
        }
    });
});

//---------------------------------------------------------------------------

describe("live corner attributes", () => {
    it("writes the rounded geometry to d and the sharp outline to the attributes, and reads them back", () => {
        const node = path("M0 0 L100 0 L100 100 L0 100 Z");
        writeEditablePath(node, withRadius(editableSubpaths(node), { '0:1': 10 }), 3);
        expect(node.attrs[CORNERS_ATTR]).toBe('0 10 0 0');
        expect(node.attrs[CORNERS_PATH_ATTR]).toBe('M0 0 L100 0 L100 100 L0 100 Z');
        expect(pathDataToSubpaths(node.d)[0].anchors).toHaveLength(5);

        const live = liveCornerSubpaths(node)!;
        expect(live[0].anchors).toHaveLength(4);
        expect(live[0].anchors[1].corner).toEqual({ r: 10, kind: 'round' });
    });

    it("keeps the kind in a suffix", () => {
        const node = path("M0 0 L100 0 L100 100 L0 100 Z");
        const subs = withRadius(editableSubpaths(node), { '0:1': 10 }, 'inverted');
        subs[0].anchors[2].corner = { r: 4, kind: 'chamfer' };
        writeEditablePath(node, subs, 3);
        expect(node.attrs[CORNERS_ATTR]).toBe('0 10i 4c 0');
    });

    it("ignores the attributes once d was changed without them", () => {
        const node = path("M0 0 L100 0 L100 100 L0 100 Z");
        writeEditablePath(node, withRadius(editableSubpaths(node), { '0:1': 10 }), 3);
        node.d = node.d.replace('L0 100', 'L0 90');
        expect(liveCornerSubpaths(node)).toBeNull();
        expect(editableSubpaths(node)[0].anchors).toHaveLength(5);
    });

    it("turns back into a plain path when no corner is rounded", () => {
        const node = path("M0 0 L100 0 L100 100 L0 100 Z");
        writeEditablePath(node, withRadius(editableSubpaths(node), { '0:1': 10 }), 3);
        writeEditablePath(node, withRadius(editableSubpaths(node), { '0:1': 0 }), 3);
        expect(node.attrs).toEqual({});
        expect(node.d).toBe('M0 0 L100 0 L100 100 L0 100 Z');
    });

    it("drops the rounding of an anchor that is no longer a corner", () => {
        const node = path("M0 0 L100 0 L100 100 L0 100 Z");
        const subs = withRadius(editableSubpaths(node), { '0:1': 10 });
        subs[0].anchors[1].kind = 'smooth';
        writeEditablePath(node, subs, 3);
        expect(node.attrs[CORNERS_ATTR]).toBeUndefined();
    });

    it("expands into plain geometry and maps each sharp anchor to the anchors drawn from it", () => {
        const node = path("M0 0 L100 0 L100 100 L0 100 Z");
        writeEditablePath(node, withRadius(editableSubpaths(node), { '0:1': 10 }), 3);
        const d = node.d;
        const keyMap = expandLiveCorners(node)!;
        expect(node.d).toBe(d);
        expect(node.attrs).toEqual({});
        expect(keyMap.get('0:1')).toEqual(['0:1', '0:2']);
        expect(keyMap.get('0:3')).toEqual(['0:4']);
    });
});

describe("transforming live corners", () => {
    function rounded(): PathNode {
        const node = path("M0 0 L100 0 L100 100 L0 100 Z");
        writeEditablePath(node, withRadius(editableSubpaths(node), { '0:1': 10 }), 3);
        return node;
    }

    it("moves the outline and keeps the corners live", () => {
        const moved = transformNode(rounded(), translateMatrix(5, 5), 3) as PathNode;
        expect(moved.attrs[CORNERS_PATH_ATTR]).toBe('M5 5 L105 5 L105 105 L5 105 Z');
        expect(liveCornerSubpaths(moved)![0].anchors[1].corner?.r).toBe(10);
    });

    it("scales the radius by the mean scale and keeps the cut circular", () => {
        const scaled = transformNode(rounded(), scaleMatrix(4, 1), 3) as PathNode;
        expect(liveCornerSubpaths(scaled)![0].anchors[1].corner?.r).toBe(20);
        const cut = pathDataToSubpaths(scaled.d)[0].anchors;
        expect(near(cut[1], { x: 380, y: 0 }, 1e-3)).toBe(true);
        expect(near(cut[2], { x: 400, y: 20 }, 1e-3)).toBe(true);
    });

    it("drops stale attributes", () => {
        const node = rounded();
        node.d = 'M0 0 L10 0 L10 10 Z';
        const moved = transformNode(node, translateMatrix(1, 0), 3) as PathNode;
        expect(moved.attrs[CORNERS_ATTR]).toBeUndefined();
        expect(moved.d).toBe('M1 0 L11 0 L11 10 Z');
    });
});

//---------------------------------------------------------------------------

const ROUNDED_RECT = "M4 0 H20 A4 4 0 0 1 24 4 V20 A4 4 0 0 1 20 24 H4 A4 4 0 0 1 0 20 V4 A4 4 0 0 1 4 0 Z";

describe("baked fillets", () => {
    it("recognizes the arcs of a rounded rectangle and where its sharp corners were", () => {
        const fillets = recognizeFillets(pathDataToSubpaths(ROUNDED_RECT), 1e-3);
        expect(fillets).toHaveLength(4);
        fillets.forEach((f) => expect(f.r).toBeCloseTo(4, 3));
        expect(fillets.map((f) => [Math.round(f.at.x), Math.round(f.at.y)])).toEqual([[24, 0], [24, 24], [0, 24], [0, 0]]);
    });

    it("recognizes a rect converted to a path, even when its rounding takes a whole side", () => {
        const rect = (rx: number) => shapeToPath({ id: 'r', kind: 'rect', x: 0, y: 0, width: 40, height: 20, rx, ry: rx, attrs: {} }, 3);
        expect(recognizeFillets(pathDataToSubpaths(rect(5).d), 1e-3)).toHaveLength(4);
        expect(recognizeFillets(pathDataToSubpaths(rect(10).d), 1e-3)).toHaveLength(4);
    });

    it("recognizes an arc split in two at an acute corner", () => {
        // a corner of 60° at (100, 0): its arc of radius 10 turns 120°, which path data arcs split into two cubics
        const d = "M0 0 L82.6795 0 A10 10 0 0 1 91.3397 15 L70 51.9615 Z";
        const fillet = recognizeFillets(pathDataToSubpaths(d), 1e-3).find((f) => f.chain.length === 3);
        expect(fillet?.r).toBeCloseTo(10, 2);
        expect(near(fillet!.at, { x: 100, y: 0 }, 1e-2)).toBe(true);
    });

    it("finds no fillets in a circle or a plain polygon", () => {
        const circle = shapeToPath({ id: 'c', kind: 'circle', cx: 0, cy: 0, r: 10, attrs: {} }, 3);
        expect(recognizeFillets(pathDataToSubpaths(circle.d), 1e-3)).toEqual([]);
        expect(recognizeFillets(square(), 1e-3)).toEqual([]);
    });

    it("lifts a fillet into a live corner without changing the geometry", () => {
        const subs = pathDataToSubpaths(ROUNDED_RECT);
        const [first] = recognizeFillets(subs, 1e-3);
        const { subs: lifted, keyMap } = liftFillets(subs, [{ fillet: first, spec: { r: first.r, kind: 'round' } }]);
        expect(lifted[0].anchors).toHaveLength(subs[0].anchors.length - 1);
        expect(keyMap.get(`0:${first.start}`)).toBe(keyMap.get(`0:${first.end}`));
        const before = anchorsOf(subs);
        const after = anchorsOf(cutCorners(lifted).subs);
        expect(after).toHaveLength(before.length);
        after.forEach((p) => expect(before.some((q) => near(p, q, 1e-6))).toBe(true));
    });
});

describe("editing corners of a node", () => {
    it("lists live corners and baked fillets together", () => {
        const node = path("M0 0 L50 0 A10 10 0 0 1 60 10 L60 60 L0 60 Z");
        const corners = nodeCorners(node);
        expect(corners.map((c) => c.key)).toEqual(['0:0', 'f:0:1', '0:3', '0:4']);
        expect(corners[1].r).toBeCloseTo(10, 3);
    });

    it("changes the radius of a baked fillet by lifting it", () => {
        const node = path(ROUNDED_RECT);
        const key = nodeCorners(node)[0].key;
        const prep = prepareCornerEdit(node, [key]);
        expect(prep.targets).toHaveLength(1);
        writeEditablePath(node, patchCorners(prep, { r: 8 }), 3);
        const live = liveCornerSubpaths(node)!;
        expect(live[0].anchors.filter((a) => a.corner).map((a) => a.corner!.r)).toEqual([8]);
        expect(nodeCorners(node).filter((c) => c.fillet)).toHaveLength(3);
    });

    it("removes a baked fillet when its radius is set to 0", () => {
        const node = path("M0 0 L50 0 A10 10 0 0 1 60 10 L60 60 L0 60 Z");
        const prep = prepareCornerEdit(node, ['f:0:1']);
        writeEditablePath(node, patchCorners(prep, { r: 0, kind: 'round' }), 3);
        expect(node.d).toBe('M0 0 L60 0 L60 60 L0 60 Z');
        expect(node.attrs).toEqual({});
    });

    it("limits a shared drag radius by the corners edited with it", () => {
        const node = path("M0 0 L100 0 L100 100 L0 100 Z");
        expect(preparedMaxRadius(prepareCornerEdit(node, ['0:0', '0:1']), '0:1')).toBeCloseTo(50);
        expect(preparedMaxRadius(prepareCornerEdit(node, ['0:1']), '0:1')).toBeCloseTo(100);
    });
});
