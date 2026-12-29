<script setup lang="ts" generic="TItem = unknown, TValue = unknown">
import { computed, watch } from 'vue';
import { useUiKit } from '../../platform/uiKit';

const props = withDefaults(
  defineProps<{
    // Optional unified dynamic field mapping
    fields?: {
      title?: string | ((item: TItem) => string);
      value?: string | ((item: TItem) => unknown);
      subtitle?: string | ((item: TItem) => string | undefined);
      group?: string;
      isMainGroup?: string;
    };
    modelValue: TValue;
    items: TItem[];
    itemTitle?: string | ((item: TItem) => string);
    itemValue?: string | ((item: TItem) => unknown);
    displayStyle?: 'compact' | 'detailed';
    multiple?: boolean;
    clearable?: boolean;
    label?: string;
    placeholder?: string;
    density?: 'default' | 'comfortable' | 'compact';
    disabled?: boolean;
    loading?: boolean;
    error?: boolean;
    rules?: ((v: TValue) => true | string)[];
    returnObject?: boolean;
    chips?: boolean;
    maxWidth?: string | number;
    // Optional secondary line for detailed style
    itemSubtitle?: string | ((item: TItem) => string | undefined);
    // Tooltip: string or function per item; slot overrides this
    tooltip?: string | ((item: TItem) => string);
    // Props for underlying VTooltip
    tooltipLocation?: 'top' | 'bottom' | 'start' | 'end';
    tooltipOpenDelay?: number;
    tooltipCloseDelay?: number;
    // Group functionality
    groupField?: string; // field name for group identification (default: 'groupId')
    isMainGroupField?: string; // field name for main group flag (default: 'isMainGroup')
  }>(),
  {
    itemTitle: 'title',
    itemValue: 'value',
    displayStyle: 'compact',
    multiple: false,
    clearable: true,
    density: 'comfortable',
    returnObject: false,
    chips: true,
    tooltipLocation: 'top',
    tooltipOpenDelay: 0,
    tooltipCloseDelay: 0,
    groupField: 'groupId',
    isMainGroupField: 'isMainGroup'
  }
);
const ui = useUiKit();

const emit = defineEmits<{
  (e: 'update:modelValue', value: TValue): void;
}>();

// ==================== توابع resolve اصلی (بدون تغییر) ====================

function field(item: unknown, key: string): unknown {
  return item == null ? undefined : (item as Record<string, unknown>)[key];
}
function rawItem(item: unknown): TItem {
  return (field(item, 'raw') ?? item) as TItem;
}
function resolveTitle(item: TItem): string {
  // Priority: fields.title -> itemTitle -> raw
  const titleMapper = props.fields?.title ?? props.itemTitle;
  if (typeof titleMapper === 'function') return titleMapper(item);
  if (titleMapper && typeof item === 'object' && item) return String(field(item, titleMapper) ?? '');
  return String(item ?? '');
}

function resolveValue(item: TItem): unknown {
  // Priority: fields.value -> itemValue -> raw
  const valueMapper = props.fields?.value ?? props.itemValue;
  if (typeof valueMapper === 'function') return valueMapper(item);
  if (valueMapper && typeof item === 'object' && item) return field(item, valueMapper);
  return item;
}

function resolveSubtitle(item: TItem): string | undefined {
  // Priority: fields.subtitle -> itemSubtitle
  const subtitleMapper = props.fields?.subtitle ?? props.itemSubtitle;
  if (!subtitleMapper) return undefined;
  if (typeof subtitleMapper === 'function') return subtitleMapper(item);
  if (typeof item === 'object' && item) {
    const subtitle = field(item, subtitleMapper);
    return subtitle == null ? undefined : String(subtitle);
  }
  return undefined;
}

function resolveTooltip(item: TItem): string | undefined {
  if (!props.tooltip) return undefined;
  if (typeof props.tooltip === 'function') return props.tooltip(item);
  return props.tooltip;
}

function getGroupId(item: TItem): unknown {
  const groupField = props.fields?.group ?? props.groupField;
  if (typeof item === 'object' && item) return field(item, groupField);
  return null;
}

