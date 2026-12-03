import { type Getter } from "jotai";
import { cornerDraggingAtom, cornerHoverAtom } from "./a-corner-atoms";

/** Hint line while the pointer is over a corner widget or drags one; null otherwise, so the tool's own hint applies */
export function cornerHint(get: Getter): string | null {
    if (get(cornerDraggingAtom)) {
        return 'Drag into the corner to round it, back out to make it sharp · Release to finish';
    }
    if (get(cornerHoverAtom)) {
        return 'Drag to round the corners · [Alt] Click to change the corner type · Double-click for the Corners dialog';
    }
    return null;
}
