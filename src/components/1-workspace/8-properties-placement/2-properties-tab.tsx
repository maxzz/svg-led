import { useAtomValue } from "jotai";
import { ScrollArea } from "@/ui/shadcn/scroll-area";
import { SelectionProperties, selectionTitle, useSelectedNodes } from "../2-props-panel/3-selection-properties";
import { ToolProperties } from "../2-props-panel/4-tool-properties";
import { propertiesModeAtom } from "../2-props-panel/9-atoms-properties-popup";

/** Content of the Properties tab in the Layers panel: the same sections as the floating popup */
export function PropertiesTab() {
    const mode = useAtomValue(propertiesModeAtom);
    const { nodes } = useSelectedNodes();

    const title = mode === 'tool'
        ? 'Tool style'
        : (mode === 'selection' && selectionTitle(nodes)) || null;

    return (
        <ScrollArea className="grow min-h-0 text-xs" fixedWidth fullHeight>
            <div className="pl-2 pr-3 pt-2 pb-3 flex flex-col gap-3">
                {title && <div className="pl-1 font-medium text-muted-foreground truncate">{title}</div>}

                {mode === 'selection' && <SelectionProperties />}
                {mode === 'tool' && <ToolProperties />}
                {!mode && <div className="pl-4 select-none text-muted-foreground">Nothing selected</div>}
            </div>
        </ScrollArea>
    );
}
