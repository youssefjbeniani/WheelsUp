import * as React from "react";
import { cn } from "@/lib/utils";

export type TextareaProps = React.TextareaHTMLAttributes<HTMLTextAreaElement>;

const Textarea = React.forwardRef<HTMLTextAreaElement, TextareaProps>(
  ({ className, ...props }, ref) => {
    return (
      <textarea
        className={cn(
          "flex min-h-[100px] w-full rounded-lg border border-input bg-background px-3 py-2 text-sm",
          "transition-colors duration-150",
          "placeholder:text-muted-foreground/50",
          "hover:border-primary/30",
          "focus:border-primary focus:ring-2 focus:ring-primary/15 focus:outline-none",
          "disabled:cursor-not-allowed disabled:opacity-50 disabled:bg-muted/30",
          "resize-none",
          className
        )}
        ref={ref}
        {...props}
      />
    );
  }
);
Textarea.displayName = "Textarea";

export { Textarea };
