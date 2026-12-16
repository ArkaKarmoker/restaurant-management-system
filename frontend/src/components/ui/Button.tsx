import * as React from "react";
import clsx from "clsx";

export type ButtonVariant =
  | "primary"
  | "secondary"
  | "danger"
  | "dangerSoft"
  | "dark"
  | "success"
  | "successSoft"
  | "ghost";

export type ButtonSize = "xs" | "sm" | "md" | "lg" | "xl";

const VARIANT_CLASSES: Record<ButtonVariant, string> = {
  primary: "bg-brand-600 text-white shadow-sm hover:bg-brand-700",
  secondary: "border border-slate-300 bg-white text-slate-700 shadow-sm hover:bg-slate-50",
  danger: "bg-rose-600 text-white shadow-sm hover:bg-rose-700",
  dangerSoft: "border border-rose-200 bg-rose-50 text-rose-700 hover:bg-rose-100",
  dark: "bg-slate-900 text-white hover:bg-brand-600",
  success: "bg-emerald-600 text-white hover:bg-emerald-700",
  successSoft: "border border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100",
  ghost: "border border-slate-200 text-slate-700 hover:bg-slate-100",
};

const SIZE_CLASSES: Record<ButtonSize, string> = {
  xs: "gap-1 rounded-lg px-2.5 py-1.5 text-xs font-semibold",
  sm: "gap-2 rounded-xl px-3 py-1.5 text-xs font-bold",
  md: "gap-2 rounded-xl px-4 py-2 text-sm font-semibold",
  lg: "gap-2 rounded-xl px-4 py-2.5 text-sm font-bold",
  xl: "gap-2 rounded-xl px-5 py-3.5 text-sm font-bold",
};

/** Class generator shared by <Button> and styled <Link> CTAs. */
export function buttonVariants({
  variant = "primary",
  size = "lg",
  fullWidth = false,
  className,
}: {
  variant?: ButtonVariant;
  size?: ButtonSize;
  fullWidth?: boolean;
  className?: string;
} = {}): string {
  return clsx(
    "inline-flex items-center justify-center transition whitespace-nowrap disabled:opacity-50 disabled:cursor-not-allowed",
    VARIANT_CLASSES[variant],
    SIZE_CLASSES[size],
    fullWidth && "w-full",
    className
  );
}

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  fullWidth?: boolean;
}

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ type = "button", variant = "primary", size = "lg", fullWidth, className, ...props }, ref) => (
    <button
      ref={ref}
      type={type}
      className={buttonVariants({ variant, size, fullWidth, className })}
      {...props}
    />
  )
);
Button.displayName = "Button";
