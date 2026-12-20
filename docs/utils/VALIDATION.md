# Validation Utilities

Utilities for form validation and data validation.

## NationalCodeValidator

Validates an Iranian national code (کد ملی).

### `NationalCodeValidator.isValid(nationalCode: string, customerType: 'Real' | 'Legal'): boolean`

- `Real`: exactly 10 ASCII digits with a valid checksum; repeated-digit codes
  (`0000000000` … `9999999999`) are rejected.
- `Legal`: exactly 11 ASCII digits; repeated-digit codes are rejected (no checksum).

**Returns:** `true` if valid, `false` otherwise. The input is not trimmed or
digit-normalized; use `createNationalCodeRule` for form fields.

```typescript
import { NationalCodeValidator } from '@amirjalili1374/ui-kit'

NationalCodeValidator.isValid('0013542419', 'Real')   // true
NationalCodeValidator.isValid('12345678901', 'Legal') // true
```

## `createNationalCodeRule(customerType = 'Real', message?)`

Returns a field rule in Vuetify's native format: `true` when valid, otherwise the
error message (default `'کد ملی نامعتبر است'`, exported as
`NATIONAL_CODE_INVALID_MESSAGE`).

- Empty values (`null`, `undefined`, whitespace-only) are accepted, so combine it
  with a separate `required` rule when the field is mandatory.
- Surrounding whitespace is ignored and Persian (۰-۹) / Arabic-Indic (٠-٩) digits
  are accepted.

```vue
<script setup lang="ts">
import { createNationalCodeRule } from '@amirjalili1374/ui-kit'

const required = (value: unknown) => !!value || 'این فیلد الزامی است'
const nationalCode = createNationalCodeRule('Real')
</script>

<template>
  <v-text-field v-model="code" :rules="[required, nationalCode]" />
</template>
```

## `nationalCodeRule(nationalCode, customerType)` — deprecated

Legacy helper kept for backward compatibility. It returns the error message for
an invalid code and **`false` for a valid code**. Vuetify and vee-validate treat
`false` as a failure, so it must not be passed directly as a rule. Use
`createNationalCodeRule` instead; `nationalCodeRule` will be removed in the next
major version.
