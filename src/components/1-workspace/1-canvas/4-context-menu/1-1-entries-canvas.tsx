import { useAtomValue } from "jotai";
import { useSnapshot } from "valtio";
import { ClipboardPaste, Copy, FileCode, ImageDown, Moon, SquareDashedMousePointer } from "lucide-react";
import { appSettings } from "@/store/1-ui-settings";
import { selectionAtom } from "@/store/4-editor";

import { CommandCheckItem, CommandItem, SEP, renderEntries } from "./8-context-menu-ui";
import { iconClasses } from "./4-context-menu-common";

//---------------------------------------------------------------------------
// Empty canvas

export function Entries_Canvas() {
    const selection = useAtomValue(selectionAtom);
    const { prefs } = useSnapshot(appSettings);

    return renderEntries([
        selection.length > 0 && <CommandItem id="edit.deselect" />,
        selection.length > 0 && SEP,

        <CommandItem id="file.pasteSvg" label="Paste" icon={<ClipboardPaste className={iconClasses} />} />,
        <CommandItem id="edit.copyDrawingPng" icon={<ImageDown className={iconClasses} />} />,
        <CommandItem id="edit.copySvg" description="Copy the whole drawing as SVG to the clipboard" icon={<FileCode className={iconClasses} />} />,
        <CommandItem id="file.copySource" label="Copy SVG source" icon={<Copy className={iconClasses} />} />,
        SEP,

        <CommandItem id="edit.selectAll" icon={<SquareDashedMousePointer className={iconClasses} />} />,
        SEP,

        <CommandCheckItem id="view.grid" label="Show grid" checked={prefs.showGrid} />,
        <CommandCheckItem id="view.snap" label="Snap to grid" checked={prefs.snapToGrid} />,
        <CommandCheckItem id="viewbox.toggle" label="Show viewBox" checked={prefs.showViewBox} />,
        <CommandItem id="view.theme" icon={<Moon className={iconClasses} />} />,
        SEP,

        <CommandItem id="view.zoomFit" />,
        <CommandItem id="view.zoomReset" />,
        <CommandItem id="viewbox.settings" />,
    ]);
}
