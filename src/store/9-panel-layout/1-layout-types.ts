/** Panels that can be docked in the right dock or float over the canvas */
export const PanelId = {
    layers: 'layers',
    properties: 'properties',
} as const;

export type PanelId = typeof PanelId[keyof typeof PanelId];

export const ALL_PANELS: readonly PanelId[] = [PanelId.layers, PanelId.properties];

export function isPanelId(value: unknown): value is PanelId {
    return ALL_PANELS.includes(value as PanelId);
}

/** Panels stacked one above the other in the dock; each group shows its panels as tabs */
export interface DockGroup {
    tabs: PanelId[];             // Tab order, left to right
    active: PanelId;             // Tab whose content is shown
    size: number;                // Share of the dock height, relative to the other groups
}

/** Floating window position and size in canvas pixels */
export interface FloatRect {
    x: number;
    y: number;
    width: number;
    height: number;
}

/** Where a panel sat in the dock before it was floated */
export interface DockSpot {
    group: number;               // Group index
    index: number;               // Tab index in the group
    newGroup: boolean;           // The panel was alone in its group, so it goes back as its own group
}

export interface PanelLayout {
    dock: DockGroup[];                              // Right dock, top to bottom. A panel that is in no group floats.
    floatRects: Record<PanelId, FloatRect | null>;  // Floating window rect; null is the panel's default spot
    lastDock: Record<PanelId, DockSpot | null>;     // Where a floating panel docks back when closed
    layersFloatingOpen: boolean;                    // A floating Layers window is shown
}

/** Named arrangements offered in the Options dialog; any other arrangement is `custom` */
export const PanelLayoutPreset = {
    floating: 'floating',        // Layers docked, Properties floating
    tabs: 'tabs',                // Layers and Properties as tabs of one dock group
    stacked: 'stacked',          // Layers above Properties in the dock
} as const;

export type PanelLayoutPreset = typeof PanelLayoutPreset[keyof typeof PanelLayoutPreset];
