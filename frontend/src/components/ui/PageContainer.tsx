import React from "react";
import clsx from "clsx";

export type ContainerWidth = "4xl" | "5xl" | "6xl" | "7xl";

const MAX_WIDTH_CLASSES: Record<ContainerWidth, string> = {
  "4xl": "max-w-4xl",
  "5xl": "max-w-5xl",
  "6xl": "max-w-6xl",
  "7xl": "max-w-7xl",
};

interface PageContainerProps {
  maxWidth?: ContainerWidth;
  className?: string;
  children: React.ReactNode;
}

/** Standard centered responsive container for customer views. */
export const PageContainer: React.FC<PageContainerProps> = ({
  maxWidth = "7xl",
  className,
  children,
}) => (
  <div className={clsx("mx-auto w-full px-4 py-10 sm:px-6 lg:px-8", MAX_WIDTH_CLASSES[maxWidth], className)}>
    {children}
  </div>
);
