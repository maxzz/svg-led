import { useId } from "react";
import { useSnapshot } from "valtio";
import { appSettings, PropertiesPlacement } from "@/store/1-ui-settings";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/ui/shadcn/select";
import { OptionLabel } from "@/components/4-dialogs/8-3-options/8-option-label";

/** Options dialog row: floating popup or a tab of the Layers panel */
export function PropertiesPlacementSelect() {
    const { prefs } = useSnapshot(appSettings);
    const id = useId();

    return (
        <div className="flex items-center justify-between gap-4">
            <OptionLabel
                htmlFor={id}
                tip={<>
                    <div><b>Floating:</b> the Properties panel floats over the canvas under the main toolbar.</div>
                    <div><b>Layers tab:</b> the Properties panel is a tab next to Layers in the right panel, and leaves the canvas free.</div>
                </>}
            >
                Properties panel
            </OptionLabel>

            <Select value={prefs.propertiesPlacement} onValueChange={(value) => { appSettings.prefs.propertiesPlacement = value as PropertiesPlacement; }}>
                <SelectTrigger id={id} className="min-w-36" size="sm">
                    <SelectValue />
                </SelectTrigger>

                <SelectContent position="popper" align="end">
                    {PLACEMENT_ITEMS.map(
                        ([label, value]) => (
                            <SelectItem value={value} key={value}>
                                {label}
                            </SelectItem>
                        )
                    )}
                </SelectContent>
            </Select>
        </div>
    );
}

const PLACEMENT_ITEMS: readonly (readonly [label: string, value: PropertiesPlacement])[] = [
    ["Floating", PropertiesPlacement.floating],
    ["Layers tab", PropertiesPlacement.tab],
];
