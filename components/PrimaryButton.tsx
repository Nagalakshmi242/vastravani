"use client";

import Link from "next/link";
import type { ButtonHTMLAttributes, ReactNode } from "react";

import { cn } from "@/lib/cn";

type PrimaryButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  children: ReactNode;
  href?: string;
  className?: string;
};

const BASE =
  "inline-flex min-h-[44px] items-center justify-center gap-2 rounded-lg bg-burgundy px-5 py-2.5 text-sm font-semibold text-warm-white transition-colors hover:bg-charcoal focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-burgundy focus-visible:ring-offset-2 focus-visible:ring-offset-warm-white disabled:cursor-not-allowed disabled:opacity-60";

export function PrimaryButton({
  children,
  href,
  className,
  disabled,
  ...props
}: PrimaryButtonProps) {
  const cls = cn(BASE, className);

  if (href && !disabled) {
    return (
      <Link href={href} className={cls}>
        {children}
      </Link>
    );
  }

  return (
    <button type="button" className={cls} disabled={disabled} {...props}>
      {children}
    </button>
  );
}
