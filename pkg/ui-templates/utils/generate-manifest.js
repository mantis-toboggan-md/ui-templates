import { NotificationLevel } from '@shell/types/notifications';
import * as jsyaml from 'js-yaml';
import Handlebars from 'handlebars';
import { get, set } from '@shell/utils/object';
import cloneDeep from 'lodash/cloneDeep';
import { isArray } from 'lodash';

// patch templates have no other way to map a select value to a different output value
Handlebars.registerHelper('eq', (a, b) => a === b);

// JSON is valid YAML: arrays, objects and multi-line strings survive the yaml parse in constructPatchValue
Handlebars.registerHelper('json', (value) => JSON.stringify(value === undefined ? null : value));

// (or a b ...): true when any argument is truthy; an empty array is false, as in {{#if}}
Handlebars.registerHelper('or', (...args) => args.slice(0, -1).some((a) => (isArray(a) ? !!a.length : !!a)));

// (some list key value): true when an item of list has item[key] equal to value
// (some list key): true when an item of list has a truthy item[key]
// handlebars passes its options object as the last argument
Handlebars.registerHelper('some', (...args) => {
  const [list, key, ...value] = args.slice(0, -1);
  const items = isArray(list) ? list : [];

  return value.length ? items.some((item) => item?.[key] === value[0]) : items.some((item) => !!item?.[key]);
});

/**
 * Generate YAML manifest using template and variable configuration
 * variableConfiguration: array of {name, value} objects to apply globally
 * requestedResources: array of {name, overrides} where name corresponds to some template.resources[].name and overrides is an array of variables {name, value}
 * each time a user adds a resource an entry is added to requestedResources
 */

// an override left empty falls back to the global value, which the override input shows as its placeholder
const setOverrides = (overrides = []) => overrides.filter((o) => o.value !== undefined && o.value !== null && o.value !== '');

export const generateManifest = (store, uitemplate, variableConfiguration = [], requestedResources = {}) => {
  const entries = generateObjects(store, uitemplate, variableConfiguration, requestedResources);

  return entries ? dumpObjects(store, entries.map((e) => e.object)) : null;
};

export const dumpObjects = (store, objects = []) => {
  try {
    return objects.map((r) => jsyaml.dump(r)).join('\n---\n\n');
  } catch (e) {
    store.dispatch('notifications/add',
      {
        level:   NotificationLevel.Warning,
        title:   `Error generating manifest`,
        message: e
      }
    );
  }
};

/**
 * patched resources in manifest order, each with the name of the template resource it was created from
 * @returns [{ resourceName, object }], or null if the template has no resources, variables or patches
 */
