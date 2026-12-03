import { atom } from "jotai";
import { type CornerKind, type CornerPatch, type PathNode, type PreparedCorners } from "@/svg-core";
import { commitHistory, restoreOriginals } from "@/store/3-document";
import { type CornerTargets, pickedTargets } from "./1-picked-corners";
import { captureCornerOriginals, prepareTargets, writePreparedCorners } from "./3-corner-edits";
import { remapSelectedAnchorsAtom } from "./4-corner-actions";
import { selectedPathCornersAtom } from "./a-corner-atoms";

/**
 * The Corners dialog edits the corners it opened on: the picked corners, or the corner of a widget that was not picked.
 * Every change previews on the canvas from the paths as they were when it opened; OK makes it one undo step, Cancel restores them.
 */
export type CornersDialogSession = {
    targets: CornerTargets;
    originals: Map<string, PathNode>;
    preps: Map<string, PreparedCorners>;
    radius: number | null;       // shown radius; null when the corners differ
    kind: CornerKind | null;     // shown kind; null when the corners differ
    max: number;                 // slider range: the largest radius one of the corners can draw
    patch: CornerPatch;          // what the dialog changed so far
};

export const cornersDialogAtom = atom<CornersDialogSession | null>(null);

/** Opens the dialog on the targets, by default the picked corners of the selection */
export const openCornersDialogAtom = atom(
    null,
    (get, set, targets?: CornerTargets) => {
        const paths = get(selectedPathCornersAtom);
        const on = targets ?? pickedTargets(paths);
        const corners = paths.flatMap((p) => p.corners.filter((c) => on.get(p.nodeId)?.includes(c.key)));
        if (!corners.length) {
            return;
        }
        const originals = captureCornerOriginals(on);
        set(cornersDialogAtom, {
            targets: on,
            originals,
            preps: prepareTargets(on, originals),
            radius: commonOrNull(corners.map((c) => +c.r.toFixed(6))),
            kind: commonOrNull(corners.map((c) => c.kind)),
            max: Math.max(1, ...corners.map((c) => Math.max(c.max, c.r))),
            patch: {},
        });
    }
);

/** Changes the radius or the kind in the dialog and previews it */
export const setCornersDialogValueAtom = atom(
    null,
    (get, set, change: CornerPatch) => {
        const session = get(cornersDialogAtom);
        if (!session) {
            return;
        }
        const patch = { ...session.patch, ...change };
        writePreparedCorners(session.preps, patch);
        set(cornersDialogAtom, {
            ...session,
            patch,
            radius: change.r ?? session.radius,
            kind: change.kind ?? session.kind,
        });
    }
);

/** `ok` keeps the changes as one undo step; otherwise the paths are restored */
export const closeCornersDialogAtom = atom(
    null,
    (get, set, ok: boolean) => {
        const session = get(cornersDialogAtom);
        if (!session) {
            return;
        }
        set(cornersDialogAtom, null);
        const changed = session.patch.r !== undefined || session.patch.kind !== undefined;
        if (!ok || !changed) {
            restoreOriginals(session.originals);
            return;
        }
        set(remapSelectedAnchorsAtom, writePreparedCorners(session.preps, session.patch));
        commitHistory();
    }
);

function commonOrNull<T>(values: readonly T[]): T | null {
    return values.every((v) => v === values[0]) ? values[0] : null;
}