// Get group members for main group items
function getGroupMembers(mainGroupItem: TItem): TItem[] {
  const groupField = props.fields?.group ?? props.groupField;
  const isMainField = props.fields?.isMainGroup ?? props.isMainGroupField;
  if (!mainGroupItem || !field(mainGroupItem, isMainField)) return [];
  const groupId = field(mainGroupItem, groupField);
  if (groupId === null || groupId === undefined) return [];
  return props.items.filter((item) => field(item, groupField) === groupId && !field(item, isMainField));
}

// Check if item is a main group
function isMainGroup(item: TItem): boolean {
  const isMainField = props.fields?.isMainGroup ?? props.isMainGroupField;
  return !!(item && field(item, isMainField) === true);
}

// ==================== منطق انتخاب متقابل ====================

// تابع برای پردازش تغییرات انتخاب با اعمال منطق متقابل
function processSelectionChange(newValue: TValue): TValue {
  if (!props.multiple) {
    // در حالت single selection
    return newValue;
  }

  if (!Array.isArray(newValue)) return newValue;

  let result: unknown[] = [...newValue];

  // بررسی برای هر آیتم انتخاب شده
  newValue.forEach((selected) => {
    const selectedValue = props.returnObject ? resolveValue(selected) : selected;
    const selectedItem = props.items.find((item) => resolveValue(item) === selectedValue);

    if (!selectedItem) return;

    const groupId = getGroupId(selectedItem);
    if (!groupId) return;

    const isMain = isMainGroup(selectedItem);

    if (isMain) {
      // اگر گروه اصلی انتخاب شد، تمام اعضای گروه را حذف کن
      result = result.filter((item) => {
        const itemValue = props.returnObject ? resolveValue(item as TItem) : item;
        const itemObj = props.items.find((i) => resolveValue(i) === itemValue);
        if (!itemObj) return true;

        const itemGroupId = getGroupId(itemObj);
        const itemIsMain = isMainGroup(itemObj);

        // اگر عضو همان گروه است و main نیست، حذفش کن
        return !(itemGroupId === groupId && !itemIsMain);
      });
    } else {
      // اگر عضو گروه انتخاب شد، گروه اصلی را حذف کن
      result = result.filter((item) => {
        const itemValue = props.returnObject ? resolveValue(item as TItem) : item;
        const itemObj = props.items.find((i) => resolveValue(i) === itemValue);
        if (!itemObj) return true;

        const itemGroupId = getGroupId(itemObj);
        const itemIsMain = isMainGroup(itemObj);

        // اگر گروه اصلی همان گروه است، حذفش کن
        return !(itemGroupId === groupId && itemIsMain);
      });
    }
  });

  return result as TValue;
}

// بررسی آیا گروه اصلی انتخاب شده است
function isMainGroupSelected(groupId: unknown): boolean {
  if (!props.multiple) {
    const selectedValue = props.returnObject ? props.modelValue : props.modelValue;
    const selectedItem = props.items.find((item) => resolveValue(item) === selectedValue);
    return !!selectedItem && getGroupId(selectedItem) === groupId && isMainGroup(selectedItem);
  } else {
    return (
      Array.isArray(props.modelValue) &&
      props.modelValue.some((selected) => {
        const selectedValue = props.returnObject ? resolveValue(selected) : selected;
        const selectedItem = props.items.find((item) => resolveValue(item) === selectedValue);
        return !!selectedItem && getGroupId(selectedItem) === groupId && isMainGroup(selectedItem);
      })
    );
  }
}

// بررسی آیا عضوی از گروه انتخاب شده است
function isGroupMemberSelected(groupId: unknown): boolean {
  if (!props.multiple) {
    const selectedValue = props.returnObject ? props.modelValue : props.modelValue;
    const selectedItem = props.items.find((item) => resolveValue(item) === selectedValue);
    return !!selectedItem && getGroupId(selectedItem) === groupId && !isMainGroup(selectedItem);
  } else {
    return (
      Array.isArray(props.modelValue) &&
      props.modelValue.some((selected) => {
        const selectedValue = props.returnObject ? resolveValue(selected) : selected;
        const selectedItem = props.items.find((item) => resolveValue(item) === selectedValue);
        return !!selectedItem && getGroupId(selectedItem) === groupId && !isMainGroup(selectedItem);
      })
    );
  }
}