export const generateObjects = (store, uitemplate, variableConfiguration = [], requestedResources = {}) => {
  const { resources, variables, patches } = (uitemplate?.spec || {});

  if (!resources || !variables || !patches) {
    return null;
  }

  const resourceTemplatesJS = {};

  resources.map((r, idx) => {
    const yaml = r.template;
    const name = r.name;

    try {
      const obj = jsyaml.load(yaml);

      resourceTemplatesJS[name] = obj ;
    } catch (e) {
      store.dispatch('notifications/add',
        {
          level:   NotificationLevel.Warning,
          title:   `Error generating manifest for resource number${ idx }${ 1 }`,
          message: e
        }
      );
    }
  });

  /**
   *
   * Constructing patch values should use variableConfiguration, with the relevant resources requestedResources.overrides overwriting variableConfiguration values of the same name
   * for each patch in the template, apply to each requestedResources that matches the target of that patch
   */
  // instance.index is the position of the patched resource among the resources of its name
  const constructPatchValue = (p = {}, variableConfigs = [], iterateConfig = {}, instanceConfig = {}) => {
    const templateContext = variableConfigs.reduce((all, v) => {
      all[v.name] = v.value;

      return all;
    }, {});
    const patchTemplate = Handlebars.compile(p.template);

    const patchedValue = patchTemplate({
      variables: templateContext, iterate: iterateConfig, instance: instanceConfig
    });

    try {
      const objectified = jsyaml.load(patchedValue);

      return objectified;
    } catch {
      return patchedValue;
    }
  };

  const resourceWhen = resources.reduce((all, r) => ({ ...all, [r.name]: r.when }), {});

  // instances whose resource `when` renders empty or "false" are left out before any patch runs
  // so iterate patches and instance.index see only the instances in the manifest
  const isIncluded = (resourceName, r, idx) => {
    const when = resourceWhen[resourceName];

    if (!when) {
      return true;
    }
    const overrides = setOverrides(r.overrides);
    const overriddenNames = overrides.map((o) => o.name);
    const relevantGlobalVariables = variableConfiguration.filter((v) => !overriddenNames.includes(v.name));
    const rendered = `${ constructPatchValue({ template: when }, [...relevantGlobalVariables, ...overrides, ...(r.variables || [])], {}, { index: idx }) ?? '' }`.trim();

    return rendered !== '' && rendered !== 'false';
  };

  requestedResources = Object.keys(requestedResources).reduce((all, resourceName) => {
    all[resourceName] = requestedResources[resourceName].filter((r, idx) => isIncluded(resourceName, r, idx));

    return all;
  }, {});

  Object.keys(requestedResources).forEach( (resourceName) => {
    const defaultTemplate = resourceTemplatesJS[resourceName];

    requestedResources[resourceName].forEach((r) => {
      r.objectToBePatched = cloneDeep(defaultTemplate);
    });
  });

  patches.forEach((p = {}) => {
    const { target, op = 'replace', iterate } = p;

    if (!target) {
      return;
    }

    if (iterate) {
      // for each resourceConfiguration matching iterate, generate and apply patch
      const resourcesToIterateThrough = requestedResources[iterate] || [];

      if (resourcesToIterateThrough.length) {
        resourcesToIterateThrough.forEach((iteratedResource, idx) => {
          const iterateResourceConfiguration = iteratedResource.objectToBePatched || {};
          const iterateResourceOverrides = setOverrides(iteratedResource.overrides);
          const iterateResourceVariables = iteratedResource.variables || [];
          const overriddenIterateNames = iterateResourceOverrides.map((o) => o.name);
          const relevantGlobalIterateVariables = variableConfiguration.filter((v) => !overriddenIterateNames.includes(v.name));

          const allIterateVariables = [...relevantGlobalIterateVariables, ...iterateResourceOverrides, ...iterateResourceVariables];

          const iterateVariablesForTemplateContext = allIterateVariables.reduce((all, v) => {
            all[v.name] = v.value;

            return all;
          }, {});

          const iterateConfig = {
            resource:  iterateResourceConfiguration,
            overrides: iterateVariablesForTemplateContext,
            index:     idx
          };

          // get other variables
          // do patch
          const targetResources = requestedResources[target] || [];

          targetResources.forEach((r, targetIdx) => {
            const objectToBePatched = r.objectToBePatched;

            const overrides = setOverrides(r.overrides);
            const resourceVariables = r.variables || [];

            const overriddenNames = overrides.map((o) => o.name);

            const relevantGlobalVariables = variableConfiguration.filter((v) => !overriddenNames.includes(v.name));

            const patchValue = constructPatchValue(p, [...relevantGlobalVariables, ...overrides, ...resourceVariables], iterateConfig, { index: targetIdx });

            if (op === 'append') {
              const currentVal = get(objectToBePatched, p.path);

              if (!isArray(currentVal)) {
                set(objectToBePatched, p.path, [patchValue]);
              } else {
                currentVal.push(patchValue);
              }
            } else {
              set(objectToBePatched, p.path, patchValue);
            }
          });
        });
      }
    } else {
      const targetResources = requestedResources[target] || [];

      targetResources.forEach((r, targetIdx) => {
        const objectToBePatched = r.objectToBePatched;

        const overrides = setOverrides(r.overrides);
        const resourceVariables = r.variables || [];

        const overriddenNames = overrides.map((o) => o.name);

        const relevantGlobalVariables = variableConfiguration.filter((v) => !overriddenNames.includes(v.name));

        const patchValue = constructPatchValue(p, [...relevantGlobalVariables, ...overrides, ...resourceVariables], {}, { index: targetIdx });

        if (op === 'append') {
          const currentVal = get(objectToBePatched, p.path);

          if (!isArray(currentVal)) {
            set(objectToBePatched, p.path, [patchValue]);
          } else {
            currentVal.push(patchValue);
          }
        } else {
          set(objectToBePatched, p.path, patchValue);
        }
      });
    }
  });

  return Object.keys(requestedResources).reduce((all, resourceName) => {
    all.push(...requestedResources[resourceName].map((r) => ({ resourceName, object: r.objectToBePatched })));

    return all;
  }, []);
};
