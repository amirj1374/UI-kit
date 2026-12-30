<script setup lang="ts">
import { computed, ref } from 'vue';
import { IconMoon, IconSun } from '@tabler/icons-vue';
import AppCustomizerControls, { type TextFieldHeight, type TextFieldVariant } from './AppCustomizerControls.vue';
import AppCustomizerSubmit from './AppCustomizerSubmit.vue';
import {
  serializeCustomizerPreferences,
  SURFACE_STYLES,
  type SurfaceStyle,
  type AppDirection,
  type AppLanguage,
  type FormPresentation
} from '../../utils/customizerPreferences';

export interface CustomizerThemeOption {
  themeName: string;
  primary: string;
  secondary: string;
}
export type MenuOrientation = 'vertical' | 'horizontal';
export type { SurfaceStyle } from '../../utils/customizerPreferences';
export type ContentWidth = 'wide' | 'compact';

const props = withDefaults(
  defineProps<{
    modelValue: boolean;
    themeMode: 'light' | 'dark';
    activeTheme: string;
    colors: CustomizerThemeOption[];
    fontTheme: string;
    fonts: string[];
    textFieldBorderRadius: number;
    textFieldVariant: TextFieldVariant;
    textFieldHeight: TextFieldHeight;
    textScale: number;
    menuOrientation: MenuOrientation;
    surfaceStyle?: SurfaceStyle;
    contentWidth?: ContentWidth;
    compactHeader: boolean;
    formPresentation?: FormPresentation;
    language?: AppLanguage;
    direction?: AppDirection;
    inputBg?: boolean;
    layoutType?: string;
    width?: number;
    fontLabel?: (font: string) => string;
  }>(),
  {
    width: 400,
    fontLabel: (font: string) => font,
    surfaceStyle: 'elevated',
    contentWidth: 'wide',
    compactHeader: false,
    formPresentation: 'continuous',
    language: 'fa',
    direction: 'rtl',
    inputBg: false,
    layoutType: 'SideBar'
  }
);

const emit = defineEmits<{
  'update:modelValue': [value: boolean];
  'update:themeMode': [value: 'light' | 'dark'];
  'update:activeTheme': [value: string];
  'update:fontTheme': [value: string];
  'update:textFieldBorderRadius': [value: number];
  'update:textFieldVariant': [value: TextFieldVariant];
  'update:textFieldHeight': [value: TextFieldHeight];
  'update:textScale': [value: number];
  'update:menuOrientation': [value: MenuOrientation];
  'update:surfaceStyle': [value: SurfaceStyle];
  'update:compactHeader': [value: boolean];
  'update:formPresentation': [value: FormPresentation];
  'update:contentWidth': [value: ContentWidth];
  'update:direction': [value: AppDirection];
  'suggest-language-change': [language: AppLanguage];
  reset: [];
  apply: [payload: string];
}>();

