<script setup lang="ts">
import { computed, nextTick, ref } from 'vue';
import { IconSend, IconX } from '@tabler/icons-vue';
import type { UiChatMention, UiChatMentionCategory, UiChatMentionOption } from './types';

const props = withDefaults(
  defineProps<{
    modelValue: string;
    disabled?: boolean;
    streaming?: boolean;
    mentionOpen?: boolean;
    mentionLoading?: boolean;
    mentionCategory?: string;
    mentionQuery?: string;
    categories?: UiChatMentionCategory[];
    options?: UiChatMentionOption[];
    mentions?: UiChatMention[];
    placeholder?: string;
    sendLabel?: string;
    stopLabel?: string;
    emptyLabel?: string;
    referenceLabel?: string;
    status?: string;
    hint?: string;
  }>(),
  {
    disabled: false,
    streaming: false,
    mentionOpen: false,
    mentionLoading: false,
    mentionCategory: '',
    mentionQuery: '',
    categories: () => [],
    options: () => [],
    mentions: () => [],
    placeholder: 'Type a message…',
    sendLabel: 'Send',
    stopLabel: 'Stop',
    emptyLabel: 'No results',
    referenceLabel: 'References',
    status: '',
    hint: ''
  }
);
const emit = defineEmits<{
  'update:modelValue': [value: string];
  send: [value: string];
  stop: [];
  'select-category': [category: UiChatMentionCategory];
  'select-option': [option: UiChatMentionOption];
  'remove-mention': [index: number];
}>();
const selectedIndex = ref(0);
const inputRef = ref<{ focus: () => void } | null>(null);
const items = computed(() => (props.mentionCategory ? props.options : props.categories));
const canSend = computed(() => Boolean(props.modelValue.trim()) && !props.disabled && !props.streaming);
function selectCurrent() {
  const item = items.value[selectedIndex.value];
  if (!item) return;
  if (props.mentionCategory) emit('select-option', item as UiChatMentionOption);
  else emit('select-category', item as UiChatMentionCategory);
  void nextTick(() => inputRef.value?.focus());
}
function handleKeydown(event: KeyboardEvent) {
  if (props.mentionOpen && (event.key === 'ArrowDown' || event.key === 'ArrowUp')) {
    event.preventDefault();
    if (!items.value.length) return;
    selectedIndex.value = (selectedIndex.value + (event.key === 'ArrowDown' ? 1 : -1) + items.value.length) % items.value.length;
    return;
  }
  if (props.mentionOpen && event.key === 'Enter' && !event.shiftKey) {
    event.preventDefault();
    if (!props.mentionLoading) selectCurrent();
    return;
  }
  if (event.key === 'Enter' && !event.shiftKey) {
    event.preventDefault();
    if (canSend.value) emit('send', props.modelValue.trim());
  }
}
</script>

<template>
  <div class="ui-chat-composer-shell">
    <div v-if="mentions.length" class="ui-chat-composer__references">
      <span>{{ referenceLabel }}</span
      ><v-chip
        v-for="(mention, index) in mentions"
        :key="`${mention.category}-${mention.id}-${index}`"
        size="small"
        color="primary"
        variant="tonal"
        closable
        @click:close="emit('remove-mention', index)"
        >{{ mention.label }}</v-chip
      >
    </div>
    <div class="ui-chat-composer">
      <div v-if="mentionOpen" class="ui-chat-composer__menu">
        <div v-if="mentionCategory" class="ui-chat-composer__menu-title">{{ mentionQuery }}</div>
        <v-progress-linear :active="mentionLoading" indeterminate />
        <button
          v-for="(item, index) in items"
          :key="'id' in item ? item.id : item.value"
          type="button"
          :class="{ active: selectedIndex === index }"
          @mouseenter="selectedIndex = index"
          @mousedown.prevent
          @click="selectCurrent"
        >
          <component :is="'icon' in item ? item.icon : undefined" v-if="'icon' in item && item.icon" :size="17" />{{ item.title }}
        </button>
        <div v-if="mentionCategory && !mentionLoading && !items.length" class="ui-chat-composer__empty">{{ emptyLabel }}</div>
      </div>
      <span class="ui-chat-composer__leading"
        ><slot name="leading"><strong aria-hidden="true">@</strong></slot></span
      >
      <v-textarea
        ref="inputRef"
        :model-value="modelValue"
        :placeholder="placeholder"
        rows="1"
        max-rows="7"
        auto-grow
        hide-details
        variant="plain"
        density="compact"
        :disabled="disabled"
        @update:model-value="emit('update:modelValue', $event)"
        @keydown="handleKeydown"
      />
      <v-btn v-if="streaming" :icon="IconX" color="error" :aria-label="stopLabel" @click="emit('stop')" /><v-btn
        v-else
        :icon="IconSend"
        color="primary"
        :disabled="!canSend"
        :aria-label="sendLabel"
        @click="emit('send', modelValue.trim())"
      />
    </div>
    <div v-if="status || hint" class="ui-chat-composer__footer">
      <span>{{ status }}</span
      ><span>{{ hint }}</span>
    </div>
  </div>
</template>

<style scoped src="@/components/chat/UiChatComposer.css"></style>
