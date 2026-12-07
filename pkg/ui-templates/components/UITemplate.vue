<script>
import Loading from '@shell/components/Loading';
import CruResource from '@shell/components/CruResource';
import CruResourceFooter from '@shell/components/CruResourceFooter';
import LabeledSelect from '@shell/components/form/LabeledSelect';
import YamlEditor from '@shell/components/YamlEditor';
import AsyncButton from '@shell/components/AsyncButton';
import CreateEditView from '@shell/mixins/create-edit-view';
import { RcButton } from '@components/RcButton';
import { RcSection, RcSectionActions } from '@components/RcSection';
import { Checkbox } from '@components/Form/Checkbox';
import RcCounterBadge from '@components/Pill/RcCounterBadge';
import { BEFORE_SAVE_HOOKS, AFTER_SAVE_HOOKS } from '@shell/mixins/child-hook';

import { Banner } from '@components/Banner';
import jsyaml from 'js-yaml';
import Variables from './Variables/index.vue';
import UITemplateSubResource from './UITemplateSubResource.vue';
import FormSummary from './FormSummary.vue';
import TemplateMerge from './Merge/TemplateMerge.vue';
import OutputDiff from './Merge/OutputDiff.vue';
import { summaryEntries, summaryValues } from '../utils/form-summary';
import { dumpObjects, generateObjects } from '../utils/generate-manifest';
import { fetchExisting, saveObjects } from '../utils/save-objects';
import {
  deepEqual, defaultValues, jsonClone, projectOnto, requestedResourcesFromDefaults, specWithDefaults
} from '../utils/template-merge';
import {
  defaultValuesRef, defaultVersion, parseValuesConfigMap, seriesOf, sortVersions, valuesConfigMap, versionLabel
} from '../utils/template-series';
import { markRaw, toRaw } from 'vue';
import cloneDeep from 'lodash/cloneDeep';
import { needsInputIn } from '../utils/template-variables';
import { ANNOTATIONS } from '../labels-annotations.js';
import { CONFIG_MAP } from '@shell/config/types';
import { DESCRIPTION } from '@shell/config/labels-annotations';

const TEMPLATE_TYPE = 'toboggan.md.template';