const activeBaseTheme = computed(() => props.activeTheme.replace(/^Dark/, ''));
const activeTab = ref('style');
const copy = computed(() =>
  props.language === 'en'
    ? {
        title: 'Customize',
        reset: 'Reset',
        styleTab: 'Appearance',
        surfacesTab: 'Surfaces',
        fontTab: 'Font',
        themeMode: 'Light / dark mode',
        colors: 'Color theme',
        direction: 'Layout direction',
        rtl: 'Right to left',
        ltr: 'Left to right',
        contentWidth: 'Page content width',
        compact: 'Compact content',
        wide: 'Wide content',
        projectStyle: 'Project surface style',
        projectStyleHint: 'The color theme stays the same; only surfaces, cards, menus, and panels change.',
        menuLayout: 'Menu layout',
        menuLayoutHint: 'Choose navigation in the sidebar or top bar.',
        sidebarMenu: 'Sidebar menu',
        topMenu: 'Top menu',
        headerSize: 'Header size',
        compactHeader: 'Compact header',
        compactHeaderHint: 'Reduce the top bar height and icon size.',
        font: 'Font selection',
        minimal: 'Minimal Pro',
        minimalDescription: 'Quiet surfaces and subtle dividers',
        precision: 'Precision',
        precisionDescription: 'Compact rows and a structured grid',
        monochrome: 'Monochrome',
        monochromeDescription: 'Neutral tones with high contrast',
        glass: 'Glass',
        glassDescription: 'Translucent layers on soft gradients',
        elevated: 'Elevated',
        elevatedDescription: 'Cards with a clear shadow and separation',
        rounded: 'Rounded',
        roundedDescription: 'Soft edges and rounded cards',
        tonal: 'Tonal',
        tonalDescription: 'Flat surfaces with subtle boundaries',
        executive: 'Premium Executive',
        executiveDescription: 'Professional shell with dark navigation',
        formLayout: 'Form layout',
        formLayoutHint: 'How forms with several sections are shown. Entered values are kept when you switch.',
        formContinuous: 'Continuous',
        formAccordion: 'Accordion',
        formTabs: 'Tabs',
        formStepper: 'Steps'
      }
    : {
        title: 'شخصی سازی',
        reset: 'بارنشانی',
        styleTab: 'ظاهر',
        surfacesTab: 'سبک',
        fontTab: 'فونت',
        themeMode: 'حالت روز / شب',
        colors: 'رنگ بندی',
        direction: 'جهت چیدمان',
        rtl: 'راست به چپ',
        ltr: 'چپ به راست',
        contentWidth: 'عرض محتوای صفحه',
        compact: 'محتوای کم‌عرض',
        wide: 'محتوای عریض',
        projectStyle: 'سبک کلی پروژه',
        projectStyleHint: 'رنگ‌بندی ثابت می‌ماند؛ فقط جنس سطوح، کارت‌ها، منوها و پنل‌ها تغییر می‌کند.',
        menuLayout: 'چیدمان منو',
        menuLayoutHint: 'نمایش ناوبری را در سایدبار یا نوار بالایی انتخاب کنید.',
        sidebarMenu: 'منوی کناری',
        topMenu: 'منوی بالایی',
        headerSize: 'اندازه هدر',
        compactHeader: 'هدر فشرده',
        compactHeaderHint: 'ارتفاع نوار بالایی و اندازه آیکن‌های آن را کاهش می‌دهد.',
        font: 'انتخاب فونت',
        minimal: 'مینیمال',
        minimalDescription: 'خطوط ظریف و محیط خلوت',
        precision: 'عملیاتی',
        precisionDescription: 'ردیف فشرده و مرزبندی ستون‌ها',
        monochrome: 'تک‌رنگ',
        monochromeDescription: 'طیف خاکستری با تضاد بالا',
        glass: 'شیشه‌ای',
        glassDescription: 'سطوح نیمه‌شفاف و زمینهٔ رنگی',
        elevated: 'برجسته',
        elevatedDescription: 'کارت با سایه و تفکیک واضح',
        rounded: 'گرد',
        roundedDescription: 'لبه‌های نرم و کارت‌های گرد',
        tonal: 'ملایم',
        tonalDescription: 'سطوح تخت با مرزبندی ملایم',
        executive: 'ممتاز',
        executiveDescription: 'پوستهٔ حرفه‌ای با ناوبری تیره',
        formLayout: 'چیدمان فرم‌ها',
        formLayoutHint: 'نحوه نمایش فرم‌های چندبخشی. مقادیر واردشده هنگام تغییر حفظ می‌شوند.',
        formContinuous: 'پیوسته',
        formAccordion: 'آکاردئونی',
        formTabs: 'زبانه‌ای',
        formStepper: 'مرحله‌ای'
      }
);
const formPresentationOptions = computed<Array<{ value: FormPresentation; title: string }>>(() => [
  { value: 'continuous', title: copy.value.formContinuous },
  { value: 'accordion', title: copy.value.formAccordion },
  { value: 'tabs', title: copy.value.formTabs },
  { value: 'stepper', title: copy.value.formStepper }
]);
const surfaceOptions = computed(() =>
  SURFACE_STYLES.map((value) => {
    const key = value === 'premium-executive' ? 'executive' : value;
    return { value, title: copy.value[key], description: copy.value[`${key}Description` as const] };
  })
);
function chooseTheme(themeName: string) {
  emit('update:activeTheme', props.themeMode === 'dark' ? `Dark${themeName}` : themeName);
}
function updateFontTheme(value: unknown) {
  if (typeof value === 'string') emit('update:fontTheme', value);
}
function selectDirection(value: AppDirection) {
  // Language and direction are independent preferences. Only offer a language
  // change after the user actually changes the layout direction and they
  // currently conflict: LTR + Persian, or RTL + English.
  if (props.direction === value) return;
  emit('update:direction', value);
  if (value === 'ltr' && props.language === 'fa') emit('suggest-language-change', 'en');
  if (value === 'rtl' && props.language === 'en') emit('suggest-language-change', 'fa');
}

