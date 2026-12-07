import { proxy, subscribe } from 'valtio';
import { type ThemeMode, themeApplyMode } from '../utils/theme-apply';
import { STORAGE_KEYS } from './2-persist/8-storage-key-defs';

/** How the Welcome page opens onto the main page and closes back over it */
export const WelcomeTransition = {
    quadrants: 'quadrants',      // Splits into four quarters that fly out to the corners
    doors: 'doors',              // Parts in the middle like a pair of sliding doors
} as const;

export type WelcomeTransition = typeof WelcomeTransition[keyof typeof WelcomeTransition];

function isWelcomeTransition(value: unknown): value is WelcomeTransition {
    return Object.values<unknown>(WelcomeTransition).includes(value);
}

/** Which elements a selection marquee picks */
export const SelectionMode = {
    inclusive: 'inclusive',      // Only elements lying entirely inside the marquee are selected
    exclusive: 'exclusive',      // Any element the marquee touches is selected
} as const;

export type SelectionMode = typeof SelectionMode[keyof typeof SelectionMode];

function isSelectionMode(value: unknown): value is SelectionMode {
    return Object.values<unknown>(SelectionMode).includes(value);
}

/** Where the tool hint line is shown */
export const HintPlacement = {
    none: 'none',                // Hidden
    top: 'top',                  // Under the main toolbar
    bottom: 'bottom',            // Bottom row, between the Zoom/Undo and Help islands
} as const;

export type HintPlacement = typeof HintPlacement[keyof typeof HintPlacement];

function isHintPlacement(value: unknown): value is HintPlacement {
    return Object.values<unknown>(HintPlacement).includes(value);
}

/** Where the Properties panel is shown */
export const PropertiesPlacement = {
    floating: 'floating',        // Floating popup under the main toolbar
    tab: 'tab',                  // Tab of the Layers panel
} as const;

export type PropertiesPlacement = typeof PropertiesPlacement[keyof typeof PropertiesPlacement];

function isPropertiesPlacement(value: unknown): value is PropertiesPlacement {
    return Object.values<unknown>(PropertiesPlacement).includes(value);
}

/** Tabs of the Layers panel; the Properties tab exists only with `PropertiesPlacement.tab` */
export const LayersPanelTab = {
    layers: 'layers',
    properties: 'properties',
} as const;

export type LayersPanelTab = typeof LayersPanelTab[keyof typeof LayersPanelTab];

function isLayersPanelTab(value: unknown): value is LayersPanelTab {
    return Object.values<unknown>(LayersPanelTab).includes(value);
}

export interface CodePanelSettings {
    open: boolean;               // Code panel is slid out
    width: number;               // Panel width in px
    sync: boolean;               // Two-way sync between the source code and the canvas
}

export interface LayersPanelSettings {
    open: boolean;               // Layers panel is slid out from the right edge
    width: number;               // Panel width in px
    activeTab: LayersPanelTab;   // Tab shown when the Properties panel is placed in the Layers panel
}

export interface EditorPreferences {
    showViewBox: boolean;        // Draw the viewBox frame and dim everything outside it
    showRulers: boolean;         // Draw rulers along the top and left edges of the viewBox frame
    showPointerCoords: boolean;  // Show the pointer position in document units under the viewBox numbers in the help island
    showGrid: boolean;           // Draw the grid in document units
    snapToGrid: boolean;         // Snap dragged points to the grid
    snapToObjects: boolean;      // Snap dragged elements to the edges and centers of other elements (Ctrl also snaps while dragging)
    smartGuides: boolean;        // Direct selection: dragged points and handles snap to other points, handles and elements, with guide lines
    gridSize: number;            // Grid step in document units
    precision: number;           // Decimal digits written to the SVG source
    fitAvoidsProperties: boolean; // Zoom to fit centers content in the area left of the Properties panel
    pinProperties: boolean;      // Properties panel stays on screen even when nothing is selected
    propertiesPlacement: PropertiesPlacement; // Properties panel: floating popup or a tab of the Layers panel
    hintPlacement: HintPlacement; // Tool hint line: hidden (none), under the main toolbar (top), or in the bottom row (bottom)
    selectionMode: SelectionMode; // Marquee selection: inclusive (fully enclosed) or exclusive (touched); Ctrl inverts it while dragging
}

