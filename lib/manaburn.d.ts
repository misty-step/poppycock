declare module "@misty-step/manaburn/theme.mjs" {
  export type Preference = "system" | "light" | "dark";
  export type Palette = Exclude<Preference, "system">;
  export interface Appearance {
    readonly preference: Preference;
    readonly resolved: Palette;
  }
  export interface Theme extends Appearance {
    set(value: Preference): void;
    subscribe(listener: (value: Appearance) => void): () => void;
    destroy(): void;
  }
  export function createTheme(): Theme;
}

declare module "@misty-step/manaburn/field.mjs" {
  import type { Palette } from "@misty-step/manaburn/theme.mjs";
  export function mountField(
    box: HTMLElement,
    canvas: HTMLCanvasElement,
    theme: Palette,
  ): {
    setTheme(value: Palette): void;
    setForm(form: "organic" | "currents" | "caustics"): void;
    pointer(x: number, y: number): void;
    poke(x: number, y: number): void;
    leave(): void;
    destroy(): void;
  };
}
