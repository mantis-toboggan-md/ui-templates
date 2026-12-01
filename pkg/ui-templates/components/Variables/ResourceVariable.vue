<script>
import { mapGetters } from 'vuex';
import LabeledSelect from '@shell/components/form/LabeledSelect';
import { _CREATE } from '@shell/config/query-params';
import { NAMESPACE } from '@shell/config/types';

export default {
  name: 'ResourceVariableInput',

  props: {
    // resource type to search for
    resourceType: {
      type:     String,
      required: true
    },

    label: {
      type:    String,
      default: null
    },
    value: {
      type:    Object,
      default: () => {
        return { name: '' };
      }
    },
    // validation rules
    // will be passed directly to a labeledselect w/ resource ID as value
    rules: {
      type:    Array,
      default: () => {
        return [];
      }
    },

    mode: {
      type:    String,
      default: _CREATE
    },

    // if it exists already, default to the cluster's namespace in the namespace dropdown
    clusterNamespace: {
      type:    String,
      default: ''
    },
  },

  emits: ['update:value', 'validationPassed'],

  components: { LabeledSelect },

  created() {
    this.fetchResource(this.clusterNamespace);
  },

  data() {
    return {
      // spinner on resource input when querying by ns
      loading:  false,
      resource: []
    };
  },

  methods: {
    async fetchResource(ns) {
      this.loading = true;
      const opt = {};

      if (this.namespaced) {
        opt.namespaced = ns;
      }
      try {
        this.resource = await this.$store.dispatch(`${ this.inStore }/findAll`, { type: this.resourceType, opt });
      } catch (err) {
        console.error(err);
      }
      this.loading = false;
    },

    update(name = '') {
      const out = { name };

      if (this.namespaced) {
        out.namespace = this.namespace;
      }

      this.$emit('update:value', out);
    },
  },

  computed: {
    ...mapGetters(['currentCluster']),

    // inside a cluster the picker lists that cluster's resources; global pages use the local cluster
    //  
    inStore() {
      return this.currentCluster ? 'cluster' : 'management';
    },

    namespaced() {
      const schema = this.$store.getters[`${ this.inStore }/schemaFor`](this.resourceType);

      return !!schema && schema?.attributes?.namespaced;
    },

    namespaces() {
      return this.$store.getters[`${ this.inStore }/all`](NAMESPACE);
    },

    resourceNames() {
      return this.resource.map((r) => r?.metadata?.name || r.id);
    },

    name: {
      get() {
        return this.value?.name || '';
      },
      set(neu) {
        const out = { name: neu };

        if (this.namespaced) {
          out.namespace = this.namespace;
        }

        this.$emit('update:value', out);
      }
    },

    namespace: {
      get() {
        return this.value?.namespace || this.clusterNamespace || '';
      },
      set(neu) {
        const out = { namespace: neu, name: this.name };

        this.$emit('update:value', out);
        // check if ns from list or user entered value
        if (this.namespaces.find((n) => n.id === neu)) {
          this.fetchResource(neu);
        }
      }
    },
  }
};
</script>

<template>
  <div class="input-row">
    <LabeledSelect
      v-if="namespaced"
      label-key="tableHeaders.namespace"
      :mode="mode"
      :value="namespace"
      option-label="id"
      :options="namespaces || []"
      searchable
      taggable
      :rules="rules"
      @selecting="e=>namespace=e?.id"
    />
    <LabeledSelect
      :value="name"
      :class="{half: !namespaced}"
      :loading="loading"
      label-key="tableHeaders.name"
      :options="resourceNames || []"
      :mode="mode"
      taggable
      searchable
      :rules="rules"
      @selecting="e=>name=e"
    />
  </div>
</template>

<style lang="scss" scoped>
// @rancher/shell 3.0.15-rc.4 has no global .input-row rule
.input-row {
  display: flex;
  align-items: flex-start;
  gap: var(--gap-md);

  & > * {
    flex-grow: 1;
    flex-basis: 50%;
  }

  & > .half {
    flex-grow: 0;
    flex-basis: calc(50% - var(--gap));
    min-width: 0;
  }
}
</style>
