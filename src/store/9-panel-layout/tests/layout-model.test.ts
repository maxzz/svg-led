import { describe, expect, it } from "vitest";
import { type PanelLayout, PanelId } from "../1-layout-types";
import { applyPreset, defaultPanelLayout, dockAtLastSpot, floatPanel, insertGroup, insertTab, presetOf, sanitizeLayout } from "../2-layout-model";

const { layers, properties } = PanelId;
const shape = (l: PanelLayout) => l.dock.map((g) => g.tabs);

describe("panel layout", () => {
    it("starts with Layers docked and Properties floating", () => {
        const l = defaultPanelLayout();
        expect(shape(l)).toEqual([[layers]]);
        expect(presetOf(l)).toBe('floating');
    });

    it("docks a floating panel as a tab and activates it", () => {
        const l = insertTab(defaultPanelLayout(), properties, 0, 1);
        expect(shape(l)).toEqual([[layers, properties]]);
        expect(l.dock[0].active).toBe(properties);
        expect(presetOf(l)).toBe('tabs');
    });

    it("splits a tab out below its group", () => {
        const tabs = applyPreset(defaultPanelLayout(), 'tabs');
        const l = insertGroup(tabs, properties, 1);
        expect(shape(l)).toEqual([[layers], [properties]]);
        expect(presetOf(l)).toBe('stacked');
    });

    it("keeps group indices stable when the moved panel leaves an empty group", () => {
        const stacked = applyPreset(defaultPanelLayout(), 'stacked');
        expect(shape(insertTab(stacked, layers, 1, 0))).toEqual([[layers, properties]]);
        expect(shape(insertGroup(stacked, layers, 2))).toEqual([[properties], [layers]]);
    });

    it("reorders tabs within a group", () => {
        const tabs = applyPreset(defaultPanelLayout(), 'tabs');
        expect(shape(insertTab(tabs, properties, 0, 0))).toEqual([[properties, layers]]);
    });

    it("floats a panel and docks it back at the same spot", () => {
        const stacked = applyPreset(defaultPanelLayout(), 'stacked');
        const floated = floatPanel(stacked, properties, { x: 10, y: 20, width: 200, height: 0 });
        expect(shape(floated)).toEqual([[layers]]);
        expect(floated.lastDock.properties).toEqual({ group: 1, index: 0, newGroup: true });
        expect(shape(dockAtLastSpot(floated, properties))).toEqual([[layers], [properties]]);

        const tabs = floatPanel(applyPreset(defaultPanelLayout(), 'tabs'), properties, null);
        expect(shape(dockAtLastSpot(tabs, properties))).toEqual([[layers, properties]]);
    });

    it("moves the active tab to a neighbor when the active panel leaves", () => {
        const tabs = insertTab(defaultPanelLayout(), properties, 0, 1);
        expect(floatPanel(tabs, properties, null).dock[0].active).toBe(layers);
    });

    it("migrates the old Properties-as-tab setting", () => {
        const l = sanitizeLayout(undefined, { propertiesAsTab: true, activeTab: 'properties' });
        expect(shape(l)).toEqual([[layers, properties]]);
        expect(l.dock[0].active).toBe(properties);
    });

    it("drops duplicates, unknown panels, and empty groups from stored data", () => {
        const l = sanitizeLayout({ dock: [{ tabs: ['layers', 'bogus'], active: 'x', size: -1 }, { tabs: ['layers'] }, { tabs: [] }] });
        expect(l.dock).toEqual([{ tabs: [layers], active: layers, size: 1 }]);
        expect(l.floatRects).toEqual({ layers: null, properties: null });
    });
});