// تابع برای بررسی disabled بودن یک آیتم
function isItemDisabled(item: TItem): boolean {
  if (props.disabled) return true;

  const groupId = getGroupId(item);
  if (!groupId) return false;

  const isMain = isMainGroup(item);

  if (isMain) {
    // گروه اصلی غیرفعال شود اگر عضوی از گروه انتخاب شده
    return isGroupMemberSelected(groupId);
  } else {
    // عضو گروه غیرفعال شود اگر گروه اصلی انتخاب شده
    return isMainGroupSelected(groupId);
  }
}

// فیلتر سفارشی برای جستجو
function customFilter(item: TItem, queryText: string): boolean {
  // اگر آیتم disabled باشد، در جستجو نشان نده
  if (isItemDisabled(rawItem(item))) {
    return false;
  }

  // جستجوی عادی
  const text = resolveTitle(rawItem(item));
  const query = queryText.toLowerCase();
  return text.toLowerCase().includes(query);
}

// ==================== computed و model ====================

// Vuetify also supports mapped values which can differ from TItem.
const options = computed<readonly unknown[]>(() => props.items);
const model = computed({
  get: () => props.modelValue,
  set: (v: TValue) => {
    // قبل از emit کردن، منطق متقابل را اعمال کن
    const processedValue = processSelectionChange(v);
    emit('update:modelValue', processedValue);
  }
});

// ==================== Watchers ====================

// تماشای تغییرات modelValue برای اعمال منطق (backup)
watch(
  () => props.modelValue,
  (newValue) => {
    if (props.multiple && Array.isArray(newValue)) {
      const processed = processSelectionChange(newValue);
      if (JSON.stringify(processed) !== JSON.stringify(newValue)) {
        // اگر تغییراتی لازم بود، emit کن
        emit('update:modelValue', processed);
      }
    }
  },
  { deep: true }
);
</script>

