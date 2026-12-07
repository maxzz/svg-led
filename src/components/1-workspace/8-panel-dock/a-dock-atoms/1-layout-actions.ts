import { useSnapshot } from "valtio";
import { appSettings } from "@/store/1-ui-settings";
import { jotaiStore } from "@/store/8-jotai-store";
import { canvasSizeAtom } from "@/store/4-editor";
import {
    type FloatRect, type PanelLayout, type PanelLayoutPreset, PanelId,
    activatePanel, applyPreset, defaultPanelLayout, dockAtLastSpot, isDocked,
} from "@/store/9-panel-layout";
import { PROPERTIES_POPUP_RIGHT_EDGE_PX } from "../../2-props-panel/9-atoms-properties-popup";

function setLayout(next: PanelLayout) {
    appSettings.panelLayout = next;
}

//---------------------------------------------------------------------------
// Queries

export function isPropertiesFloating(): boolean {
    return !isDocked(appSettings.panelLayout, PanelId.properties);
}

export function useIsPropertiesFloating(): boolean {
    const { panelLayout } = useSnapshot(appSettings);
    return !isDocked(panelLayout as PanelLayout, PanelId.properties);
}

/** The dock is shown: it is open and holds at least one panel */
export function useIsDockVisible(): boolean {
    const { layersPanel, panelLayout } = useSnapshot(appSettings);
    return layersPanel.open && panelLayout.dock.length > 0;
}

//---------------------------------------------------------------------------
// Tabs and visibility

export function activateTab(id: PanelId) {
    setLayout(activatePanel(appSettings.panelLayout, id));
}

/** Shows the Layers panel wherever it is, e.g. to reveal a row */
export function showLayersPanel() {
    if (isDocked(appSettings.panelLayout, PanelId.layers)) {
        appSettings.layersPanel.open = true;
        activateTab(PanelId.layers);
    } else {
        appSettings.panelLayout.layersFloatingOpen = true;
    }
}

/** The Layers button and Ctrl+Shift+L: shows or hides the right dock (Layers / Properties tabs). Floating windows are not affected. */
export function toggleLayersPanel() {
    if (appSettings.layersPanel.open) {
        appSettings.layersPanel.open = false;
        return;
    }
    const layout = appSettings.panelLayout;
    if (!layout.dock.length) {
        // Nothing is docked: the Layers panel moves into the dock so that the dock has something to show
        setLayout({ ...dockAtLastSpot(layout, PanelId.layers), layersFloatingOpen: false });
    }
    appSettings.layersPanel.open = true;
}

/** Docked: opens the dock on the Properties tab, or closes the dock when that tab is already shown. Floating: pins or unpins the window. */
export function togglePropertiesPanel() {
    const layout = appSettings.panelLayout;
    if (!isDocked(layout, PanelId.properties)) {
        appSettings.prefs.pinProperties = !appSettings.prefs.pinProperties;
        return;
    }

    const shown = layout.dock.some((g) => g.active === PanelId.properties);
    if (appSettings.layersPanel.open && shown) {
        appSettings.layersPanel.open = false;
    } else {
        appSettings.layersPanel.open = true;
        activateTab(PanelId.properties);
    }
}

/** Close button of a floating window: docks back where it was when the right dock is shown, otherwise it is hidden (Layers); Properties always docks back */
export function closeFloatingPanel(id: PanelId) {
    if (id === PanelId.layers) {
        if (appSettings.layersPanel.open) {
            setLayout({ ...dockAtLastSpot(appSettings.panelLayout, PanelId.layers), layersFloatingOpen: false });
        } else {
            appSettings.panelLayout.layersFloatingOpen = false;
        }
        return;
    }
    setLayout(dockAtLastSpot(appSettings.panelLayout, id));
    appSettings.layersPanel.open = true;
}

//---------------------------------------------------------------------------
// Floating rects

export function setFloatRect(id: PanelId, rect: FloatRect) {
    appSettings.panelLayout.floatRects[id] = rect;
}

/** Fixed width of the floating Properties window; keep in sync with `w-50` in `Island_PropertiesPopup` */
export const PROPERTIES_FLOAT_WIDTH = 200;

export const DEFAULT_LAYERS_FLOAT_SIZE = { width: 260, height: 420 };

/** Canvas pixels zoom-to-fit keeps free on the left: room for the floating Properties window when it sits in the left half */
export function propertiesLeftInsetPx(): number {
    if (!appSettings.prefs.fitAvoidsProperties || !isPropertiesFloating()) {
        return 0;
    }
    const rect = appSettings.panelLayout.floatRects.properties;
    if (!rect) {
        return PROPERTIES_POPUP_RIGHT_EDGE_PX;
    }
    const canvasWidth = jotaiStore.get(canvasSizeAtom).width;
    return rect.x + PROPERTIES_FLOAT_WIDTH / 2 < canvasWidth / 2 ? Math.max(0, rect.x + PROPERTIES_FLOAT_WIDTH) : 0;
}

//---------------------------------------------------------------------------
// Presets

export function applyLayoutPreset(preset: PanelLayoutPreset) {
    setLayout(applyPreset(appSettings.panelLayout, preset));
    appSettings.layersPanel.open = true;
}

/** Default arrangement with all floating windows back at their default spots */
export function resetPanelLayout() {
    setLayout(defaultPanelLayout());
}
