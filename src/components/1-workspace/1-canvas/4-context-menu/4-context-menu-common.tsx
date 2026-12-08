import { Square, SquareDashed, SquareRoundCorner } from "lucide-react";
import { CommandItem, type MenuEntry } from "./8-context-menu-ui";

export const iconClasses = "size-4";

/** Corner rounding of the picked corners of the selected paths; empty when they have no corners */
export function cornerEntries(hasCorners: boolean): MenuEntry[] {
    return hasCorners
        ? [
            <CommandItem id="object.corners" icon={<SquareRoundCorner className={iconClasses} />} />,
            <CommandItem id="object.removeCornerRounding" icon={<Square className={iconClasses} />} />,
            <CommandItem id="object.expandCorners" icon={<SquareDashed className={iconClasses} />} />,
        ]
        : [];
}
