<script>
import LabeledSelect from '@shell/components/form/LabeledSelect';
import { exceptionToErrorsArray } from '@shell/utils/error';

const CLOUD_CRED_VARIABLE_NAME = 'cloudCredential';
const REGION_VARIABLE_NAME = 'region';

export default {
  name: 'AwsZoneTemplateFormatter',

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
      zoneInfo: null, loading: false, errors: []
    };
  },

  watch: {
    credentialId: {
      handler() {
        this.fetchZones();
      },
      immediate: true
    },

    region() {
      this.fetchZones();
    },
  },

  computed: {
    credentialId() {
      return this.globalVariableConfiguration.find((v) => v.name === CLOUD_CRED_VARIABLE_NAME)?.value;
    },

    region() {
      return this.globalVariableConfiguration.find((v) => v.name === REGION_VARIABLE_NAME)?.value;
    },

    // the machine config stores the zone letter, not the zone name
    zoneOptions() {
      return (this.zoneInfo?.AvailabilityZones || []).map((z) => z.ZoneName.substr(-1)).sort();
    },
  },

  methods: {
    async fetchZones() {
      if ( !this.credentialId || !this.region ) {
        return;
      }

      this.loading = true;
      this.errors = [];

      try {
        const client = await this.$store.dispatch('aws/ec2', { region: this.region, cloudCredentialId: this.credentialId });

        this.zoneInfo = await client.describeAvailabilityZones({});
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
    :label="label || t('cluster.machineConfig.amazonEc2.zone')"
    :options="zoneOptions"
    @update:value="e=>$emit('update:value', e)"
  />
</template>
