import { type HTMLAttributes, type SVGProps } from "react";

type IconProps = HTMLAttributes<SVGSVGElement> & SVGProps<SVGSVGElement>;

/** A corner rounded by an arc tangent to both sides */
export function IconCornerKind_1_Round({ title, ...rest }: IconProps) {
    return (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" {...rest}>
            {title && <title>{title}</title>}
            <path d="M5 20 V13 A8 8 0 0 1 13 5 H20" />
        </svg>
    );
}

/** A corner cut by an arc centered on the corner point */
export function IconCornerKind_2_Inverted({ title, ...rest }: IconProps) {
    return (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" {...rest}>
            {title && <title>{title}</title>}
            <path d="M5 20 V13 A8 8 0 0 0 13 5 H20" />
        </svg>
    );
}

/** A corner cut by a straight line */
export function IconCornerKind_3_Chamfer({ title, ...rest }: IconProps) {
    return (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" {...rest}>
            {title && <title>{title}</title>}
            <path d="M5 20 V13 L13 5 H20" />
        </svg>
    );
}
