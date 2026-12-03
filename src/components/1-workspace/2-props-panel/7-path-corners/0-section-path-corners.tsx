import { type ReactNode } from "react";
import { useAtom, useAtomValue, useSetAtom, useStore } from "jotai";
import { useSnapshot } from "valtio";
import { Popover, PopoverAnchor, PopoverContent } from "@/ui/shadcn/popover";
import { Slider } from "@/ui/shadcn/slider";
import { IconCornerKind_1_Round, IconCornerKind_2_Inverted, IconCornerKind_3_Chamfer } from "@/ui/icons/normal/svg-led";
import { classNames } from "@/utils";

import { type CornerKind, CORNER_KIND_LABELS } from "@/svg-core";
import { appSettings } from "@/store/1-ui-settings";
import { displayShortcut, getCommand, runCommandAtom } from "@/commands";
import { setPickedCornersAtom } from "@/tools/4-core-corners";
import { type SectionProps } from "../1-sections/9-registry";
import { type SegmentOption, CollapsibleSection, Segmented, optionButtonClasses, segmentButtonClasses, segmentGroupClasses } from "../2-props-panel-controls/2-section";
import { NumberField } from "../2-props-panel-controls/3-0-number-field";
import { PresenceRow } from "../2-props-panel-controls/5-presence-controls";
import { MIXED } from "../2-props-panel-controls/1-mixed";
import { pathCornersSliderOpenAtom, pathCornersSummaryAtom } from "./9-atoms-section-path-corners";

/**
 * Radius and type of the picked corners of the selected paths: those whose widgets have a dot.
 * In Direct selection these are the corners of the selected anchors, or every corner of a path with no anchor selected.
 */
export function Section_PathCorners(_props: SectionProps) {
    const summary = useAtomValue(pathCornersSummaryAtom);
    const setCorners = useSetAtom(setPickedCornersAtom);
    const { propertySections } = useSnapshot(appSettings);
    if (!summary) {
        return null;
    }

    return (
        <CollapsibleSection
            title={summary.count === 1 ? "Path corner" : `Path corners (${summary.count})`}
            open={propertySections.pathCornersOpen}
            onOpenChange={(open) => { appSettings.propertySections.pathCornersOpen = open; }}
        >
            <PresenceRow>
                <div className="flex items-center">
                    <RowPrefix>
                        Type
                    </RowPrefix>
                    <Segmented
                        className={segmentGroupClasses}
                        buttonClassName={classNames(segmentButtonClasses, "h-5 min-w-5 px-0.75 ring-offset-0!")}
                        options={KIND_OPTIONS}
                        value={summary.kind === MIXED ? undefined : summary.kind}
                        onChange={(kind) => setCorners({ patch: { kind } })}
                    />
                </div>
            </PresenceRow>

            <PresenceRow>
                <div className="flex items-center">
                    <RowPrefix>
                        Radius
                    </RowPrefix>
                    <RadiusField />
                </div>
            </PresenceRow>

            <PresenceRow>
                <div className="flex items-center gap-1">
                    <CommandButton id="object.removeCornerRounding">Sharp</CommandButton>
                    <CommandButton id="object.expandCorners">Expand</CommandButton>
                    <CommandButton id="object.corners">More…</CommandButton>
                </div>
            </PresenceRow>
        </CollapsibleSection>
    );
}

/** Radius field; its popup slider opens while the field is focused */
function RadiusField() {
    const summary = useAtomValue(pathCornersSummaryAtom);
    const [open, setOpen] = useAtom(pathCornersSliderOpenAtom);
    const setCorners = useSetAtom(setPickedCornersAtom);
    if (!summary) {
        return null;
    }
    const numeric = typeof summary.radius === 'number' ? summary.radius : 0;

    /** Clicks and focus moves inside the field must not close the popup */
    function keepOpenOnField(e: Event) {
        if ((e.target as Element).closest?.('[data-path-corner-field]')) {
            e.preventDefault();
        }
    }

    return (
        <Popover open={open} onOpenChange={setOpen}>
            <PopoverAnchor asChild>
                <div className="-ml-1 w-16" data-path-corner-field onFocus={() => setOpen(true)}>
                    <NumberField
                        className="h-5.5 rounded"
                        value={summary.radius}
                        min={0}
                        step={0.5}
                        onChange={(r) => setCorners({ patch: { r }, mergeKey: 'path-corners-radius' })}
                    />
                </div>
            </PopoverAnchor>

            <PopoverContent
                className="p-2 w-40 rounded flex-row items-center gap-1.5"
                side="bottom"
                align="start"
                onOpenAutoFocus={(e) => e.preventDefault()}
                onCloseAutoFocus={(e) => e.preventDefault()}
                onFocusOutside={keepOpenOnField}
                onPointerDownOutside={keepOpenOnField}
            >
                <Slider
                    className="min-w-0 flex-1"
                    min={0}
                    max={summary.max}
                    step={summary.max > 20 ? 0.5 : 0.1}
                    value={[Math.min(numeric, summary.max)]}
                    onValueChange={([r]) => setCorners({ patch: { r }, mergeKey: 'path-corners-radius' })}
                />
            </PopoverContent>
        </Popover>
    );
}

/** Text button bound to a command: label, shortcut and enabled state come from the command registry */
function CommandButton({ id, children }: { id: string; children: ReactNode; }) {
    const store = useStore();
    const run = useSetAtom(runCommandAtom);
    useAtomValue(pathCornersSummaryAtom); // re-evaluate the enabled state when the corners change

    const cmd = getCommand(id);
    if (!cmd) {
        return null;
    }
    const enabled = !cmd.enabled || cmd.enabled(store.get);
    const title = cmd.shortcut ? `${cmd.description ?? cmd.label} — ${displayShortcut(cmd.shortcut)}` : cmd.description ?? cmd.label;

    return (
        <button className={classNames(optionButtonClasses, "h-5.5")} disabled={!enabled} title={title} onClick={() => run(id)} type="button">
            {children}
        </button>
    );
}

function RowPrefix({ children }: { children: string; }) {
    return (
        <span className="shrink-0 select-none w-10 text-[10px] text-muted-foreground">
            {children}
        </span>
    );
}

const KIND_OPTIONS: SegmentOption<CornerKind>[] = [
    { value: 'round', label: <IconCornerKind_1_Round className="size-3.5" />, title: CORNER_KIND_LABELS.round },
    { value: 'inverted', label: <IconCornerKind_2_Inverted className="size-3.5" />, title: CORNER_KIND_LABELS.inverted },
    { value: 'chamfer', label: <IconCornerKind_3_Chamfer className="size-3.5" />, title: CORNER_KIND_LABELS.chamfer },
];