let nextInstanceKey = 0;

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
    RcButton,
    RcSection,
    RcSectionActions,
    RcCounterBadge,
    Banner,
    UITemplateSubResource,
    FormSummary,
    TemplateMerge,
    OutputDiff,
    Checkbox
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

    // a resource created from a template; its configmap repopulates the form
    editResource: {
      type:    Object,
      default: null
    },
  },

  async fetch() {
    // if we got to this page, assume user can load templates
    const inStore = this.$store.getters['currentStore'](this.resource);

    this.templates = await this.$store.dispatch(`${ inStore }/findAll`, { type: TEMPLATE_TYPE });

    if (this.editResource) {
      await this.loadEditValues(inStore);
    }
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
      // whether each resource instance starts open, decided when it is first shown so it does not close while filled in
      // not reactive: it is written during render
      instanceOpen:         markRaw(new WeakMap()),
      // the same for each resource's top-level section, keyed by the resource definition
      resourceOpen:         markRaw(new WeakMap()),
      instanceKeys:         markRaw(new WeakMap()),
      // values read from the configmap, applied when the template they were saved with is selected
      pendingValues:        null,
      // namespace and name of the configmap holding the form values
      valuesRef:            null,
      editValuesRef:        null,
      // each field's value when it first received focus, by summary id; the form summary counts changes against it
      // some inputs fill themselves in after loading, e.g. the cloud credential, so a snapshot taken on load would count those as changes
      //
      summaryBaseline:      {},
      // the template and values the edited resources were created with  
      appliedTemplate:      null,
      appliedValues:        null,
      merging:              false,
      // the resources move onto a new template made from the version they were created with  
      rebase:               false,
      mergeOursSpec:        null,
      outputDiff:           null,
      outputDiffLoading:    false,
    };
  },

  watch: {
    // the new template starts from the version the resources were created with, so the version select returns to it  
    rebase(neu) {
      if (neu && this.appliedTemplate) {
        this.selectedTemplate = this.appliedTemplate;
      }
    },

    manifest(neu) {
      if (!neu) {
        this.outputDiff = null;
      }
    },

    selectedTemplate(neu, old) {
      this.manifest = '';

      // editing keeps the baseline of the saved values when another version is selected
      //
      if (!this.isEdit || !old) {
        this.summaryBaseline = {};
      }

      if (this.pendingValues) {
        this.configuredVariables = this.pendingValues.variables;
        this.requestedResources = this.pendingValues.resources;
        this.pendingValues = null;

        return;
      }

      // editing keeps the saved values when another version is selected
      if (this.isEdit && old) {
        const names = (neu?.spec?.resources || []).map((r) => r.name);

        this.requestedResources = Object.keys(this.requestedResources).reduce((all, name) => {
          if (names.includes(name)) {
            all[name] = this.requestedResources[name];
          }

          return all;
        }, {});

        return;
      }

      this.configuredVariables = [];
      this.requestedResources = {};
      this.initializeResourceRequests();
    }
  },

  computed: {
    doneLocationOverride() {
      return this.liveModel.listLocation;
    },

    // the series of the selected template stays listed when its templates do not create this list's type
    availableTemplates() {
      const selectedSeries = this.selectedTemplate ? seriesOf(this.selectedTemplate) : null;

      return this.templates.filter((t) => t.targetTypes.includes(this.resourceType) || seriesOf(t) === selectedSeries);
    },

    seriesOptions() {
      const series = [...new Set(this.availableTemplates.map((t) => seriesOf(t)))];

      return series.sort().map((s) => ({ label: s, value: s }));
    },

    // choosing a series selects its default version
    selectedSeries: {
      get() {
        return this.selectedTemplate ? seriesOf(this.selectedTemplate) : null;
      },
      set(series) {
        this.selectedTemplate = defaultVersion(this.availableTemplates.filter((t) => seriesOf(t) === series));
      }
    },

    versionOptions() {
      const versions = sortVersions(this.availableTemplates.filter((t) => seriesOf(t) === this.selectedSeries));
      const defaultId = defaultVersion(versions)?.id;

      return versions.map((t) => {
        const version = versionLabel(t);
        const duplicate = versions.filter((v) => versionLabel(v) === version).length > 1;
        const label = duplicate ? `${ version } (${ t.id })` : version;

        return { label: t.id === defaultId ? this.t('uitemplate.template.defaultVersion', { version: label }) : label, value: t.id };
      });
    },

    selectedTemplateId: {
      get() {
        return this.selectedTemplate?.id || null;
      },
      set(id) {
        this.selectedTemplate = this.templates.find((t) => t.id === id) || null;
      }
    },

    templateDescription() {
      return this.selectedTemplate?.metadata?.annotations?.[DESCRIPTION] || '';
    },

    valuesRefLabel() {
      return this.valuesRef ? `${ this.valuesRef.namespace }/${ this.valuesRef.name }` : '';
    },

    fieldVisibilityOptions() {
      return [
        { labelKey: 'uitemplate.template.showAll', value: false },
        { labelKey: 'uitemplate.template.hideOptional', value: true },
      ];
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

    summary() {
      if (!this.selectedTemplate) {
        return [];
      }
      const withFallback = this.$store.getters['i18n/withFallback'];
      const labels = {
        section:  (name) => withFallback(`capi.variables.${ name }`, null, name),
        variable: (def) => {
          const label = def?.metadata?.annotations?.[ANNOTATIONS.LABEL] || def.name;

          return withFallback(`capi.variables.${ label }`, null, label);
        },
        resource:  (resource) => this.resourceTitle(resource),
        overrides: this.t('uitemplate.overrides.title'),
      };

      return summaryEntries({
        template:  this.selectedTemplate,
        variables: this.configuredVariables,
        resources: this.requestedResources,
        baseline:  this.summaryBaseline,
        labels,
        t:         (...args) => this.t(...args),
      });
    },
  },

  methods: {
    async loadEditValues(inStore) {
      const annotations = this.editResource.metadata?.annotations || {};
      const valuesId = annotations[ANNOTATIONS.TEMPLATE_VALUES] || '';

      try {
        const configMap = await this.$store.dispatch(`${ inStore }/find`, {
          type: CONFIG_MAP, id: valuesId, opt: { force: true }
        });
        const values = parseValuesConfigMap(configMap);
        const templateId = annotations[ANNOTATIONS.TEMPLATE] || values.templateId;
        const template = this.templates.find((t) => t.id === templateId);

        if (!template) {
          throw new Error(this.t('uitemplate.edit.templateNotFound', { template: templateId }));
        }

        const [namespace, name] = valuesId.split('/');

        this.editValuesRef = { namespace, name };
        this.appliedTemplate = template;
        this.appliedValues = jsonClone(values);
        this.pendingValues = values;
        this.selectedTemplate = template;
      } catch (e) {
        this.errors = [e];
      }
    },

    // every resource records its template and the configmap of form values
    generate() {
      const entries = generateObjects(this.$store, this.selectedTemplate, this.configuredVariables, this.requestedResources);

      if (!entries) {
        this.manifest = '';

        return;
      }

      const ref = this.editValuesRef || defaultValuesRef(entries, this.selectedTemplate, this.resourceType);

      entries.forEach(({ object }) => {
        if (!object) {
          return;
        }
        object.metadata = object.metadata || {};
        object.metadata.annotations = {
          ...(object.metadata.annotations || {}),
          [ANNOTATIONS.TEMPLATE]:        this.selectedTemplate.id,
          [ANNOTATIONS.TEMPLATE_VALUES]: `${ ref.namespace }/${ ref.name }`,
        };
      });

      this.valuesRef = ref;
      this.manifest = dumpObjects(this.$store, entries.map((e) => e.object));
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

      const instance = { overrides: [], variables: [] };

      this.instanceOpen.set(instance, true);
      this.requestedResources[name].push(instance);
    },

    // resourceDefaults values count as defaults
    // a resource variable may be toggled by a global variable, so global values and definitions are included
    instanceExpanded(resource, instance) {
      const key = toRaw(instance);

      if (!this.instanceOpen.has(key)) {
        const byName = (all, v) => ({ ...all, [v.name]: v.value });
        const values = (instance.variables || []).reduce(byName, this.configuredVariables.reduce(byName, {}));
        const definitions = [...(resource.variables || []), ...(this.selectedTemplate?.spec?.variables || [])];

        this.instanceOpen.set(key, needsInputIn(resource.variables, values, definitions));
      }

      return this.instanceOpen.get(key);
    },

    // open when one of its instances starts open
    resourceExpanded(resource) {
      const key = toRaw(resource);

      if (!this.resourceOpen.has(key)) {
        this.resourceOpen.set(key, (this.requestedResources[resource.name] || []).some((r) => this.instanceExpanded(resource, r)));
      }

      return this.resourceOpen.get(key);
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
      const labelArgs = { resource: this.resourceTitle(resource), index: idx + 1 };
      const actions = [];

      if (this.canAdd(resource)) {
        actions.push({
          icon:      'copy',
          ariaLabel: this.t('uitemplate.resource.clone', labelArgs),
          action:    () => this.cloneInstanceOfResource(resource.name, idx)
        });
      }
      if (this.canRemove(resource)) {
        actions.push({
          icon:      'trash',
          ariaLabel: this.t('uitemplate.resource.remove', labelArgs),
          action:    () => this.removeInstanceOfResource(resource.name, idx)
        });
      }

      return actions;
    },

    cloneInstanceOfResource(name, idx) {
      const copy = cloneDeep(toRaw(this.requestedResources[name][idx]));

      this.instanceOpen.set(copy, true);
      this.requestedResources[name].splice(idx + 1, 0, copy);
    },

    // instances are keyed by object, not index, so inserting a copy does not move section state to the next instance
    //
    instanceKey(instance) {
      const key = toRaw(instance);

      if (!this.instanceKeys.has(key)) {
        this.instanceKeys.set(key, nextInstanceKey++);
      }

      return this.instanceKeys.get(key);
    },

    // focus lands before a click or key changes the value, so the value read here is the one before the user's change
    //
    recordSummaryBaseline(e) {
      const id = e.target?.closest?.('[data-summary-id]')?.dataset?.summaryId;

      if (!id || Object.prototype.hasOwnProperty.call(this.summaryBaseline, id)) {
        return;
      }

      this.summaryBaseline[id] = cloneDeep(summaryValues(this.selectedTemplate, this.configuredVariables, this.requestedResources)[id]);
    },

    // hidden optional variables are not rendered, so all fields are shown first
    // the table of contents tree opens every section that contains the field
    //
    async scrollToEntry(id) {
      if (this.hideOptional) {
        this.hideOptional = false;
        await this.$nextTick();
      }

      const el = this.$el.querySelector(`[data-summary-id="${ CSS.escape(id) }"]`);

      if (!el) {
        return;
      }

      const deepest = (entries = []) => {
        const match = entries.find((e) => e.node?.contains?.(el));

        return match ? (deepest(match.children) || match) : null;
      };

      deepest(this.$refs.cru?.accordions)?.scrollTo?.();
      await this.$nextTick();

      // RcSection scrolls its header into view with a smooth scroll that ends after this call, so the field is centred again when that scroll ends
      //
      el.scrollIntoView({ block: 'center' });
      document.addEventListener('scrollend', () => el.scrollIntoView({ block: 'center', behavior: 'smooth' }), { once: true, capture: true });
      el.querySelector('input, textarea, [tabindex]:not([tabindex="-1"])')?.focus({ preventScroll: true });
    },

    setResourceValid(name, e) {
      this.resourceValid[name] = e;
    },

    async saveManifest(cb) {
      try {
        await this.applyHooks(BEFORE_SAVE_HOOKS, this.value);

        const inStore = this.$store.getters['currentStore'](this.resource);

        await saveObjects(this.$store, inStore, jsyaml.loadAll(this.manifest).filter((o) => !!o), { update: this.isEdit });

        // saved separately: without the configmap the resources still exist, only editing with the template is lost
        try {
          const configMap = valuesConfigMap(this.valuesRef, this.selectedTemplate.id, this.configuredVariables, this.requestedResources);

          await saveObjects(this.$store, inStore, [configMap], { update: this.isEdit });
        } catch (e) {
          this.$store.dispatch('growl/warning', {
            title:   this.t('uitemplate.values.notSaved', { configMap: this.valuesRefLabel }),
            message: e?.message || e,
            timeout: 0
          }, { root: true });
        }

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

    startMerge() {
      this.mergeOursSpec = specWithDefaults(this.appliedTemplate.spec, jsonClone(this.configuredVariables), jsonClone(this.requestedResources));
      this.merging = true;
    },

    // the form loads the defaults of the new version, which hold the merged values  
    // two ticks: the selectedTemplate watcher, then the variables form, apply the values  
    // the rebase ends here: the form now shows the new version, and Save moves the resources onto it  
    async mergeSaved(saved) {
      this.pendingValues = { variables: defaultValues(saved.spec), resources: requestedResourcesFromDefaults(saved.spec) };
      this.rebase = false;
      this.selectedTemplate = this.templates.find((t) => t.id === saved.id) || saved;
      this.merging = false;
      await this.$nextTick();
      await this.$nextTick();
      this.generate();
      await this.computeOutputDiff();
    },

    // each new object against the live object, reduced to the keys the template sets  
    // objects the applied version made that the new version does not are kept in the cluster  
    async computeOutputDiff() {
      this.outputDiffLoading = true;
      this.outputDiff = [];

      const inStore = this.$store.getters['currentStore'](this.resource);
      const neu = jsyaml.loadAll(this.manifest || '').filter((o) => !!o);
      const old = (generateObjects(this.$store, this.appliedTemplate, jsonClone(this.appliedValues?.variables || []), jsonClone(this.appliedValues?.resources || {})) || [])
        .map((e) => e.object).filter((o) => !!o);
      const matchKey = (o) => [o.apiVersion, o.kind, o.metadata?.namespace || '', o.metadata?.name].join('|');
      const label = (o) => `${ o.kind } ${ o.metadata?.namespace ? `${ o.metadata.namespace }/` : '' }${ o.metadata?.name }`;
      const entries = [];

      for (const obj of neu) {
        const entry = {
          id: label(obj), status: 'new', orig: '', neu: jsyaml.dump(obj), error: ''
        };

        try {
          const live = await fetchExisting(this.$store, inStore, obj);

          if (live) {
            const projected = projectOnto(jsonClone(live), obj);

            entry.orig = jsyaml.dump(projected);
            entry.status = deepEqual(projected, obj) ? 'unchanged' : 'changed';
          }
        } catch (e) {
          entry.status = 'error';
          entry.error = this.t('uitemplate.merge.output.loadError', { object: entry.id, error: e?.message || e });
        }
        entries.push(entry);
      }

      const neuKeys = new Set(neu.map(matchKey));

      old.filter((o) => !neuKeys.has(matchKey(o))).forEach((o) => {
        const text = jsyaml.dump(o);

        entries.push({
          id: label(o), status: 'kept', orig: text, neu: text, error: ''
        });
      });

      this.outputDiff = entries;
      this.outputDiffLoading = false;
    },

    // the new template or version uses the current form values as its defaults
    saveAsNew(asVersion) {
      this.$store.dispatch('management/promptModal', {
        component:      'CreateTemplateDialog',
        componentProps: {
          uitemplate:            this.selectedTemplate,
          variableConfiguration: this.configuredVariables,
          resourceConfiguration: this.requestedResources,
          doneLocation:          this.doneLocationOverride,
          asVersion,
          onSaved:               asVersion ? (saved) => {
            this.selectedTemplate = this.templates.find((t) => t.id === saved.id) || saved;
          } : null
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
    ref="cru"
    :resource="liveModel"
    :mode="mode"
    :errors="errors"
    :can-yaml="false"
    :show-toc="!manifest && !merging && !!selectedTemplate"
    component-testid="uitemplate"
    @error="e=>errors=e"
    @focusin="recordSummaryBaseline"
  >
    <template v-if="merging">
      <TemplateMerge
        mode="apply"
        :ours="appliedTemplate"
        :ours-spec="mergeOursSpec"
        :candidates="templates"
        :form-values="{ variables: configuredVariables, resources: requestedResources }"
        :apply-name="editResource.metadata.name"
        @saved="mergeSaved"
        @cancel="merging = false"
      />
    </template>

    <template v-else-if="manifest">
      <Banner
        v-if="valuesRef"
        color="info"
        class="m-0 mmb-4"
        :label="t('uitemplate.values.reviewNote', { configMap: valuesRefLabel })"
      />
      <OutputDiff
        v-if="outputDiff"
        class="mmb-4"
        :entries="outputDiff"
        :loading="outputDiffLoading"
      />
      <YamlEditor
        ref="yaml-editor"
        class="yaml-editor"
        :value="manifest"
      />
    </template>

    <template v-else>
      <RcSection
        type="primary"
        mode="with-header"
        :expandable="false"
        :title="t('uitemplate.template.title')"
      >
        <div
          v-if="isEdit && appliedTemplate"
          class="rebase-row"
        >
          <Checkbox
            v-model:value="rebase"
            :label="t('uitemplate.rebase.option')"
            :description="t('uitemplate.rebase.description')"
            data-testid="uitemplate-rebase"
          />
          <RcButton
            v-if="rebase"
            type="button"
            variant="primary"
            data-testid="uitemplate-rebase-create"
            @click="startMerge"
          >
            {{ t('uitemplate.rebase.create') }}
          </RcButton>
        </div>
        <div>
          <div class="input-row">
            <LabeledSelect
              v-model:value="selectedSeries"
              :options="seriesOptions"
              :label="t('uitemplate.template.label')"
              :disabled="isEdit"
              class="half"
            />
            <div
              v-if="selectedTemplate"
              class="half version-row"
            >
              <LabeledSelect
                v-model:value="selectedTemplateId"
                :options="versionOptions"
                :label="t('uitemplate.template.version')"
                :disabled="rebase"
                class="version-select"
              />
            </div>
          </div>
          <p
            v-if="templateDescription"
            class="text-deemphasized mmt-2"
          >
            {{ templateDescription }}
          </p>
        </div>
        <div
          v-if="selectedTemplate"
          class="field-visibility"
          role="group"
          :aria-label="t('uitemplate.template.fieldVisibility')"
        >
          <RcButton
            v-for="opt in fieldVisibilityOptions"
            :key="opt.labelKey"
            type="button"
            :variant="hideOptional === opt.value ? 'primary' : 'secondary'"
            :aria-pressed="hideOptional === opt.value"
            @click="hideOptional = opt.value"
          >
            {{ t(opt.labelKey) }}
          </RcButton>
        </div>
      </RcSection>

      <template v-if="selectedTemplate">
        <!-- GLOBAL VARIABLES -->
        <Variables
          v-model:value="configuredVariables"
          summary-scope="global"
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
          :expanded="resourceExpanded(resource)"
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
            :key="instanceKey(r)"
            type="secondary"
            mode="with-header"
            :expandable="true"
            :expanded="instanceExpanded(resource, r)"
            :title="resource.max !== 1 ? `${ resourceTitle(resource) } ${ i+1 }` : resourceTitle(resource)"
          >
            <template
              v-if="resource.max !== 1 && (canRemove(resource) || canAdd(resource))"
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
              :index="i"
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
            v-if="merging"
            class="footer-actions"
          />
          <div
            v-else-if="manifest"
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
              :action-label="isEdit ? t('uitemplate.footer.save') : t('uitemplate.footer.apply')"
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
              @click="saveAsNew(false)"
            >
              {{ t('uitemplate.footer.saveAsTemplate') }}
            </RcButton>
            <RcButton
              type="button"
              variant="secondary"
              size="large"
              :disabled="!selectedTemplate"
              @click="saveAsNew(true)"
            >
              {{ t('uitemplate.footer.saveAsVersion') }}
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

    <template #toc-footer>
      <FormSummary
        :entries="summary"
        :can-preview="!!selectedTemplate && allVariablesValid"
        @preview="generate"
        @go-to="scrollToEntry"
      />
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

.version-row {
  display: flex;
  align-items: center;
  gap: var(--gap);
}

.version-select {
  flex-grow: 1;
  min-width: 0;
}

// the option, and the button that opens the merge once it is chosen, on one line above the template selects  
.rebase-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--gap-md);
}

// RcButton roots carry this component's scope id, so the scoped selectors reach them
// adjacent buttons share one border and square their inner corners
.field-visibility {
  display: inline-flex;
  align-self: flex-start;

  & > .rc-button:not(:first-child) {
    margin-left: -1px;
    border-top-left-radius: 0;
    border-bottom-left-radius: 0;
  }

  & > .rc-button:not(:last-child) {
    border-top-right-radius: 0;
    border-bottom-right-radius: 0;
  }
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
