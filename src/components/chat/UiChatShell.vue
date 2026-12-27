<script setup lang="ts">
import { ref } from 'vue';
import { IconChevronDown } from '@tabler/icons-vue';
withDefaults(defineProps<{ jumpVisible?: boolean; jumpLabel?: string }>(), { jumpVisible: false, jumpLabel: 'Jump to latest message' });
const emit = defineEmits<{ scroll: [event: Event]; 'jump-to-bottom': [] }>();
const viewport = ref<HTMLElement | null>(null);
defineExpose({ viewport });
</script>
<template>
  <section class="ui-chat-shell">
    <header v-if="$slots.header" class="ui-chat-shell__header"><slot name="header" /></header>
    <div class="ui-chat-shell__conversation">
      <div ref="viewport" class="ui-chat-shell__viewport" aria-live="polite" @scroll="emit('scroll', $event)"><slot /></div>
      <slot name="navigator" />
      <v-btn
        v-show="jumpVisible"
        class="ui-chat-shell__jump"
        :icon="IconChevronDown"
        size="small"
        color="primary"
        :aria-label="jumpLabel"
        @click="emit('jump-to-bottom')"
      />
    </div>
    <footer v-if="$slots.composer" class="ui-chat-shell__composer"><slot name="composer" /></footer>
  </section>
</template>
<style scoped src="@/components/chat/UiChatShell.css"></style>
