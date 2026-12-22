import type { ButtonHTMLAttributes } from "react";

type Variant = "primary" | "secondary" | "danger" | "ghost";
type Size = "md" | "sm";

const variants: Record<Variant, string> = {
  primary: "border border-primary bg-primary text-primary-foreground shadow-ember hover:bg-primary/90",
  secondary: "border border-line bg-secondary text-ink hover:bg-secondary/80",
  danger: "border border-danger bg-surface text-danger hover:bg-page",
  ghost: "border border-transparent bg-transparent text-muted hover:bg-secondary hover:text-ink",
};

const sizes: Record<Size, string> = {
  md: "min-h-11 px-4 text-sm",
  sm: "h-7 px-2.5 text-xs",
};

export function buttonClassName(variant: Variant = "primary", fullWidth = false, size: Size = "md") {
  return `inline-flex items-center justify-center rounded-lg font-medium focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:cursor-not-allowed disabled:opacity-50 ${sizes[size]} ${variants[variant]} ${fullWidth ? "w-full" : ""}`;
}

type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: Variant;
  fullWidth?: boolean;
  size?: Size;
};

export function Button({
  variant = "primary",
  fullWidth = false,
  size = "md",
  className = "",
  type = "button",
  ...props
}: ButtonProps) {
  return (
    <button
      type={type}
      className={`${buttonClassName(variant, fullWidth, size)} ${className}`}
      {...props}
    />
  );
}
