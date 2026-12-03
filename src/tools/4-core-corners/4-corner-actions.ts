import { type Getter, atom } from "jotai";
import { type CornerPatch, type SvgDoc, findNode, hasLiveCorners, nextCornerKind } from "@/svg-core";
import { commitHistory } from "@/store/3-document";
import { selectedAnchorsAtom, selectionAtom } from "@/store/4-editor";
import { docProxyAtom } from "@/store/6-layers";
import { pickedCorners, pickedTargets } from "./1-picked-corners";
import { type AnchorKeyMaps, applyCornerPatch, expandPathCorners, remapAnchorKeys } from "./3-corner-edits";
import { selectedPathCornersAtom } from "./a-corner-atoms";

/** The picked corners of the selection (see selectedPathCornersAtom), flattened */
export const pickedCornersAtom = atom(
    (get) => pickedCorners(get(selectedPathCornersAtom))
);

export function hasPickedCorners(get: Getter): boolean {
    return get(selectedPathCornersAtom).some((p) => p.picked.size > 0);
}

/** True when a selected path has live corners that Expand corners would turn into plain geometry */
export function canExpandCorners(get: Getter): boolean {
    const doc = get(docProxyAtom).doc as SvgDoc;
    return get(selectionAtom).some((id) => {
        const node = findNode(doc, id)?.node;
        return node?.kind === 'path' && hasLiveCorners(node);
    });
}

/** Keeps the selected anchors on the same corners after the anchors of some paths were renumbered */
export const remapSelectedAnchorsAtom = atom(
    null,
    (get, set, maps: AnchorKeyMaps) => {
        if (maps.size && get(selectedAnchorsAtom).length) {
            set(selectedAnchorsAtom, remapAnchorKeys(get(selectedAnchorsAtom), maps));
        }
    }
);

/** Sets the radius and/or kind of the picked corners; `mergeKey` merges continuous edits (slider drags, typing) into one undo step */
export const setPickedCornersAtom = atom(
    null,
    (get, set, { patch, mergeKey }: { patch: CornerPatch; mergeKey?: string; }) => {
        const targets = pickedTargets(get(selectedPathCornersAtom));
        if (!targets.size) {
            return;
        }
        set(remapSelectedAnchorsAtom, applyCornerPatch(targets, patch));
        commitHistory({ mergeKey });
    }
);

/** Makes the picked corners sharp again, baked fillets included */
export const removePickedRoundingAtom = atom(
    null,
    (_get, set) => set(setPickedCornersAtom, { patch: { r: 0, kind: 'round' } })
);

/** Gives the picked corners the kind after the one of the first picked corner (Alt+click on a widget) */
export const cyclePickedKindAtom = atom(
    null,
    (get, set) => {
        const first = get(pickedCornersAtom)[0];
        first && set(setPickedCornersAtom, { patch: { kind: nextCornerKind(first.kind) } });
    }
);

/** Turns the live corners of the selected paths into plain geometry; the rounded shape stays and its arcs can still be edited as corners */
export const expandSelectedCornersAtom = atom(
    null,
    (get, set) => {
        const maps = expandPathCorners(get(selectionAtom));
        if (!maps.size) {
            return;
        }
        set(remapSelectedAnchorsAtom, maps);
        commitHistory();
    }
);
