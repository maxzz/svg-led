import { useAtomValue } from "jotai";
import { snapshot, useSnapshot } from "valtio";
import { ArrowDown, ArrowDownToLine, ArrowUp, ArrowUpToLine, ClipboardPaste, Combine, Copy, CopyPlus, Expand, FileCode, FlipHorizontal, FlipVertical, Group, ImageDown, Layers, PaintBucket, Pipette, Radius, Scan, Scissors, Spline, Split, Trash, Ungroup, Waypoints } from "lucide-react";
import { type SvgDoc, type SvgNode, findNode, isCompoundPath, isShapeNode } from "@/svg-core";
import { appSettings } from "@/store/1-ui-settings";
import { docState, isPointEditable } from "@/store/3-document";
import { copiedStyleAtom, selectionAtom } from "@/store/4-editor";
import { canIsolateSelectionAtom } from "@/store/6-layers";
import { pickedCornersAtom } from "@/tools/4-core-corners";

import { CommandItem, SEP, SubMenu, renderEntries } from "./8-context-menu-ui";
import { cornerEntries, iconClasses } from "./4-context-menu-common";

//---------------------------------------------------------------------------
// Right-click on an element, or inside the bbox of the 'selection' tool

export function Entries_ToolSelection() {
    const selection = useAtomValue(selectionAtom);
    const copiedStyle = useAtomValue(copiedStyleAtom);
    const { prefs } = useSnapshot(appSettings);

    const doc = snapshot(docState).doc as SvgDoc;
    const nodes = selection.flatMap((id): SvgNode[] => { const n = findNode(doc, id)?.node; return n ? [n] : []; });
    const hasGroup = nodes.some((n) => n.kind === 'g');
    const hasShape = nodes.some((n) => isShapeNode(n));
    const hasPath = nodes.some((n) => n.kind === 'path');
    const hasCompound = nodes.some((n) => isCompoundPath(n));
    const canEditPoints = selection.length === 1 && isPointEditable(selection[0]);
    const canIsolate = useAtomValue(canIsolateSelectionAtom);
    const hasCorners = useAtomValue(pickedCornersAtom).length > 0;

    return renderEntries([
        selection.length > 1 && <CommandItem id="object.group" icon={<Group className={iconClasses} />} />,
        hasGroup && <CommandItem id="object.ungroup" icon={<Ungroup className={iconClasses} />} />,
        selection.length > 1 && <CommandItem id="object.makeCompound" icon={<Combine className={iconClasses} />} />,
        hasCompound && <CommandItem id="object.releaseCompound" icon={<Split className={iconClasses} />} />,
        hasShape && <CommandItem id="object.convertToPath" icon={<Spline className={iconClasses} />} />,
        hasPath && <CommandItem id="object.expand" icon={<Expand className={iconClasses} />} />,
        hasPath && <CommandItem id="object.offsetPath" icon={<Radius className={iconClasses} />} />,
        canEditPoints && <CommandItem id="object.editPoints" icon={<Waypoints className={iconClasses} />} />,
        canIsolate && <CommandItem id="object.isolate" icon={<Scan className={iconClasses} />} />,
        SEP,
        ...cornerEntries(hasCorners),
        SEP,

        <SubMenu
            icon={<Layers className={iconClasses} />}
            label="Arrange"
            description="Change stacking order of selected elements"
            items={[
                <CommandItem id="object.front" icon={<ArrowUpToLine className={iconClasses} />} />,
                <CommandItem id="object.forward" icon={<ArrowUp className={iconClasses} />} />,
                <CommandItem id="object.backward" icon={<ArrowDown className={iconClasses} />} />,
                <CommandItem id="object.back" icon={<ArrowDownToLine className={iconClasses} />} />,
            ]}
        />,
        <CommandItem id="object.flipH" icon={<FlipHorizontal className={iconClasses} />} />,
        <CommandItem id="object.flipV" icon={<FlipVertical className={iconClasses} />} />,
        SEP,

        prefs.showViewBox && <CommandItem id="viewbox.fitSelection" />,
        <CommandItem id="view.zoomSelection" />,
        SEP,

        <CommandItem id="edit.copyStyle" icon={<Pipette className={iconClasses} />} />,
        copiedStyle && <CommandItem id="edit.pasteStyle" icon={<PaintBucket className={iconClasses} />} />,
        SEP,

        <CommandItem id="edit.cut" icon={<Scissors className={iconClasses} />} />,
        <CommandItem id="edit.copy" icon={<Copy className={iconClasses} />} />,
        <CommandItem id="file.pasteSvg" label="Paste" icon={<ClipboardPaste className={iconClasses} />} />,
        SEP,
        <CommandItem id="edit.copyPng" icon={<ImageDown className={iconClasses} />} />,
        <CommandItem id="edit.copySvg" description="Copy the selected elements as SVG to the clipboard" icon={<FileCode className={iconClasses} />} />,
        SEP,

        <CommandItem id="edit.duplicate" icon={<CopyPlus className={iconClasses} />} />,
        <CommandItem id="edit.delete" variant="destructive" icon={<Trash className={iconClasses} />} />,
    ]);
}
