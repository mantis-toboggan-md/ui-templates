<script setup lang="ts">
import { computed, watch } from 'vue';
import { useStore } from 'vuex';
import { useI18n } from '@shell/composables/useI18n';
import LabeledSelect from '@shell/components/form/LabeledSelect.vue';
import { Banner } from '@components/Banner';
import { getVpcDisplayName } from '@shell/utils/aws';
import * as AWS from '@shell/types/aws-sdk';
import { TEMPLATE_FORMATTER_PROPS, prunedSelection, useEc2List } from '../template-formatters';

defineOptions({ name: 'TemplateCapaVpc' });

const props = defineProps(TEMPLATE_FORMATTER_PROPS);
const emit = defineEmits(['update:value']);

const store = useStore();
const { t } = useI18n(store);

const {
  items, loading, loaded, error
} = useEc2List<AWS.VPC>(props, 'describeVpcs');

const options = computed(() => items.value
  .map((vpc) => ({ label: getVpcDisplayName(vpc), value: vpc.VpcId }))
  .sort((a, b) => a.label.localeCompare(b.label)));

// a vpc from another region or credential cannot be used
watch(options, (opts) => {
  const pruned = loaded.value ? prunedSelection(props.value, opts.map((opt) => opt.value), false) : undefined;

  if (pruned !== undefined) {
    emit('update:value', pruned);
  }
});
</script>

<template>
  <div class="capa-template-formatter">
    <LabeledSelect
      :value="value"
      :label="label || t('capa.clusterConfig.network.vpc.label')"
      :options="options"
      :loading="loading"
      :mode="mode"
      :required="required"
      :rules="rules"
      :searchable="true"
      @update:value="(e: string) => emit('update:value', e)"
    />
    <Banner
      v-if="error"
      color="error"
      class="m-0"
      :label="t('capa.errors.fetchingVpcs', { error })"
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
