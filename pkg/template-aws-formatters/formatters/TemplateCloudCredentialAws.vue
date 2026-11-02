<!-- eslint-disable @typescript-eslint/no-empty-function -->
<script>
import Loading from '@shell/components/Loading';
import SelectCredential from '@shell/edit/provisioning.cattle.io.cluster/SelectCredential.vue';
import { NORMAN } from '@shell/config/types';

export default {
  name: 'AWSCredentialTemplateFormatter',

  emits: ['update:value', 'validation-passed'],

  components: { Loading, SelectCredential },

  // SelectCredential reads its value only when it is created, so the first credential is chosen before it renders
  // same list and order as SelectCredential's options
  async fetch() {
    if (this.value || this.placeholder) {
      return;
    }

    const all = await this.$store.dispatch('rancher/findAll', { type: NORMAN.CLOUD_CREDENTIAL });
    const driver = this.$store.getters['plugins/credentialDriverFor']('aws');
    const first = all.find((cred) => cred.provider === driver);

    if (first) {
      this.$emit('update:value', first.id);
    }
  },

  props: {
    value: {
      type:    [Object, Array, Number, String, Boolean],
      default: null
    },

    // the global value when this input overrides it; an override is left empty
    placeholder: {
      type:    String,
      default: ''
    },

    variableDefinition: {
      type:    Object,
      default: () => {
        return {};
      }
    },

    uitemplate: {
      type:    Object,
      default: () => {
        return {};
      }
    },

    globalVariableConfiguration: {
      type:    Array,
      default: () => []
    },

    resourceConfiguration: {
      type:    Object,
      default: () => {
        return {};
      }
    },

    registerBeforeHook: {
      type:    Function,
      default: () => {}
    },

    registerAfterHook: {
      type:    Function,
      default: () => {}
    }
  }
};
</script>

<template>
  <Loading
    v-if="$fetchState.pending"
    mode="relative"
  />
  <SelectCredential
    v-else
    :value="value"
    mode="create"
    provider="aws"
    :default-on-cancel="true"
    :showing-form="true"
    @update:value="e=>$emit('update:value', e)"
  />
</template>
