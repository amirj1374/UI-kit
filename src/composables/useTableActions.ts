import { ref, computed, type Ref } from 'vue';
import type { Component } from 'vue';
import { icons } from '@/plugins/mdi-icon';
import { useUiKit } from '@/platform/uiKit';

export interface CustomAction<TRow extends object = Record<string, unknown>> {
  title: string;
  component: Component;
  condition?: (item: TRow) => boolean;
}

export interface CustomButtonAction<TRow extends object = Record<string, unknown>> {
  label: string;
  color?: string;
  onClick: (item: TRow) => void;
  disabled?: boolean | ((item: TRow) => boolean);
  icon?: string;
  outlined?: boolean;
  rounded?: boolean;
  class?: string;
  tooltip?: string;
}

export interface ActionOptions<TRow extends object = Record<string, unknown>> {
  actions?: ('create' | 'edit' | 'delete' | 'view')[];
  routes?: Record<string, string>;
  downloadLink?: Record<string, string>;
  customActions?: CustomAction<TRow>[];
  customButtons?: CustomButtonAction<TRow>[];
  customButtonsFn?: (item: TRow) => CustomButtonAction<TRow>[];
  showRefreshButton?: boolean;
}

export function useTableActions<TRow extends object = Record<string, unknown>>(options: ActionOptions<TRow> = {}) {
  const ui = useUiKit();
  const dialog = ref(false);
  const deleteDialog = ref(false);
  const actionDialog = ref(false);
  const isEditing = ref(false);
  const editedItem = ref(null) as Ref<Partial<TRow> | null>;
  const formModel = ref({}) as Ref<Partial<TRow>>;
  const itemToDelete = ref(null) as Ref<TRow | null>;
  const currentAction = ref(null) as Ref<CustomAction<TRow> | null>;

  // Open dialog for create/edit
  const openDialog = (item?: TRow) => {
    isEditing.value = !!item;
    editedItem.value = item ? { ...item } : {};
    formModel.value = item ? { ...item } : {};
    dialog.value = true;
  };

  // Open delete confirmation dialog
  const openDeleteDialog = (item: TRow) => {
    itemToDelete.value = item;
    deleteDialog.value = true;
  };

  // Open custom action dialog
  const openActionDialog = (action: CustomAction<TRow>, item: TRow) => {
    currentAction.value = action;
    editedItem.value = item ? { ...item } : {};
    formModel.value = item ? { ...item } : {};
    actionDialog.value = true;
  };

  // Reset all dialogs and form
  const resetDialogs = () => {
    dialog.value = false;
    deleteDialog.value = false;
    actionDialog.value = false;
    isEditing.value = false;
    editedItem.value = null;
    itemToDelete.value = null;
    currentAction.value = null;
    formModel.value = {};
  };

  // Check if action should be shown for an item
  const shouldShowAction = (action: CustomAction<TRow>, item: TRow): boolean => {
    if (!action.condition) return true;
    return action.condition(item);
  };

  // Get all available actions for an item
  const getItemActions = (item: TRow): CustomButtonAction<TRow>[] => {
    const actions: CustomButtonAction<TRow>[] = [];

    // Add CRUD actions
    if (options.actions) {
      if (options.actions.includes('view')) {
        actions.push({
          label: 'View',
          icon: icons.eye,
          color: 'info',
          outlined: true,
          onClick: () => openDialog(item)
        });
      }

      if (options.actions.includes('edit')) {
        actions.push({
          label: 'Edit',
          icon: icons.pencil,
          color: 'primary',
          outlined: true,
          onClick: () => openDialog(item)
        });
      }

      if (options.actions.includes('delete')) {
        actions.push({
          label: 'Delete',
          icon: icons.delete,
          color: 'error',
          outlined: true,
          onClick: () => openDeleteDialog(item)
        });
      }
    }

    // Add route actions
    if (options.routes) {
      Object.keys(options.routes).forEach((key) => {
        actions.push({
          label: key.charAt(0).toUpperCase() + key.slice(1),
          icon: icons.arrowRight,
          color: 'secondary',
          outlined: true,
          onClick: () => {
            // This will be handled by the parent component
          }
        });
      });
    }

    // Add download actions
    if (options.downloadLink) {
      Object.keys(options.downloadLink).forEach((key) => {
        actions.push({
          label: ui.t('downloadItem', { name: key }),
          icon: icons.download,
          color: 'success',
          outlined: true,
          onClick: () => {
            // This will be handled by the parent component
          }
        });
      });
    }

    // Add custom actions
    if (options.customActions) {
      options.customActions.forEach((action) => {
        if (shouldShowAction(action, item)) {
          actions.push({
            label: action.title,
            icon: icons.cog,
            color: 'primary',
            outlined: true,
            onClick: () => openActionDialog(action, item)
          });
        }
      });
    }

    // Add dynamic custom buttons
    if (options.customButtonsFn) {
      const dynamicButtons = options.customButtonsFn(item);
      actions.push(...dynamicButtons);
    } else if (options.customButtons) {
      actions.push(...options.customButtons);
    }

    return actions;
  };

  // Check if any actions are available
  const hasAnyActions = computed(() => {
    const hasCrudActions = Array.isArray(options.actions) && options.actions.length > 0;
    const hasRoutes = !!options.routes && Object.keys(options.routes).length > 0;
    const hasDownloadLinks = !!options.downloadLink && Object.keys(options.downloadLink).length > 0;
    const hasCustomActions = Array.isArray(options.customActions) && options.customActions.length > 0;
    const hasCustomButtons = (Array.isArray(options.customButtons) && options.customButtons.length > 0) || !!options.customButtonsFn;

    return hasCrudActions || hasRoutes || hasDownloadLinks || hasCustomActions || hasCustomButtons;
  });

  return {
    // State
    dialog,
    deleteDialog,
    actionDialog,
    isEditing,
    editedItem,
    formModel,
    itemToDelete,
    currentAction,
    hasAnyActions,

    // Methods
    openDialog,
    openDeleteDialog,
    openActionDialog,
    resetDialogs,
    getItemActions,
    shouldShowAction
  };
}
