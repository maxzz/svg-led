import { Fragment } from "react";
import { useAtomValue, useSetAtom } from "jotai";
import { useSnapshot } from "valtio";
import { AnimatePresence, motion } from "motion/react";
import { appSettings } from "@/store/1-ui-settings";
import { isLayersPanelResizingAtom, layersResizeDownAtom, layersResizeMoveAtom, layersResizeUpAtom } from "../6-layers-panel/a-layer-atoms";
import { useIsDockVisible } from "./a-dock-atoms";
import { DockGroupView, DockSplitter } from "./1-dock-group";

/** Right dock: slides out from the right edge and holds the docked panels, as tabs or stacked */
export function DockPanel() {
    const { layersPanel, panelLayout } = useSnapshot(appSettings);
    const resizing = useAtomValue(isLayersPanelResizingAtom);
    const visible = useIsDockVisible();

    return (
        <AnimatePresence initial={false}>
            {visible && (
                <motion.aside
                    className="relative shrink-0 h-full bg-background border-l overflow-hidden"
                    initial={{ width: 0 }}
                    animate={{ width: layersPanel.width }}
                    exit={{ width: 0 }}
                    transition={resizing ? { duration: 0 } : SLIDE}
                >
                    <div className="h-full flex flex-col" style={{ width: layersPanel.width }}>
                        {panelLayout.dock.map(
                            (group, index) => (
                                <Fragment key={group.tabs.join()}>
                                    {index > 0 && <DockSplitter index={index - 1} />}
                                    <DockGroupView group={group} index={index} />
                                </Fragment>
                            )
                        )}
                    </div>
                    <WidthHandle />
                </motion.aside>
            )}
        </AnimatePresence>
    );
}

const SLIDE = { type: 'spring', stiffness: 420, damping: 40 } as const;

function WidthHandle() {
    const down = useSetAtom(layersResizeDownAtom);
    const move = useSetAtom(layersResizeMoveAtom);
    const up = useSetAtom(layersResizeUpAtom);

    return (
        <div
            className="absolute top-0 left-0 w-1.5 h-full hover:bg-(--editor-accent)/30 active:bg-(--editor-accent)/50 transition-colors cursor-col-resize touch-none"
            onPointerDown={(e) => down({ clientX: e.clientX, pointerId: e.pointerId, target: e.currentTarget })}
            onPointerMove={(e) => move({ clientX: e.clientX })}
            onPointerUp={() => up()}
            onPointerCancel={() => up()}
        />
    );
}
