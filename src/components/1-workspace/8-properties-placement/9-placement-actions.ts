import { useSnapshot } from "valtio";
import { appSettings, LayersPanelTab, PropertiesPlacement } from "@/store/1-ui-settings";
import { PROPERTIES_POPUP_RIGHT_EDGE_PX } from "../2-props-panel/9-atoms-properties-popup";

/** Properties panel is a tab of the Layers panel rather than a floating popup */
export function isPropertiesInTab(): boolean {
    return appSettings.prefs.propertiesPlacement === PropertiesPlacement.tab;
}

export function useIsPropertiesInTab(): boolean {
    const { prefs } = useSnapshot(appSettings);
    return prefs.propertiesPlacement === PropertiesPlacement.tab;
}

/** Tab the Layers panel shows; always `layers` while the Properties panel is floating */
export function useActiveLayersPanelTab(): LayersPanelTab {
    const { prefs, layersPanel } = useSnapshot(appSettings);
    return prefs.propertiesPlacement === PropertiesPlacement.tab ? layersPanel.activeTab : LayersPanelTab.layers;
}

export function setLayersPanelTab(tab: LayersPanelTab) {
    appSettings.layersPanel.activeTab = tab;
}

/** Opens the Layers panel on the tree, e.g. to reveal a row */
export function showLayersTab() {
    appSettings.layersPanel.open = true;
    appSettings.layersPanel.activeTab = LayersPanelTab.layers;
}

/**
 * Tab placement: opens the Layers panel on the Properties tab, or closes it when that tab is already shown.
 * Floating placement: pins or unpins the popup.
 */
export function togglePropertiesPanel() {
    if (!isPropertiesInTab()) {
        appSettings.prefs.pinProperties = !appSettings.prefs.pinProperties;
        return;
    }

    const panel = appSettings.layersPanel;
    if (panel.open && panel.activeTab === LayersPanelTab.properties) {
        panel.open = false;
    } else {
        panel.open = true;
        panel.activeTab = LayersPanelTab.properties;
    }
}

/** Canvas pixels zoom-to-fit keeps free on the left; nothing to avoid when Properties is a Layers tab */
export function propertiesLeftInsetPx(): number {
    return appSettings.prefs.fitAvoidsProperties && !isPropertiesInTab() ? PROPERTIES_POPUP_RIGHT_EDGE_PX : 0;
}
