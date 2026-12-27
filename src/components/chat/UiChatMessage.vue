<script setup lang="ts">
import { ref } from 'vue';
import { IconCheck, IconCopy, IconPencil, IconUser } from '@tabler/icons-vue';
import UiChatMarkdown from './UiChatMarkdown.vue';
import type { UiChatMessageModel } from './types';

const props = withDefaults(
  defineProps<{
    message: UiChatMessageModel;
    editingDisabled?: boolean;
    labels?: Partial<{
      edit: string;
      copy: string;
      copied: string;
      cancel: string;
      save: string;
      typing: string;
      copyCode: string;
      codeCopied: string;
    }>;
  }>(),
  {
    editingDisabled: false,
    labels: () => ({})
  }
);
const emit = defineEmits<{ edit: [message: UiChatMessageModel, content: string]; copy: [message: UiChatMessageModel] }>();
const copied = ref(false);
const editing = ref(false);
const draft = ref('');
const label = (key: string, fallback: string) => props.labels[key as keyof typeof props.labels] || fallback;
function beginEditing() {
  if (props.editingDisabled) return;
  draft.value = props.message.content;
  editing.value = true;
}
function cancelEditing() {
  editing.value = false;
  draft.value = '';
}
function saveEditing() {
  const content = draft.value.trim();
  if (!content || content === props.message.content) return cancelEditing();
  emit('edit', props.message, content);
  editing.value = false;
}
async function copyMessage() {
  if (!navigator.clipboard || !props.message.content) return;
  await navigator.clipboard.writeText(props.message.content);
  emit('copy', props.message);
  copied.value = true;
  window.setTimeout(() => (copied.value = false), 1500);
}
</script>

<template>
  <article :class="['ui-chat-message', `ui-chat-message--${message.role}`]">
    <slot name="avatar" :message="message"
      ><div class="ui-chat-message__avatar">
        <IconUser v-if="message.role === 'user'" :size="18" /><strong v-else aria-hidden="true">AI</strong>
      </div></slot
    >
    <div class="ui-chat-message__content">
      <div v-if="message.role === 'user' && editing" class="ui-chat-message__editor">
        <v-textarea
          v-model="draft"
          rows="2"
          max-rows="6"
          auto-grow
          hide-details
          autofocus
          variant="outlined"
          density="compact"
          @keydown.ctrl.enter="saveEditing"
        />
        <div>
          <v-btn size="small" variant="text" @click="cancelEditing">{{ label('cancel', 'Cancel') }}</v-btn
          ><v-btn size="small" color="primary" variant="flat" :disabled="!draft.trim()" @click="saveEditing">{{
            label('save', 'Save')
          }}</v-btn>
        </div>
      </div>
      <div v-else-if="message.role === 'user'" class="ui-chat-message__user-text">{{ message.content }}</div>
      <UiChatMarkdown
        v-else-if="message.content"
        :content="message.content"
        :copy-label="label('copyCode', 'Copy code')"
        :copied-label="label('codeCopied', 'Copied')"
      />
      <div v-else class="ui-chat-message__typing" :aria-label="label('typing', 'Receiving response')"><span /><span /><span /></div>
      <v-btn
        v-if="message.role === 'user' && !editing"
        class="ui-chat-message__action"
        size="x-small"
        variant="text"
        :icon="IconPencil"
        :aria-label="label('edit', 'Edit message')"
        :disabled="editingDisabled"
        @click="beginEditing"
      />
      <v-btn
        v-if="message.role === 'assistant' && message.content"
        class="ui-chat-message__action"
        size="x-small"
        variant="text"
        :icon="copied ? IconCheck : IconCopy"
        :aria-label="copied ? label('copied', 'Copied') : label('copy', 'Copy response')"
        @click="copyMessage"
      />
    </div>
  </article>
</template>

<style scoped src="@/components/chat/UiChatMessage.css"></style>
