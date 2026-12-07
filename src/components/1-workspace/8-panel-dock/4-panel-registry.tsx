import { type ComponentType } from "react";
import { type PanelId } from "@/store/9-panel-layout";
import { LayersPanelContent } from "../6-layers-panel";
import { PropertiesContent } from "./5-properties-content";

interface PanelDef {
    label: string;
    Content: ComponentType;
    keepMounted: boolean;        // Stays mounted under an inactive tab, e.g. to keep its scroll position
}

export const PANELS: Record<PanelId, PanelDef> = {
    layers: { label: "Layers", Content: LayersPanelContent, keepMounted: true },
    properties: { label: "Properties", Content: PropertiesContent, keepMounted: false },
};
