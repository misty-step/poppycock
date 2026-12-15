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
