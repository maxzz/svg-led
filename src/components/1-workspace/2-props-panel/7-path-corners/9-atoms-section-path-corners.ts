import { atom } from "jotai";
import { type CornerKind } from "@/svg-core";
import { pickedCornersAtom } from "@/tools/4-core-corners";
import { type MaybeMixed, commonValue } from "../2-props-panel-controls/1-mixed";

export type PathCornersSummary = {
    count: number;               // picked corners
    radius: MaybeMixed<number> | undefined;
    kind: MaybeMixed<CornerKind> | undefined;
    max: number;                 // slider range
};

/** What the Path corners section shows for the picked corners; null when there are none */
export const pathCornersSummaryAtom = atom(
    (get): PathCornersSummary | null => {
        const corners = get(pickedCornersAtom);
        if (!corners.length) {
            return null;
        }
        return {
            count: corners.length,
            radius: commonValue(corners, (c) => +c.r.toFixed(6)),
            kind: commonValue(corners, (c) => c.kind),
            max: Math.max(1, ...corners.map((c) => Math.max(c.max, c.r))),
        };
    }
);

/** The radius slider popup is open while the radius field is focused */
export const pathCornersSliderOpenAtom = atom(false);
