import { createYaml } from '@shell/utils/create-yaml';
import { randomStr } from '@shell/utils/string';
import LabeledInput from '@components/Form/LabeledInput/LabeledInput.vue';
import Checkbox from '@components/Form/Checkbox/Checkbox.vue';
import RcKeyValue from '@shell/components/form/RcKeyValue.vue';
import TemplateArrayList from '../components/Variables/TemplateArrayList.vue';
import LabeledSelect from '@shell/components/form/LabeledSelect.vue';
import YamlEditor from '@shell/components/YamlEditor.vue';
import ToggleSwitch from '@components/Form/ToggleSwitch/ToggleSwitch.vue';
import ResourceVariable from '../components/Variables/ResourceVariable.vue';
import { ANNOTATIONS } from '../labels-annotations.js';
import { isObjectListSchema } from './object-list';
import { isEmptyValue } from './validators';
import { defineAsyncComponent } from 'vue';

// ObjectList renders a Variable for each item field, and Variable imports this module
const ObjectList = defineAsyncComponent(() => import('../components/Variables/ObjectList.vue'));

export const VARIABLE_INPUT_NAMES = {
  TEXT:             'text-var',
  BOOL:             'checkbox-var',
  BOOL_TOGGLE:      'toggle-var',
  MAP:              'keyvalue-var',
  MAP_YAML:         'keyvalue-yaml-var',
  ARRAY:            'arraylist-var',
  OBJECT_LIST:      'objectlist-var',
  YAML:             'yamleditor-var',
  SEARCH_TYPE:      'resourcevariable-var',
  CUSTOM_COMPONENT: 'customcomponent-var'
};

// types that do not require an additional schema definition
export const SIMPLE_TYPES = ['string', 'int', 'boolean'];

// provide/inject key: { component, propsFor({ name, scope }) } wraps a variable input in component when propsFor returns props  
// scope is the resource name for resource variables, null for global variables  
export const VARIABLE_WRAPPER = 'uitemplate-variable-wrapper';

export const toggledByNames = (def) => (def?.metadata?.annotations?.[ANNOTATIONS.TOGGLED_BY] || '').split(',').map((n) => n.trim()).filter((n) => !!n);

// a required variable without a default needs input from the user
// booleans always have a value: the form sets false when there is no default
export const needsInput = (def) => {
  const schema = def?.schema?.openAPIV3Schema || {};

  return !!def?.required && isEmptyValue(schema.default) && schema.type !== 'boolean';
};

/**
 * whether a nested section starts open
 * values are the pre-filled values when the section is first shown, by name
 * a variable hidden by a toggled-by switch that is off needs no input
 * a switch without a value uses its default from all; a switch without a default is off
 */
export const needsInputIn = (definitions = [], values = {}, all = definitions) => {
  const isOn = (name) => {
    if (values[name] !== undefined) {
      return !!values[name];
    }

    return !!all.find((d) => d.name === name)?.schema?.openAPIV3Schema?.default;
  };

  return definitions.some((def) => needsInput(def) && isEmptyValue(values[def.name]) && toggledByNames(def).every(isOn));
};

/**
 *
 * @param variable  <template>.spec.variables[]
 * @param all variables[]
 * @returns bool true if a variable in all has a toggle annotation that includes this variable's name
 */
export const isToggle = (variable, all) => {
  return !!(all || []).filter((v) => (v?.metadata?.annotations?.[ANNOTATIONS.TOGGLED_BY] || '').split(',').map((n) => n.replace(' ', '')).includes(variable.name)).length || variable.name.includes('toggle');
};

// in addition to having a resource type annotation variables need to be an object with name and optionally namespace keys to use the ResourceVariable component
const isResourceVariable = (variable) => {
  const schema = variable?.schema?.openAPIV3Schema || {};
  const { properties = {} } = schema;

  if (!variable?.metadata?.annotations?.[ANNOTATIONS.SEARCH_TYPE]) {
    return false;
  }

  return properties?.name && properties?.name?.type === 'string' && !Object.keys(properties).find((p) => p !== 'name' && p !== 'namespace');
};

const variableCustomComponent = (variable, ctx) => {
  if (!variable?.metadata?.annotations?.[ANNOTATIONS.DASHBAORD_COMPONENT]) {
    return false;
  }
  try {
    const componentName = variable.metadata.annotations[ANNOTATIONS.DASHBAORD_COMPONENT];

    return ctx.$plugin?.getDynamic('formatters', componentName);
  } catch {
    return false;
  }
};

/**
 * Accepts a clusterclass variable schema and determines which input component would best represent that variable
 * The 'name' field of the output is used by the component containing all variable inputs, to position inputs dependent on their type
 * @param variable <template>.spec.variables[]
 * @param all variables[] (optional - used to decide whether or not is toggle)
 * @returns /{component: <input component>, name: string name of input component}
 */
