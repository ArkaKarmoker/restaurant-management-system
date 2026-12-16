import * as React from "react";
import clsx from "clsx";
import { Search, X } from "lucide-react";

export const FORM_CONTROL_CLASS =
  "w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 transition focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20 disabled:cursor-not-allowed disabled:bg-slate-50 disabled:text-slate-500";

interface FormFieldProps {
  label: React.ReactNode;
  htmlFor?: string;
  required?: boolean;
  labelRight?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
}

/** Shared form label + control wrapper ensuring consistent typography and spacing across forms. */
export const FormField: React.FC<FormFieldProps> = ({
  label,
  htmlFor,
  required,
  labelRight,
  children,
  className,
}) => (
  <div className={className}>
    <div className="flex items-center justify-between gap-2 mb-1">
      <label
        htmlFor={htmlFor}
        className="block text-xs font-bold uppercase tracking-wide text-slate-600"
      >
        {label}
        {required ? " *" : ""}
      </label>
      {labelRight}
    </div>
    {children}
  </div>
);

export const Input = React.forwardRef<
  HTMLInputElement,
  React.InputHTMLAttributes<HTMLInputElement>
>(({ className, ...props }, ref) => (
  <input ref={ref} className={clsx(FORM_CONTROL_CLASS, className)} {...props} />
));
Input.displayName = "Input";

export const Textarea = React.forwardRef<
  HTMLTextAreaElement,
  React.TextareaHTMLAttributes<HTMLTextAreaElement>
>(({ className, ...props }, ref) => (
  <textarea ref={ref} className={clsx(FORM_CONTROL_CLASS, className)} {...props} />
));
Textarea.displayName = "Textarea";

interface SearchInputProps {
  value: string;
  onChange: (value: string) => void;
  placeholder: string;
  ariaLabel?: string;
  className?: string;
}

/** Shared 42px search box with leading magnifying glass and clear button. */
export const SearchInput: React.FC<SearchInputProps> = ({
  value,
  onChange,
  placeholder,
  ariaLabel,
  className,
}) => (
  <div className={clsx("relative", className)}>
    <Search
      className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400"
      aria-hidden="true"
    />
    <input
      type="text"
      value={value}
      onChange={(e) => onChange(e.target.value)}
      placeholder={placeholder}
      aria-label={ariaLabel ?? placeholder}
      className="h-[42px] w-full rounded-xl border border-slate-300 bg-white pl-10 pr-9 py-2 text-sm text-slate-800 placeholder:text-slate-400 shadow-sm transition hover:border-slate-400 focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20"
    />
    {value.length > 0 && (
      <button
        type="button"
        onClick={() => onChange("")}
        aria-label="Clear search"
        className="absolute right-2.5 top-1/2 -translate-y-1/2 inline-flex h-6 w-6 items-center justify-center rounded-md text-slate-400 hover:bg-slate-100 hover:text-slate-600 focus:outline-none focus-visible:text-brand-600 transition-colors"
      >
        <X className="h-3.5 w-3.5" aria-hidden="true" />
      </button>
    )}
  </div>
);
