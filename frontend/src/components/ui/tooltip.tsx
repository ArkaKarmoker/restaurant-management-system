import * as React from "react";
import * as TooltipPrimitive from "@radix-ui/react-tooltip";
import clsx from "clsx";

const HasTooltipProviderContext = React.createContext(false);

const TooltipProvider: React.FC<
  React.ComponentPropsWithoutRef<typeof TooltipPrimitive.Provider>
> = ({ delayDuration = 120, skipDelayDuration = 300, children, ...props }) => (
  <HasTooltipProviderContext.Provider value={true}>
    <TooltipPrimitive.Provider
      delayDuration={delayDuration}
      skipDelayDuration={skipDelayDuration}
      {...props}
    >
      {children}
    </TooltipPrimitive.Provider>
  </HasTooltipProviderContext.Provider>
);

const Tooltip: React.FC<React.ComponentPropsWithoutRef<typeof TooltipPrimitive.Root>> = ({
  children,
  ...props
}) => {
  const hasProvider = React.useContext(HasTooltipProviderContext);
  const root = <TooltipPrimitive.Root {...props}>{children}</TooltipPrimitive.Root>;
  return hasProvider ? root : <TooltipProvider>{root}</TooltipProvider>;
};

const TooltipTrigger = TooltipPrimitive.Trigger;

const TooltipContent = React.forwardRef<
  React.ElementRef<typeof TooltipPrimitive.Content>,
  React.ComponentPropsWithoutRef<typeof TooltipPrimitive.Content>
>(({ className, sideOffset = 6, children, ...props }, ref) => (
  <TooltipPrimitive.Portal>
    <TooltipPrimitive.Content
      ref={ref}
      sideOffset={sideOffset}
      collisionPadding={8}
      className={clsx(
        "shadcn-tooltip-content z-[120] rounded-lg bg-slate-900 px-2.5 py-1.5 text-xs font-medium text-white shadow-md select-none",
        className
      )}
      {...props}
    >
      {children}
      <TooltipPrimitive.Arrow className="fill-slate-900" width={10} height={5} />
    </TooltipPrimitive.Content>
  </TooltipPrimitive.Portal>
));
TooltipContent.displayName = TooltipPrimitive.Content.displayName;

export interface SimpleTooltipProps {
  content: React.ReactNode;
  side?: "top" | "bottom" | "left" | "right";
  sideOffset?: number;
  /** When false, renders children directly without a tooltip (e.g. expanded sidebar items). */
  enabled?: boolean;
  /** Wrap child in an inline-flex span so tooltips still trigger on disabled buttons. */
  wrapDisabled?: boolean;
  children: React.ReactElement;
}

const SimpleTooltip: React.FC<SimpleTooltipProps> = ({
  content,
  side = "top",
  sideOffset = 6,
  enabled = true,
  wrapDisabled = false,
  children,
}) => {
  if (!enabled || !content) return children;
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        {wrapDisabled ? <span className="inline-flex">{children}</span> : children}
      </TooltipTrigger>
      <TooltipContent side={side} sideOffset={sideOffset}>
        {content}
      </TooltipContent>
    </Tooltip>
  );
};

export { Tooltip, TooltipTrigger, TooltipContent, TooltipProvider, SimpleTooltip };
