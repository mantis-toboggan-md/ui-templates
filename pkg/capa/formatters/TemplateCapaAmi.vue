<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { useStore } from 'vuex';
import { useI18n } from '@shell/composables/useI18n';
import { LabeledInput } from '@components/Form/LabeledInput';
import { Banner } from '@components/Banner';
import { stringify } from '@shell/utils/error';
import { TEMPLATE_FORMATTER_PROPS, TEMPLATE_VARIABLES, globalValue, latestUbuntuAmi } from '../template-formatters';

defineOptions({ name: 'TemplateCapaAmi' });

const props = defineProps(TEMPLATE_FORMATTER_PROPS);
const emit = defineEmits(['update:value']);

const store = useStore();
const { t } = useI18n(store);

const credentialId = computed(() => globalValue(props, TEMPLATE_VARIABLES.CLOUD_CREDENTIAL));
const region = computed(() => globalValue(props, TEMPLATE_VARIABLES.REGION));
const autoAmi = ref<string | null>(null);
const loading = ref(false);
const error = ref('');
let request = 0;

const isAutoAmi = computed(() => !!props.value && props.value === autoAmi.value);

// an ami typed by the user is kept; the looked-up ami follows the region
// an override shows the global ami as its placeholder and is not filled in
watch([credentialId, region], async([cloudCredentialId, regionName]) => {
  const current = ++request;
  const previousAutoAmi = autoAmi.value;

  error.value = '';

  if (!cloudCredentialId || !regionName || props.placeholder) {
    return;
  }

  loading.value = true;

  try {
    const client = await store.dispatch('aws/ec2', { region: regionName, cloudCredentialId });
    const ami = await latestUbuntuAmi(store, client);

    // recorded even when the value is kept, so a remounted input still recognises the looked-up ami
    if (current === request && ami) {
      const followsLookup = !props.value || props.value === previousAutoAmi;

      autoAmi.value = ami;

      if (followsLookup) {
        emit('update:value', ami);
      }
    }
  } catch (e) {
    if (current === request) {
      error.value = t('capa.errors.fetchingAmi', { error: stringify(e) });
    }
  } finally {
    if (current === request) {
      loading.value = false;
    }
  }
}, { immediate: true });
</script>

<template>
  <div class="capa-template-formatter">
    <LabeledInput
      :value="value"
      :label="label || t('capa.machineConfig.instanceConfiguration.advanced.machineImage.label')"
      :placeholder="placeholder"
      :mode="mode"
      :required="required"
      :rules="rules"
      :disabled="loading"
      @update:value="(e: string) => emit('update:value', e)"
    />
    <!-- LabeledInput's sub-label is absolutely positioned and would cover the help text that follows the input -->
    <p
      v-if="isAutoAmi"
      class="text-deemphasized text-small m-0"
    >
      {{ t('capa.templateFormatters.ami.latestUbuntu', { region }) }}
    </p>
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
