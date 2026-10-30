<script>
import { LabeledInput } from '@components/Form/LabeledInput';

export default {
  name: 'MultilineTextTemplateFormatter',

  emits: ['update:value'],

  components: { LabeledInput },

  props: {
    value: {
      type:    String,
      default: ''
    },

    label: {
      type:    String,
      default: ''
    },

    placeholder: {
      type:    String,
      default: ''
    },

    required: {
      type:    Boolean,
      default: false
    },

    rules: {
      type:    Array,
      default: () => []
    },
  },
};
</script>

<template>
  <LabeledInput
    :value="value"
    type="multiline"
    :label="label"
    :placeholder="placeholder"
    :required="required"
    :rules="rules"
    @update:value="e=>$emit('update:value', e)"
  />
</template>
