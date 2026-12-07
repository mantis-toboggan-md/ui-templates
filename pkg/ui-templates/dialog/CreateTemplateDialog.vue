<!-- eslint-disable node/no-callback-literal -->
<script>
import NameNsDescription from '@shell/components/form/NameNsDescription';
import AsyncButton from '@shell/components/AsyncButton';
import Banner from '@components/Banner/Banner.vue';
import { Card } from '@components/Card';
import { RcButton } from '@components/RcButton';
import { LabeledInput } from '@components/Form/LabeledInput';
import { Checkbox } from '@components/Form/Checkbox';
import { LABELS } from '../labels-annotations.js';
import {
  defaultVersionLabelValue, LABEL_VALUE_MAX, seriesOf, setParentLabels, toResourceName
} from '../utils/template-series';

const FIRST_VERSION = '1.0.0';

export default {
  name: 'CreateTemplateDialog',

  emits: ['close'],

  components: {
    NameNsDescription,
    AsyncButton,
    Banner,
    Card,
    RcButton,
    LabeledInput,
    Checkbox
  },

  props: {
    uitemplate: {
      type:    Object,
      default: () => {
        return {};
      }
    },

    variableConfiguration: {
      type:    Array,
      default: () => []
    },

    resourceConfiguration: {
      type:    Object,
      default: () => {
        return {};
      }
    },

    doneLocation: {
      type:    Object,
      default: () => {
        return {};
      }
    },

    // save a new version in the series of uitemplate instead of a new series
    asVersion: {
      type:    Boolean,
      default: false
    },

    // called with the saved template when a new version is saved
    onSaved: {
      type:    Function,
      default: null
    }
  },

  async fetch() {
    const currentStore = this.$store.getters['currentStore']('toboggan.md.template');

    this.model = await this.$store.dispatch(`${ currentStore }/clone`, { resource: this.uitemplate });
    this.model.cleanForNew();
    this.addDefaultsToNewTemplate();
    if (this.asVersion) {
      this.model.metadata.namespace = this.uitemplate.metadata?.namespace;
    } else {
      this.version = FIRST_VERSION;
    }
    if (currentStore === 'management') {
      this.namespaceOverride = await this.$store.dispatch(`${ currentStore }/findAll`, { type: 'namespace' });
    }
  },

  data() {
    return {
      model: null, namespaceOverride: null, version: '', suggestedName: '', makeDefault: false, errors: []
    };
  },

  watch: {
    // the name follows the version until it is edited
    version(neu) {
      if (!this.asVersion || !this.model) {
        return;
      }
      // a longer name cannot be a parent label value  
      const suggestion = toResourceName(`${ this.seriesName }-${ neu }`, LABEL_VALUE_MAX);

      if (!this.model.metadata.name || this.model.metadata.name === this.suggestedName) {
        this.model.metadata.name = suggestion;
      }
      this.suggestedName = suggestion;
    }
  },

  computed: {
    series() {
      return seriesOf(this.uitemplate);
    },

    // a series named after a template id is namespace/name
    seriesName() {
      return this.series.split('/').pop();
    },

    title() {
      return this.asVersion ? this.t('uitemplate.dialog.versionTitle', { series: this.series }) : this.t('uitemplate.dialog.templateTitle');
    }
  },

  methods: {
    addDefaultsToNewTemplate() {
      (this.model?.spec?.variables || []).forEach((v) => {
        const userConfiguration = this.variableConfiguration.find((variable) => variable.name === v.name);
        const openSchema = v.schema.openAPIV3Schema || {};

        if (userConfiguration && userConfiguration.value !== undefined) {
          openSchema.default = userConfiguration.value;
        }
      });

      this.model.spec.resourceDefaults = (Object.keys(this.resourceConfiguration) || []).reduce((all, resourceName) => {
        all.push(...this.resourceConfiguration[resourceName].map((val) => {
          return {
            name: resourceName, overrides: val.overrides, variables: val.variables
          };
        }));

        return all;
      }, []);
    },

    async save(cb) {
      this.errors = [];

      if (this.asVersion && !this.version) {
        this.errors = [this.t('uitemplate.dialog.versionRequired')];
        // eslint-disable-next-line n/no-callback-literal
        cb(false);

        return;
      }

      this.model.spec.series = this.asVersion ? this.series : this.model.metadata.name;
      this.model.spec.version = this.version || FIRST_VERSION;

      // the copied template keeps the labels of its source, including an earlier default time
      const labels = { ...(this.model.metadata.labels || {}) };

      delete labels[LABELS.DEFAULT_VERSION];
      if (this.asVersion && this.makeDefault) {
        labels[LABELS.DEFAULT_VERSION] = defaultVersionLabelValue();
      }
      // a new series starts without parents: versions are only merged within a series  
      setParentLabels(labels, this.model.metadata.namespace, this.asVersion ? this.uitemplate : null, null);
      this.model.metadata.labels = labels;

      try {
        const saved = await this.model.save();

        // eslint-disable-next-line n/no-callback-literal
        cb(true);
        if (this.asVersion) {
          this.onSaved?.(saved);
          this.close();

          return;
        }
        setTimeout(() => {
          this.$router.replace(this.doneLocation);
          this.close();
        }, 500);
      } catch (e) {
        this.errors = [e];
        // eslint-disable-next-line n/no-callback-literal
        cb(false);
      }
    },

    close() {
      this.$emit('close');
    },
  },
};
</script>

<template>
  <Card
    v-if="model"
    class="create-template-container"
  >
    <template #title>
      <h4>{{ title }}</h4>
    </template>
    <template #body>
      <Banner
        v-for="err, i in errors"
        :key="i"
        color="error"
      >
        {{ err }}
      </Banner>
      <div class="input-row mmb-4">
        <LabeledInput
          v-model:value="version"
          :label="t('uitemplate.dialog.version')"
          :required="asVersion"
          class="half"
          mode="create"
        />
      </div>
      <Checkbox
        v-if="asVersion"
        v-model:value="makeDefault"
        :label="t('uitemplate.dialog.makeDefault')"
        :description="t('uitemplate.dialog.makeDefaultDescription')"
        class="mmb-4"
      />
      <NameNsDescription
        :value="model"
        :namespace-options="namespaceOverride"
        mode="create"
      />
    </template>
    <template #actions>
      <div class="dialog-actions">
        <RcButton
          type="button"
          variant="secondary"
          @click="close"
        >
          {{ t('generic.cancel') }}
        </RcButton>
        <AsyncButton
          :action-label="asVersion ? t('uitemplate.dialog.saveVersion') : t('uitemplate.dialog.save')"
          @click="save"
        />
      </div>
    </template>
  </Card>
</template>

<style>
.create-template-container {
  &.card-container {
    box-shadow: none;
    border: none !important;
  }

  .card-actions {
    display: flex;
    justify-content: center;
  }

  .input-row {
    display: flex;

    & > .half {
      flex: 0 0 calc(50% - var(--gap));
    }
  }
}

.dialog-actions {
  display: flex;
  gap: var(--gap);
}
</style>
