import * as React from "react";
import clsx from "clsx";
import { Eye, EyeOff } from "lucide-react";
import { SimpleTooltip } from "./tooltip";

export interface PasswordInputProps
  extends Omit<React.InputHTMLAttributes<HTMLInputElement>, "type"> {
  toggleLabel?: string;
}

/** Password input with an accessible show/hide visibility toggle button. */
export const PasswordInput = React.forwardRef<HTMLInputElement, PasswordInputProps>(
  ({ className, toggleLabel, ...props }, ref) => {
    const [visible, setVisible] = React.useState(false);

    return (
      <div className="relative">
        <input
          ref={ref}
          type={visible ? "text" : "password"}
          className={clsx(
            "w-full rounded-xl border border-slate-300 px-3.5 py-2.5 pr-10 text-sm focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20",
            className
          )}
          {...props}
        />
        <SimpleTooltip content={visible ? "Hide password" : "Show password"} side="top">
          <button
            type="button"
            onClick={() => setVisible((prev) => !prev)}
            aria-label={
              toggleLabel
                ? `${visible ? "Hide" : "Show"} ${toggleLabel}`
                : visible
                  ? "Hide password"
                  : "Show password"
            }
            aria-pressed={visible}
            className="absolute inset-y-0 right-0 flex items-center px-3 text-slate-400 hover:text-slate-600 focus:outline-none focus-visible:text-brand-600 transition-colors"
          >
            {visible ? <EyeOff className="h-4 w-4" aria-hidden="true" /> : <Eye className="h-4 w-4" aria-hidden="true" />}
          </button>
        </SimpleTooltip>
      </div>
    );
  }
);
PasswordInput.displayName = "PasswordInput";
