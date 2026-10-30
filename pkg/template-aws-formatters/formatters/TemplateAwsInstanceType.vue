<script>
import LabeledSelect from '@shell/components/form/LabeledSelect';
import { exceptionToErrorsArray } from '@shell/utils/error';

const CLOUD_CRED_VARIABLE_NAME = 'cloudCredential';
const REGION_VARIABLE_NAME = 'region';

export default {
  name: 'AwsInstanceTypeTemplateFormatter',

  emits: ['update:value'],

  components: { LabeledSelect },

  props: {
    value: {
      type:    String,
      default: null
    },

    placeholder: {
      type:    String,
      default: null
    },

    label: {
      type:    String,
      default: ''
    },

    required: {
      type:    Boolean,
      default: false
    },

    globalVariableConfiguration: {
      type:    Array,
      default: () => []
    },
  },

  data() {
    return {
      instanceInfo: null, loading: false, errors: []
    };
  },

  watch: {
    credentialId: {
      handler() {
        this.fetchInstanceTypes();
      },
      immediate: true
    },

    region() {
      this.fetchInstanceTypes();
    },
  },

  computed: {
    credentialId() {
      return this.globalVariableConfiguration.find((v) => v.name === CLOUD_CRED_VARIABLE_NAME)?.value;
    },

    region() {
      return this.globalVariableConfiguration.find((v) => v.name === REGION_VARIABLE_NAME)?.value;
    },

    // grouped by instance family, as in the dashboard amazonec2 machine config
    instanceOptions() {
      const out = [];
      let lastGroup;

      for ( const row of this.instanceInfo || [] ) {
        if ( row.groupLabel !== lastGroup ) {
          out.push({
            kind: 'group', disabled: true, label: row.groupLabel
          });
          lastGroup = row.groupLabel;
        }

        out.push({ label: row.label, value: row.apiName });
      }

      return out;
    },
  },

  methods: {
    async fetchInstanceTypes() {
      if ( !this.credentialId || !this.region ) {
        return;
      }

      this.loading = true;
      this.errors = [];

      try {
        const client = await this.$store.dispatch('aws/ec2', { region: this.region, cloudCredentialId: this.credentialId });

        this.instanceInfo = await this.$store.dispatch('aws/describeInstanceTypes', { client });
      } catch (e) {
        this.errors = exceptionToErrorsArray(e);
      }

      this.loading = false;
    }
  },
};
</script>

<template>
  <LabeledSelect
    :value="value"
    :placeholder="placeholder"
    :required="required"
    :loading="loading"
    :label="label || t('cluster.machineConfig.amazonEc2.instanceType')"
    :options="instanceOptions"
    :selectable="option => !option.disabled"
    :searchable="true"
    @update:value="e=>$emit('update:value', e)"
  >
    <template #option="opt">
      <b v-if="opt.kind === 'group'">{{ opt.label }}</b>
      <span
        v-else
        class="pl-10"
      >{{ opt.label }}</span>
    </template>
  </LabeledSelect>
</template>
