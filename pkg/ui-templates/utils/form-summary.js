import isEqual from 'lodash/isEqual';
import { ANNOTATIONS } from '../labels-annotations.js';
import { isEmptyValue, variableErrors } from './validators';
import { toggledByNames } from './template-variables';

// ids match the data-summary-id that Variables/index.vue gives each Variable
export const GLOBAL_SCOPE = 'global';
export const resourceScope = (resourceName, index, kind) => `${ resourceName }/${ index }/${ kind }`;

const byName = (values = []) => values.reduce((all, v) => ({ ...all, [v.name]: v.value }), {});

const annotation = (def, key) => def?.metadata?.annotations?.[key];

// one record per variable that the form renders, in form order
// toggles are read from the same value list as the variable, as Variables/index.vue isToggledOn does
const walk = (template, variables = [], resources = {}) => {
  const out = [];
  const globals = template?.spec?.variables || [];

  const add = (scope, defs, values, extra) => {
    const valueMap = byName(values);

    defs.forEach((def) => {
      if (!toggledByNames(def).every((name) => !!valueMap[name])) {
        return;
      }
      out.push({
        id: `${ scope }/${ def.name }`, def, value: valueMap[def.name], ...extra
      });
    });
  };

  add(GLOBAL_SCOPE, globals, variables, { resource: null, isOverride: false });

  (template?.spec?.resources || []).forEach((resource) => {
    // resources without variables or overrides are not shown, see addableResources in UITemplate.vue
    if (!resource.variables?.length && !resource.overrides?.length) {
      return;
    }
    const instances = resources[resource.name] || [];
    const overrideDefs = globals.filter((def) => (resource.overrides || []).includes(def.name));

    instances.forEach((instance, index) => {
      const context = {
        resource, index, count: instances.length
      };

      add(resourceScope(resource.name, index, 'variables'), resource.variables || [], instance.variables, { ...context, isOverride: false });
      add(resourceScope(resource.name, index, 'overrides'), overrideDefs, instance.overrides, { ...context, isOverride: true });
    });
  });

  return out;
};

// values by id; a field's entry is read as its baseline when it first receives focus
export const summaryValues = (template, variables, resources) => walk(template, variables, resources).reduce((all, r) => ({ ...all, [r.id]: r.value }), {});

/**
 * entries for the form summary
 * labels: { variable(def), section(name), resource(resourceDef), overrides } return display strings
 * the path follows the sections the form renders the variable in
 */
export const summaryEntries = ({
  template, variables, resources, baseline = {}, labels, t
}) => {
  return walk(template, variables, resources).map(({
    id, def, value, resource, index, count, isOverride
  }) => {
    const path = [];
    const group = annotation(def, ANNOTATIONS.GROUP);

    if (resource) {
      const title = labels.resource(resource);

      path.push(resource.max !== 1 ? `${ title } (${ count })` : title);
      if (resource.max !== 1) {
        path.push(`${ title } ${ index + 1 }`);
      }
      if (isOverride) {
        path.push(labels.overrides);
      }
    } else {
      path.push(labels.section(annotation(def, ANNOTATIONS.SECTION) || 'General'));
    }
    if (group) {
      path.push(group);
    }
    path.push(labels.variable(def));

    return {
      id,
      path,
      required: !!def.required && !isOverride,
      filled:   !isEmptyValue(value),
      errors:   variableErrors(t, def, value, { isResourceOverride: isOverride }),
      changed:  Object.prototype.hasOwnProperty.call(baseline, id) && !isEqual(value, baseline[id]) && !(isEmptyValue(value) && isEmptyValue(baseline[id])),
    };
  });
};
