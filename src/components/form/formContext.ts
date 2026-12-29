import type { ComputedRef, InjectionKey } from 'vue';
import type { FormPresentation } from '../../utils/customizerPreferences';

/** Result of validating one section's VForm (Vuetify `validate()` shape). */
export interface SectionValidation {
  valid: boolean;
  errors: Array<{ id: string | number; errorMessages: string[] }>;
}

export interface FormSectionRegistration {
  id: string;
  title: string;
  validate: () => Promise<SectionValidation>;
  resetValidation: () => void;
}

/** Contract between `AppForm` (provider) and its `FormSection` children. */
export interface AppFormContext {
  formId: string;
  mode: ComputedRef<FormPresentation>;
  readonly singleInDialog: boolean;
  readonly readOnly: boolean;
  register: (section: FormSectionRegistration) => void;
  unregister: (id: string) => void;
  /** Tabs/stepper: the section currently shown. Always true in continuous/accordion. */
  isActive: (id: string) => boolean;
  /** Accordion: whether the section body is open. Always true in other modes. */
  isExpanded: (id: string) => boolean;
  toggle: (id: string) => void;
  errorCount: (id: string) => number;
  submit: () => Promise<boolean>;
}

export const appFormKey: InjectionKey<AppFormContext> = Symbol('AppForm');

export const sectionDomId = (formId: string, sectionId: string, part: 'panel' | 'tab' | 'heading' | 'body') =>
  `${formId}-${part}-${sectionId}`;

/** Optional host for the outermost AppForm in a dialog. */
export interface FormDialogActions {
  readonly busy: boolean;
  readonly readOnly: boolean;
  readonly label?: string;
  cancel: () => void;
  reset?: () => void;
}
export const formDialogKey: InjectionKey<FormDialogActions | null> = Symbol('FormDialog');
