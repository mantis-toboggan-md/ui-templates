<script>
import Loading from '@shell/components/Loading';
import CruResource from '@shell/components/CruResource';
import CruResourceFooter from '@shell/components/CruResourceFooter';
import LabeledSelect from '@shell/components/form/LabeledSelect';
import YamlEditor from '@shell/components/YamlEditor';
import AsyncButton from '@shell/components/AsyncButton';
import CreateEditView from '@shell/mixins/create-edit-view';
import ToggleSwitch from '@components/Form/ToggleSwitch/ToggleSwitch.vue';
import { RcButton } from '@components/RcButton';
import { RcSection, RcSectionActions } from '@components/RcSection';
import RcCounterBadge from '@components/Pill/RcCounterBadge';
import { BEFORE_SAVE_HOOKS, AFTER_SAVE_HOOKS } from '@shell/mixins/child-hook';

import Variables from './Variables/index.vue';
import UITemplateSubResource from './UITemplateSubResource.vue';
import { generateManifest } from '../utils/generate-manifest';
import { MANAGEMENT } from '@shell/config/types';

export default {
  name: 'UITemplate',

  mixins: [CreateEditView],

  components: {
    Variables,
    Loading,
    CruResource,
    CruResourceFooter,
    LabeledSelect,
    YamlEditor,
    AsyncButton,
    ToggleSwitch,
    RcButton,
    RcSection,
    RcSectionActions,
    RcCounterBadge,
    UITemplateSubResource
  },

  props: {
    resourceType: {
      type:    String,
      default: ''
    },

    // used to return to the same list view this creation process was initialized from
    liveModel: {
      type:    Object,
      default: () => {
        return {};
      }
    },
  },

  async fetch() {
    // if we got to this page, assume user can load templates
    const inStore = this.$store.getters['currentStore'](this.resource);

    this.templates = await this.$store.dispatch(`${ inStore }/findAll`, { type: 'toboggan.md.template' });
  },

  data() {
    return {
      errors:               [],
      templates:            [],
      selectedTemplate:     null,
      configuredVariables:  [],
      requestedResources:   {},
      globalVariablesValid: false,
      resourceValid:        {},
      manifest:             '',
      hideOptional:         false,
    };
  },

  watch: {
    selectedTemplate() {
      this.configuredVariables = [];
      this.requestedResources = {};
      this.manifest = '';
      this.initializeResourceRequests();
    }
  },

  computed: {
    doneLocationOverride() {
      return this.liveModel.listLocation;
    },

    availableTemplates() {
      return this.templates.filter((t) => t.targetTypes.includes(this.resourceType));
    },

    addableResources() {
      if (!this.selectedTemplate) {
        return [];
      }

      // return (this.selectedTemplate.spec?.resources || []).filter((r) => r.max && r.max > r.min);
      return (this.selectedTemplate.spec?.resources || []).filter((r) => r.variables?.length || r.overrides?.length);
    },

    allVariablesValid() {
      return this.globalVariablesValid && !Object.keys(this.resourceValid).find((k) => !this.resourceValid[k]);
    },
  },

  methods: {
    generate() {
      this.manifest = generateManifest(this.$store, this.selectedTemplate, this.configuredVariables, this.requestedResources);
    },

    initializeResourceRequests() {
      const resourceDefaults = this.selectedTemplate?.spec?.resourceDefaults || [];

      resourceDefaults.forEach((r) => {
        if (!this.requestedResources[r.name]) {
          this.requestedResources[r.name] = [];
        }
        this.requestedResources[r.name].push({ overrides: r.overrides || [], variables: r.variables || [] });
      });
    },

    addInstanceOfResource(name) {
      if (!this.requestedResources[name]) {
        this.requestedResources[name] = [];
      }

      this.requestedResources[name].push({ overrides: [], variables: [] });
    },

    removeInstanceOfResource(name, idx) {
      this.requestedResources[name].splice(idx, 1);
    },

    resourceTitle(resource) {
      return this.$store.getters['i18n/withFallback'](`uitemplate.resourceName.${ resource.name }`, null, resource.name);
    },

    instanceCount(resource) {
      return (this.requestedResources[resource.name] || []).length;
    },

    canAdd(resource) {
      return resource.max === undefined || this.instanceCount(resource) < resource.max;
    },

    canRemove(resource) {
      return this.instanceCount(resource) > (resource.min || 0);
    },

    instanceActions(resource, idx) {
      if (!this.canRemove(resource)) {
        return [];
      }

      return [{
        icon:      'trash',
        ariaLabel: this.t('uitemplate.resource.remove', { resource: this.resourceTitle(resource), index: idx + 1 }),
        action:    () => this.removeInstanceOfResource(resource.name, idx)
      }];
    },

    setResourceValid(name, e) {
      this.resourceValid[name] = e;
    },

    async saveManifest(cb) {
      try {
        await this.applyHooks(BEFORE_SAVE_HOOKS, this.value);

        let currentCluster = this.$store.getters['currentCluster'];

        if (!currentCluster) {
          currentCluster = await this.$store.dispatch('management/find', { type: MANAGEMENT.CLUSTER, id: 'local' });
        }

        await currentCluster.doAction('apply', { yaml: this.manifest });

        // eslint-disable-next-line n/no-callback-literal
        cb(true);
        await this.applyHooks(AFTER_SAVE_HOOKS, this.value);
        this.done();
      } catch (e) {
        this.errors = [e];
        // eslint-disable-next-line n/no-callback-literal
        cb(false);
      }
    },

    createNewTemplate() {
      this.$store.dispatch('management/promptModal', {
        component:      'CreateTemplateDialog',
        componentProps: {
          uitemplate:            this.selectedTemplate,
          variableConfiguration: this.configuredVariables,
          resourceConfiguration: this.requestedResources,
          doneLocation:          this.doneLocationOverride
        }
      });
    },
  }
};

