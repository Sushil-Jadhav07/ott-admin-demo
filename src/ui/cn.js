import clsx, { } from "clsx";
import { twMerge } from "tailwind-merge";
/** Joins class names and lets later Tailwind utilities override earlier ones (so className="w-40" beats a base w-full). */
export const cn = (...v) => twMerge(clsx(v));
