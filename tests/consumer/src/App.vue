<script setup lang="ts">
import { AtlasTable as standaloneTable } from '@amirjalili1374/ui-kit/table';
import { AppForm as standaloneForm } from '@amirjalili1374/ui-kit/forms';
import { AppHeader as standaloneHeader } from '@amirjalili1374/ui-kit/layout';
import { AppForm as rootForm, AppHeader as rootHeader } from '@amirjalili1374/ui-kit';

import {
  CustomAutocomplete,
  RemoteAutocomplete,
  type RemoteAutocompleteLoader,
  useTableHeaders,
  useTableActions,
  useTableSelection,
  type TableHeader,
  AppLayout,
  ConfirmDialog,
  AtlasTable,
  CustomDataTable,
  CustomDataTableV2,
  ShamsiDatePicker,
  ToggleSwitch,
  UiAsyncState,
  PermissionGuard,
  UiField,
  UiFieldMessage,
  UiFormActions,
  useUiKit,
  type UiAsyncStateModel,
  type UiPermissionRequirement,
  type UiThemeRegistry,
  type UiMessageOverrides,
  type UiSemanticIcons,
  type UiFieldMessageVariant,
  type UiFormActionsAlign,
  hasUiAsyncData,
  type TableResponseMapper,
  type TableSubmitHandler,
  type Header
} from '@amirjalili1374/ui-kit';

import { ref } from 'vue';
interface Row {
  id: number;
  title: string;
}
const rows = ref<Row[]>([{ id: 0, title: 'Zero' }]);
const selected = ref<number | null>(null);
const loader: RemoteAutocompleteLoader<Row> = async () => rows.value;
const typedHeaders: TableHeader<Row>[] = [{ key: 'title', formatter: (row) => row.title }];
useTableHeaders(typedHeaders);
useTableActions<Row>({
  customButtonsFn: (row) => [
    {
      label: row.title,
      onClick: (item) => {
        selected.value = item.id;
      }
    }
  ]
});
useTableSelection(rows, { uniqueKey: (row) => row.id });
const mapper: TableResponseMapper = () => [];
const submit: TableSubmitHandler = async () => true;
const headers: Header[] = [{ title: 'Name', key: 'name' }];
const ui = useUiKit();
void ui.t('loading');
ui.update({ locale: 'fa-IR', direction: 'rtl' });
ui.update({ locale: 'en-US', direction: 'ltr' });
const asyncContract: UiAsyncStateModel<{ id: number }, Error> = { status: 'success', data: { id: 1 } };
const permissionContract: UiPermissionRequirement = { any: ['read', 'write'] };
const themeContract: UiThemeRegistry = { brand: { dark: false, colors: { primary: '#123456' } } };
const messageContract: UiMessageOverrides = { retry: 'Again' };
const iconContract: Partial<UiSemanticIcons> = { retry: 'mdi-refresh' };
const fieldMessageVariant: UiFieldMessageVariant = 'warning';
const formActionsAlign: UiFormActionsAlign = 'end';
void [asyncContract, permissionContract, themeContract, messageContract, iconContract, fieldMessageVariant, formActionsAlign];
void hasUiAsyncData(asyncContract);
void AppLayout;
void CustomDataTable;
void CustomDataTableV2;
if (standaloneTable !== AtlasTable || standaloneForm !== rootForm || standaloneHeader !== rootHeader) throw new Error('Entry identity');
</script>

<template>
  <CustomAutocomplete v-model="selected" :items="rows" :item-title="(row) => row.title" item-value="id" />
  <RemoteAutocomplete v-model="selected" :loader="loader" item-value="id" />
  <main>
    <ConfirmDialog :model-value="false" title="Confirm" />
    <ShamsiDatePicker model-value="" />
    <ToggleSwitch :model-value="false" label="Enabled" />
    <UiAsyncState status="empty" />
    <PermissionGuard permission="read"><span>Allowed</span></PermissionGuard>
    <UiField id="consumer-name" label="Name" hint="Package-root field">
      <template #default="control"><input v-bind="control" /></template>
    </UiField>
    <UiFieldMessage variant="success" message="Ready" />
    <UiFormActions :show-cancel="false" />
    <AtlasTable
      :headers="headers"
      :items="[]"
      :create-form="{ size: 'sm' }"
      :edit-form="{ size: 'lg' }"
      :filter-form="{ title: 'Filters', size: 'full' }"
    />
    <CustomDataTable :headers="headers" :items="[]" data-mode="client" />
    <CustomDataTableV2 api-resource="/unused" :headers="headers" :items="[]" :height="300" :auto-fetch="false" />
    <CustomDataTable
      :response-mapper="mapper"
      :submit-handler="submit"
      api-resource="/unused"
      :headers="headers"
      :items="[]"
      :height="300"
      :auto-fetch="false"
    />
  </main>
</template>
