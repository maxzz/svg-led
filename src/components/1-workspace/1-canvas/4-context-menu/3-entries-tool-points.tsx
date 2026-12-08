import { useAtomValue, useSetAtom } from "jotai";
import { snapshot } from "valtio";
import { Combine, Expand, Radius, Spline, Split, Trash } from "lucide-react";
import { type SvgDoc, findNode, isCompoundPath } from "@/svg-core";
import { docState } from "@/store/3-document";
import { ToolId, selectedAnchorsAtom, selectionAtom, setActiveToolAtom } from "@/store/4-editor";
import { deleteSelectedAnchors, toggleSelectedAnchors } from "@/tools/tool-3-points";
import { pickedCornersAtom } from "@/tools/4-core-corners";
import { IconPointer_1_1_Selection } from "@/ui/icons/normal/svg-led";

import { ActionItem, CommandItem, SEP, renderEntries } from "./8-context-menu-ui";
import { cornerEntries, iconClasses } from "./4-context-menu-common";

//---------------------------------------------------------------------------
// 'Points' tool: the anchors of the selected paths

export function Entries_ToolPoints() {
    const selection = useAtomValue(selectionAtom);
    const anchors = useAtomValue(selectedAnchorsAtom);
    const setAnchors = useSetAtom(selectedAnchorsAtom);
    const setTool = useSetAtom(setActiveToolAtom);
    const hasAnchors = anchors.length > 0;

    const doc = snapshot(docState).doc as SvgDoc;
    const hasPath = selection.some((id) => findNode(doc, id)?.node.kind === 'path');
    const hasCompound = selection.some((id) => { const n = findNode(doc, id)?.node; return !!n && isCompoundPath(n); });
    const hasCorners = useAtomValue(pickedCornersAtom).length > 0;

    return renderEntries([
        hasAnchors && (
            <ActionItem
                icon={<Trash className={iconClasses} />}
                label="Delete points"
                shortcut="Del"
                description="Delete the selected anchor points from the path"
                variant="destructive"
                onSelect={() => { deleteSelectedAnchors(anchors); setAnchors([]); }}
            />
        ),
        hasAnchors && (
            <ActionItem
                icon={<Spline className={iconClasses} />}
                label="Smooth / corner"
                description="Toggle the selected anchor points between smooth and corner"
                onSelect={() => toggleSelectedAnchors(anchors)}
            />
        ),
        hasAnchors && SEP,

        ...cornerEntries(hasCorners),
        SEP,

        hasPath && <CommandItem id="object.expand" icon={<Expand className={iconClasses} />} />,
        hasPath && <CommandItem id="object.offsetPath" icon={<Radius className={iconClasses} />} />,
        hasPath && SEP,

        selection.length > 1 && <CommandItem id="object.makeCompound" icon={<Combine className={iconClasses} />} />,
        hasCompound && <CommandItem id="object.releaseCompound" icon={<Split className={iconClasses} />} />,
        SEP,

        <ActionItem
            icon={<IconPointer_1_1_Selection className={iconClasses} />}
            label="Back to selection"
            shortcut="Esc"
            description="Switch back to the Selection tool"
            onSelect={() => setTool(ToolId.select)}
        />,
    ]);
}
