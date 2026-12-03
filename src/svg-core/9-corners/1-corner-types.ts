import { type Anchor } from "../1-model/1-types";

/**
 * How a live corner is cut (Illustrator's Corners dialog):
 * - round:    an arc tangent to both sides
 * - inverted: an arc centered on the corner point, through both ends of the cut
 * - chamfer:  a straight line between both ends of the cut
 */
export type CornerKind = 'round' | 'inverted' | 'chamfer';

export const CORNER_KINDS: readonly CornerKind[] = ['round', 'inverted', 'chamfer'];

export const CORNER_KIND_LABELS: Record<CornerKind, string> = {
    round: 'Round',
    inverted: 'Inverted round',
    chamfer: 'Chamfer',
};

/** The kind after `kind` in the order Alt+click on a corner widget cycles through */
export function nextCornerKind(kind: CornerKind): CornerKind {
    return CORNER_KINDS[(CORNER_KINDS.indexOf(kind) + 1) % CORNER_KINDS.length];
}

/** Rounding of one corner; `r` is the radius in path-local units, 0 leaves the corner sharp */
export type CornerSpec = { r: number; kind: CornerKind; };

/** Anchor of the sharp outline of a path; `corner` is its live rounding */
export type CornerAnchor = Anchor & { corner?: CornerSpec; };

export type CornerSubPath = { anchors: CornerAnchor[]; closed: boolean; };

/**
 * Editor-only attributes of a path with live corners. `d` always holds the rounded geometry, so the file renders anywhere;
 * these keep the sharp outline and the rounding of each of its anchors so the corners stay editable. Export removes them.
 */
export const CORNERS_ATTR = 'data-corners';             // one token per anchor of the sharp outline: "0", "4" (round), "4i" (inverted), "4c" (chamfer)
export const CORNERS_PATH_ATTR = 'data-corners-path';   // the sharp outline as path data

export const CORNER_ATTRS: readonly string[] = [CORNERS_ATTR, CORNERS_PATH_ATTR];
