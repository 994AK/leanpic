import type { ComponentProps } from "react";
import { cn } from "@/lib/utils";

export function AppPanel({ className, ...props }: ComponentProps<"section">) {
  return <section className={cn("app-panel", className)} {...props} />;
}

export function AppPanelHeader({ className, ...props }: ComponentProps<"div">) {
  return <div className={cn("app-panel-header", className)} {...props} />;
}

export function AppPanelTitle({ className, ...props }: ComponentProps<"div">) {
  return <div className={cn("app-panel-title", className)} {...props} />;
}

export function AppPanelDescription({ className, ...props }: ComponentProps<"div">) {
  return <div className={cn("app-panel-description", className)} {...props} />;
}