</script>

<template>
  <Loading v-if="$fetchState.pending" />
  <CruResource
    v-else
    :resource="liveModel"
    :mode="mode"
    :errors="errors"
    :can-yaml="false"
    :show-toc="!manifest && !!selectedTemplate"
    component-testid="uitemplate"
    @error="e=>errors=e"
  >
    <YamlEditor
      v-if="manifest"
      ref="yaml-editor"
      class="yaml-editor"
      :value="manifest"
    />

    <template v-else>
      <RcSection
        type="primary"
        mode="with-header"
        :expandable="false"
        :title="t('uitemplate.template.title')"
      >
        <div class="input-row">
          <LabeledSelect
            v-model:value="selectedTemplate"
            option-label="id"
            :options="availableTemplates"
            :label="t('uitemplate.template.label')"
            class="half"
          />
        </div>
        <ToggleSwitch
          v-if="selectedTemplate"
          v-model:value="hideOptional"
          :on-label="t('uitemplate.template.hideOptional')"
        />
      </RcSection>

      <template v-if="selectedTemplate">
        <!-- GLOBAL VARIABLES -->
        <Variables
          v-model:value="configuredVariables"
          :register-before-hook="registerBeforeHook"
          :register-after-hook="registerAfterHook"
          :uitemplate="selectedTemplate"
          :global-variables="configuredVariables"
          :resource-configuration="requestedResources"
          :hide-optional="hideOptional"
          @validation-passed="e=>globalVariablesValid=e"
        />

        <!-- INDIVIDUAL RESOURCES POTENTIALLY WITH VARIABLES -->
        <RcSection
          v-for="resource in addableResources"
          :key="resource.name"
          type="primary"
          mode="with-header"
          :expandable="true"
          :title="resourceTitle(resource)"
        >
          <template
            v-if="resource.max !== 1"
            #counter
          >
            <RcCounterBadge
              :count="instanceCount(resource)"
              type="inactive"
            />
          </template>
          <RcSection
            v-for="r, i in requestedResources[resource.name]"
            :key="i"
            type="secondary"
            mode="with-header"
            :expandable="true"
            :title="resource.max !== 1 ? `${ resourceTitle(resource) } ${ i+1 }` : resourceTitle(resource)"
          >
            <template
              v-if="resource.max !== 1 && canRemove(resource)"
              #actions
            >
              <RcSectionActions :actions="instanceActions(resource, i)" />
            </template>
            <UITemplateSubResource
              v-model:overrides="r.overrides"
              v-model:resource-variables="r.variables"
              :register-before-hook="registerBeforeHook"
              :register-after-hook="registerAfterHook"
              :resource-name="resource.name"
              :resource-configuration="requestedResources"
              :selected-template="selectedTemplate"
              :global-variables="configuredVariables"
              :hide-optional="hideOptional"
              @validation-passed="e=>setResourceValid(resource.name, e)"
            />
          </RcSection>
          <div v-if="resource.max !== 1">
            <RcButton
              type="button"
              variant="secondary"
              left-icon="plus"
              :disabled="!canAdd(resource)"
              @click="addInstanceOfResource(resource.name)"
            >
              {{ t('uitemplate.resource.add', { resource: resourceTitle(resource) }) }}
            </RcButton>
          </div>
        </RcSection>
      </template>
    </template>

    <template #form-footer>
      <CruResourceFooter
        class="cru__footer template-footer"
        :mode="mode"
        component-testid="uitemplate-footer"
        @cancel-confirmed="done"
      >
        <template #default>
          <div
            v-if="manifest"
            class="footer-actions"
          >
            <RcButton
              type="button"
              variant="secondary"
              size="large"
              @click="manifest=''"
            >
              {{ t('uitemplate.footer.back') }}
            </RcButton>
            <AsyncButton
              :action-label="t('uitemplate.footer.apply')"
              @click="saveManifest"
            />
          </div>
          <div
            v-else
            class="footer-actions"
          >
            <RcButton
              type="button"
              variant="secondary"
              size="large"
              :disabled="!selectedTemplate"
              @click="createNewTemplate"
            >
              {{ t('uitemplate.footer.saveAsTemplate') }}
            </RcButton>
            <RcButton
              type="button"
              variant="primary"
              size="large"
              :disabled="!selectedTemplate || !allVariablesValid"
              @click="generate"
            >
              {{ t('uitemplate.footer.review') }}
            </RcButton>
          </div>
        </template>
      </CruResourceFooter>
    </template>
  </CruResource>
</template>

<style lang="scss" scoped>
// CruResource styles .cru__footer with scoped css, which does not reach a footer passed through #form-footer
.template-footer {
  position: sticky;
  right: 0;
  bottom: 0;
  height: $footer-height;
  box-sizing: border-box;
  margin: 0 (-$space-m) (-$space-m);
  padding: $space-s $space-m;
  background-color: var(--header-bg);
  border-top: var(--header-border-size) solid var(--header-border);

  // the table of contents makes the form a grid; without this the footer is auto-placed into the first empty cell
  grid-column: content / 3;
  grid-row: footer;
}

.footer-actions {
  display: flex;
  gap: var(--gap);
}

// @rancher/shell 3.0.15-rc.4 has no global .input-row rule
.input-row {
  display: flex;
  align-items: flex-start;
  gap: var(--gap-md);
  align-self: stretch;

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
