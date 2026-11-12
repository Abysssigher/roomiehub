import type { ReactNode } from "react";
import { House } from "lucide-react";

import { cardClass } from "@/components/auth/styles";

export function AuthShell({
  title,
  subtitle,
  children,
  footer,
  wide = false,
}: {
  title: string;
  subtitle?: ReactNode;
  children: ReactNode;
  footer?: ReactNode;
  wide?: boolean;
}) {
  return (
    <div className="flex min-h-svh w-full flex-col items-center justify-center bg-[#f8f9f5] px-5 py-10">
      <div className={`w-full ${wide ? "max-w-3xl" : "max-w-md"}`}>
        <div className="mb-8 flex items-center justify-center gap-3">
          <div className="flex size-11 items-center justify-center rounded-2xl bg-[#e6eee3] text-[#446b51]">
            <House size={23} />
          </div>
          <div>
            <p className="text-xl font-bold tracking-tight text-[#263a2d]">
              RoomieHub
            </p>
            <p className="text-xs text-[#8a9489]">Better living, together.</p>
          </div>
        </div>

        <div className={wide ? "" : cardClass}>
          <h1 className="text-2xl font-bold tracking-tight text-[#2f4936]">
            {title}
          </h1>
          {subtitle && (
            <p className="mt-2 text-sm leading-6 text-[#6c7c6f]">{subtitle}</p>
          )}
          <div className="mt-7">{children}</div>
        </div>

        {footer && (
          <div className="mt-6 text-center text-sm text-[#6c7c6f]">{footer}</div>
        )}
      </div>
    </div>
  );
}
