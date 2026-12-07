import { type DockGroup, type DockSpot, type FloatRect, type PanelLayout, ALL_PANELS, PanelId, PanelLayoutPreset } from "./1-layout-types";

// Pure functions: each returns a new layout and leaves its input untouched.

export function dockSpotOf(layout: PanelLayout, id: PanelId): DockSpot | null {
    for (let group = 0; group < layout.dock.length; group++) {
        const index = layout.dock[group].tabs.indexOf(id);
        if (index >= 0) {
            return { group, index, newGroup: layout.dock[group].tabs.length === 1 };
        }
    }
    return null;
}

export function isDocked(layout: PanelLayout, id: PanelId): boolean {
    return dockSpotOf(layout, id) !== null;
}

/** Shows `id` in its dock group */
export function activatePanel(layout: PanelLayout, id: PanelId): PanelLayout {
    return {
        ...layout,
        dock: layout.dock.map((g) => g.tabs.includes(id) ? { ...g, active: id } : g),
    };
}

/** Moves `id` into group `group` (index before the move) at tab `index` (counted without `id`) */
export function insertTab(layout: PanelLayout, id: PanelId, group: number, index: number): PanelLayout {
    const dock = withoutPanel(layout.dock, id);
    const target = dock[group];
    if (!target) {
        return insertGroup(layout, id, layout.dock.length);
    }
    const tabs = [...target.tabs];
    tabs.splice(clamp(index, 0, tabs.length), 0, id);
    dock[group] = { ...target, tabs, active: id };
    return { ...layout, dock: pruned(dock) };
}

/** Moves `id` into a group of its own at boundary `at` (0 is above the first group, `dock.length` below the last; indices before the move) */
export function insertGroup(layout: PanelLayout, id: PanelId, at: number): PanelLayout {
    const dock = withoutPanel(layout.dock, id);
    const others = dock.filter((g) => g.tabs.length);
    const size = others.length ? others.reduce((sum, g) => sum + g.size, 0) / others.length : 1;
    dock.splice(clamp(at, 0, dock.length), 0, { tabs: [id], active: id, size });
    return { ...layout, dock: pruned(dock) };
}

/** Takes `id` out of the dock into a floating window at `rect`, remembering its dock spot */
export function floatPanel(layout: PanelLayout, id: PanelId, rect: FloatRect | null): PanelLayout {
    const spot = dockSpotOf(layout, id);
    return {
        ...layout,
        dock: pruned(withoutPanel(layout.dock, id)),
        floatRects: { ...layout.floatRects, [id]: rect },
        lastDock: spot ? { ...layout.lastDock, [id]: spot } : layout.lastDock,
        layersFloatingOpen: id === PanelId.layers ? true : layout.layersFloatingOpen,
    };
}

/** Docks a floating panel back where it was before it was floated, or at the end of the first group */
export function dockAtLastSpot(layout: PanelLayout, id: PanelId): PanelLayout {
    const spot = layout.lastDock[id];
    const docked = !spot
        ? (layout.dock.length ? insertTab(layout, id, 0, layout.dock[0].tabs.length) : insertGroup(layout, id, 0))
        : spot.newGroup || spot.group >= layout.dock.length
            ? insertGroup(layout, id, spot.group)
            : insertTab(layout, id, spot.group, spot.index);
    return activatePanel(docked, id);
}

//---------------------------------------------------------------------------
// Presets

const PRESET_DOCKS: Record<PanelLayoutPreset, PanelId[][]> = {
    floating: [[PanelId.layers]],
    tabs: [[PanelId.layers, PanelId.properties]],
    stacked: [[PanelId.layers], [PanelId.properties]],
};

/** Rearranges the dock as `preset`; floating positions are kept */
export function applyPreset(layout: PanelLayout, preset: PanelLayoutPreset): PanelLayout {
    return {
        ...layout,
        dock: PRESET_DOCKS[preset].map((tabs) => ({ tabs: [...tabs], active: tabs[0], size: 1 })),
        lastDock: emptyLastDock(),
        layersFloatingOpen: false,
    };
}

