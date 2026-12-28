import * as React from "react";
import * as SelectPrimitive from "@radix-ui/react-select";
import clsx from "clsx";
import { Check, ChevronDown, ChevronUp } from "lucide-react";

const Select = SelectPrimitive.Root;
const SelectGroup = SelectPrimitive.Group;
const SelectValue = SelectPrimitive.Value;

const SelectTrigger = React.forwardRef<
  React.ElementRef<typeof SelectPrimitive.Trigger>,
  React.ComponentPropsWithoutRef<typeof SelectPrimitive.Trigger> & {
    size?: "sm" | "md";
  }
>(({ className, size = "md", children, ...props }, ref) => (
  <SelectPrimitive.Trigger
    ref={ref}
    className={clsx(
      "group inline-flex items-center justify-between gap-2 border border-slate-300 bg-white text-left text-slate-800 shadow-sm transition",
      size === "sm"
        ? "h-8 rounded-lg px-2.5 text-xs font-semibold"
        : "h-[42px] rounded-xl px-3.5 py-2 text-sm font-medium",
      "hover:border-slate-400 focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20",
      "data-[state=open]:border-brand-500 data-[state=open]:ring-2 data-[state=open]:ring-brand-500/20",
      "data-[placeholder]:text-slate-400",
      "disabled:cursor-not-allowed disabled:bg-slate-50 disabled:opacity-60",
      className
    )}
    {...props}
  >
    {children}
    <SelectPrimitive.Icon asChild>
      <ChevronDown
        className={clsx(
          "shrink-0 text-slate-400 transition-transform duration-150 group-data-[state=open]:rotate-180",
          size === "sm" ? "h-3.5 w-3.5" : "h-4 w-4"
        )}
      />
    </SelectPrimitive.Icon>
  </SelectPrimitive.Trigger>
));
SelectTrigger.displayName = SelectPrimitive.Trigger.displayName;

const SelectScrollUpButton = React.forwardRef<
  React.ElementRef<typeof SelectPrimitive.ScrollUpButton>,
  React.ComponentPropsWithoutRef<typeof SelectPrimitive.ScrollUpButton>
>(({ className, ...props }, ref) => (
  <SelectPrimitive.ScrollUpButton
    ref={ref}
    className={clsx("flex cursor-default items-center justify-center py-1 text-slate-500", className)}
    {...props}
  >
    <ChevronUp className="h-4 w-4" />
  </SelectPrimitive.ScrollUpButton>
));
SelectScrollUpButton.displayName = SelectPrimitive.ScrollUpButton.displayName;

const SelectScrollDownButton = React.forwardRef<
  React.ElementRef<typeof SelectPrimitive.ScrollDownButton>,
  React.ComponentPropsWithoutRef<typeof SelectPrimitive.ScrollDownButton>
>(({ className, ...props }, ref) => (
  <SelectPrimitive.ScrollDownButton
    ref={ref}
    className={clsx("flex cursor-default items-center justify-center py-1 text-slate-500", className)}
    {...props}
  >
    <ChevronDown className="h-4 w-4" />
  </SelectPrimitive.ScrollDownButton>
));
SelectScrollDownButton.displayName = SelectPrimitive.ScrollDownButton.displayName;

const SelectContent = React.forwardRef<
  React.ElementRef<typeof SelectPrimitive.Content>,
  React.ComponentPropsWithoutRef<typeof SelectPrimitive.Content>
>(({ className, children, position = "popper", ...props }, ref) => (
  <SelectPrimitive.Portal>
    <SelectPrimitive.Content
      ref={ref}
      position={position}
      sideOffset={6}
      collisionPadding={8}
      className={clsx(
        "shadcn-popover-content relative z-[100] max-h-72 min-w-[8rem] overflow-hidden rounded-xl border border-slate-200 bg-white text-slate-900 shadow-lg ring-1 ring-slate-900/5",
        className
      )}
      {...props}
    >
      <SelectScrollUpButton />
      <SelectPrimitive.Viewport
        className={clsx(
          "p-1.5",
          position === "popper" &&
            "min-w-[var(--radix-select-trigger-width)] w-full"
        )}
      >
        {children}
      </SelectPrimitive.Viewport>
      <SelectScrollDownButton />
    </SelectPrimitive.Content>
  </SelectPrimitive.Portal>
));
SelectContent.displayName = SelectPrimitive.Content.displayName;

const SelectLabel = React.forwardRef<
  React.ElementRef<typeof SelectPrimitive.Label>,
  React.ComponentPropsWithoutRef<typeof SelectPrimitive.Label>
