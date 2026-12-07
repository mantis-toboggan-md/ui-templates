<!-- eslint-disable @typescript-eslint/no-empty-function -->
<script>
import { toRaw } from 'vue';
import { mapGetters } from 'vuex';
// import throttle from 'lodash/throttle';

import Variable from './Variable.vue';
import { ANNOTATIONS } from '../../labels-annotations.js';
import { RcSection } from '@components/RcSection';
import { RcContentGroup } from '@components/Layout';
import { _CREATE } from '@shell/config/query-params';
import { isDefined, variableErrors } from '../../utils/validators';
import { needsInputIn, toggledByNames, VARIABLE_WRAPPER } from '../../utils/template-variables';

const MISC_GROUP = 'misc';

// renders its slot unchanged, for variables that get no wrapper  
const PassThrough = (_, { slots }) => slots.default?.();

export default {
  name: 'UITemplateVariables',

  components: {
    Variable, RcSection, RcContentGroup, PassThrough
  },

  inject: { variableWrapper: { from: VARIABLE_WRAPPER, default: null } },
  // error is emitted when an error occurs parsing or generating yaml. validation-passed corresponds to validation defined in the uitemplate spec
  emits:  ['validation-passed', 'update:value', 'update-variables', 'error'],

  props: {
    // toboggan.md.template resource
    uitemplate: {
      type:    Object,
      default: () => {
        return {};
      }
    },

    // array of variable values -- definitions are contained in uitemplate
    value: {
      type:    Array,
      default: () => {
        return [];
      }
    },

    hideOptional: {
      type:    Boolean,
      default: false
    },

    hidePopulated: {
      type:    Boolean,
      default: false
    },

    // if defined, used to show a subset of variables that can be set on an individual-resource level
    resourceScope: {
      type:    String,
      default: ''
    },

    // if defined, used to show global variables that can be overriden
    resourceOverride: {
      type:    String,
      default: ''
    },

    // used in resource-scoped context to display the global value as a placeholder
    globalVariables: {
      type:    Array,
      default: () => []
    },

    resourceConfiguration: {
      type:    Object,
      default: () => {
        return {};
      }
    },

    section: {
      type:    String,
      default: ''
    },

    // prefix of each variable's data-summary-id, see utils/form-summary.js
    //
    summaryScope: {
      type:    String,
      default: ''
    },


    clusterNamespace: {
      type:    String,
      default: ''
    },

    mode: {
      type:    String,
      default: _CREATE
    },

    registerBeforeHook: {
      type:    Function,
      default: () => {}
    },

    registerAfterHook: {
      type:    Function,
      default: () => {}
    }

  },

  data() {
    return { errorCount: 0, attentionSnapshot: null };
  },

  watch: {
    // children only report when invalid, so a form that is valid on mount needs the initial state emitted
    errorCount: {
      handler(neu) {
        this.$emit('validation-passed', !neu);
      },
      immediate: true
    },

    variableDefinitions(neu, old) {
      this.updateVariableDefaults(neu, old);
    },

    // defaults are applied by the parent after created(), so the snapshot waits a tick
    hideOptional: {
      handler(neu) {
        this.attentionSnapshot = null;
        if (neu) {
          this.$nextTick(() => {
            this.attentionSnapshot = this.namesNeedingAttention();
          });
        }
      },
      immediate: true
    },
  },

  created() {
    // whether each section and group starts open, decided when it is first shown
    // RcSection follows its expanded prop, so a section would close when a switch inside it is turned off
    // not reactive: written during render
    this.sectionOpen = new WeakMap();
    this.groupOpen = new WeakMap();
    // if (!this.isResourceScoped) {
    this.updateVariableDefaults(this.variableDefinitions, []);
    // }
  },

  computed: {
    ...mapGetters({ withFallback: 'i18n/withFallback', t: 'i18n/t' }),

    // this.value is all variable values for the cluster
    // ownedVariables are the subset of those variables that this instance of CCVariables controls
    ownedVariables() {
      return this.value.filter((v) => this.ownedVariableNames.includes(v.name));
    },

    // is  the component being used for top  level variables or resource overrides?
    isResourceScoped() {
      return !!this.resourceScope;
    },

    resourceScopedVariableDefinitions() {
      const resourceDef = (this.uitemplate?.spec?.resources || []).find((r) => r.name === this.resourceScope);

      return resourceDef.variables || [];
    },

    globalVariableDefinitions() {
      return this.uitemplate?.spec?.variables || [];
    },

    // if not machine scoped, scope using section prop
    // if neither machine scoped nor section scoped show all variables that are not section scoped
    variableDefinitions() {
      // const globalVariableDefinitions = this.uitemplate?.spec?.variables || [];
      let out = [];

      if (!this.isResourceScoped) {
        // variables with annotation matching this section
        if (this.section) {
          out = this.globalVariableDefinitions.filter((v) => (v?.metadata?.annotations?.[ANNOTATIONS.SECTION] || '').toLowerCase() === this.section);
        } else {
          out = this.globalVariableDefinitions;
        }
      } else if (this.resourceOverride) {
        out = [...this.globalVariableDefinitions.filter((v) => this.resourceVariableOverrideNames.includes(v.name))];
      } else {
        out = this.resourceScopedVariableDefinitions;
      }

      return out;
    },

    /**
     * names of the variables shown while hideOptional is on, or null when every variable is shown
     * fields that needed input when hiding started stay visible while they are filled in, so they do not vanish while typing
     * fields in error are always shown, with the toggles that show them
     */
    shownWhileHiding() {
      if (!this.hideOptional) {
        return null;
      }
      const names = new Set(this.attentionSnapshot || this.namesNeedingAttention());

      this.variableDefinitions.forEach((def) => {
        if (this.isRendered(def) && this.errorsFor(def).length) {
          names.add(def.name);
        }
      });
      this.variableDefinitions.forEach((def) => {
        if (names.has(def.name)) {
          toggledByNames(def).forEach((toggle) => names.add(toggle));
        }
      });

      return names;
    },

    // group variables by section
    // if this component has a section prop defined, this will return
    // {misc: [], [this.section]: <this sections variables>[]}
    sectionedVariableDefinitions() {
      const out = { };

      this.variableDefinitions.forEach((spec) => {
        const section = spec?.metadata?.annotations?.[ANNOTATIONS.SECTION] || 'General';

        if (!out[section]) {
          out[section] = [spec];
        } else {
          out[section].push(spec);
        }
      });

      return out;
    },

    // use variable metadata to add vars to groups
    // if machine scoped, ignore sections
    groupedVariableDefinitions() {
      const out = { };
      const startWith = this.resourceOverride ? { misc: this.variableDefinitions } : this.sectionedVariableDefinitions;
      // let startWith = this.sectionedVariableDefinitions;

      // if (this.isResourceScoped) {
      //   startWith = { misc: this.resourceScopedVariableDefinitions, overrides: this.globalVariableDefinitions.filter((v) => this.resourceVariableOverrideNames.includes(v.name)) };
      // }

      for (const section in startWith) {
        const grouped = { };

        startWith[section].forEach((spec) => {
          const group = spec?.metadata?.annotations?.[ANNOTATIONS.GROUP] || MISC_GROUP;

          if (!grouped[group]) {
            grouped[group] = [spec];
          } else {
            grouped[group].push(spec);
          }
        });

        out[section] = grouped;
      }

      return out;
    },

    // an instance of CCVariables may display only a subset of cluster class' variables
    // if it is section scoped
    // if it is machine scoped
    ownedVariableNames() {
      const out = [];

      Object.keys(this.groupedVariableDefinitions || {}).forEach((s) => {
        Object.keys(this.groupedVariableDefinitions[s] || {}).forEach((g) => {
          const group = this.groupedVariableDefinitions[s][g] || [];

          if (group.length) {
            out.push(...group.map((v) => v.name));
          }
        });
      });

      return out;
    },

    /**
     * sections, then groups, then runs of variables
     * a run is a sequence of adjacent variables shown by the same toggled-by variables
     */
    // groups with nothing rendered, and sections with no groups, are left out
    layout() {
      return Object.keys(this.groupedVariableDefinitions || {}).map((sectionName) => {
        const groups = this.groupedVariableDefinitions[sectionName] || {};

        return {
          name:     sectionName,
          title:    this.withFallback(`capi.variables.${ sectionName }`, null, sectionName),
          expanded: !this.resourceOverride && this.startsOpen(this.sectionOpen, Object.values(groups).flat()),
          groups:   Object.keys(groups).map((groupName) => ({
            name:     groupName,
            title:    groupName === MISC_GROUP ? '' : groupName,
            // override inputs fall back to the global value, so they are never required
            expanded: !this.resourceOverride && this.startsOpen(this.groupOpen, groups[groupName]),
            runs:     this.runsFor((groups[groupName] || []).filter((def) => !this.shownWhileHiding || this.shownWhileHiding.has(def.name)))
          })).filter((group) => group.runs.some((run) => !run.toggles.length || this.isToggledOn(run.toggles)))
        };
      }).filter((section) => section.groups.length);
    },

    // global variables get one primary section per toboggan.md/section; resource-scoped variables sit in the resource's section
    sectionWrapper() {
      if (!this.isResourceScoped) {
        return { is: 'RcSection', primary: true };
      }
      if (this.resourceOverride) {
        return { is: 'RcSection', primary: false };
      }

      return { is: 'RcContentGroup' };
    },

    resourceVariableOverrideNames() {
      if (!this.resourceOverride) {
        return [];
      }
      const def = (this.uitemplate?.spec?.resources || []).find((r) => r.name === this.resourceOverride);

      return def?.overrides || [];
    },

  },

  methods: {
    /**
     * whether a section or group starts open, cached in cache by its first variable
     * a section and its first group share a first variable, so each kind has its own cache
     * variables may be toggled by variables outside the block, including global variables in a resource scope
     */
    startsOpen(cache, defs = []) {
      const key = toRaw(defs[0]);

      if (!key) {
        return false;
      }
      if (!cache.has(key)) {
        const byName = (all, v) => ({ ...all, [v.name]: v.value });
        const values = (this.value || []).reduce(byName, (this.globalVariables || []).reduce(byName, {}));
        const definitions = [...this.variableDefinitions, ...(this.uitemplate?.spec?.variables || [])];

        // a block holding a wrapped variable starts open, so the wrapper is seen  
        cache.set(key, needsInputIn(defs, values, definitions) || defs.some((def) => this.wrapperFor(def).is !== 'PassThrough'));
      }

      return cache.get(key);
    },

    runsFor(defs = []) {
      return defs.reduce((runs, def) => {
        const toggles = toggledByNames(def);
        const key = toggles.join(',');
        const last = runs[runs.length - 1];

        if (last && last.key === key) {
          last.defs.push(def);
        } else {
          runs.push({
            key, toggles, defs: [def]
          });
        }

        return runs;
      }, []);
    },

    isToggledOn(toggles = []) {
      return toggles.every((name) => !!(this.value || []).find((v) => v.name === name)?.value);
    },

    // a variable whose toggles are off is not rendered, so it cannot need input
    isRendered(def) {
      const toggles = toggledByNames(def);

      return !toggles.length || this.isToggledOn(toggles);
    },

    errorsFor(def) {
      return variableErrors(this.t, def, this.valueFor(def), { isResourceOverride: !!this.resourceOverride });
    },

    namesNeedingAttention() {
      return this.variableDefinitions.filter((def) => {
        if (!this.isRendered(def)) {
          return false;
        }
        const missing = def.required && !this.resourceOverride && !isDefined(this.valueFor(def));

        return missing || !!this.errorsFor(def).length;
      }).map((def) => def.name);
    },

    toggleTitle(toggles = []) {
      return toggles.map((name) => {
        const def = this.variableDefinitions.find((d) => d.name === name);
        const label = def?.metadata?.annotations?.[ANNOTATIONS.LABEL] || name;

        return this.withFallback(`capi.variables.${ label }`, null, label);
      }).join(', ');
    },

    sectionProps(section) {
      if (this.sectionWrapper.is !== 'RcSection') {
        return {};
      }
      if (this.sectionWrapper.primary) {
        return {
          type: 'primary', mode: 'with-header', expandable: true, expanded: section.expanded, title: section.title
        };
      }

      return {
        type: 'secondary', mode: 'with-header', expandable: true, expanded: false, title: this.t('uitemplate.overrides.title')
      };
    },

    variableProps(variableDef) {
      return {
        registerBeforeHook:    this.registerBeforeHook,
        registerAfterHook:     this.registerAfterHook,
        allDefinitions:        this.variableDefinitions,
        allVariables:          this.value,
        variable:              variableDef,
        value:                 this.valueFor(variableDef),
        isResourceOverride:    !!this.resourceOverride,
        globalVariables:       this.globalVariables,
        uitemplate:            this.uitemplate,
        resourceConfiguration: this.resourceConfiguration,
        clusterNamespace:      this.clusterNamespace,
        mode:                  this.mode,
        summaryId:             this.summaryScope ? `${ this.summaryScope }/${ variableDef.name }` : '',
      };
    },

    // override inputs belong to a global variable, which is wrapped where it is defined  
    wrapperFor(variableDef) {
      const props = this.variableWrapper && !this.resourceOverride ? this.variableWrapper.propsFor({ name: variableDef.name, scope: this.resourceScope || null }) : null;

      return props ? { is: this.variableWrapper.component, props } : { is: 'PassThrough', props: {} };
    },

    valueFor(variableDef) {
      return (this.value.find((variable) => variable.name === variableDef.name) || {}).value;
    },

    updateVariables(val, variableDef) {
      // a copy: after the first emit the parent holds this same array, so changing it in place and emitting it again triggers no update
      //
      const out = [...this.ownedVariables];

      const existingIdx = this.ownedVariables.findIndex((variable) => variable.name === variableDef.name);

      if (existingIdx >= 0) {
        // this.$set(out, existingIdx, { ...out[existingIdx], value: val });
        out.splice(existingIdx, 1, { ...out[existingIdx], value: val });
        // out[existingIdx].value = val;
      } else {
        out.push({ value: val, name: variableDef.name });
      }
      this.$emit('update-variables', out, this.ownedVariableNames);

      this.$emit('update:value', out);
    },

    // update the cluster's variables when the cluster class changes
    // will not  be run when the component is used in machine context
    updateVariableDefaults(neu, old) {
      // remove or update variables from previous cc
      const out = [...this.ownedVariables].reduce((acc, existingVar) => {
        const neuDef = (neu || []).find((n) => n.name === existingVar.name);

        // do not include variables not defined in the new cluster class
        if (!neuDef) {
          return acc;
        }

        // an override without a value falls back to the global value, so it gets no default
        if (this.resourceOverride && neuDef.schema?.openAPIV3Schema?.type !== 'boolean') {
          acc.push(existingVar);

          return acc;
        }
        const oldDefault = (old || []).find((d) => d.name === existingVar.name)?.schema?.openAPIV3Schema?.default;
        let newDefault = neuDef.schema?.openAPIV3Schema?.default;

        // a value left at the previous definition's default follows the new default
        // without a new default the value is kept, so a saved value is not lost
        if (oldDefault !== undefined && newDefault !== undefined && existingVar.value === oldDefault) {
          delete existingVar.value;
        }

        // leaving boolean values undefined causes confusing form validation behaviour if the boolean is marked as required
        // if the default value isn't set for a boolean, assume the default is false
        if (neuDef.schema?.openAPIV3Schema?.type === 'boolean' && !newDefault) {
          newDefault = false;
        }

        // false, 0 and '' are values; only a missing value gets the default
        if (newDefault !== undefined && existingVar.value === undefined) {
          existingVar.value = newDefault;
        }
        acc.push(existingVar);

        return acc;
      }, []);

      // add variables not defined in the old cluster class
      neu.forEach((def) => {
        let newDefault = def.schema?.openAPIV3Schema?.default;

        if (this.resourceOverride && def.schema?.openAPIV3Schema?.type !== 'boolean') {
          return;
        }
        if (def.schema?.openAPIV3Schema?.type === 'boolean' && !newDefault) {
          newDefault = false;
        }
        if (newDefault !== undefined && !out.find((v) => v.name === def.name)) {
          out.push({ name: def.name, value: newDefault });
        }
      });

      this.errorCount = 0;
      this.$emit('update-variables', out, this.ownedVariableNames);

      this.$emit('update:value', out);
    },

    updateErrors(isValid) {
      if (!isValid) {
        this.errorCount = this.errorCount + 1;
      } else {
        this.errorCount = this.errorCount - 1 ;
      }
    },
  },

};
</script>

