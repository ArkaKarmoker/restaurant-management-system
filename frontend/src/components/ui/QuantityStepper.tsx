import React from "react";
import clsx from "clsx";
import { Minus, Plus } from "lucide-react";

interface QuantityStepperProps {
  value: number;
  min?: number;
  max?: number;
  disabled?: boolean;
  onDecrement: () => void;
  onIncrement: () => void;
  decreaseLabel?: string;
  increaseLabel?: string;
  size?: "sm" | "md";
}

/** Accessible increment/decrement quantity stepper used in FoodDetailPage and CartPage. */
export const QuantityStepper: React.FC<QuantityStepperProps> = ({
  value,
  min = 1,
  max = 99,
  disabled = false,
  onDecrement,
  onIncrement,
  decreaseLabel = "Decrease quantity",
  increaseLabel = "Increase quantity",
  size = "sm",
}) => {
  const btnPad = size === "md" ? "p-2.5" : "p-2";
  const iconCls = size === "md" ? "h-4 w-4" : "h-3.5 w-3.5";

  return (
    <div className="inline-flex items-center rounded-xl border border-slate-300 bg-slate-50">
      <button
        type="button"
        disabled={disabled || value <= min}
        onClick={onDecrement}
        aria-label={decreaseLabel}
        className={clsx(
          btnPad,
          "text-slate-600 hover:text-slate-900 disabled:opacity-40 transition-colors"
        )}
      >
        <Minus className={iconCls} aria-hidden="true" />
      </button>
      <span className="w-9 text-center text-sm font-bold text-slate-900">{value}</span>
      <button
        type="button"
        disabled={disabled || value >= max}
        onClick={onIncrement}
        aria-label={increaseLabel}
        className={clsx(
          btnPad,
          "text-slate-600 hover:text-slate-900 disabled:opacity-40 transition-colors"
        )}
      >
        <Plus className={iconCls} aria-hidden="true" />
      </button>
    </div>
  );
};
