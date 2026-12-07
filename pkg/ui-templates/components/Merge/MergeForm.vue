<script>
import { RcSection } from '@components/RcSection';
import Variables from '../Variables/index.vue';
import UITemplateSubResource from '../UITemplateSubResource.vue';
import { deepEqual, jsonClone } from '../../utils/template-merge';

// the form of the merged version  
// a variable value changed here is emitted, and becomes that variable's default in the new version  
// values of resources and their variables are a preview: they are not saved with the version  
export default {
  name: 'MergeForm',

  emits: ['update:variable', 'update:values'],

  components: {
    RcSection, Variables, UITemplateSubResource
  },

  props: {
    // { metadata, spec } of the merged version  
    uitemplate: {
      type:     Object,
      required: true
    },
    variables: {
      type:    Array,
      default: () => []
    },
    resources: {
      type:    Object,
      default: () => ({})
    },
  },

  data() {
    return {
      configuredVariables: jsonClone(this.variables) || [],
      requestedResources:  jsonClone(this.resources) || {},
      // the values the merge last knew of; only a value that differs from them is a change made in the form  
      synced:              jsonClone(this.variables) || [],
    };
  },

  watch: {
    // every value in the form, for the preview of the objects the new version would create with them  
    values: {
      deep:      true,
      immediate: true,
      handler(neu) {
        this.$emit('update:values', jsonClone(neu));
      },
    },

    configuredVariables: {
      deep: true,
      handler(neu) {
        neu.forEach(({ name, value }) => {
          if (!deepEqual(this.synced.find((v) => v.name === name)?.value, value)) {
            this.$emit('update:variable', name, jsonClone(value));
          }
        });
        this.synced = jsonClone(neu);
      },
    },

    // an icon that switches a variable to another version changes its default; the form shows the new value  
    variables: {
      deep: true,
      handler(neu, old) {
        neu.forEach(({ name, value }) => {
          if (deepEqual((old || []).find((v) => v.name === name)?.value, value)) {
            return;
          }
          [this.configuredVariables, this.synced].forEach((list) => {
            const entry = list.find((v) => v.name === name);

            if (entry) {
              entry.value = jsonClone(value);
            } else {
              list.push({ name, value: jsonClone(value) });
            }
          });
        });
      },
    },

    addableResources: {
      handler() {
        this.addMissingInstances();
      },
      immediate: true
    },
  },

  computed: {
    values() {
      return { variables: this.configuredVariables, resources: this.requestedResources };
    },

    addableResources() {
      return (this.uitemplate.spec?.resources || []).filter((r) => r.variables?.length || r.overrides?.length);
    },
  },

  methods: {
    // a resource without defaults gets one instance, so its variables are shown  
    addMissingInstances() {
      this.addableResources.forEach((r) => {
        if (!this.requestedResources[r.name]?.length) {
          this.requestedResources[r.name] = [{ overrides: [], variables: [] }];
        }
      });
    },

    resourceTitle(resource) {
      return this.$store.getters['i18n/withFallback'](`uitemplate.resourceName.${ resource.name }`, null, resource.name);
    },
  },
};
</script>

<template>
  <div
    class="merge-form"
    data-testid="template-merge-form"
  >
    <Variables
      v-model:value="configuredVariables"
      :uitemplate="uitemplate"
      :global-variables="configuredVariables"
      :resource-configuration="requestedResources"
    />
    <RcSection
      v-for="resource in addableResources"
      :key="resource.name"
      type="primary"
      mode="with-header"
      :expandable="true"
      :expanded="true"
      :title="resourceTitle(resource)"
    >
      <RcSection
        v-for="r, i in requestedResources[resource.name]"
        :key="i"
        type="secondary"
        mode="with-header"
        :expandable="true"
        :expanded="i === 0"
        :title="resource.max !== 1 ? `${ resourceTitle(resource) } ${ i+1 }` : resourceTitle(resource)"
      >
        <UITemplateSubResource
          v-model:overrides="r.overrides"
          v-model:resource-variables="r.variables"
          :resource-name="resource.name"
          :index="i"
          :resource-configuration="requestedResources"
          :selected-template="uitemplate"
          :global-variables="configuredVariables"
        />
      </RcSection>
    </RcSection>
  </div>
</template>

<style lang="scss" scoped>
.merge-form {
  display: flex;
  flex-direction: column;
  gap: var(--gap-md);
}
</style>
