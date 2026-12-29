<script setup lang="ts">
import type { VIcon } from 'vuetify/components';
type IconValue = InstanceType<typeof VIcon>['$props']['icon'];
import { computed } from 'vue';
import { useUiKit } from '../../platform/uiKit';

interface StringOption {
  value: string;
  label?: string;
  icon?: IconValue;
  slot?: string;
}

interface Props {
  modelValue: string | boolean;
  label: string;
  type?: 'boolean' | 'string';
  options?: StringOption[];
  trueLabel?: string;
  falseLabel?: string;
  trueIcon?: IconValue;
  falseIcon?: IconValue;
  activeColor?: string;
  inactiveColor?: string;
  disabled?: boolean;
}

const props = withDefaults(defineProps<Props>(), {
  type: 'boolean',
  options: () => [],
  activeColor: 'rgb(var(--v-theme-primary))',
  inactiveColor: '#e0e0e0',
  disabled: false
});

const emit = defineEmits<{
  (e: 'update:modelValue', value: string | boolean): void;
}>();
const ui = useUiKit();

const isBooleanMode = computed(() => props.type === 'boolean');

const isStringMode = computed(() => props.type === 'string');

// For boolean mode
const isActive = computed(() => {
  if (isBooleanMode.value) {
    return props.modelValue === true;
  }
  return false;
});

// For string mode - get current index
const currentIndex = computed(() => {
  if (isStringMode.value && props.options.length > 0) {
    return props.options.findIndex((opt) => opt.value === props.modelValue);
  }
  return 0;
});

const handleToggle = () => {
  if (props.disabled) return;
  if (isBooleanMode.value) {
    emit('update:modelValue', !props.modelValue);
  } else if (isStringMode.value && props.options.length > 0) {
    const nextIndex = (currentIndex.value + 1) % props.options.length;
    emit('update:modelValue', props.options[nextIndex].value);
  }
};

// Check if toggle should be in active state
const isToggleActive = computed(() => {
  if (isBooleanMode.value) {
    return isActive.value;
  } else {
    // For string mode with 2 options, active when on the second option (index 1)
    // For more options, active when not on the first option
    if (props.options.length >= 2) {
      return currentIndex.value >= 1;
    } else if (props.options.length === 1) {
      return true; // Always active if only one option
    }
    return false;
  }
});

// Get current option for string mode
const currentOption = computed(() => {
  if (isStringMode.value && props.options.length > 0) {
    return props.options[currentIndex.value] || props.options[0];
  }
  return null;
});

// Get display icon
const displayIcon = computed(() => {
  if (isBooleanMode.value) {
    return isActive.value ? props.trueIcon : props.falseIcon;
  } else {
    return currentOption.value?.icon;
  }
});
</script>

<template>
  <div class="mb-6" :dir="ui.direction.value">
    <h6 class="text-subtitle-1 font-weight-medium mb-3">{{ label }}</h6>
    <div class="theme-toggle-container">
      <button
        type="button"
        role="switch"
        :aria-label="label"
        :aria-checked="isToggleActive"
        :disabled="disabled"
        class="theme-toggle"
        :class="{
          active: isToggleActive,
          'string-mode': isStringMode
        }"
        :style="{
          background: isToggleActive ? props.activeColor : props.inactiveColor
        }"
        @click="handleToggle"
      >
        <div class="toggle-slider">
          <div class="toggle-icon">
            <slot name="icon" :value="modelValue" :option="currentOption">
              <component v-if="displayIcon" :is="displayIcon" size="24" stroke-width="2" />
            </slot>
          </div>
        </div>
      </button>
    </div>
  </div>
</template>

<style lang="scss" scoped src="@/components/shared/ToggleSwitch.scss"></style>
