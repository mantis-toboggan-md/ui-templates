<script setup lang="ts">
import { computed, watch } from 'vue';
import { useStore } from 'vuex';
import { useI18n } from '@shell/composables/useI18n';
import LabeledSelect from '@shell/components/form/LabeledSelect.vue';
import { LabeledInput } from '@components/Form/LabeledInput';
import { Banner } from '@components/Banner';
import { TEMPLATE_FORMATTER_PROPS, prunedSelection, useEc2List } from '../template-formatters';

defineOptions({ name: 'TemplateCapaSshKey' });

interface KeyPair {
  KeyName?: string;
}

const props = defineProps(TEMPLATE_FORMATTER_PROPS);
const emit = defineEmits(['update:value']);

const store = useStore();
const { t } = useI18n(store);

const {
  items, loading, loaded, error
} = useEc2List<KeyPair>(props, 'describeKeyPairs');

// an override shows the global key as its placeholder; an empty override falls back to it, so None cannot be offered
const isOverride = computed(() => !!props.placeholder);

const options = computed(() => {
  const keys = items.value
    .map((key) => key.KeyName)
    .filter((name): name is string => !!name)
    .sort((a, b) => a.localeCompare(b))
    .map((name) => ({ label: name, value: name }));

  return isOverride.value ? keys : [{ label: t('capa.templateFormatters.sshKey.none'), value: '' }, ...keys];
});

// a key pair that does not exist in the region cannot be used
watch(options, (opts) => {
  const pruned = loaded.value ? prunedSelection(props.value, opts.map((opt) => opt.value), false) : undefined;

  if (pruned !== undefined) {
    emit('update:value', pruned);
  }
});
</script>

<template>
  <div class="capa-template-formatter">
    <!-- without permission to list key pairs the name is typed -->
    <LabeledInput
      v-if="error"
      :value="value || ''"
      :label="label || t('capa.templateFormatters.sshKey.label')"
      :placeholder="placeholder || ''"
      :mode="mode"
      :required="required"
      :rules="rules"
      @update:value="(e: string) => emit('update:value', e)"
    />
    <LabeledSelect
      v-else
      :value="value || (isOverride ? null : '')"
      :label="label || t('capa.templateFormatters.sshKey.label')"
      :options="options"
      :loading="loading"
      :placeholder="placeholder || ''"
      :mode="mode"
      :required="required"
      :rules="rules"
      :searchable="true"
      @update:value="(e: string) => emit('update:value', e)"
    />
    <Banner
      v-if="error"
      color="warning"
      class="m-0"
      :label="t('capa.errors.fetchingSshKeys', { error })"
    />
  </div>
</template>

<style lang="scss" scoped>
.capa-template-formatter {
  display: flex;
  flex-direction: column;
  gap: var(--gap);
}
</style>
