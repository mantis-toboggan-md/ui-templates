<!-- eslint-disable @typescript-eslint/no-empty-function -->
<script>
import jsyaml from 'js-yaml';

import YamlEditor from '@shell/components/YamlEditor';
import { Banner } from '@components/Banner';
import { RcSection } from '@components/RcSection';
import { RcIcon } from '@components/RcIcon';
import { RcButton } from '@components/RcButton';
import { mapGetters } from 'vuex';
import { isDefaultValue, isEmptyValue, variableErrors, variableRules } from '../../utils/validators';
import {
  componentForType, isToggle, makeYamlPlaceholders, needsInput, VARIABLE_INPUT_NAMES
} from '../../utils/template-variables';
import { ANNOTATIONS } from '../../labels-annotations.js';
import VariableHighlight from './VariableHighlight.vue';
import { _CREATE } from '@shell/config/query-params';

export default {
  name:  'CCVariable',
  // error is emitted when an error occurs parsing or generating yaml. validation-passed corresponds to validation defined in the clusterclass spec
  emits: ['validation-passed', 'update:value', 'error'],

  components: {
    YamlEditor, VariableHighlight, Banner, RcSection, RcIcon, RcButton
  },

  props: {
    variable: {
      type:     Object,
      required: true
    },

    value: {
      type:    [String, Object, Boolean, Array, Number],
      default: () => null
    },

    //  if the component is being used as a resource override use the global variable value as placeholder
    // and do not validate required fields (the field will be validated as required at global level)
    isResourceOverride: {
      type:    Boolean,
      default: false
    },

    // the full set of variables that this component is one of
    // either cluster-level variables or one machine pool's available variable overrides
    allVariables: {
      type:    Array,
      default: () => []
    },

    // cluster-level variables
    globalVariables: {
      type:    Array,
      default: () => []
    },


    // all variable definitions in this section
    allDefinitions: {
      type:    Array,
      default: () => []
    },

    clusterNamespace: {
      type:    String,
      default: ''
    },

    // in a two-column grid a single input fills its cell; wider inputs span both columns
    compact: {
      type:    Boolean,
      default: false
    },

    mode: {
      type:    String,
      default: _CREATE
    },

    // toboggan.md.template resource
    uitemplate: {
      type:    Object,
      default: () => {
        return {};
      }
    },

    resourceConfiguration: {
      type:    Object,
      default: () => {
        return {};
      }
    },

    registerBeforeHook: {
      type:    Function,
      default: () => {}
    },

    registerAfterHook: {
      type:    Function,
      default: () => {}
    },

    // scroll target for the form summary
    //  
    summaryId: {
      type:    String,
      default: ''
    }

  },

  watch: {
    isValid(neu) {
      this.$emit('validation-passed', neu);
    }
  },

  created() {
    if (!this.isValid) {
      this.$emit('validation-passed', false);
    }

    if (this.isYamlComponent || this.isYamlKeyValueComponent) {
      this.yamlPlaceholder = this.generateYamlPlaceholder();
    }
  },

  // the parent counts errors from validation-passed events; a hidden toggled variable must not keep its error counted
  beforeUnmount() {
    if (!this.isValid) {
      this.$emit('validation-passed', true);
    }
  },

  data() {
    return {
      noneOption:      'None',
      annotationError: '',
      yamlPlaceholder: '',
      // a list section starts open when it needs input; decided once so it does not close while it is filled in
      listOpen:        !this.isResourceOverride && needsInput(this.variable) && isEmptyValue(this.value),
    };
  },

  computed: {
    ...mapGetters({ t: 'i18n/t', withFallback: 'i18n/withFallback' }),

    schema() {
      return this.variable?.schema?.openAPIV3Schema;
    },

    // options may be arrays or objects - stringify them to display in labeledselect
    variableOptions() {
      const opts = this.schema?.enum;

      if (!opts || !opts.length) {
        return null;
      }

      return opts.map((opt) => {
        let out = typeof opt === 'object' ? JSON.stringify(opt) : opt;

        if (opt === '') {
          out = this.noneOption;
        }

        return out;
      });
    },

    validationRules() {
      if (this.isDefaultValue) {
        return [];
      }

      return variableRules(this.t, this.variable, { isResourceOverride: this.isResourceOverride });
    },

    isDefaultValue() {
      return isDefaultValue(this.schema, this.value);
    },

    isValid() {
      return !this.validationErrors.length;
    },

    // includes the fields of every item of an object list
    validationErrors() {
      return variableErrors(this.t, this.variable, this.value, { isResourceOverride: this.isResourceOverride });
    },

    /**
     * Computed props about which input component to show
     */

    componentForType() {
      return componentForType(this.variable, this.allDefinitions, this);
    },

    isListComponent() {
      return this.componentForType?.name === VARIABLE_INPUT_NAMES.ARRAY || this.componentForType?.name === VARIABLE_INPUT_NAMES.MAP || this.componentForType?.name === VARIABLE_INPUT_NAMES.MAP_YAML;
    },

    isMapComponent() {
      return this.componentForType?.name === VARIABLE_INPUT_NAMES.MAP || this.componentForType?.name === VARIABLE_INPUT_NAMES.MAP_YAML;
    },

    isYamlComponent() {
      return this.componentForType?.name === VARIABLE_INPUT_NAMES.YAML;
    },

    isYamlKeyValueComponent() {
      return this.isListComponent && this.schema?.additionalProperties?.properties;
    },

    isCustomComponent() {
      return this.componentForType?.name === VARIABLE_INPUT_NAMES.CUSTOM_COMPONENT;
    },

    isWiderCustomComponent() {
      return this.isCustomComponent && this.variable?.metadata?.annotations?.[ANNOTATIONS.WIDEST];
    },

    isCheckbox() {
      return this.componentForType?.name === VARIABLE_INPUT_NAMES.BOOL;
    },

    isObjectList() {
      return this.componentForType?.name === VARIABLE_INPUT_NAMES.OBJECT_LIST;
    },

    // single inputs take half the row; lists, yaml and multi-input components take all of it
    isFullWidth() {
      return this.isListComponent || this.isObjectList || this.isYamlComponent || this.isSearchComponent || !!this.isWiderCustomComponent;
    },

    hasHelp() {
      return !!this.schema?.description || !!this.variable?.metadata?.annotations?.[ANNOTATIONS.DOCS];
    },

    helpIsBanner() {
      return ['warning', 'error'].includes(this.variable?.metadata?.annotations?.[ANNOTATIONS.HIGHLIGHT]);
    },

    // lists and object lists are shown in a section titled with the variable label
    isListSection() {
      return this.isListComponent || this.isObjectList;
    },

    // a native element renders only the default slot, so the section's named slots are ignored on the div
    // the title prop is the table of contents entry; the title slot adds the required marker
    inputWrapper() {
      if (this.isListSection) {
        return {
          is:    'RcSection',
          props: {
            type: 'secondary', mode: 'with-header', expandable: true, expanded: this.listOpen, title: this.displayLabel
          }
        };
      }

      return { is: 'div', props: { class: 'input-row' } };
    },

    // checkboxes show help under their label; list sections show it above the list
    helpBelow() {
      return this.hasHelp && !this.helpIsBanner && !this.isCheckbox && !this.isListSection;
    },

    /**
     * custom components get the formatter props only
     * a prop they do not declare falls through to their root input and overrides it, e.g. options or type
     */
    componentProps() {
      const shared = {
        mode:        this.mode,
        value:       this.displayValue,
        label:       this.displayLabel,
        placeholder: this.placeholder,
        required:    this.variable.required && !this.isResourceOverride,
        rules:       this.isListComponent ? [] : this.validationRules,
      };

      if (this.isCustomComponent) {
        return {
          ...shared,
          variableDefinition:          this.variable,
          uitemplate:                  this.uitemplate,
          globalVariableConfiguration: this.globalVariables,
          resourceConfiguration:       this.resourceConfiguration,
          registerBeforeHook:          this.registerBeforeHook,
          registerAfterHook:           this.registerAfterHook,
        };
      }

      // item fields are Variables too, so they need the same context
      if (this.isObjectList) {
        return {
          value:                 this.value,
          label:                 this.displayLabel,
          required:              this.variable.required && !this.isResourceOverride,
          mode:                  this.mode,
          variable:              this.variable,
          uitemplate:            this.uitemplate,
          globalVariables:       this.globalVariables,
          resourceConfiguration: this.resourceConfiguration,
          clusterNamespace:      this.clusterNamespace,
          registerBeforeHook:    this.registerBeforeHook,
          registerAfterHook:     this.registerAfterHook,
        };
      }

      const out = {
        ...shared,
        onLabel:          this.isToggle ? this.displayLabel : undefined,
        status:           this.annotationError ? 'warning' : null,
        // list components render no title of their own: the enclosing section carries it
        title:            this.isListComponent ? '' : this.displayLabel,
        options:          this.variableOptions,
        type:             this.schema.type === 'number' || this.schema.type === 'integer' ? 'number' : 'text',
        asMap:            true,
        resourceType:     this.resourceType,
        clusterNamespace: this.clusterNamespace,
      };

      if (this.isListComponent) {
        out.useRcButton = true;
        out.addIcon = 'icon-plus';
      }
      if (this.componentForType.name === VARIABLE_INPUT_NAMES.ARRAY) {
        out.maxItems = this.schema.maxItems;
      }

      return out;
    },

    // if machine variable, use global value as placeholder
    // otherwise use cluster class's variable definition
    placeholder() {
      if (this.isResourceOverride) {
        const globvalValue = this.globalVariables.find((v) => v.name === this.variable.name)?.value;

        if (globvalValue) {
          return globvalValue;
        }
      }

      return this.schema.example;
    },

    // if variable def has a toggled-by  label, check allVariables for the toggle's state and show/hide this variable accordingly
    toggled() {
      try {
        const toggleLabels = (this.variable?.metadata?.annotations?.[ANNOTATIONS.TOGGLED_BY] || '').split(',').map((n) => n.replace(' ', ''));
        const toggleVariables = (this.allVariables || []).filter((v) => toggleLabels.includes(v.name));

        if (toggleVariables && toggleVariables.length) {
          const toggleFalse = !!toggleVariables.find((v) => !v.value);

          return !toggleFalse;
        }

        return true;
      } catch (err) {
        // eslint-disable-next-line vue/no-side-effects-in-computed-properties
        this.annotationError = (this.t('error.parseVariableAnnotation', { variable: this.withFallback(`capi.variables.${ this.label }`, null, this.label), annotation: ANNOTATIONS.TOGGLED_BY }));

        return true;
      }
    },

    // does this variable toggle others in the section
    isToggle() {
      return isToggle(this.variable, this.allDefinitions);
    },

    label() {
      // custom components without a label annotation supply their own label
      return this.variable?.metadata?.annotations?.[ANNOTATIONS.LABEL] || (!this.isCustomComponent ? this.variable.name : '');
    },

    displayLabel() {
      return this.withFallback(`capi.variables.${ this.label }`, null, this.label);
    },

    isSearchComponent() {
      return this.componentForType.name === VARIABLE_INPUT_NAMES.SEARCH_TYPE;
    },

    resourceType() {
      return this.variable?.metadata?.annotations?.[ANNOTATIONS.SEARCH_TYPE];
    },

    displayValue() {
      if (this.isYamlComponent) {
        return this.yamlPlaceholder || this.value;
      }
      if (this.variableOptions?.length && this.value === '') {
        return this.noneOption;
      }

      return this.value;
    },
  },

  methods: {
    setYamlMapValue(e, row, queueUpdate) {
      try {
        const out = jsyaml.load(e);

        row.value = out;
        queueUpdate();
      } catch (err) {
        const msg = this.t('error.yamlParseError', { variable: this.variable.name }) + err;

        this.$emit('error', msg);
      }
    },
    setValue(e) {
      let out = e;

      if (this.isYamlComponent) {
        try {
          out = jsyaml.load(e);
        } catch (err) {
          // the yamleditor component will show an error icon if the user has entered invalid yaml + focuses away
        }
      }

      if (this.variableOptions?.length && e === this.noneOption) {
        out = '';
      }

      this.$emit('update:value', out);
    },

    generateYamlPlaceholder() {
      if (!this.isYamlComponent && !this.isYamlKeyValueComponent) {
        return;
      }

      try {
        const out = makeYamlPlaceholders(this.schema);

        return out || '';
      } catch (err) {
        const msg = this.t('error.yamlPlaceholderError', { variable: this.variable.name }) + err;

        this.$emit('error', msg);
      }

      return '';
    },
  },

};
</script>

