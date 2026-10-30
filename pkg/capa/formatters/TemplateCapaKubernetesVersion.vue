<script setup lang="ts">
import { onMounted, ref } from 'vue';
import { useStore } from 'vuex';
import { useI18n } from '@shell/composables/useI18n';
import LabeledSelect from '@shell/components/form/LabeledSelect.vue';
import { Banner } from '@components/Banner';
import { stringify } from '@shell/utils/error';
import { TEMPLATE_FORMATTER_PROPS } from '../template-formatters';

defineOptions({ name: 'TemplateCapaKubernetesVersion' });

const props = defineProps(TEMPLATE_FORMATTER_PROPS);
const emit = defineEmits(['update:value']);

const store = useStore();
const { t } = useI18n(store);

const versions = ref<string[]>([]);
const loading = ref(true);
const error = ref('');

// capi infrastructure providers provision rke2 clusters only
onMounted(async() => {
  try {
    const releases = await store.dispatch('management/request', { url: '/v1-rke2-release/releases' });

    versions.value = (releases?.data || []).map((release: { version: string }) => release.version).reverse();

    if (!props.value && !props.placeholder && versions.value.length) {
      emit('update:value', versions.value[0]);
    }
  } catch (e) {
    error.value = stringify(e);
  } finally {
    loading.value = false;
  }
});
</script>

<template>
  <div class="capa-template-formatter">
    <LabeledSelect
      :value="value"
      :label="label || t('capa.templateFormatters.kubernetesVersion.label')"
      :options="versions"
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
      :label="error"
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
