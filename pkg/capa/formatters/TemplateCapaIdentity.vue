<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from 'vue';
import { useStore } from 'vuex';
import { useI18n } from '@shell/composables/useI18n';
import { LabeledInput } from '@components/Form/LabeledInput';
import { Banner } from '@components/Banner';
import { NORMAN } from '@shell/config/types';
import { stringify } from '@shell/utils/error';
import { CAPA } from '../labels-annotations';
import { TEMPLATE_FORMATTER_PROPS, TEMPLATE_VARIABLES, globalValue } from '../template-formatters';

defineOptions({ name: 'TemplateCapaIdentity' });

const props = defineProps(TEMPLATE_FORMATTER_PROPS);
const emit = defineEmits(['update:value']);

const store = useStore();
const { t } = useI18n(store);

// turtles annotates a credential shortly after it is created
const RETRY_INTERVAL = 500;
const MAX_ATTEMPTS = 10;

const credentialId = computed(() => globalValue(props, TEMPLATE_VARIABLES.CLOUD_CREDENTIAL));
const missing = ref(false);
const error = ref('');
let retryTimer: ReturnType<typeof setTimeout> | null = null;

function stopRetry() {
  if (retryTimer) {
    clearTimeout(retryTimer);
    retryTimer = null;
  }
}

async function findIdentity(id: string, attempt = 1) {
  try {
    const credential = await store.dispatch('rancher/find', {
      type: NORMAN.CLOUD_CREDENTIAL, id, opt: { force: true }
    });

    if (id !== credentialId.value) {
      return;
    }

    const identity = credential?.annotations?.[CAPA.IDENTITY_REF];

    if (identity) {
      emit('update:value', identity);

      return;
    }
  } catch (e) {
    if (id === credentialId.value) {
      error.value = t('capa.errors.fetchingCloudCredential', { error: stringify(e) });
    }

    return;
  }

  if (attempt >= MAX_ATTEMPTS) {
    missing.value = true;

    return;
  }

  retryTimer = setTimeout(() => findIdentity(id, attempt + 1), RETRY_INTERVAL);
}

watch(credentialId, (id, oldId) => {
  stopRetry();
  missing.value = false;
  error.value = '';

  // the identity of the previous credential must not be applied while the new one is looked up
  if (oldId && props.value) {
    emit('update:value', '');
  }

  if (id) {
    findIdentity(id as string);
  }
}, { immediate: true });

onBeforeUnmount(stopRetry);
</script>

<template>
  <div class="capa-template-formatter">
    <LabeledInput
      :value="value"
      :label="label || t('capa.templateFormatters.identity.label')"
      :placeholder="t('capa.templateFormatters.identity.placeholder')"
      :mode="mode"
      :required="required"
      :disabled="true"
    />
    <Banner
      v-if="missing"
      color="error"
      class="m-0"
      :label="t('capa.errors.missingIdentityRef', { annotation: CAPA.IDENTITY_REF }, true)"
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
