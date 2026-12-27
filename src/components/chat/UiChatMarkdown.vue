<script setup lang="ts">
import { computed } from 'vue';
import MarkdownIt from 'markdown-it';
import hljs from 'highlight.js/lib/core';
import bash from 'highlight.js/lib/languages/bash';
import c from 'highlight.js/lib/languages/c';
import cpp from 'highlight.js/lib/languages/cpp';
import css from 'highlight.js/lib/languages/css';
import csharp from 'highlight.js/lib/languages/csharp';
import dockerfile from 'highlight.js/lib/languages/dockerfile';
import go from 'highlight.js/lib/languages/go';
import java from 'highlight.js/lib/languages/java';
import javascript from 'highlight.js/lib/languages/javascript';
import json from 'highlight.js/lib/languages/json';
import kotlin from 'highlight.js/lib/languages/kotlin';
import php from 'highlight.js/lib/languages/php';
import powershell from 'highlight.js/lib/languages/powershell';
import python from 'highlight.js/lib/languages/python';
import rust from 'highlight.js/lib/languages/rust';
import sql from 'highlight.js/lib/languages/sql';
import typescript from 'highlight.js/lib/languages/typescript';
import xml from 'highlight.js/lib/languages/xml';
import yaml from 'highlight.js/lib/languages/yaml';
import 'highlight.js/styles/github-dark.css';

const props = withDefaults(defineProps<{ content: string; copyLabel?: string; copiedLabel?: string }>(), {
  copyLabel: 'Copy code',
  copiedLabel: 'Copied'
});

const languages = {
  bash,
  c,
  cpp,
  css,
  csharp,
  dockerfile,
  go,
  java,
  javascript,
  json,
  kotlin,
  php,
  powershell,
  python,
  rust,
  sql,
  typescript,
  xml,
  yaml
};
Object.entries(languages).forEach(([name, language]) => {
  if (!hljs.getLanguage(name)) hljs.registerLanguage(name, language);
});
hljs.registerAliases(['js'], { languageName: 'javascript' });
hljs.registerAliases(['ts'], { languageName: 'typescript' });

const aliases: Record<string, string> = {
  'c++': 'cpp',
  'c#': 'csharp',
  cs: 'csharp',
  docker: 'dockerfile',
  golang: 'go',
  html: 'xml',
  kt: 'kotlin',
  ps1: 'powershell',
  py: 'python',
  sh: 'bash',
  shell: 'bash',
  tsx: 'typescript',
  vue: 'xml',
  yml: 'yaml'
};
const normalize = (value: string) => aliases[value.trim().toLowerCase()] || value.trim().toLowerCase();
const highlight = (code: string, language: string) => {
  const normalized = normalize(language);
  return normalized && hljs.getLanguage(normalized)
    ? hljs.highlight(code, { language: normalized, ignoreIllegals: true }).value
    : hljs.highlightAuto(code).value;
};

const markdown = new MarkdownIt({ html: false, linkify: true, breaks: true, highlight });
const escapeHtml = markdown.utils.escapeHtml;
markdown.renderer.rules.fence = (tokens, index) => {
  const token = tokens[index];
  const language = token.info.trim().split(/\s+/g)[0];
  const label = language ? escapeHtml(language.toUpperCase()) : 'CODE';
  return `<div class="ui-chat-code"><div class="ui-chat-code__toolbar"><span>${label}</span><button type="button" data-copy-code>${escapeHtml(props.copyLabel)}</button></div><pre><code class="language-${escapeHtml(language || 'text')}">${highlight(token.content, language)}</code></pre></div>`;
};
const renderedContent = computed(() => markdown.render(props.content || ''));

async function handleClick(event: MouseEvent) {
  const target = event.target instanceof Element ? event.target.closest<HTMLButtonElement>('[data-copy-code]') : null;
  const code = target?.closest('.ui-chat-code')?.querySelector('code')?.textContent;
  if (!target || !code || !navigator.clipboard) return;
  await navigator.clipboard.writeText(code);
  target.textContent = props.copiedLabel;
  target.classList.add('copied');
  window.setTimeout(() => {
    target.textContent = props.copyLabel;
    target.classList.remove('copied');
  }, 1500);
}
</script>

<template><div class="ui-chat-markdown" @click="handleClick" v-html="renderedContent" /></template>

<style scoped src="@/components/chat/UiChatMarkdown.css"></style>
