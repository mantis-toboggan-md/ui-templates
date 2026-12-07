<script>
import YamlEditor, { EDITOR_MODES } from '@shell/components/YamlEditor';

// the objects the version being merged would create with the values filled in, opened in the slide-in panel  
// the panel renders outside TemplateMerge, so the yaml is read through a function of TemplateMerge  
export default {
  name: 'MergeOutput',

  components: { YamlEditor },

  props: {
    // () => the generated yaml  
    yaml: {
      type:     Function,
      required: true
    },
  },

  data() {
    return { viewMode: EDITOR_MODES.VIEW_CODE };
  },

  computed: {
    current() {
      return this.yaml();
    },
  },

  // YamlEditor reads its value prop only on mount, so a mounted editor is updated through updateValue  
  watch: {
    current(neu) {
      this.$refs.editor?.updateValue(neu);
    },
  },
};
</script>

<template>
  <div
    class="merge-output"
    data-testid="merge-output"
  >
    <p
      v-if="!current"
      class="text-deemphasized"
    >
      {{ t('uitemplate.merge.previewOutputEmpty') }}
    </p>
    <YamlEditor
      v-else
      ref="editor"
      :value="current"
      :editor-mode="viewMode"
      component-testid="merge-output-yaml"
    />
  </div>
</template>

<style lang="scss" scoped>
.merge-output {
  padding: var(--gap-md);
}
</style>
