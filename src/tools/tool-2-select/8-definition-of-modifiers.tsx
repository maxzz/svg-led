//---------------------------------------------------------------------------

export type Modifier = 'shift' | 'alt' | 'ctrl';

/**
 * Which modifier key changes which behavior. Tools read their modifiers from here only,
 * so a binding can be changed in one place; the Help dialog lists this table.
 */
export const MODIFIERS = {
    select: {
        toggleSelection: 'shift',        // Shift+click adds or removes an element
        constrainAxis: 'shift',          // move only horizontally or vertically
        duplicateDrag: 'alt',            // Alt+drag moves a copy
        suspendSnap: 'alt',              // Alt while moving turns snapping off; after a copy, release Alt and press it again
        deepSelect: 'ctrl',              // Ctrl+click selects an element inside a group
        snapToObjects: 'ctrl',           // Ctrl held while dragging snaps to other elements (also on in Preferences)
        resizeKeepAspect: 'shift',
        resizeFromCenter: 'alt',
        rotateSnap: 'shift',             // drag outside the frame rotates in 15° steps
        invertSelectionMode: 'ctrl',     // Ctrl while dragging a marquee flips Inclusive/Exclusive
        lassoSelect: 'alt',              // Alt on empty canvas drags a lasso; pressing or releasing Alt mid-drag switches
        cornerKind: 'alt',               // Alt+click on a corner widget: round -> inverted round -> chamfer
    },
    points: {
        toggleAnchor: 'shift',           // Shift+click adds or removes an anchor (or the corner of a widget)
        constrainAngle: 'shift',         // handles snap to 45 degrees
        breakHandle: 'alt',              // Alt+drag on a handle moves it alone (smooth -> cusp)
        suspendSnap: 'alt',              // Alt while moving an element turns snapping off until released
        convertAnchor: 'alt',            // Alt+click toggles corner/smooth, Alt+drag pulls out handles
        addDeletePoint: 'ctrl',          // Ctrl+click on a segment adds, on an anchor deletes
        lassoSelect: 'alt',              // Alt on empty canvas drags a lasso; pressing or releasing Alt mid-drag switches
        cornerKind: 'alt',               // Alt+click on a corner widget: round -> inverted round -> chamfer
    },
    pen: {
        breakHandle: 'alt',              // Alt while dragging moves only the outgoing handle
        constrainAngle: 'shift',
        convertAnchor: 'alt',            // Alt+click on an anchor toggles corner/smooth, Alt+drag pulls out handles
        noAutoAddDelete: 'shift',        // over a selected path, place a plain point instead of adding or deleting one
        selectionTool: 'ctrl',           // held: the Direct selection tool, until released
    },
    shapes: {
        constrain: 'shift',              // square, circle, 45 degree lines
        fromCenter: 'alt',
    },
} as const satisfies Record<string, Record<string, Modifier>>;

//---------------------------------------------------------------------------

type ModifierDescriptions = { [G in keyof typeof MODIFIERS]: Record<keyof typeof MODIFIERS[G], string> };

/** Help text for every entry of MODIFIERS; the type makes a missing description a compile error */
export const MODIFIER_DESCRIPTIONS: ModifierDescriptions = {
    select: {
        toggleSelection: 'click to add or remove an element from the selection',
        constrainAxis: 'drag to move only horizontally or vertically',
        duplicateDrag: 'drag to move a copy',
        suspendSnap: 'while dragging an element, turn snapping off until Alt is released; after a copy, release Alt and press it again',
        deepSelect: 'click to select an element inside a group',
        snapToObjects: 'drag to snap to other elements (even when snapping is off in Preferences)',
        resizeKeepAspect: 'resize a corner keeping the aspect ratio (edges change one side only)',
        resizeFromCenter: 'resize from the center (edges stretch from the middle of the box)',
        rotateSnap: 'drag just outside the selection to rotate in steps of 15°',
        invertSelectionMode: 'drag a selection marquee to use the opposite of the Inclusive/Exclusive option',
        lassoSelect: 'drag on empty canvas to select with a lasso; press or release mid-drag to switch to and from the marquee',
        cornerKind: 'click a corner widget to change the corner type: round, inverted round, chamfer',
    },
    points: {
        toggleAnchor: 'click to add or remove an anchor (or the corner of a widget) from the selection',
        constrainAngle: 'drag a handle to snap its angle to 45°',
        breakHandle: 'drag a handle to move it alone (smooth becomes cusp)',
        suspendSnap: 'while dragging an element, turn snapping off until Alt is released',
        convertAnchor: 'click an anchor to toggle corner and smooth, drag to pull out handles',
        addDeletePoint: 'click a segment to add an anchor, click an anchor to delete it',
        lassoSelect: 'drag on empty canvas to select points with a lasso; press or release mid-drag to switch to and from the rubber band',
        cornerKind: 'click a corner widget to change the corner type: round, inverted round, chamfer',
    },
    shapes: {
        constrain: 'draw a square, a circle or a 45° line',
        fromCenter: 'draw from the center',
    },
    pen: {
        breakHandle: 'while dragging, move only the outgoing handle',
        constrainAngle: 'snap handles to 45°',
        convertAnchor: 'click an anchor to toggle corner and smooth, drag it to pull out handles',
        noAutoAddDelete: 'click a segment or anchor of the selected path to place a new point instead of adding or deleting one',
        selectionTool: 'hold to switch to the Direct selection tool to move points or drag a marquee; release to return to the Pen',
    },
};

//---------------------------------------------------------------------------

export function isMod(e: { shift: boolean; alt: boolean; ctrl: boolean; }, m: Modifier): boolean {
    return e[m];
}

export const MODIFIER_LABELS: Record<Modifier, string> = {
    shift: 'Shift',
    alt: 'Alt',
    ctrl: 'Ctrl',
};
