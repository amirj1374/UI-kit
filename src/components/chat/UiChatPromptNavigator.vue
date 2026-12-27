<script setup lang="ts">
import type { UiChatPrompt } from './types';

withDefaults(
  defineProps<{
    prompts: UiChatPrompt[];
    activeIndex: number;
    ariaLabel?: string;
    previewLength?: number;
    expandDelay?: number;
  }>(),
  {
    ariaLabel: 'Prompt navigation',
    previewLength: 78,
    expandDelay: 280
  }
);

const emit = defineEmits<{ select: [index: number] }>();

function preview(content: string, length: number): string {
  const normalized = content.replace(/\s+/g, ' ').trim();
  return normalized.length > length ? `${normalized.slice(0, length)}…` : normalized;
}
</script>

<template>
  <nav class="ui-chat-prompt-nav" :aria-label="ariaLabel" :style="{ '--ui-chat-nav-delay': `${expandDelay}ms` }">
    <button
      v-for="(prompt, index) in prompts"
      :key="prompt.id"
      type="button"
      :class="['ui-chat-prompt-nav__item', { active: activeIndex === index }]"
      :aria-label="preview(prompt.content, previewLength)"
      @click="emit('select', index)"
    >
      <v-tooltip location="start" :open-delay="250" :close-delay="80" max-width="380">
        <template #activator="{ props: tooltipProps }">
          <span v-bind="tooltipProps" class="ui-chat-prompt-nav__label">{{ preview(prompt.content, previewLength) }}</span>
        </template>
        <span class="ui-chat-prompt-nav__full">{{ prompt.content }}</span>
      </v-tooltip>
      <span class="ui-chat-prompt-nav__marker" aria-hidden="true" />
    </button>
  </nav>
</template>

<style scoped src="@/components/chat/UiChatPromptNavigator.css"></style>