function applyCustomizer() {
  emit(
    'apply',
    serializeCustomizerPreferences({
      version: 1,
      actTheme: props.activeTheme,
      themeMode: props.themeMode,
      fontTheme: props.fontTheme,
      inputBg: props.inputBg,
      layoutType: props.layoutType,
      menuOrientation: props.menuOrientation,
      textFieldBorderRadius: props.textFieldBorderRadius,
      textFieldVariant: props.textFieldVariant,
      uiDensity: props.textFieldHeight,
      textScale: props.textScale,
      surfaceStyle: props.surfaceStyle,
      contentWidth: props.contentWidth,
      compactHeader: props.compactHeader,
      language: props.language,
      direction: props.direction,
      formPresentation: props.formPresentation
    })
  );
}
</script>

<template>
  <v-navigation-drawer
    :model-value="modelValue"
    app
    temporary
    elevation="10"
    :location="direction === 'rtl' ? 'left' : 'right'"
    :width="width"
    class="app-customizer-panel"
    @update:model-value="emit('update:modelValue', $event)"
  >
    <div class="app-customizer-panel__scroll">
      <header class="app-customizer-panel__header">
        <div class="text-h6 font-weight-medium">{{ copy.title }}</div>
        <div>
          <v-btn color="error" variant="outlined" size="small" class="ml-2" @click="emit('reset')">{{ copy.reset }}</v-btn>
          <v-btn variant="text" color="lightText" icon="$close" density="compact" @click="emit('update:modelValue', false)" />
        </div>
      </header>

      <v-card class="app-customizer-panel__card">
        <v-tabs v-model="activeTab" bg-color="lightprimary" align-tabs="center" fixed-tabs color="primary">
          <v-tab value="style">{{ copy.styleTab }}</v-tab
          ><v-tab value="surfaces">{{ copy.surfacesTab }}</v-tab
          ><v-tab value="font">{{ copy.fontTab }}</v-tab>
        </v-tabs>
        <v-card-text>
          <v-tabs-window v-model="activeTab">
            <v-tabs-window-item value="style">
              <div class="app-customizer-panel__content pa-4">
                <section>
                  <h6 class="text-subtitle-1 font-weight-bold">{{ copy.themeMode }}</h6>
                  <div class="theme-toggle-container">
                    <div
                      class="theme-toggle"
                      :class="{ 'dark-mode': themeMode === 'dark' }"
                      @click="emit('update:themeMode', themeMode === 'light' ? 'dark' : 'light')"
                    >
                      <div class="toggle-slider">
                        <div class="toggle-icon">
                          <IconSun v-if="themeMode === 'light'" size="24" stroke-width="2" /><IconMoon
                            v-else
                            size="24"
                            stroke-width="2"
                            color="white"
                          />
                        </div>
                      </div>
                    </div>
                  </div>
                </section>
                <section>
                  <h6 class="text-subtitle-1 font-weight-bold">{{ copy.colors }}</h6>
                  <div class="custom-theme-colors">
                    <button
                      v-for="color in colors"
                      :key="color.themeName"
                      :class="['color-option', { selected: activeBaseTheme === color.themeName }]"
                      :style="{ background: `conic-gradient(${color.primary} 50%, ${color.secondary} 50%)` }"
                      :aria-label="color.themeName"
                      @click="chooseTheme(color.themeName)"
                    />
                  </div>
                </section>
                <section class="app-customizer-panel__direction">
                  <h6 class="text-subtitle-1 font-weight-bold">{{ copy.direction }}</h6>
                  <div class="app-customizer-panel__direction-options">
                    <v-btn
                      :color="direction === 'rtl' ? 'primary' : undefined"
                      :variant="direction === 'rtl' ? 'flat' : 'outlined'"
                      icon
                      :aria-label="copy.rtl"
                      :title="copy.rtl"
                      @click="selectDirection('rtl')"
                      ><span class="direction-preview direction-preview--rtl" aria-hidden="true"
                    /></v-btn>
                    <v-btn
                      :color="direction === 'ltr' ? 'primary' : undefined"
                      :variant="direction === 'ltr' ? 'flat' : 'outlined'"
                      icon
                      :aria-label="copy.ltr"
                      :title="copy.ltr"
                      @click="selectDirection('ltr')"
                      ><span class="direction-preview direction-preview--ltr" aria-hidden="true"
                    /></v-btn>
                  </div>
                </section>
                <AppCustomizerControls
                  :text-field-border-radius="textFieldBorderRadius"
                  :text-field-variant="textFieldVariant"
                  :text-field-height="textFieldHeight"
                  :text-scale="textScale"
                  :language="language"
                  :apply-preview="false"
                  :show-actions="false"
                  @update:text-field-border-radius="emit('update:textFieldBorderRadius', $event)"
                  @update:text-field-variant="emit('update:textFieldVariant', $event)"
                  @update:text-field-height="emit('update:textFieldHeight', $event)"
                  @update:text-scale="emit('update:textScale', $event)"
                />
                <section class="app-customizer-panel__content-width">
                  <div>
                    <h6 class="text-subtitle-1 font-weight-bold">{{ copy.contentWidth }}</h6>
                  </div>
                  <div class="app-customizer-panel__width-options">
                    <v-btn
                      :color="contentWidth === 'compact' ? 'primary' : undefined"
                      :variant="contentWidth === 'compact' ? 'flat' : 'outlined'"
                      icon
                      :aria-label="copy.compact"
                      :title="copy.compact"
                      @click="emit('update:contentWidth', 'compact')"
                      ><span class="content-width-preview content-width-preview--compact" aria-hidden="true"
                    /></v-btn>
                    <v-btn
                      :color="contentWidth === 'wide' ? 'primary' : undefined"
                      :variant="contentWidth === 'wide' ? 'flat' : 'outlined'"
                      icon
                      :aria-label="copy.wide"
                      :title="copy.wide"
                      @click="emit('update:contentWidth', 'wide')"
                      ><span class="content-width-preview content-width-preview--wide" aria-hidden="true"
                    /></v-btn>
                  </div>
                </section>
              </div>
            </v-tabs-window-item>
            <v-tabs-window-item value="surfaces">
              <div class="app-customizer-panel__content pa-4">
                <section>
                  <h6 class="text-subtitle-1 font-weight-bold">{{ copy.projectStyle }}</h6>
                  <p class="app-customizer-panel__hint">{{ copy.projectStyleHint }}</p>
                  <div class="app-customizer-panel__surfaces">
                    <button
                      v-for="style in surfaceOptions"
                      :key="style.value"
                      type="button"
                      :aria-pressed="surfaceStyle === style.value"
                      :class="['surface-preview', `surface-preview--${style.value}`, { active: surfaceStyle === style.value }]"
                      @click="emit('update:surfaceStyle', style.value)"
                    >
                      <span class="surface-preview__sample" aria-hidden="true"><i /><b /><em /></span>
                      <span class="surface-preview__copy"
                        ><strong>{{ style.title }}</strong
                        ><small>{{ style.description }}</small></span
                      >
                    </button>
                  </div>
                  <div class="app-customizer-panel__menu-orientation">
                    <h6 class="text-subtitle-1 font-weight-bold">{{ copy.menuLayout }}</h6>
                    <p class="app-customizer-panel__hint">{{ copy.menuLayoutHint }}</p>
                    <div class="d-flex gap-2">
                      <v-btn
                        :class="['menu-orientation-option', { active: menuOrientation === 'vertical' }]"
                        variant="outlined"
                        :color="menuOrientation === 'vertical' ? 'primary' : 'grey'"
                        :aria-label="copy.sidebarMenu"
                        @click="emit('update:menuOrientation', 'vertical')"
                        class="flex-1"
                        ><span class="sidebar-preview closed" /></v-btn
                      ><v-btn
                        :class="['menu-orientation-option', { active: menuOrientation === 'horizontal' }]"
                        variant="outlined"
                        :color="menuOrientation === 'horizontal' ? 'primary' : 'grey'"
                        :aria-label="copy.topMenu"
                        @click="emit('update:menuOrientation', 'horizontal')"
                        class="flex-1"
                        ><span class="sidebar-preview open"
                      /></v-btn>
                    </div>
                  </div>
                  <div class="app-customizer-panel__menu-orientation app-customizer-panel__header-size">
                    <h6 class="text-subtitle-1 font-weight-bold">{{ copy.headerSize }}</h6>
                    <p class="app-customizer-panel__hint">{{ copy.compactHeaderHint }}</p>
                    <div class="d-flex gap-2">
                      <v-btn
                        class="menu-orientation-option flex-1"
                        variant="outlined"
                        :color="!compactHeader ? 'primary' : 'grey'"
                        :class="{ active: !compactHeader }"
                        :aria-label="copy.headerSize"
                        @click="emit('update:compactHeader', false)"
                        ><span class="header-preview header-preview--standard" aria-hidden="true"
                      /></v-btn>
                      <v-btn
                        class="menu-orientation-option flex-1"
                        variant="outlined"
                        :color="compactHeader ? 'primary' : 'grey'"
                        :class="{ active: compactHeader }"
                        :aria-label="copy.compactHeader"
                        @click="emit('update:compactHeader', true)"
                        ><span class="header-preview header-preview--compact" aria-hidden="true"
                      /></v-btn>
                    </div>
                  </div>
                  <div class="app-customizer-panel__menu-orientation app-customizer-panel__form-layout">
                    <h6 id="app-customizer-form-layout-title" class="text-subtitle-1 font-weight-bold">{{ copy.formLayout }}</h6>
                    <p class="app-customizer-panel__hint">{{ copy.formLayoutHint }}</p>
                    <div class="d-flex flex-wrap gap-2" role="radiogroup" aria-labelledby="app-customizer-form-layout-title">
                      <v-btn
                        v-for="option in formPresentationOptions"
                        :key="option.value"
                        class="menu-orientation-option flex-1"
                        variant="outlined"
                        role="radio"
                        :aria-checked="formPresentation === option.value"
                        :color="formPresentation === option.value ? 'primary' : 'grey'"
                        :class="{ active: formPresentation === option.value }"
                        :data-form-presentation="option.value"
                        @click="emit('update:formPresentation', option.value)"
                        >{{ option.title }}</v-btn
                      >
                    </div>
                  </div>
                </section>
              </div>
            </v-tabs-window-item>
            <!-- This tab is mounted only after the user explicitly opens it. Showing
             each row in its own font makes selection meaningful without adding
             font requests to the application's initial render. -->
            <v-tabs-window-item value="font"
              ><div class="app-customizer-panel__content pa-4">
                <h6 class="text-subtitle-1 font-weight-bold mb-4">{{ copy.font }}</h6>
                <v-radio-group :model-value="fontTheme" hide-details class="custom-font" @update:model-value="updateFontTheme"
                  ><v-radio
                    v-for="font in fonts"
                    :key="font"
                    :label="fontLabel(font)"
                    :value="font"
                    color="primary"
                    class="mb-4 font-option"
                    :style="{ fontFamily: font }"
                /></v-radio-group></div
            ></v-tabs-window-item>
          </v-tabs-window>
        </v-card-text>
      </v-card>
    </div>
    <div class="app-customizer-panel__actions"><AppCustomizerSubmit :language="language" @apply="applyCustomizer" /></div>
  </v-navigation-drawer>
</template>

<style scoped src="@/components/layout/AppCustomizerPanel.css"></style>
