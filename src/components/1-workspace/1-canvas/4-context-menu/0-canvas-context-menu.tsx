import { type ReactNode } from "react";
import { useAtomValue, useSetAtom } from "jotai";
import { ContextMenu, ContextMenuContent, ContextMenuTrigger } from "@/ui/shadcn/context-menu";
import { setMenuHintAtom } from "@/store/4-editor";

import { canvasMenuKindAtom, canvasMenuOpenAtom } from "./9-context-menu-atoms";
import { Entries_Canvas } from "./1-1-entries-canvas";
import { Entries_ToolSelection } from "./1-2-entries-tool-selection";
import { Entries_ToolPoints } from "./1-3-entries-tool-points";

/**
 * Wraps the canvas. Right-click is handled by openCanvasMenuAtom on the canvas (it picks the menu kind);
 * Radix then opens the content, which renders the entries for that kind.
 */
export function CanvasContextMenu({ children }: { children: ReactNode; }) {
    const setMenuHint = useSetAtom(setMenuHintAtom);
    const setMenuOpen = useSetAtom(canvasMenuOpenAtom);

    return (
        <ContextMenu onOpenChange={(open) => { setMenuOpen(open); !open && setMenuHint(null); }}>
            <ContextMenuTrigger className="absolute inset-0">
                {children}
            </ContextMenuTrigger>

            <CanvasMenuContent />
        </ContextMenu>
    );
}

function CanvasMenuContent() {
    const kind = useAtomValue(canvasMenuKindAtom);

    return (
        <ContextMenuContent className="w-64">
            {kind === 'canvas' && <Entries_Canvas />}
            {kind === 'elements' && <Entries_ToolSelection />}
            {kind === 'points' && <Entries_ToolPoints />}
        </ContextMenuContent>
    );
}