>(({ className, ...props }, ref) => (
  <SelectPrimitive.Label
    ref={ref}
    className={clsx("px-2.5 py-1.5 text-xs font-bold uppercase tracking-wider text-slate-400", className)}
    {...props}
  />
));
SelectLabel.displayName = SelectPrimitive.Label.displayName;

const SelectItem = React.forwardRef<
  React.ElementRef<typeof SelectPrimitive.Item>,
  React.ComponentPropsWithoutRef<typeof SelectPrimitive.Item>
>(({ className, children, ...props }, ref) => (
  <SelectPrimitive.Item
    ref={ref}
    className={clsx(
      "relative flex w-full cursor-pointer select-none items-center whitespace-nowrap rounded-lg py-2 pl-8 pr-3 text-sm font-medium text-slate-700 outline-none transition-colors",
      "data-[highlighted]:bg-slate-100 data-[highlighted]:text-slate-900",
      "data-[state=checked]:bg-brand-50/70 data-[state=checked]:font-semibold data-[state=checked]:text-brand-700",
      "data-[state=checked]:data-[highlighted]:bg-brand-50 data-[state=checked]:data-[highlighted]:text-brand-800",
      "data-[disabled]:pointer-events-none data-[disabled]:opacity-40",
      className
    )}
    {...props}
  >
    <span className="absolute left-2.5 flex h-3.5 w-3.5 items-center justify-center">
      <SelectPrimitive.ItemIndicator>
        <Check className="h-4 w-4 text-brand-600" />
      </SelectPrimitive.ItemIndicator>
    </span>
    <SelectPrimitive.ItemText>{children}</SelectPrimitive.ItemText>
  </SelectPrimitive.Item>
));
SelectItem.displayName = SelectPrimitive.Item.displayName;

const SelectSeparator = React.forwardRef<
  React.ElementRef<typeof SelectPrimitive.Separator>,
  React.ComponentPropsWithoutRef<typeof SelectPrimitive.Separator>
>(({ className, ...props }, ref) => (
  <SelectPrimitive.Separator
    ref={ref}
    className={clsx("-mx-1 my-1 h-px bg-slate-100", className)}
    {...props}
  />
));
SelectSeparator.displayName = SelectPrimitive.Separator.displayName;

export interface SelectOption {
  value: string;
  label: string;
  disabled?: boolean;
}

const EMPTY_VALUE_SENTINEL = "__EMPTY__";

interface SelectDropdownProps {
  value: string;
  onValueChange: (value: string) => void;
  options: SelectOption[];
  placeholder?: string;
  disabled?: boolean;
  icon?: React.ReactNode;
  size?: "sm" | "md";
  ariaLabel?: string;
  className?: string;
  contentClassName?: string;
}

/**
 * Reusable shadcn/Radix-powered Select dropdown that transparently maps empty-string
 * filter values ("") to a safe Radix sentinel while rendering an accessible portal menu.
 */
export const SelectDropdown: React.FC<SelectDropdownProps> = ({
  value,
  onValueChange,
  options,
  placeholder = "Select...",
  disabled = false,
  icon,
  size = "md",
  ariaLabel,
  className,
  contentClassName,
}) => {
  const toInternal = (val: string) => (val === "" ? EMPTY_VALUE_SENTINEL : val);
  const fromInternal = (val: string) => (val === EMPTY_VALUE_SENTINEL ? "" : val);

  const hasMatchingOption = options.some((opt) => opt.value === value);
  const internalValue = hasMatchingOption ? toInternal(value) : undefined;

  return (
    <Select
      value={internalValue}
      onValueChange={(nextVal) => onValueChange(fromInternal(nextVal))}
      disabled={disabled}
    >
      <SelectTrigger
        aria-label={ariaLabel}
        size={size}
        className={className}
      >
        <div className="flex flex-1 items-center gap-2 min-w-0">
          {icon && (
            <span className="inline-flex shrink-0 items-center text-slate-400">
              {icon}
            </span>
          )}
          <span className="truncate">
            <SelectValue placeholder={placeholder} />
          </span>
        </div>
      </SelectTrigger>
      <SelectContent className={contentClassName}>
        {options.map((opt) => (
          <SelectItem
            key={opt.value === "" ? EMPTY_VALUE_SENTINEL : opt.value}
            value={toInternal(opt.value)}
            disabled={opt.disabled}
            className={size === "sm" ? "text-xs py-1.5" : undefined}
          >
            {opt.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
};

export {
  Select,
  SelectGroup,
  SelectValue,
  SelectTrigger,
  SelectContent,
  SelectLabel,
  SelectItem,
  SelectSeparator,
};