<template>
  <v-autocomplete
    v-model="model"
    :items="options"
    :item-title="(item: unknown) => resolveTitle(rawItem(item))"
    :item-value="(item: unknown) => resolveValue(rawItem(item))"
    :multiple="multiple"
    :clearable="clearable"
    :label="label"
    :placeholder="placeholder"
    :density="density"
    :disabled="disabled"
    :loading="loading"
    :error="error"
    :rules="rules"
    :return-object="returnObject"
    :chips="chips"
    :style="maxWidth ? { maxWidth: typeof maxWidth === 'number' ? `${maxWidth}px` : maxWidth } : undefined"
    v-bind="$attrs"
    variant="outlined"
    :menu-props="{ attach: 'body', zIndex: 10000 }"
    :filter="customFilter"
  >
    <template #item="{ props: itemProps, item }">
      <template v-if="isMainGroup(rawItem(item))">
        <v-tooltip
          :location="tooltipLocation"
          :open-delay="tooltipOpenDelay"
          :close-delay="tooltipCloseDelay"
          :text="undefined"
          width="300px"
          height="300px"
          color="surface"
          :disabled="isItemDisabled(rawItem(item))"
        >
          <template #activator="{ props: activatorProps }">
            <v-list-item
              v-bind="{ ...itemProps, ...activatorProps }"
              :two-line="displayStyle === 'detailed'"
              :class="{
                'ca-main-group': true,
                'ca-disabled-item': isItemDisabled(rawItem(item))
              }"
              :disabled="isItemDisabled(rawItem(item))"
            >
              <template #title>
                <div class="ca-item-title">
                  {{ resolveTitle(rawItem(item)) }}
                  <v-chip size="small" color="primary" variant="tonal" class="ca-group-chip"> {{ ui.t('group') }} </v-chip>
                  <v-chip v-if="isItemDisabled(rawItem(item))" size="small" color="error" variant="outlined" class="ca-disabled-chip">
                    {{ ui.t('disabled') }}
                  </v-chip>
                </div>
              </template>
              <template v-if="displayStyle === 'detailed' && resolveSubtitle(rawItem(item))" #subtitle>
                <div class="ca-item-subtitle">{{ resolveSubtitle(rawItem(item)) }}</div>
              </template>
              <slot name="item-append" :item="rawItem(item)" />
            </v-list-item>
          </template>
          <template #default>
            <slot name="tooltip" :item="rawItem(item)" :group-members="getGroupMembers(rawItem(item))">
              <div class="ca-group-tooltip">
                <div class="ca-group-tooltip-header">
                  <strong>{{ resolveTitle(rawItem(item)) }}</strong>
                  <span class="ca-group-count">{{ getGroupMembers(rawItem(item)).length }} {{ ui.t('items') }}</span>
                </div>
                <div v-if="resolveTooltip(rawItem(item))" class="ca-group-tooltip-text">{{ resolveTooltip(rawItem(item)) }}</div>
                <div class="ca-group-members">
                  <div
                    v-for="(member, idx) in getGroupMembers(rawItem(item))"
                    :key="`${resolveValue(member)}-${idx}`"
                    class="ca-group-member"
                    :class="{ 'ca-disabled-member': isItemDisabled(rawItem(item)) }"
                  >
                    {{ resolveTitle(member) }}
                    <v-icon v-if="isItemDisabled(rawItem(item))" size="small" color="error"> mdi-block-helper </v-icon>
                  </div>
                </div>
              </div>
            </slot>
          </template>
        </v-tooltip>
      </template>
      <template v-else>
        <!-- `tooltip` prop: same VTooltip behavior/props as group items; disabled when an item has no text. -->
        <v-tooltip
          :location="tooltipLocation"
          :open-delay="tooltipOpenDelay"
          :close-delay="tooltipCloseDelay"
          :text="resolveTooltip(rawItem(item))"
          :disabled="!resolveTooltip(rawItem(item))"
        >
          <template #activator="{ props: activatorProps }">
            <v-list-item
              v-bind="{ ...itemProps, ...activatorProps }"
              :two-line="displayStyle === 'detailed'"
              :class="{ 'ca-disabled-item': isItemDisabled(rawItem(item)) }"
              :disabled="isItemDisabled(rawItem(item))"
            >
              <template #title>
                <div class="ca-item-title">
                  {{ resolveTitle(rawItem(item)) }}
                  <v-chip v-if="isItemDisabled(rawItem(item))" size="small" color="error" variant="outlined" class="ca-disabled-chip">
                    {{ ui.t('disabled') }}
                  </v-chip>
                </div>
              </template>
              <template v-if="displayStyle === 'detailed' && resolveSubtitle(rawItem(item))" #subtitle>
                <div class="ca-item-subtitle">{{ resolveSubtitle(rawItem(item)) }}</div>
              </template>
              <slot name="item-append" :item="rawItem(item)" />
            </v-list-item>
          </template>
        </v-tooltip>
      </template>
    </template>

    <template #selection="{ item }">
      <v-chip class="ca-chip" variant="tonal" :color="isMainGroup(rawItem(item)) ? 'primary' : 'secondary'">
        <span class="ca-chip-title">{{ resolveTitle(rawItem(item)) }}</span>
        <template v-if="displayStyle === 'detailed' && resolveSubtitle(rawItem(item))">
          <span class="ca-chip-sep">•</span>
          <span class="ca-chip-subtitle">{{ resolveSubtitle(rawItem(item)) }}</span>
        </template>
        <v-icon v-if="isMainGroup(rawItem(item))" size="small" class="ml-1"> mdi-account-group </v-icon>
      </v-chip>
    </template>
  </v-autocomplete>
</template>

<style scoped src="@/components/shared/CustomAutocomplete.css"></style>
