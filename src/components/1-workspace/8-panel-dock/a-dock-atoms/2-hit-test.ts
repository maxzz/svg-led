import { type PanelId } from "@/store/9-panel-layout";

export interface ScreenRect {
    left: number;
    top: number;
    width: number;
    height: number;
}

/**
 * Where a dragged panel lands. Drop zones are marked in the DOM:
 * `data-dock-zone="tabs"` (group header), `data-dock-zone="body"` (group content), `data-dock-zone="edge"` (shown while the dock is hidden).
 */
export type DropTarget =
    | { kind: 'tab'; group: number; index: number; indicator: ScreenRect; }   // Becomes a tab of `group` at `index`
    | { kind: 'group'; at: number; indicator: ScreenRect; }                   // Becomes its own group at boundary `at`
    | { kind: 'edge'; indicator: ScreenRect; };                               // Creates the dock

/** The topmost drop zone under the pointer, skipping the dragged panel's own floating window */
export function hitDropTarget(x: number, y: number, dragged: PanelId): DropTarget | null {
    for (const el of document.elementsFromPoint(x, y)) {
        if (el.closest('[data-float-window]')?.getAttribute('data-float-window') === dragged) {
            continue;
        }
        const zone = el.closest<HTMLElement>('[data-dock-zone]');
        return zone ? targetOf(zone, x, y, dragged) : null;
    }
    return null;
}

function targetOf(zone: HTMLElement, x: number, y: number, dragged: PanelId): DropTarget | null {
    const kind = zone.dataset.dockZone;
    const group = Number(zone.dataset.dockGroup);
    const r = zone.getBoundingClientRect();

    if (kind === 'edge') {
        return { kind: 'edge', indicator: rectOf(r) };
    }

    if (kind === 'tabs') {
        const tabs = [...zone.querySelectorAll<HTMLElement>('[data-dock-tab]')]
            .filter((t) => t.dataset.dockTab !== dragged)
            .map((t) => t.getBoundingClientRect());
        const index = tabs.filter((t) => t.left + t.width / 2 < x).length;
        const lineX = index < tabs.length
            ? tabs[index].left - TAB_GAP / 2
            : tabs.length ? tabs[tabs.length - 1].right + TAB_GAP / 2 : r.left + TAB_GAP;
        return { kind: 'tab', group, index, indicator: { left: lineX - 1, top: r.top + 4, width: 2, height: r.height - 8 } };
    }

    if (kind === 'body') {
        const section = (zone.closest('[data-dock-section]') ?? zone).getBoundingClientRect();
        const upper = y < r.top + r.height / 2;
        const lineY = upper ? section.top : section.bottom - 3;
        return { kind: 'group', at: upper ? group : group + 1, indicator: { left: section.left, top: lineY, width: section.width, height: 3 } };
    }

    return null;
}

/** Gap between tab headers in px; keep in sync with `gap-3` in `DockGroupView` */
const TAB_GAP = 12;

function rectOf(r: DOMRect): ScreenRect {
    return { left: r.left, top: r.top, width: r.width, height: r.height };
}
