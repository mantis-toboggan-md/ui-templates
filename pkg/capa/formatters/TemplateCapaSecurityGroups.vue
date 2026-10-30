<script setup lang="ts">
import { computed, watch } from 'vue';
import { useStore } from 'vuex';
import { useI18n } from '@shell/composables/useI18n';
import LabeledSelect from '@shell/components/form/LabeledSelect.vue';
import { Banner } from '@components/Banner';
import * as AWS from '@shell/types/aws-sdk';
import {
  TEMPLATE_FORMATTER_PROPS, TEMPLATE_VARIABLES, globalValue, isArrayVariable, prunedSelection, useEc2List
} from '../template-formatters';

defineOptions({ name: 'TemplateCapaSecurityGroups' });

const props = defineProps(TEMPLATE_FORMATTER_PROPS);
const emit = defineEmits(['update:value']);

const store = useStore();
const { t } = useI18n(store);

// an array variable selects several groups; a string variable selects one group or none
const multiple = computed(() => isArrayVariable(props));
const vpcId = computed(() => globalValue(props, TEMPLATE_VARIABLES.VPC));

const {
  items, loading, loaded, error
} = useEc2List<AWS.SecurityGroup>(props, 'describeSecurityGroups');

const options = computed(() => {
  const groups = !vpcId.value ? [] : items.value
    .filter((group) => group.VpcId === vpcId.value)
    .map((group) => ({ label: group.GroupName ? `${ group.GroupName } (${ group.GroupId })` : group.GroupId, value: group.GroupId }))
    .sort((a, b) => a.label.localeCompare(b.label));

  if (multiple.value) {
    return groups;
  }

  return [{ label: t('capa.templateFormatters.securityGroups.none'), value: '' }, ...groups];
});

// security groups outside the selected vpc cannot be used
watch(options, (opts) => {
  const pruned = loaded.value ? prunedSelection(props.value, opts.map((opt) => opt.value), multiple.value) : undefined;

  if (pruned !== undefined) {
    emit('update:value', pruned);
  }
});
</script>

<template>
  <div class="capa-template-formatter">
    <LabeledSelect
      :value="multiple ? (value || []) : (value || '')"
      :label="label || t('capa.templateFormatters.securityGroups.label')"
      :options="options"
      :multiple="multiple"
      :loading="loading"
      :disabled="!vpcId"
      :placeholder="!vpcId ? t('capa.clusterConfig.network.securityGroups.selectVpc') : ''"
      :mode="mode"
      :required="required"
      :rules="rules"
      :searchable="true"
      @update:value="(e: string | string[]) => emit('update:value', e)"
    />
    <Banner
      v-if="error"
      color="error"
      class="m-0"
      :label="t('capa.errors.fetchingSecurityGroups', { error })"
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
