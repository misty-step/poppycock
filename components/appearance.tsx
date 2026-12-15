"use client";

import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { Contrast, Moon, Sun } from "lucide-react";
import { createTheme, type Appearance, type Theme } from "@misty-step/manaburn/theme.mjs";
import { mountField } from "@misty-step/manaburn/field.mjs";
import { Button } from "./ui/button";

const ThemeContext = createContext<Theme | null>(null);

export function AppearanceProvider({ children }: { children: ReactNode }) {
  const [theme, setTheme] = useState<Theme | null>(null);
  useEffect(() => {
    const instance = createTheme();
    setTheme(instance);
    return () => instance.destroy();
  }, []);
  return <ThemeContext.Provider value={theme}>{children}</ThemeContext.Provider>;
}

export function ThemeButton() {
  const theme = useContext(ThemeContext);
  const [preference, setPreference] = useState<Appearance["preference"]>("system");
  useEffect(() => {
    if (!theme) return;
    setPreference(theme.preference);
    return theme.subscribe(({ preference }) => setPreference(preference));
  }, [theme]);
  const next = { system: "light", light: "dark", dark: "system" } as const;
  const Icon = { system: Contrast, light: Sun, dark: Moon }[preference];
  const label = "Theme is " + preference + ". Use " + next[preference] + " theme";
  return (
    <Button
      variant="ghost"
      size="icon-sm"
      aria-label={label}
      title={label}
      onClick={() => theme?.set(next[preference])}
    >
      <Icon aria-hidden="true" />
    </Button>
  );
}

export function PrintField() {
  const theme = useContext(ThemeContext);
  const canvas = useRef<HTMLCanvasElement>(null);
  const field = useRef<ReturnType<typeof mountField> | null>(null);
  useEffect(() => {
    if (!canvas.current || !theme) return;
    const instance = mountField(canvas.current.parentElement!, canvas.current, theme.resolved);
    instance.setForm("organic");
    field.current = instance;
    const unsubscribe = theme.subscribe(({ resolved }) => instance.setTheme(resolved));
    return () => {
      unsubscribe();
      field.current = null;
      instance.destroy();
    };
  }, [theme]);
  return (
    <div
      aria-hidden="true"
      className="print-field"
      onPointerMove={(e) => field.current?.pointer(e.nativeEvent.offsetX, e.nativeEvent.offsetY)}
      onPointerLeave={() => field.current?.leave()}
      onPointerDown={(e) => field.current?.poke(e.nativeEvent.offsetX, e.nativeEvent.offsetY)}
    >
      <canvas ref={canvas} />
    </div>
  );
}
