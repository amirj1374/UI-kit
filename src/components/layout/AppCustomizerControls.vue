<script setup lang="ts">
import { IconCheck } from '@tabler/icons-vue';
import { computed, watch } from 'vue';
import type { AppLanguage } from '../../utils/customizerPreferences';

export type TextFieldVariant = 'outlined' | 'filled' | 'solo' | 'plain' | 'underlined';
export type TextFieldHeight = 'compact' | 'default' | 'comfortable';

const props = withDefaults(
  defineProps<{
    textFieldBorderRadius?: number;
    textFieldVariant?: TextFieldVariant;
    textFieldHeight?: TextFieldHeight;
    textScale?: number;
    language?: AppLanguage;
    applyPreview?: boolean;
    showActions?: boolean;
  }>(),
  {
    textFieldBorderRadius: 10,
    textFieldVariant: 'outlined',
    textFieldHeight: 'default',
    textScale: 100,
    language: 'fa',
    applyPreview: true,
    showActions: true
  }
);

const emit = defineEmits<{
  'update:textFieldBorderRadius': [value: number];
  'update:textFieldVariant': [value: TextFieldVariant];
  'update:textFieldHeight': [value: TextFieldHeight];
  'update:textScale': [value: number];
  apply: [];
  reset: [];
}>();

const copy = computed(() =>
  props.language === 'en'
    ? {
        radius: 'Text field radius',
        radiusSlider: 'Adjust text field radius',
        textScale: 'Interface text size',
        textScaleSlider: 'Adjust interface text size',
        fieldStyle: 'Field style',
        fieldHeight: 'Field height',
        outlined: 'Outlined',
        filled: 'Filled',
        solo: 'Elevated',
        plain: 'Plain',
        underlined: 'Underlined',
        compact: 'Compact',
        default: 'Default',
        comfortable: 'Comfortable',
        saveHint: 'Changes are saved after confirmation.',
        save: 'Apply and save settings'
      }
    : {
        radius: 'گردی فیلدهای متنی',
        radiusSlider: 'تنظیم گردی فیلدهای متنی',
        textScale: 'اندازه متن رابط',
        textScaleSlider: 'تنظیم اندازه متن رابط',
        fieldStyle: 'سبک فیلدها',
        fieldHeight: 'ارتفاع فیلدها',
        outlined: 'دورخطی',
        filled: 'پرشده',
        solo: 'سایه‌دار',
        plain: 'تخت',
        underlined: 'زیرخطی',
        compact: 'کوتاه',
        default: 'متوسط',
        comfortable: 'بلند',
        saveHint: 'تغییرات پس از تأیید ذخیره می‌شوند.',
        save: 'اعمال و ذخیره تنظیمات'
      }
);
const variants = computed<Array<{ value: TextFieldVariant; title: string }>>(() => [
  { value: 'outlined', title: copy.value.outlined },
  { value: 'filled', title: copy.value.filled },
  { value: 'solo', title: copy.value.solo },
  { value: 'plain', title: copy.value.plain },
  { value: 'underlined', title: copy.value.underlined }
]);
const heights = computed<Array<{ value: TextFieldHeight; title: string }>>(() => [
  { value: 'compact', title: copy.value.compact },
  { value: 'default', title: copy.value.default },
  { value: 'comfortable', title: copy.value.comfortable }
]);

function clamp(value: number, min: number, max: number) {
  return Math.min(max, Math.max(min, Math.round(value)));
}

function setRadius(value: number) {
  emit('update:textFieldBorderRadius', clamp(value, 0, 24));
}

function setScale(value: number) {
  emit('update:textScale', clamp(value, 85, 115));
}

function syncPreview() {
  if (!props.applyPreview || typeof document === 'undefined') return;

  const root = document.documentElement;
  root.style.setProperty('--app-text-field-radius', `${props.textFieldBorderRadius}px`);
  root.style.setProperty('--app-text-scale', String(props.textScale / 100));
  root.dataset.textFieldVariant = props.textFieldVariant;
  root.dataset.uiDensity = props.textFieldHeight;
}

watch(() => [props.textFieldBorderRadius, props.textFieldVariant, props.textFieldHeight, props.textScale], syncPreview, {
  immediate: true
});
</script>

<template>
  <section class="app-customizer-controls">
    <div class="app-customizer-controls__section">
      <div class="app-customizer-controls__heading">
        <h6 class="text-subtitle-1 font-weight-bold">{{ copy.radius }}</h6>
        <v-chip size="small" color="primary" variant="tonal">{{ textFieldBorderRadius }}px</v-chip>
      </div>
      <v-slider
        :model-value="textFieldBorderRadius"
        min="0"
        max="24"
        step="1"
        color="primary"
        thumb-label
        hide-details
        :aria-label="copy.radiusSlider"
        @update:model-value="setRadius"
      />
    </div>

    <div class="app-customizer-controls__section">
      <div class="app-customizer-controls__heading">
        <h6 class="text-subtitle-1 font-weight-bold">{{ copy.textScale }}</h6>
        <v-chip size="small" color="primary" variant="tonal">{{ textScale }}%</v-chip>
      </div>
      <v-slider
        :model-value="textScale"
        min="85"
        max="115"
        step="1"
        color="primary"
        thumb-label
        hide-details
        :aria-label="copy.textScaleSlider"
        @update:model-value="setScale"
      />
    </div>

    <div class="app-customizer-controls__appearance">
      <div class="app-customizer-controls__row">
        <h6 class="text-subtitle-1 font-weight-bold">{{ copy.fieldStyle }}</h6>
        <div class="app-customizer-controls__toggle">
          <v-btn
            v-for="variant in variants"
            :key="variant.value"
            :color="textFieldVariant === variant.value ? 'primary' : undefined"
            :variant="textFieldVariant === variant.value ? 'flat' : 'outlined'"
            :aria-label="variant.title"
            :title="variant.title"
            @click="emit('update:textFieldVariant', variant.value)"
          >
            <span class="app-customizer-controls__variant-preview" :class="variant.value" aria-hidden="true"><span /></span>
          </v-btn>
        </div>
      </div>

      <div class="app-customizer-controls__row">
        <h6 class="text-subtitle-1 font-weight-bold">{{ copy.fieldHeight }}</h6>
        <div class="app-customizer-controls__toggle">
          <v-btn
            v-for="height in heights"
            :key="height.value"
            :color="textFieldHeight === height.value ? 'primary' : undefined"
            :variant="textFieldHeight === height.value ? 'flat' : 'outlined'"
            :aria-label="height.title"
            :title="height.title"
            @click="emit('update:textFieldHeight', height.value)"
          >
            <span class="app-customizer-controls__height-preview" :class="height.value" aria-hidden="true"><span /></span>
          </v-btn>
        </div>
      </div>
    </div>

    <div v-if="showActions" class="app-customizer-controls__actions">
      <div>{{ copy.saveHint }}</div>
      <v-btn color="primary" size="large" block @click="emit('apply')">
        <IconCheck size="20" class="ml-2" />
        {{ copy.save }}
      </v-btn>
    </div>
  </section>
</template>

<style scoped lang="scss" src="@/components/layout/AppCustomizerControls.scss"></style>