export function presetOf(layout: PanelLayout): PanelLayoutPreset | 'custom' {
    const shape = JSON.stringify(layout.dock.map((g) => g.tabs));
    const found = Object.values(PanelLayoutPreset).find((p) => JSON.stringify(PRESET_DOCKS[p]) === shape);
    return found ?? 'custom';
}

export function defaultPanelLayout(): PanelLayout {
    return applyPreset({ dock: [], floatRects: emptyFloatRects(), lastDock: emptyLastDock(), layersFloatingOpen: false }, PanelLayoutPreset.floating);
}

//---------------------------------------------------------------------------
// Loading

/** Settings saved before panel docking: Properties was either floating or a tab of the Layers panel */
export interface LegacyPanelSettings {
    propertiesAsTab: boolean;
    activeTab: unknown;
}

/** Turns stored data into a valid layout: every panel at most once in the dock, no empty groups, sane numbers */
export function sanitizeLayout(value: unknown, legacy?: LegacyPanelSettings): PanelLayout {
    const v = value as Partial<PanelLayout> | undefined;
    if (!v || !Array.isArray(v.dock)) {
        const layout = defaultPanelLayout();
        if (!legacy?.propertiesAsTab) {
            return layout;
        }
        const tabbed = applyPreset(layout, PanelLayoutPreset.tabs);
        return legacy.activeTab === PanelId.properties ? activatePanel(tabbed, PanelId.properties) : tabbed;
    }

    const seen = new Set<PanelId>();
    const dock: DockGroup[] = [];
    for (const g of v.dock as Partial<DockGroup>[]) {
        const tabs = (Array.isArray(g?.tabs) ? g.tabs : []).filter((t): t is PanelId => ALL_PANELS.includes(t) && !seen.has(t));
        tabs.forEach((t) => seen.add(t));
        if (tabs.length) {
            const size = typeof g.size === 'number' && Number.isFinite(g.size) && g.size > 0 ? g.size : 1;
            dock.push({ tabs, active: tabs.includes(g.active as PanelId) ? g.active as PanelId : tabs[0], size });
        }
    }

    const floatRects = emptyFloatRects();
    const lastDock = emptyLastDock();
    for (const id of ALL_PANELS) {
        floatRects[id] = rectFrom(v.floatRects?.[id]);
        lastDock[id] = spotFrom(v.lastDock?.[id]);
    }

    return { dock, floatRects, lastDock, layersFloatingOpen: v.layersFloatingOpen !== false };
}

//---------------------------------------------------------------------------

/** Copy of `dock` without `id`; groups left empty stay, so group indices still match the input */
function withoutPanel(dock: DockGroup[], id: PanelId): DockGroup[] {
    return dock.map((g) => {
        if (!g.tabs.includes(id)) {
            return g;
        }
        const tabs = g.tabs.filter((t) => t !== id);
        const at = g.tabs.indexOf(id);
        const active = g.active === id ? tabs[Math.min(at, tabs.length - 1)] : g.active;
        return { ...g, tabs, active };
    });
}

function pruned(dock: DockGroup[]): DockGroup[] {
    return dock.filter((g) => g.tabs.length);
}

function clamp(n: number, min: number, max: number): number {
    return Math.min(max, Math.max(min, n));
}

function emptyFloatRects(): Record<PanelId, FloatRect | null> {
    return { layers: null, properties: null };
}

function emptyLastDock(): Record<PanelId, DockSpot | null> {
    return { layers: null, properties: null };
}

function rectFrom(value: unknown): FloatRect | null {
    const r = value as Partial<FloatRect> | null | undefined;
    const ok = r && [r.x, r.y, r.width, r.height].every((n) => typeof n === 'number' && Number.isFinite(n));
    return ok ? { x: r.x!, y: r.y!, width: r.width!, height: r.height! } : null;
}

function spotFrom(value: unknown): DockSpot | null {
    const s = value as Partial<DockSpot> | null | undefined;
    const ok = s && Number.isInteger(s.group) && Number.isInteger(s.index) && typeof s.newGroup === 'boolean';
    return ok ? { group: Math.max(0, s.group!), index: Math.max(0, s.index!), newGroup: s.newGroup! } : null;
}
