import { Moon, Sun } from "lucide-react";
import { useSyncExternalStore } from "react";
import { cn } from "./cn";
import { THEME_KEY as KEY } from "./theme-script";

const listeners = new Set();
const read = () => (document.documentElement.dataset.theme === "light" ? "light" : "dark");
const apply = (t) => { document.documentElement.dataset.theme = t; listeners.forEach((f) => f()); };

function subscribe(cb) {
  listeners.add(cb);
  const onStorage = (e) => { if (e.key === KEY) apply(e.newValue === "light" ? "light" : "dark"); };
  window.addEventListener("storage", onStorage);
  return () => { listeners.delete(cb); window.removeEventListener("storage", onStorage); };
}
export function useTheme() {
  const theme = useSyncExternalStore(subscribe, read, () => "dark" );
  const setTheme = (t) => { apply(t); try { localStorage.setItem(KEY, t); } catch { /* private mode: the choice just will not persist */ } };
  return { theme, setTheme };
}

/** Light / Dark switch. Both options stay visible so the current theme is always clear. */
export function ThemeToggle({ className }) {
  const { theme, setTheme } = useTheme();
  const opt = (t, Icon, label) => (
    <button key={t} type="button" aria-pressed={theme === t} aria-label={label} title={label} onClick={() => setTheme(t)}
      className={cn("grid size-8 place-items-center rounded-full transition-colors", theme === t ? "bg-amber text-on-amber shadow-sm" : "text-muted hover:text-text")}>
      <Icon className="size-4" aria-hidden />
    </button>
  );
  return <div role="group" aria-label="Theme" className={cn("inline-flex items-center gap-0.5 rounded-full border border-line bg-surface p-0.5", className)}>{opt("light", Sun, "Light theme")}{opt("dark", Moon, "Dark theme")}</div>;
}
