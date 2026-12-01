<script>
import jsyaml from 'js-yaml';
import Loading from '@shell/components/Loading';
import CruResource from '@shell/components/CruResource';
import YamlEditor, { EDITOR_MODES } from '@shell/components/YamlEditor';
import CreateEditView from '@shell/mixins/create-edit-view';
import { Banner } from '@components/Banner';
import TemplateMerge from '../components/Merge/TemplateMerge.vue';

const TEMPLATE_TYPE = 'toboggan.md.template';

export default {
  name: 'TemplateEdit',

  mixins: [CreateEditView],

  components: {
    Loading, CruResource, YamlEditor, Banner, TemplateMerge
  },

  async fetch() {
    if (this.isEdit) {
      const inStore = this.$store.getters['currentStore'](TEMPLATE_TYPE);

      this.templates = await this.$store.dispatch(`${ inStore }/findAll`, { type: TEMPLATE_TYPE });
    }
  },

  data() {
    return {
      templates: [], errors: [], viewMode: EDITOR_MODES.VIEW_CODE
    };
  },

  computed: {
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
  <div
    v-else-if="isEdit"
    data-testid="template-edit-merge"
  >
    <TemplateMerge
      mode="template"
      :ours="value"
      :ours-spec="value.spec"
      :candidates="templates"
      @saved="saved"
      @cancel="cancel"
    />
  </div>
  <YamlEditor
    v-else-if="isView"
    :value="yaml"
    :editor-mode="viewMode"
    component-testid="template-view-yaml"
  />
  <CruResource
    v-else
    :resource="value"
    :mode="mode"
    :errors="errors"
    :validation-passed="false"
    component-testid="template-create"
    @error="e=>errors=e"
    @cancel="done"
  >
    <Banner
      color="info"
      class="m-0"
      :label="t('uitemplate.merge.createBanner')"
    />
  </CruResource>
</template>
