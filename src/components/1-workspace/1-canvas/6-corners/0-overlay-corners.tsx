import { useAtomValue } from "jotai";
import { type CornerWidget, WIDGET_HIT_PAD_PX, WIDGET_RADIUS_PX, cornerHoverAtom, cornerReadoutAtom, cornerWidgetsAtom } from "@/tools/4-core-corners";
import { ReadoutTooltip } from "../3-overlay/2-overlay-selection";

/** Corner widgets of the selected paths (Selection and Direct selection), and the radius next to the pointer while one is dragged */
export function Overlay_Corners() {
    const widgets = useAtomValue(cornerWidgetsAtom);
    const readout = useAtomValue(cornerReadoutAtom);

    return (
        <g>
            {widgets.map(
                (w) => <Widget widget={w} key={`${w.nodeId}|${w.key}`} />
            )}
            <ReadoutTooltip readout={readout} />
        </g>
    );
}

/** A ring with a dot: the dot shows that a drag edits the corner; red when the corner asks for more radius than fits */
function Widget({ widget: w }: { widget: CornerWidget; }) {
    const hover = useAtomValue(cornerHoverAtom);
    const hovered = hover?.nodeId === w.nodeId && hover.key === w.key;
    const ring = w.limited ? "stroke-destructive" : w.picked ? "stroke-(--editor-accent)" : "stroke-(--editor-accent)/50";
    const dot = w.limited ? "fill-destructive" : "fill-(--editor-accent)";

    return (
        <g>
            <circle
                data-hit="corner"
                data-nid={w.nodeId}
                data-key={w.key}
                cx={w.x}
                cy={w.y}
                r={WIDGET_RADIUS_PX + WIDGET_HIT_PAD_PX}
                fill="transparent"
                stroke="none"
            />
            <circle cx={w.x} cy={w.y} r={WIDGET_RADIUS_PX} strokeWidth={hovered ? 2 : 1} className={`fill-background ${ring} pointer-events-none`} />
            {w.picked && <circle cx={w.x} cy={w.y} r={1.5} className={`${dot} pointer-events-none`} />}
        </g>
    );
}