export interface PropertySectionsSettings {
    strokeOpen: boolean;         // "Stroke" section is expanded
    fillOpen: boolean;           // "Fill" section is expanded
    strokeWidthOpen: boolean;    // "Stroke width" section is expanded
    strokeStyleOpen: boolean;    // "Stroke style" section is expanded
    opacityOpen: boolean;        // "Opacity" section is expanded
    cornersOpen: boolean;        // "Corner radius" section is expanded
    pathCornersOpen: boolean;    // "Path corners" section is expanded
    bboxOpen: boolean;           // "Position and size" section is expanded
    capsJoinsOpen: boolean;      // "Line caps and joins" section is expanded
    viewBoxFileOpen: boolean;    // "File" section in the ViewBox settings is expanded
}

export interface MonacoSettings {
    fontFamily: string;          // Editor font family (CSS font-family list)
    fontSize: number;            // Editor font size in px
    minimap: boolean;            // Show the minimap in the code panel
}

/** Remembered fields of the Offset Path dialog */
export interface OffsetPathDialogSettings {
    offset: number;              // Distance in the path's own units. Positive grows a closed shape, negative insets it; an open path is outlined on both sides
    joins: 'miter' | 'round' | 'bevel'; // How corners are joined
    miterLimit: number;          // Miter joins longer than this, as a multiple of the offset, are squared off
    preview: boolean;            // Draw the offset on the canvas while the dialog is open
}

export interface AppSettings {
    theme: ThemeMode;            // Theme mode
    showWelcome: boolean;        // Show the Welcome page at startup
    welcomeTransition: WelcomeTransition; // Transition between the Welcome and main pages
    canvasBackground: string;    // Canvas background color; empty string means the theme background
    codePanel: CodePanelSettings;
    layersPanel: LayersPanelSettings;
    propertySections: PropertySectionsSettings; // Expanded state of collapsible property sections
    prefs: EditorPreferences;
    monaco: MonacoSettings;      // Monaco code editor options
    dashHistory: string[];       // Recently used custom dash arrays, newest first (shared by all dash inputs)
    dlgOffsetPath: OffsetPathDialogSettings; // Offset Path dialog: offset, joins, miter limit, and preview
}

/** How many custom dash arrays the history keeps */
export const DASH_HISTORY_LIMIT = 5;

//---------------------------------------------------------------------------

export const MONACO_DEFAULT_FONT_FAMILY = "Consolas, 'Courier New', monospace";

const DEFAULT_SETTINGS: AppSettings = {
    theme: 'light',
    showWelcome: true,
    welcomeTransition: WelcomeTransition.quadrants,
    canvasBackground: '',
    codePanel: {
        open: false,
        width: 420,
        sync: true,
    },
    layersPanel: {
        open: false,
        width: 280,
        activeTab: LayersPanelTab.layers,
    },
    propertySections: {
        strokeOpen: true,
        fillOpen: true,
        strokeWidthOpen: true,
        strokeStyleOpen: true,
        opacityOpen: true,
        cornersOpen: true,
        pathCornersOpen: true,
        bboxOpen: false,
        capsJoinsOpen: false,
        viewBoxFileOpen: false,
    },
    prefs: {
        showViewBox: true,
        showRulers: false,
        showPointerCoords: false,
        showGrid: false,
        snapToGrid: false,
        snapToObjects: false,
        smartGuides: true,
        gridSize: 10,
        precision: 3,
        fitAvoidsProperties: false,
        pinProperties: false,
        propertiesPlacement: PropertiesPlacement.floating,
        hintPlacement: HintPlacement.top,
        selectionMode: SelectionMode.exclusive,
    },
    monaco: {
        fontFamily: MONACO_DEFAULT_FONT_FAMILY,
        fontSize: 10,
        minimap: false,
    },
    dashHistory: [],
    dlgOffsetPath: {
        offset: 10,
        joins: 'miter',
        miterLimit: 4,
        preview: true,
    },
};

