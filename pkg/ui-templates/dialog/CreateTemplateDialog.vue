<!-- eslint-disable node/no-callback-literal -->
<script>
import NameNsDescription from '@shell/components/form/NameNsDescription';
import AsyncButton from '@shell/components/AsyncButton';
import Banner from '@components/Banner/Banner.vue';
import { Card } from '@components/Card';
import { RcButton } from '@components/RcButton';

export default {
  name: 'CreateTemplateDialog',

  components: {
    NameNsDescription,
    AsyncButton,
    Banner,
    Card,
    RcButton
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
    }
  },

  async fetch() {
    const currentStore = this.$store.getters['currentStore']('toboggan.md.template');

    this.model = await this.$store.dispatch(`${ currentStore }/clone`, { resource: this.uitemplate });
    this.model.cleanForNew();
    this.addDefaultsToNewTemplate();
    if (currentStore === 'management') {
      this.namespaceOverride = await this.$store.dispatch(`${ currentStore }/findAll`, { type: 'namespace' });
    }
  },

  data() {
    return { model: null, namespaceOverride: null };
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
      try {
        await this.model.save();
        // eslint-disable-next-line n/no-callback-literal
        cb(true);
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
      <h4>Create a new Template</h4>
    </template>
    <template #body>
      <Banner
        v-for="err, i in errors"
        :key="i"
        color="error"
      >
        {{ err }}
      </Banner>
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
          :action-label="t('uitemplate.dialog.save')"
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
}

.dialog-actions {
  display: flex;
  gap: var(--gap);
}
</style>
