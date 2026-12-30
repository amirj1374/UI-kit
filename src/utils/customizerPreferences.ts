import type { TextFieldHeight, TextFieldVariant } from '../components/layout/AppCustomizerControls.vue';

export const SURFACE_STYLES = ['premium-executive', 'minimal', 'precision', 'elevated', 'rounded', 'tonal', 'monochrome', 'glass'] as const;
export type SurfaceStyle = (typeof SURFACE_STYLES)[number];
export function isSurfaceStyle(value: unknown): value is SurfaceStyle {
  return SURFACE_STYLES.some((style) => style === value);
}
export type ContentWidth = 'wide' | 'compact';
export type MenuOrientation = 'vertical' | 'horizontal';
export type AppLanguage = 'fa' | 'en';
export type AppDirection = 'rtl' | 'ltr';
/** How multi-section forms (`AppForm`) present their sections. */
export type FormPresentation = 'continuous' | 'accordion' | 'tabs' | 'stepper';
export const FORM_PRESENTATIONS: readonly FormPresentation[] = ['continuous', 'accordion', 'tabs', 'stepper'];

/** A schema-free, versioned preference payload for consumer applications. */
export interface CustomizerPreferences {
  version: 1;
  actTheme: string;
  themeMode: 'light' | 'dark';
  fontTheme: string;
  inputBg: boolean;
  layoutType: string;
  menuOrientation: MenuOrientation;
  textFieldBorderRadius: number;
  textFieldVariant: TextFieldVariant;
  uiDensity: TextFieldHeight;
  textScale: number;
  surfaceStyle: SurfaceStyle;
  contentWidth: ContentWidth;
  compactHeader: boolean;
  language: AppLanguage;
  direction: AppDirection;
  /** Optional in stored payloads: older payloads without it load as 'continuous'. */
  formPresentation?: FormPresentation;
}

type ResolvedCustomizerPreferences = CustomizerPreferences & { formPresentation: FormPresentation };

export const customizerPreferenceDefaults: ResolvedCustomizerPreferences = {
  version: 1,
  actTheme: 'TerracottaMossTheme',
  themeMode: 'light',
  fontTheme: 'vazir',
  inputBg: false,
  layoutType: 'SideBar',
  menuOrientation: 'vertical',
  textFieldBorderRadius: 10,
  textFieldVariant: 'outlined',
  uiDensity: 'default',
  textScale: 100,
  surfaceStyle: 'premium-executive',
  contentWidth: 'wide',
  compactHeader: false,
  language: 'fa',
  direction: 'rtl',
  formPresentation: 'continuous'
};

const variants: TextFieldVariant[] = ['outlined', 'filled', 'solo', 'plain', 'underlined'];
const densities: TextFieldHeight[] = ['compact', 'default', 'comfortable'];

function record(value: unknown): Record<string, unknown> | null {
  return value !== null && typeof value === 'object' && !Array.isArray(value) ? (value as Record<string, unknown>) : null;
}
function stringValue(value: unknown, fallback: string) {
  return typeof value === 'string' && value.trim() ? value : fallback;
}
function numberValue(value: unknown, fallback: number, min: number, max: number) {
  return typeof value === 'number' && Number.isFinite(value) ? Math.min(max, Math.max(min, Math.round(value))) : fallback;
}

/** Safely accepts both this string payload and a legacy object response. */
export function parseCustomizerPreferences(value: unknown): ResolvedCustomizerPreferences {
  let parsed: unknown = value;
  if (typeof value === 'string') {
    try {
      parsed = JSON.parse(value);
    } catch {
      return { ...customizerPreferenceDefaults };
    }
  }
  const source = record(parsed);
  if (!source) return { ...customizerPreferenceDefaults };
  return {
    version: 1,
    actTheme: stringValue(source.actTheme, customizerPreferenceDefaults.actTheme),
    themeMode: source.themeMode === 'dark' ? 'dark' : 'light',
    fontTheme: stringValue(source.fontTheme, customizerPreferenceDefaults.fontTheme),
    inputBg: typeof source.inputBg === 'boolean' ? source.inputBg : customizerPreferenceDefaults.inputBg,
    layoutType: stringValue(source.layoutType, customizerPreferenceDefaults.layoutType),
    menuOrientation: source.menuOrientation === 'horizontal' ? 'horizontal' : 'vertical',
    textFieldBorderRadius: numberValue(source.textFieldBorderRadius, customizerPreferenceDefaults.textFieldBorderRadius, 0, 24),
    textFieldVariant: variants.includes(source.textFieldVariant as TextFieldVariant)
      ? (source.textFieldVariant as TextFieldVariant)
      : customizerPreferenceDefaults.textFieldVariant,
    uiDensity: densities.includes(source.uiDensity as TextFieldHeight)
      ? (source.uiDensity as TextFieldHeight)
      : customizerPreferenceDefaults.uiDensity,
    textScale: numberValue(source.textScale, customizerPreferenceDefaults.textScale, 85, 115),
    surfaceStyle: isSurfaceStyle(source.surfaceStyle) ? source.surfaceStyle : customizerPreferenceDefaults.surfaceStyle,
    contentWidth: source.contentWidth === 'compact' ? 'compact' : 'wide',
    compactHeader: typeof source.compactHeader === 'boolean' ? source.compactHeader : customizerPreferenceDefaults.compactHeader,
    language: source.language === 'en' ? 'en' : 'fa',
    direction: source.direction === 'ltr' ? 'ltr' : 'rtl',
    formPresentation: FORM_PRESENTATIONS.includes(source.formPresentation as FormPresentation)
      ? (source.formPresentation as FormPresentation)
      : customizerPreferenceDefaults.formPresentation
  };
}

export function serializeCustomizerPreferences(preferences: CustomizerPreferences): string {
  return JSON.stringify(parseCustomizerPreferences(preferences));
}
