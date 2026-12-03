import { useAtomValue, useSetAtom } from "jotai";
import { motion, useDragControls, useMotionValue } from "motion/react";
import { Dialog as DialogPrimitive } from "radix-ui";
import { Button } from "@/ui/shadcn/button";
import { Dialog, DialogDescription, DialogPortal, DialogTitle } from "@/ui/shadcn/dialog";
import { Slider } from "@/ui/shadcn/slider";
import { IconCornerKind_1_Round, IconCornerKind_2_Inverted, IconCornerKind_3_Chamfer } from "@/ui/icons/normal/svg-led";
import { type CornerKind, CORNER_KIND_LABELS } from "@/svg-core";
import { NumberField } from "@/components/1-workspace/2-props-panel/2-props-panel-controls/3-0-number-field";
import { type SegmentOption, Segmented } from "@/components/1-workspace/2-props-panel/2-props-panel-controls/2-section";
import { MIXED } from "@/components/1-workspace/2-props-panel/2-props-panel-controls/1-mixed";
import { closeCornersDialogAtom, cornersDialogAtom, setCornersDialogValueAtom } from "@/tools/4-core-corners";

const labelClasses = "whitespace-nowrap text-xs text-muted-foreground";

/** Corners dialog: the type and radius of the corners it opened on, previewed on the canvas (double-click a corner widget) */
export function CornersDialog() {
    const open = useAtomValue(cornersDialogAtom) !== null;
    const close = useSetAtom(closeCornersDialogAtom);
    if (!open) {
        return null;
    }

    return (
        <Dialog open onOpenChange={(next) => { if (!next) close(false); }}>
            <DialogPortal>
                <DialogPrimitive.Overlay className="fixed inset-0 bg-transparent z-50" />
                <DialogPrimitive.Content
                    className="fixed inset-0 outline-none pointer-events-none z-50"
                    aria-describedby={DESCRIPTION_ID}
                    onPointerDownOutside={(e) => e.preventDefault()}
                    onInteractOutside={(e) => e.preventDefault()}
                >
                    <CornersPanel />
                </DialogPrimitive.Content>
            </DialogPortal>
        </Dialog>
    );
}

function CornersPanel() {
    const session = useAtomValue(cornersDialogAtom);
    const setValue = useSetAtom(setCornersDialogValueAtom);
    const close = useSetAtom(closeCornersDialogAtom);
    const drag = useDragControls();
    const x = useMotionValue(0);
    const y = useMotionValue(0);
    if (!session) {
        return null;
    }
    const count = [...session.targets.values()].reduce((n, keys) => n + keys.length, 0);
    const xLimit = Math.max(80, window.innerWidth / 2 - 80);
    const yLimit = Math.max(60, window.innerHeight / 2 - 60);

    return (
        <motion.div
            className="absolute top-1/2 left-1/2 w-60 text-sm text-foreground bg-background border rounded-lg shadow-lg pointer-events-auto"
            drag
            dragControls={drag}
            dragListener={false}
            dragMomentum={false}
            dragElastic={0}
            dragConstraints={{ left: -xLimit, right: xLimit, top: -yLimit, bottom: yLimit }}
            style={{ x, y, translateX: '-50%', translateY: '-50%' }}
            data-dialog="corners"
        >
            <div
                className="select-none touch-none px-3 py-1.5 border-b flex items-center justify-between cursor-grab active:cursor-grabbing"
                onPointerDown={(e) => drag.start(e)}
            >
                <DialogTitle className="text-sm">Corners</DialogTitle>
                <span className="text-xs text-muted-foreground">{count === 1 ? '1 corner' : `${count} corners`}</span>
                <DialogDescription id={DESCRIPTION_ID} className="sr-only">
                    Sets the type and radius of the picked path corners. The canvas shows the result while the dialog is open.
                </DialogDescription>
            </div>

            <form className="px-3 py-2 flex flex-col gap-2" onSubmit={(e) => { e.preventDefault(); close(true); }}>
                <div className="grid grid-cols-[auto_minmax(0,1fr)] items-center gap-x-2 gap-y-2">
                    <span className={labelClasses}>Corner</span>
                    <Segmented
                        options={KIND_OPTIONS}
                        value={session.kind ?? undefined}
                        onChange={(kind) => setValue({ kind })}
                    />

                    <span className={labelClasses}>Radius</span>
                    <NumberField
                        value={session.radius ?? MIXED}
                        min={0}
                        step={0.5}
                        onChange={(r) => setValue({ r })}
                    />

                    <span />
                    <Slider
                        min={0}
                        max={Math.max(session.max, session.radius ?? 0)}
                        step={session.max > 20 ? 0.5 : 0.1}
                        value={[session.radius ?? 0]}
                        onValueChange={([r]) => setValue({ r })}
                    />
                </div>

                <div className="flex justify-end gap-1.5">
                    <Button type="button" variant="outline" size="sm" onClick={() => close(false)}>Cancel</Button>
                    <Button type="submit" size="sm">OK</Button>
                </div>
            </form>
        </motion.div>
    );
}

const KIND_OPTIONS: SegmentOption<CornerKind>[] = [
    { value: 'round', label: <IconCornerKind_1_Round className="size-4" />, title: CORNER_KIND_LABELS.round },
    { value: 'inverted', label: <IconCornerKind_2_Inverted className="size-4" />, title: CORNER_KIND_LABELS.inverted },
    { value: 'chamfer', label: <IconCornerKind_3_Chamfer className="size-4" />, title: CORNER_KIND_LABELS.chamfer },
];

const DESCRIPTION_ID = "corners-dialog-description";
