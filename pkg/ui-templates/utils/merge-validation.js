import { variableErrors, isEmptyValue } from './validators';
import { fieldLabel } from './object-list';
import { deepEqual, jsonClone, splitVariable } from './template-merge';

const isPlainObject = (x) => !!x && typeof x === 'object' && !Array.isArray(x);

const TYPE_CHECKS = {
  integer: (v) => Number.isInteger(v),
  number:  (v) => typeof v === 'number',
  boolean: (v) => typeof v === 'boolean',
  string:  (v) => typeof v === 'string',
  array:   (v) => Array.isArray(v),
  object:  (v) => isPlainObject(v),
};

const typeMatches = (schema, value) => {
  if (schema['x-kubernetes-int-or-string']) {
    return Number.isInteger(value) || typeof value === 'string';
  }
  const check = TYPE_CHECKS[schema.type];

  return !check || check(value);
};

/**
 * errors of value against the definition def
 * variableErrors skips a value equal to the schema default and checks neither enum nor type TODO nb review
 * an empty value is no value, so it has no errors TODO nb review
 */
export const valueErrors = (t, def, value, key = fieldLabel(def)) => {
  if (isEmptyValue(value)) {
    return [];
  }
  const schema = def?.schema?.openAPIV3Schema || {};
  const errors = variableErrors(t, splitVariable(def).definition, value, { isResourceOverride: true, key });

  if (Array.isArray(schema.enum) && !schema.enum.some((e) => deepEqual(e, value))) {
    errors.push(t('uitemplate.merge.notInEnum', { key }));
  }
  if (!typeMatches(schema, value)) {
    errors.push(t('uitemplate.merge.wrongType', { key, type: schema.type }));
  }

  return errors;
};

export const defaultErrors = (t, def) => {
  const value = def?.schema?.openAPIV3Schema?.default;

  return value === undefined ? [] : valueErrors(t, def, value);
};

/**
 * spec without defaults and resourceDefaults values that fail their definitions
 * @returns { spec, warnings: [{ key, message }] } TODO nb review
 */
export const dropInvalidDefaults = (t, spec = {}) => {
  const out = jsonClone(spec) || {};
  const warnings = [];
  const globals = (out.variables || []).reduce((all, v) => ({ ...all, [v.name]: v }), {});
  const resources = (out.resources || []).reduce((all, r) => ({ ...all, [r.name]: r }), {});

  const checkDefault = (def, key) => {
    const errors = defaultErrors(t, def);

    if (errors.length) {
      delete def.schema.openAPIV3Schema.default;
      warnings.push({ key, message: t('uitemplate.merge.droppedDefault', { name: key, error: errors.join(' ') }) });
    }
  };

  (out.variables || []).forEach((v) => checkDefault(v, v.name));
  (out.resources || []).forEach((r) => (r.variables || []).forEach((v) => checkDefault(v, `${ r.name }/${ v.name }`)));

  const dropValue = (resource, error) => {
    warnings.push({ key: resource, message: t('uitemplate.merge.droppedResourceDefault', { resource, error }) });
  };

  out.resourceDefaults = (out.resourceDefaults || []).filter((entry) => {
    const resource = resources[entry.name];

    if (!resource) {
      dropValue(entry.name, t('uitemplate.merge.unknownResource', { resource: entry.name }));

      return false;
    }

    if (entry.variables) {
      entry.variables = entry.variables.filter(({ name, value }) => {
        const def = (resource.variables || []).find((v) => v.name === name);
        const errors = def ? valueErrors(t, def, value) : [t('uitemplate.merge.unknownVariable', { name, resource: entry.name })];

        errors.forEach((error) => dropValue(entry.name, error));

        return !errors.length;
      });
    }

    if (entry.overrides) {
      entry.overrides = entry.overrides.filter(({ name, value }) => {
        const def = globals[name];
        let errors = [];

        if (!def || !(resource.overrides || []).includes(name)) {
          errors = [t('uitemplate.merge.unknownOverride', { name, resource: entry.name })];
        } else {
          errors = valueErrors(t, def, value);
        }

        errors.forEach((error) => dropValue(entry.name, error));

        return !errors.length;
      });
    }

    return true;
  });

  return { spec: out, warnings };
};