<template>
  <template v-if="ownedVariableNames && ownedVariableNames.length">
    <component
      :is="sectionWrapper.is"
      v-for="layoutSection in layout"
      :key="layoutSection.name"
      v-bind="sectionProps(layoutSection)"
    >
      <component
        :is="group.title ? 'RcSection' : 'RcContentGroup'"
        v-for="group in layoutSection.groups"
        :key="group.name"
        v-bind="group.title ? { type: 'secondary', mode: 'with-header', expandable: true, expanded: group.expanded, title: group.title } : {}"
      >
        <template
          v-for="run in group.runs"
          :key="run.key"
        >
          <template v-if="run.toggles.length">
            <RcSection
              v-if="isToggledOn(run.toggles)"
              type="secondary"
              mode="no-header"
              :expandable="false"
              :title="toggleTitle(run.toggles)"
            >
              <component
                :is="wrapperFor(variableDef).is"
                v-for="variableDef in run.defs"
                :key="variableDef.name"
                v-bind="wrapperFor(variableDef).props"
              >
                <Variable
                  v-bind="variableProps(variableDef)"
                  @update:value="e=>updateVariables(e, variableDef)"
                  @validation-passed="updateErrors"
                  @error="e=>$emit('error', e)"
                />
              </component>
            </RcSection>
          </template>
          <template v-else>
            <component
              :is="wrapperFor(variableDef).is"
              v-for="variableDef in run.defs"
              :key="variableDef.name"
              v-bind="wrapperFor(variableDef).props"
            >
              <Variable
                v-bind="variableProps(variableDef)"
                @update:value="e=>updateVariables(e, variableDef)"
                @validation-passed="updateErrors"
                @error="e=>$emit('error', e)"
              />
            </component>
          </template>
        </template>
      </component>
    </component>
  </template>
</template>
