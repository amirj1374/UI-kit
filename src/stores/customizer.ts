import { defineStore } from 'pinia';
import {
  parseCustomizerPreferences,
  type AppDirection,
  type AppLanguage,
  type ContentWidth,
  type CustomizerPreferences,
  type FormPresentation,
  FORM_PRESENTATIONS,
  type MenuOrientation,
  type SurfaceStyle
} from '../utils/customizerPreferences';

export const useCustomizerStore = defineStore('customizer', {
  state: () => ({
    Sidebar_drawer: true,
    Customizer_drawer: false,
    mini_sidebar: false,
    fontTheme: 'vazir',
    inputBg: false,
    textFieldBorderRadius: 10,
    textFieldVariant: 'outlined' as const,
    uiDensity: 'default' as const,
    textScale: 100,
    surfaceStyle: 'premium-executive' as SurfaceStyle,
    contentWidth: 'wide' as ContentWidth,
    compactHeader: false,
    layoutType: 'SideBar',
    actTheme: 'TerracottaMossTheme',
    loading: false,
    themeMode: 'light', // 'light' or 'dark'
    menuOrientation: 'vertical' as MenuOrientation,
    language: 'fa' as AppLanguage,
    direction: 'rtl' as AppDirection,
    formPresentation: 'continuous' as FormPresentation
  }),

  getters: {
    getActTheme: (state) => state.actTheme
  },
  actions: {
    SET_SIDEBAR_DRAWER(payload?: boolean) {
      if (payload !== undefined) {
        this.Sidebar_drawer = payload;
      } else {
        this.Sidebar_drawer = !this.Sidebar_drawer;
      }
    },
    SET_MINI_SIDEBAR(payload: boolean) {
      this.mini_sidebar = payload;
    },
    SET_CUSTOMIZER_DRAWER(payload: boolean) {
      this.Customizer_drawer = payload;
    },
    SET_FONT(payload: string) {
      this.fontTheme = payload;
    },
    SET_TEXT_FIELD_BORDER_RADIUS(payload: number) {
      this.textFieldBorderRadius = Math.min(24, Math.max(0, Math.round(payload)));
    },
    SET_TEXT_FIELD_VARIANT(payload: string) {
      this.textFieldVariant = ['outlined', 'filled', 'solo', 'plain', 'underlined'].includes(payload)
        ? (payload as typeof this.textFieldVariant)
        : 'outlined';
    },
    SET_UI_DENSITY(payload: string) {
      this.uiDensity = ['compact', 'default', 'comfortable'].includes(payload) ? (payload as typeof this.uiDensity) : 'default';
    },
    SET_TEXT_SCALE(payload: number) {
      this.textScale = Math.min(115, Math.max(85, Math.round(payload)));
    },
    SET_SURFACE_STYLE(payload: string) {
      this.surfaceStyle = ['elevated', 'rounded', 'tonal', 'premium-executive'].includes(payload)
        ? (payload as typeof this.surfaceStyle)
        : 'elevated';
    },
    SET_CONTENT_WIDTH(payload: string) {
      this.contentWidth = payload === 'compact' ? 'compact' : 'wide';
    },
    SET_COMPACT_HEADER(payload: boolean) {
      this.compactHeader = Boolean(payload);
    },
    LOAD_PREFERENCES(serialized: unknown) {
      const preferences = parseCustomizerPreferences(serialized);
      this.fontTheme = preferences.fontTheme;
      this.inputBg = preferences.inputBg;
      this.layoutType = preferences.layoutType;
      this.actTheme = preferences.actTheme;
      this.themeMode = preferences.themeMode;
      this.menuOrientation = preferences.menuOrientation;
      this.SET_TEXT_FIELD_BORDER_RADIUS(preferences.textFieldBorderRadius);
      this.SET_TEXT_FIELD_VARIANT(preferences.textFieldVariant);
      this.SET_UI_DENSITY(preferences.uiDensity);
      this.SET_TEXT_SCALE(preferences.textScale);
      this.SET_SURFACE_STYLE(preferences.surfaceStyle);
      this.SET_CONTENT_WIDTH(preferences.contentWidth);
      this.SET_COMPACT_HEADER(preferences.compactHeader);
      this.SET_LANGUAGE(preferences.language);
      this.SET_DIRECTION(preferences.direction);
      this.SET_FORM_PRESENTATION(preferences.formPresentation);
    },
    APPLY_PREFERENCES(preferences: CustomizerPreferences) {
      this.LOAD_PREFERENCES(preferences);
    },
    SET_THEME(payload: string) {
      this.actTheme = payload;
    },
    SET_LOADING(payload: boolean) {
      this.loading = payload;
    },
    SET_LAYOUT_TYPE(payload: string) {
      this.layoutType = payload;
    },
    SET_THEME_MODE(payload: string) {
      this.themeMode = payload;
    },
    SET_MENU_ORIENTATION(payload: string) {
      this.menuOrientation = payload === 'horizontal' ? 'horizontal' : 'vertical';
    },
    SET_LANGUAGE(payload: string) {
      this.language = payload === 'en' ? 'en' : 'fa';
    },
    SET_DIRECTION(payload: string) {
      this.direction = payload === 'ltr' ? 'ltr' : 'rtl';
    },
    SET_FORM_PRESENTATION(payload: string) {
      this.formPresentation = FORM_PRESENTATIONS.includes(payload as FormPresentation) ? (payload as FormPresentation) : 'continuous';
    }
  }
});
