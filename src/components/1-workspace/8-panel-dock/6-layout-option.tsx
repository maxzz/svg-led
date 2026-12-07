import { useId } from "react";
import { useSnapshot } from "valtio";
import { appSettings } from "@/store/1-ui-settings";
import { type PanelLayout, PanelLayoutPreset, presetOf } from "@/store/9-panel-layout";
import { Button } from "@/ui/shadcn/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/ui/shadcn/select";
import { OptionLabel } from "@/components/4-dialogs/8-3-options/8-option-label";
import { applyLayoutPreset, resetPanelLayout } from "./a-dock-atoms";

/** Options dialog row: arranges the dock as a preset; shows Custom for arrangements made by dragging */
export function PanelLayoutSelect() {
    const { panelLayout } = useSnapshot(appSettings);
    const value = presetOf(panelLayout as PanelLayout);
    const id = useId();

    return (
        <div className="flex items-center justify-between gap-4">
            <OptionLabel
                htmlFor={id}
                tip={<>
                    <div><b>Properties floating:</b> Layers in the right dock, Properties floats over the canvas.</div>
                    <div><b>Tabs:</b> Layers and Properties are tabs of the right dock.</div>
                    <div><b>Stacked:</b> Properties sits under Layers in the right dock.</div>
                    <div>Drag a panel tab or a floating window header to rearrange: drop it on a tab row to add a tab, on a panel to stack it, or on the canvas to float it.</div>
                </>}
            >
                Panel layout
            </OptionLabel>

            <div className="flex items-center gap-1.5">
                <Select value={value} onValueChange={(v) => applyLayoutPreset(v as PanelLayoutPreset)}>
                    <SelectTrigger id={id} className="min-w-36" size="sm">
                        <SelectValue />
                    </SelectTrigger>

                    <SelectContent position="popper" align="end">
                        {PRESET_ITEMS.map(
                            ([label, preset]) => (
                                <SelectItem value={preset} key={preset}>
                                    {label}
                                </SelectItem>
                            )
                        )}
                        <SelectItem value="custom" disabled>
                            Custom
                        </SelectItem>
                    </SelectContent>
                </Select>

                <Button variant="outline" size="sm" title="Default layout, with floating windows back at their default spots" onClick={resetPanelLayout}>
                    Reset
                </Button>
            </div>
        </div>
    );
}

const PRESET_ITEMS: readonly (readonly [label: string, preset: PanelLayoutPreset])[] = [
    ["Properties floating", PanelLayoutPreset.floating],
    ["Tabs", PanelLayoutPreset.tabs],
    ["Stacked", PanelLayoutPreset.stacked],
];