//---------------------------------------------------------------------------

function offsetDialogFrom(value: Partial<OffsetPathDialogSettings> | undefined): OffsetPathDialogSettings {
    const d = DEFAULT_SETTINGS.dlgOffsetPath;
    return {
        offset: typeof value?.offset === 'number' && Number.isFinite(value.offset) ? value.offset : d.offset,
        joins: value?.joins === 'round' || value?.joins === 'miter' || value?.joins === 'bevel' ? value.joins : d.joins,
        miterLimit: typeof value?.miterLimit === 'number' && Number.isFinite(value.miterLimit) ? Math.max(1, value.miterLimit) : d.miterLimit,
        preview: typeof value?.preview === 'boolean' ? value.preview : d.preview,
    };
}

function loadSettings(): AppSettings {
    try {
        const stored = localStorage.getItem(STORAGE_KEYS.app);
        if (stored) {
            const parsed = JSON.parse(stored) as Partial<AppSettings>;

            // merge stored settings with defaults to ensure new fields are present
            return {
                ...DEFAULT_SETTINGS,
                ...parsed,
                welcomeTransition: isWelcomeTransition(parsed.welcomeTransition) ? parsed.welcomeTransition : DEFAULT_SETTINGS.welcomeTransition,
                codePanel: { ...DEFAULT_SETTINGS.codePanel, ...parsed.codePanel },
                layersPanel: {
                    ...DEFAULT_SETTINGS.layersPanel,
                    ...parsed.layersPanel,
                    activeTab: isLayersPanelTab(parsed.layersPanel?.activeTab) ? parsed.layersPanel.activeTab : DEFAULT_SETTINGS.layersPanel.activeTab,
                },
                propertySections: { ...DEFAULT_SETTINGS.propertySections, ...parsed.propertySections },
                prefs: {
                    ...DEFAULT_SETTINGS.prefs,
                    ...parsed.prefs,
                    selectionMode: isSelectionMode(parsed.prefs?.selectionMode) ? parsed.prefs.selectionMode : DEFAULT_SETTINGS.prefs.selectionMode,
                    hintPlacement: isHintPlacement(parsed.prefs?.hintPlacement) ? parsed.prefs.hintPlacement : DEFAULT_SETTINGS.prefs.hintPlacement,
                    propertiesPlacement: isPropertiesPlacement(parsed.prefs?.propertiesPlacement) ? parsed.prefs.propertiesPlacement : DEFAULT_SETTINGS.prefs.propertiesPlacement,
                },
                monaco: { ...DEFAULT_SETTINGS.monaco, ...parsed.monaco },
                dashHistory: Array.isArray(parsed.dashHistory)
                    ? parsed.dashHistory.filter((d): d is string => typeof d === 'string' && d !== '').slice(0, DASH_HISTORY_LIMIT)
                    : [],
                dlgOffsetPath: offsetDialogFrom(parsed.dlgOffsetPath),
            };
        }
    } catch (e) {
        console.error("Failed to load settings", e);
    }
    return structuredClone(DEFAULT_SETTINGS);
}

export const appSettings = proxy<AppSettings>(loadSettings());

/** Moves `dash` to the front of the dash history, dropping duplicates and anything past the limit */
export function rememberDashArray(dash: string) {
    appSettings.dashHistory = [dash, ...appSettings.dashHistory.filter((d) => d !== dash)].slice(0, DASH_HISTORY_LIMIT);
}

export function forgetDashArray(dash: string) {
    appSettings.dashHistory = appSettings.dashHistory.filter((d) => d !== dash);
}

//---------------------------------------------------------------------------

themeApplyMode(appSettings.theme);

subscribe(appSettings,
    () => {
        try {
            themeApplyMode(appSettings.theme);
            localStorage.setItem(STORAGE_KEYS.app, JSON.stringify(appSettings));
        } catch (e) {
            console.error("Failed to save settings", e);
        }
    }
);
