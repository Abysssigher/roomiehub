// Shared Tailwind classes for auth / onboarding / household forms,
// matching the palette used in components/layout/*.

export const labelClass = "text-sm font-medium text-[#3e5544]";

export const inputClass =
  "w-full rounded-xl border border-[#dfe6db] bg-white px-4 py-3 text-sm text-[#263a2d] placeholder:text-[#a7b2a7] outline-none transition focus:border-[#7fa585] focus:ring-2 focus:ring-[#dcebd8] disabled:opacity-60";

export const primaryButtonClass =
  "inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#477451] px-5 py-3 text-sm font-semibold text-white transition hover:bg-[#365e40] disabled:cursor-not-allowed disabled:opacity-60";

export const secondaryButtonClass =
  "inline-flex w-full items-center justify-center gap-2 rounded-xl border border-[#d1dfcf] bg-white px-5 py-3 text-sm font-semibold text-[#45684b] transition hover:bg-[#f8fbf6] disabled:cursor-not-allowed disabled:opacity-60";

export const dangerButtonClass =
  "inline-flex items-center justify-center gap-2 rounded-xl border border-[#f1d3cf] bg-white px-4 py-2.5 text-sm font-semibold text-[#b5473a] transition hover:bg-[#fdf3f1] disabled:cursor-not-allowed disabled:opacity-60";

export const errorClass =
  "rounded-xl bg-[#fdf1ef] px-4 py-3 text-sm text-[#a8402f]";

export const linkClass =
  "font-semibold text-[#477451] underline-offset-4 hover:underline";

export const cardClass =
  "rounded-3xl border border-[#edf0e9] bg-white p-7 shadow-sm md:p-8";
