import { createApp, h, ref, shallowRef, nextTick } from 'vue';
import { createVuetify } from 'vuetify';
import { createPinia } from 'pinia';
import { createRouter, createMemoryHistory } from 'vue-router';
import { CustomDataTableV2 as Table, UiKitPlugin } from '../dist/ui-kit.es.js';
import 'vuetify/styles';
import '../dist/style.css';
const columns = Array.from({ length: 6 }, (_, i) => ({ key: 'c' + i, title: 'Field ' + i, sortable: true }));
const data = (n) =>
  Array.from({ length: n }, (_, id) => ({
    id,
    ...Object.fromEntries(columns.map(({ key }, i) => [key, i === 0 ? n - id : 'Row ' + id + '-' + i]))
  }));
const rows = shallowRef([]),
  mode = ref('client'),
  shown = ref(false),
  paged = ref(true),
  multi = ref(false),
  table = ref(null),
  chosen = shallowRef([]);
const remote = ref(false);
const requests = [];
const client = {
  get: async (url, { params, signal }) => {
    if (!remote.value) return { data: rows.value };
    requests.push({ ...params });
    const response = await fetch(url + '?' + new URLSearchParams(params), { signal });
    if (!response.ok) throw new Error('HTTP ' + response.status);
    return { data: await response.json() };
  }
};
const app = createApp({
  render: () =>
    shown.value
      ? h(Table, {
          ref: table,
          items: rows.value,
          selectedItems: chosen.value,
          selectable: multi.value,
          multiSelect: multi.value,
          bulkMode: multi.value,
          headers: columns,
          apiResource: remote.value ? '/rows' : '/fake',
          axiosInstance: client,
          dataMode: mode.value,
          autoFetch: remote.value,
          showPagination: paged.value,
          pageSize: 25,
          height: 350
        })
      : null
});
const router = createRouter({ history: createMemoryHistory(), routes: [{ path: '/', component: { render: () => null } }] });
app.use(createPinia()).use(router).use(createVuetify()).use(UiKitPlugin, { locale: 'fa-IR', direction: 'rtl' });
app.mount('#app');
const tick = async () => {
  await nextTick();
  void document.body.offsetHeight;
  await nextTick();
  void document.body.offsetHeight;
};
window.run = async (n, p = true, m = 'client', k = 0) => {
  shown.value = false;
  chosen.value = [];
  await tick();
  remote.value = false;
  mode.value = m;
  paged.value = p;
  multi.value = !!k;
  rows.value = data(n);
  const start = performance.now();
  shown.value = true;
  await tick();
  const mounted = performance.now();
  const count = document.querySelectorAll('tbody tr').length,
    nodes = document.querySelectorAll('#app *').length;
  const t = performance.now();
  if (k) chosen.value = rows.value.slice(-k);
  else if (p && m === 'client') document.querySelector('thead th')?.click();
  await tick();
  const after = performance.now();
  rows.value = rows.value.slice();
  await tick();
  const end = performance.now();
  return { n, p, m, k, count, nodes, mount: Math.round(mounted - start), action: Math.round(after - t), replace: Math.round(end - after) };
};
window.clearBench = async () => {
  shown.value = false;
  rows.value = [];
  chosen.value = [];
  await tick();
  return document.querySelectorAll('*').length;
};
// Dedicated HTTP fixture, separate from the preloaded server-rendering benchmark.
window.serverTest = async () => {
  await window.clearBench();
  requests.length = 0;
  remote.value = true;
  mode.value = 'server';
  multi.value = false;
  paged.value = true;
  shown.value = true;
  const check = async (page, sort, start, count) => {
    const expected = Array.from({ length: count }, (_, i) => start + (sort === 'c0,asc' ? i : -i)).join(',');
    for (let i = 0; i < 60; i++) {
      await new Promise((resolve) => setTimeout(resolve, 50));
      const actual = Array.from(document.querySelectorAll('tbody tr'), (tr) => tr.cells[0].innerText.trim()).join(',');
      if (actual === expected) {
        const last = requests.at(-1);
        if (last.page !== page || last.size !== 25 || last.sort !== sort) break;
        return;
      }
    }
    throw new Error('Unexpected page ' + page + ' ' + sort + ' ' + JSON.stringify(requests));
  };
  const pageButton = (n) => Array.from(document.querySelectorAll('.v-pagination button')).find((b) => b.textContent.trim() === String(n));
  const sort = () => document.querySelector('thead th').click();
  await check(0, undefined, 63, 25);
  pageButton(3).click();
  await check(2, undefined, 13, 13);
  sort();
  await check(0, 'c0,asc', 1, 25);
  pageButton(2).click();
  await check(1, 'c0,asc', 26, 25);
  sort();
  await check(0, 'c0,desc', 63, 25);
  sort();
  await new Promise((resolve) => setTimeout(resolve, 600));
  await check(0, undefined, 63, 25);
  if (requests.length !== 6) throw new Error('Unexpected read count ' + requests.length);
  return requests.slice();
};
window.measure = async () => {
  if (innerWidth < 960) throw new Error('Desktop benchmark requires at least 960px');
  await window.run(100);
  const out = [];
  for (const c of [[10000], [50000], [100000], [100, false, 'server'], [300, false, 'server'], [10000, true, 'client', 100]]) {
    const a = [];
    for (let i = 0; i < 3; i++) {
      a.push(await window.run(...c));
      await new Promise((r) => setTimeout(r, 150));
    }
    const median = (key) => a.map((x) => x[key]).sort((a, b) => a - b)[1];
    out.push({
      rows: c[0],
      rendered: a[0].count,
      nodes: a[0].nodes,
      selected: c[3] ?? 0,
      mountMs: median('mount'),
      actionMs: median('action'),
      replaceMs: median('replace')
    });
  }
  await window.clearBench();
  return out;
};
window.stressTable = async () => {
  const samples = [];
  for (let i = 0; i < 10; i++) {
    const { count, nodes } = await window.run(100000);
    const cleared = await window.clearBench();
    if (count !== 25 || (i && cleared !== samples[0].cleared)) throw new Error('Unexpected DOM after cycle ' + i);
    samples.push({ count, nodes, cleared });
    await new Promise((resolve) => setTimeout(resolve, 150));
  }
  return samples;
};
window.memoryTest = async () => {
  window.stats = [];
  for (const mounted of [false, true, false]) {
    if (mounted) await window.run(200, false, 'server');
    else await window.clearBench();
    await new Promise((r) => setTimeout(r, 500));
    window.stats.push((await performance.measureUserAgentSpecificMemory()).bytes);
  }
  return window.stats;
};
document.querySelector('#run').onclick = async function () {
  this.disabled = true;
  const results = document.querySelector('#results');
  results.textContent = '…';
  try {
    const report = await window.measure();
    results.textContent = JSON.stringify(report, null, 2);
  } catch (error) {
    results.textContent = String(error);
  } finally {
    await window.clearBench();
    this.disabled = false;
  }
};
