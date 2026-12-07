<script>
import jsyaml from 'js-yaml';
import Loading from '@shell/components/Loading';
import YamlEditor, { EDITOR_MODES } from '@shell/components/YamlEditor';
import CreateEditView from '@shell/mixins/create-edit-view';
import { Banner } from '@components/Banner';
import TemplateMerge from '../components/Merge/TemplateMerge.vue';

const TEMPLATE_TYPE = 'toboggan.md.template';

export default {
  name: 'TemplateEdit',

  mixins: [CreateEditView],

  components: {
    Loading, YamlEditor, Banner, TemplateMerge
  },

  async fetch() {
    if (!this.isView) {
      const inStore = this.$store.getters['currentStore'](TEMPLATE_TYPE);

      this.templates = await this.$store.dispatch(`${ inStore }/findAll`, { type: TEMPLATE_TYPE });
    }
  },

  // templates are immutable, so create and edit both make a new version with the merge view  
  // edit starts from the template edited as yours; create starts with no yours  
  data() {
    return {
      templates: [], viewMode: EDITOR_MODES.VIEW_CODE, oursId: this.isEdit ? this.value.id : null
    };
  },

  computed: {
    ours() {
      return this.templates.find((t) => t.id === this.oursId) || null;
    },

    yaml() {
      const {
        apiVersion, kind, metadata, spec
      } = this.value || {};

      return jsyaml.dump(JSON.parse(JSON.stringify({
        apiVersion, kind, metadata, spec
      })));
    },
  },

  methods: {
    saved(model) {
      this.$router.replace(model.detailLocation);
    },

    cancel() {
      this.$router.replace(this.value.listLocation);
    },
  },
};
</script>

<template>
  <Loading v-if="$fetchState.pending" />
  <YamlEditor
    v-else-if="isView"
    :value="yaml"
    :editor-mode="viewMode"
    component-testid="template-view-yaml"
  />
  <div
    v-else
    data-testid="template-edit-merge"
  >
    <!-- a first template has nothing to start from; it is imported as yaml   -->
    <Banner
      v-if="!templates.length"
      color="info"
      class="m-0"
      :label="t('uitemplate.merge.createBanner')"
      data-testid="template-create-none"
    />
    <!-- yours decides the series, the versions and the rows, so the merge starts over when it changes   -->
    <TemplateMerge
      v-else
      :key="oursId || 'none'"
      mode="template"
      :ours="ours"
      :ours-spec="ours ? ours.spec : null"
      :ours-options="templates"
      :candidates="templates"
      @update:ours="oursId = $event"
      @saved="saved"
      @cancel="cancel"
    />
  </div>
</template>
