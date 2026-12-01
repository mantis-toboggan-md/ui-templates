<script>
import Variable from '../Variables/Variable.vue';

export default {
  name: 'MergePreview',

  components: { Variable },

  props: {
    variable: {
      type:     Object,
      required: true
    },
    value: {
      type:    [String, Object, Boolean, Array, Number],
      default: null
    },
    allDefinitions: {
      type:    Array,
      default: () => []
    },
    globalVariables: {
      type:    Array,
      default: () => []
    },
    uitemplate: {
      type:    Object,
      default: () => ({})
    },
    resourceConfiguration: {
      type:    Object,
      default: () => ({})
    },
  },

  data() {
    return { current: this.value, failed: false };
  },

  watch: {
    value(neu) {
      this.current = neu;
    },
    variable() {
      this.failed = false;
    }
  },

  // a custom formatter may throw outside a form TODO nb review
  errorCaptured() {
    this.failed = true;

    return false;
  },
};
</script>

<template>
  <p
    v-if="failed"
    class="text-deemphasized"
    data-testid="merge-preview-unavailable"
  >
    {{ t('uitemplate.merge.previewUnavailable') }}
  </p>
  <div
    v-else
    class="merge-preview"
    data-testid="merge-preview"
  >
    <Variable
      :variable="variable"
      :value="current"
      :all-variables="globalVariables"
      :all-definitions="allDefinitions"
      :global-variables="globalVariables"
      :uitemplate="uitemplate"
      :resource-configuration="resourceConfiguration"
      mode="create"
      @update:value="e=>current=e"
    />
  </div>
</template>

<style lang="scss" scoped>
.merge-preview {
  max-width: 50%;
}
</style>
