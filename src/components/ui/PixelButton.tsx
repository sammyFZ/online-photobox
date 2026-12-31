import Link from "next/link";
import type { AnchorHTMLAttributes, ButtonHTMLAttributes, ReactNode } from "react";

export type PixelButtonVariant =
  | "primary"
  | "secondary"
  | "accent"
  | "danger"
  | "ghost";
export type PixelButtonSize = "md" | "sm";

const VARIANT_CLASSES: Record<PixelButtonVariant, string> = {
  primary:
    "btn-arcade bg-primary text-on-primary shadow-pixel-md hover:bg-primary-hover",
  secondary:
    "btn-arcade bg-surface-elevated text-on-surface shadow-pixel-pink hover:bg-surface-tinted",
  accent:
    "btn-arcade bg-secondary text-on-secondary shadow-pixel-md hover:bg-secondary/90",
  danger:
    "btn-arcade bg-error text-on-error shadow-pixel-md hover:bg-error/90",
  ghost:
    "btn-arcade-ghost text-on-surface",
};

const SIZE_CLASSES: Record<PixelButtonSize, string> = {
  md: "min-h-11 px-4 py-3 text-sm leading-[1.2] tracking-[0.04em]",
  sm: "min-h-11 px-3 py-2 text-xs leading-[1.2] tracking-[0.04em]",
};

interface SharedProps {
  variant?: PixelButtonVariant;
  size?: PixelButtonSize;
  fullWidth?: boolean;
  loading?: boolean;
  className?: string;
  children: ReactNode;
}

type ButtonProps = SharedProps &
  Omit<ButtonHTMLAttributes<HTMLButtonElement>, "className" | "children"> & {
    href?: undefined;
  };

type AnchorProps = SharedProps &
  Omit<AnchorHTMLAttributes<HTMLAnchorElement>, "className" | "children" | "href"> & {
    href: string;
  };

export type PixelButtonProps = ButtonProps | AnchorProps;

/**
 * Tombol arcade 16-bit dengan grid spasi 4/8pt, target klik >= 44px,
 * varian `ghost` untuk aksi sekunder tenang, dan transisi bottom-out 4px.
 * Mendukung mode `<Link>` jika `href` diisi.
 */
export function PixelButton(props: PixelButtonProps) {
  const {
    variant = "primary",
    size = "md",
    fullWidth = false,
    loading = false,
    className = "",
    children,
    ...rest
  } = props;

  const classes = [
    "inline-flex items-center justify-center gap-2 font-headline font-normal select-none",
    VARIANT_CLASSES[variant],
    SIZE_CLASSES[size],
    fullWidth ? "w-full" : "",
    className,
  ]
    .filter(Boolean)
    .join(" ");

  if ("href" in rest && typeof rest.href === "string") {
    const { href, ...anchorProps } = rest;
    return (
      <Link href={href} className={classes} {...anchorProps}>
        {children}
      </Link>
    );
  }

  const { type = "button", disabled, ...buttonProps } = rest;

  return (
    <button
      type={type}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      className={classes}
      {...buttonProps}
    >
      {children}
    </button>
  );
}