export const componentForType = (variable, all, ctx) => {
  let out;
  const schema = variable?.schema?.openAPIV3Schema || {};
  let { type } = schema;

  const hasEnum = schema?.enum && schema?.enum?.length;

  if (schema.additionalProperties) {
    type = 'map';
  }

  const customComponent = variableCustomComponent(variable, ctx);

  if (hasEnum) {
    out = { component: LabeledSelect, name: VARIABLE_INPUT_NAMES.TEXT };
  } else if (customComponent) {
    out = { component: defineAsyncComponent(customComponent), name: VARIABLE_INPUT_NAMES.CUSTOM_COMPONENT };
  } else {
    switch (type) {
    case 'object':
      if (isResourceVariable(variable)) {
        out = { component: ResourceVariable, name: VARIABLE_INPUT_NAMES.SEARCH_TYPE };
      } else {
        out = { component: YamlEditor, name: VARIABLE_INPUT_NAMES.YAML };
      }
      break;
    case 'map':
      if (schema.additionalProperties.properties) {
        out = { component: RcKeyValue, name: VARIABLE_INPUT_NAMES.MAP_YAML };
      } else {
        out = { component: RcKeyValue, name: VARIABLE_INPUT_NAMES.MAP };
      }
      break;
    case 'array':
      if (SIMPLE_TYPES.includes(schema?.items?.type) ) {
        out = { component: TemplateArrayList, name: VARIABLE_INPUT_NAMES.ARRAY };
      } else if (isObjectListSchema(schema)) {
        out = { component: ObjectList, name: VARIABLE_INPUT_NAMES.OBJECT_LIST };
      } else {
        out = { component: YamlEditor, name: VARIABLE_INPUT_NAMES.YAML };
      }
      break;
    case 'string':
      out = { component: LabeledInput, name: VARIABLE_INPUT_NAMES.TEXT };
      break;
    case 'integer':
      out = { component: LabeledInput, name: VARIABLE_INPUT_NAMES.TEXT };

      break;
    case 'number':
      out = { component: LabeledInput, name: VARIABLE_INPUT_NAMES.TEXT };

      break;
    case 'boolean':
      if (isToggle(variable, all)) {
        out = { component: ToggleSwitch, name: VARIABLE_INPUT_NAMES.BOOL_TOGGLE };
      } else {
        out = { component: Checkbox, name: VARIABLE_INPUT_NAMES.BOOL };
      }

      break;
    default:
      break;
    }
  }

  return out;
};

/**
 * This function accepts the schema from a clusterclass variable definition and parses it into the same schema format that steve schemas use.
 * Allows us to generate yaml previews of expected capi cluster variable specification for a more guided cluster creation experience
 * @param openSchema object - openAPIV3Schema property of a clusterclass variable definition
 * @param id string - used while generating sub-schemas for complex fields (e.g. an array of objects will have a schema for the array which references a schema for the object)
 * @returns - array of "schema" in the same format as our /schemaDefinitions/<type> endpoint
 */
export const makeSchemas = function(openSchema, id = 'ccvariable') {
  const schemas = [];

  /**
   * variables that are arrays at the top level are treated a little differently
   * the desired output is not a valid yaml spec so we use a placeholder string to create something like:
   * #placeholder:
   *  - realVariableProp1: string
   *    realVariableProp2: string
   * OR something like
   * #placeholder:
   *  - string
   * then strip the first line of output to remove the placeholder
   */
  if (openSchema.type === 'array' && id === 'ccvariable') {
    const placeholder = randomStr();
    const subtype = randomStr();
    const mockSchema = { id, resourceFields: { [placeholder]: { type: 'array', subtype } } };
    const mockSchemaSub = { id: subtype, resourceFields: openSchema?.items?.properties };

    schemas.push(mockSchema);
    schemas.push(mockSchemaSub);
  } else {
    const properties = openSchema.type === 'array' ? openSchema?.items?.properties : openSchema.additionalProperties?.properties || openSchema?.properties;

    const mockSchema = { id, resourceFields: {} };

    schemas.push(mockSchema);
    for (const key in properties) {
      // make a uid for each type
      const subtypeId = randomStr();
      const def = properties[key];

      if (SIMPLE_TYPES.includes(def.type)) {
        mockSchema.resourceFields[key] = def;
      } else if (def.type === 'array') {
        if (SIMPLE_TYPES.includes(def?.items?.type)) {
          mockSchema.resourceFields[key] = { type: 'array', subtype: def.items.type };
        } else {
          const subSchemaSubSchemas = makeSchemas(properties[key], subtypeId);

          schemas.push(...subSchemaSubSchemas);
          mockSchema.resourceFields[key] = { type: 'array', subtype: subtypeId };
        }
      } else if (def.additionalProperties) {
        if (SIMPLE_TYPES.includes(def.additionalProperties.type)) {
          mockSchema.resourceFields[key] = { type: 'map', subtype: def.additionalProperties.type };
        } else {
          const subSchemaSubSchemas = makeSchemas(properties[key], subtypeId);

          schemas.push(...subSchemaSubSchemas);
          mockSchema.resourceFields[key] = { type: 'map', subtype: subtypeId };
        }
      } else {
        const subSchemaSubSchemas = makeSchemas(properties[key], subtypeId);

        schemas.push(...subSchemaSubSchemas);

        mockSchema.resourceFields[key] = { type: subtypeId };
      }
    }
  }

  return schemas;
};

/**
 *
 * @param openSchema object - openAPIV3Schema property of a clusterclass variable definition
 * @param data existing variable configuration
 * @returns string - yaml preview of fields defined in the openAPIV3Schema
 */
export const makeYamlPlaceholders = function(openSchema, data = {}) {
  const schemas = makeSchemas(openSchema);

  const out = createYaml(schemas, 'ccvariable', data, false);

  if (openSchema.type === 'array') {
    // remove first line, don't need a key just the array
    const sliced = out.slice(out.indexOf('\n') + 1);

    return sliced;
  }

  return out;
};