<template>
  <div
    v-if="componentForType"
    v-show="toggled"
    :class="[componentForType.name, { 'compact-wide': compact && isFullWidth }]"
    :data-summary-id="summaryId || undefined"
  >
    <!-- one element each above and below the input, so a compact object list can place them in their own grid rows -->
    <!-- warning and error banners stay above the input, so they are read before the input is used -->
    <div :class="{'mmb-2': hasHelp && helpIsBanner && !isCheckbox && !isYamlComponent}">
      <Banner
        v-if="annotationError"
        color="warning"
        class="m-0 mmb-2"
        :label="annotationError"
      />
      <VariableHighlight
        v-if="!isCheckbox"
        :variable-def="variable"
        only="banner"
      />
      <div
        v-if="isYamlComponent"
        class="input-label"
        :class="{'mmt-2': hasHelp && helpIsBanner}"
      >
        {{ displayLabel }}
        <span
          v-if="variable.required"
          class="text-error"
        >*</span>
      </div>
    </div>
    <component
      :is="inputWrapper.is"
      v-bind="inputWrapper.props"
    >
      <template
        v-if="isListSection"
        #title
      >
        {{ displayLabel }}<span
          v-if="variable.required && !isResourceOverride"
          class="text-error"
        > *</span>
      </template>
      <!-- list fields are not registered with the section's validity, so the list's own errors set the icon -->
      <template
        v-if="isListSection"
        #errors="{ invalid }"
      >
        <RcIcon
          v-if="invalid || !isValid"
          v-clean-tooltip="validationErrors.join(' ') || t('component.rcSection.invalidFields')"
          type="error"
          size="large"
          status="error"
        />
      </template>
      <VariableHighlight
        v-if="isListSection && hasHelp && !helpIsBanner"
        :variable-def="variable"
        only="text"
        :full-size="true"
      />
      <component
        :is="componentForType.component"
        :id="componentForType.name"
        :class="{half: !isFullWidth && !isCheckbox && !compact}"
        :aria-label="displayLabel"
        v-bind="componentProps"
        @update:value="setValue"
      >
        <template
          v-if="isCheckbox && hasHelp"
          #extra
        >
          <VariableHighlight
            :variable-def="variable"
            :inline="true"
          />
        </template>
        <template
          v-if="isYamlKeyValueComponent && yamlPlaceholder"
          #value="{queueUpdate, row}"
        >
          <YamlEditor
            :value="yamlPlaceholder || row"
            @update:value="e=>setYamlMapValue(e, row, queueUpdate)"
          />
        </template>
        <template
          v-if="isMapComponent"
          #removeButton="{ remove, i }"
        >
          <RcButton
            variant="link"
            size="medium"
            :aria-label="t('generic.ariaLabel.keyValueRemove', { index: i + 1 })"
            :data-testid="`template-key-value-remove-${ i }`"
            @click="remove(i)"
          >
            <RcIcon
              type="trash"
              size="medium"
            />
          </RcButton>
        </template>
      </component>
    </component>
    <div :class="{'mmt-1': helpBelow}">
      <VariableHighlight
        v-if="helpBelow"
        :variable-def="variable"
        only="text"
      />
    </div>
  </div>
</template>
<style lang="scss" scoped>
.input-label {
  color: var(--input-label);
  display: block;
  width: 100%;
  .icon-warning {
    color: var(--error);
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
