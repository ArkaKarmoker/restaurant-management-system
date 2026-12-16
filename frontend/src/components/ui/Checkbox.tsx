import * as React from "react";
import clsx from "clsx";
import { Check, Minus } from "lucide-react";

export interface CheckboxProps
  extends Omit<React.InputHTMLAttributes<HTMLInputElement>, "type" | "size"> {
  /** Tri-state support for "select all" header checkboxes (some rows selected). */
  indeterminate?: boolean;
  /** Accessible name is mandatory because table checkboxes have no visible label. */
  "aria-label": string;
}

/**
 * Accessible brand-styled checkbox built on a native input (keyboard, form and screen-reader
 * support for free) with a 44px-friendly hit area and indeterminate visual state.
 */
export const Checkbox = React.forwardRef<HTMLInputElement, CheckboxProps>(
  ({ className, indeterminate = false, checked, disabled, ...props }, forwardedRef) => {
    const innerRef = React.useRef<HTMLInputElement | null>(null);

    React.useEffect(() => {
      if (innerRef.current) {
        innerRef.current.indeterminate = indeterminate && !checked;
      }
    }, [indeterminate, checked]);

    const setRefs = (node: HTMLInputElement | null) => {
      innerRef.current = node;
      if (typeof forwardedRef === "function") forwardedRef(node);
      else if (forwardedRef) forwardedRef.current = node;
    };

    const showMinus = indeterminate && !checked;

    return (
      <span
        className={clsx(
          // Use block-level `flex` (not `inline-flex`) so table cells do not allocate an inline
          // line-box baseline strut underneath the 18px box, keeping it optically centered.
          "relative flex h-[18px] w-[18px] shrink-0 items-center justify-center",
          className
        )}
      >
        <input
          ref={setRefs}
          type="checkbox"
          checked={checked}
          disabled={disabled}
          className={clsx(
            "peer h-[18px] w-[18px] cursor-pointer appearance-none rounded-[5px] border border-slate-300 bg-white shadow-sm transition",
            "hover:border-brand-400 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/40 focus-visible:ring-offset-1",
            "checked:border-brand-600 checked:bg-brand-600",
            "indeterminate:border-brand-600 indeterminate:bg-brand-600",
            "disabled:cursor-not-allowed disabled:opacity-50"
          )}
          {...props}
        />
        {checked && !showMinus && (
          <Check
            aria-hidden="true"
            strokeWidth={3.25}
            className="pointer-events-none absolute h-3 w-3 text-white"
          />
        )}
        {showMinus && (
          <Minus
            aria-hidden="true"
            strokeWidth={3.25}
            className="pointer-events-none absolute h-3 w-3 text-white"
          />
        )}
      </span>
    );
  }
);
Checkbox.displayName = "Checkbox";
