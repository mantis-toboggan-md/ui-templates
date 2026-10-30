<!-- eslint-disable @typescript-eslint/no-empty-function -->
<script>
import { mapGetters } from 'vuex';
// import throttle from 'lodash/throttle';

import Variable from './Variable.vue';
import { ANNOTATIONS } from '../../labels-annotations.js';
import { RcSection } from '@components/RcSection';
import { RcContentGroup } from '@components/Layout';
import { _CREATE } from '@shell/config/query-params';

const MISC_GROUP = 'misc';

const toggledByNames = (def) => (def?.metadata?.annotations?.[ANNOTATIONS.TOGGLED_BY] || '').split(',').map((n) => n.trim()).filter((n) => !!n);

export default {
  name: 'UITemplateVariables',

  components: {
    Variable, RcSection, RcContentGroup
  },
  // error is emitted when an error occurs parsing or generating yaml. validation-passed corresponds to validation defined in the uitemplate spec
  emits: ['validation-passed', 'update:value', 'update-variables', 'error'],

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
    return { errorCount: 0 };
  },

  watch: {
    errorCount(neu) {
      this.$emit('validation-passed', !neu);
    },

    variableDefinitions(neu, old) {
      this.updateVariableDefaults(neu, old);
    },
  },

  created() {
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
      if (this.hideOptional) {
        out = out.filter((v) => v.required);
      }

      return out;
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
    layout() {
      return Object.keys(this.groupedVariableDefinitions || {}).map((sectionName) => {
        const groups = this.groupedVariableDefinitions[sectionName] || {};

        return {
          name:   sectionName,
          title:  this.withFallback(`capi.variables.${ sectionName }`, null, sectionName),
          groups: Object.keys(groups).map((groupName) => ({
            name:  groupName,
            title: groupName === MISC_GROUP ? '' : groupName,
            runs:  this.runsFor(groups[groupName] || [])
          }))
        };
      });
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
          type: 'primary', mode: 'with-header', expandable: true, title: section.title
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
      };
    },

    valueFor(variableDef) {
      return (this.value.find((variable) => variable.name === variableDef.name) || {}).value;
    },

    updateVariables(val, variableDef) {
      // const out = [...this.ownedVariables];
      const out = this.ownedVariables;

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

        if (this.resourceOverride && neuDef.schema?.openAPIV3Schema?.type !== 'boolean') {
          return acc;
        }

        // do not include variables not defined in the new cluster class
        if (!neuDef) {
          return acc;
        }
        const oldDefault = (old || []).find((d) => d.name === existingVar.name)?.schema?.openAPIV3Schema?.default;

        // if a variable is set to the previous definition's default, clear it out
        if (oldDefault !== undefined && existingVar.value === oldDefault) {
          delete existingVar.value;
        }
        let newDefault = neuDef.schema?.openAPIV3Schema?.default;

        // leaving boolean values undefined causes confusing form validation behaviour if the boolean is marked as required
        // if the default value isn't set for a boolean, assume the default is false
        if (neuDef.schema?.openAPIV3Schema?.type === 'boolean' && !newDefault) {
          newDefault = false;
        }

        // if the value hasn't been touched by the user set it to the new cc default
        if (newDefault !== undefined && !existingVar.value) {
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
        v-bind="group.title ? { type: 'secondary', mode: 'with-header', expandable: true, title: group.title } : {}"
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
              <Variable
                v-for="variableDef in run.defs"
                :key="variableDef.name"
                v-bind="variableProps(variableDef)"
                @update:value="e=>updateVariables(e, variableDef)"
                @validation-passed="updateErrors"
                @error="e=>$emit('error', e)"
              />
            </RcSection>
          </template>
          <template v-else>
            <Variable
              v-for="variableDef in run.defs"
              :key="variableDef.name"
              v-bind="variableProps(variableDef)"
              @update:value="e=>updateVariables(e, variableDef)"
              @validation-passed="updateErrors"
              @error="e=>$emit('error', e)"
            />
          </template>
        </template>
      </component>
    </component>
  </template>
</template>
