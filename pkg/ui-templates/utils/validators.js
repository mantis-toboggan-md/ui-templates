import isEmpty from 'lodash/isEmpty';
import isEqual from 'lodash/isEqual';
import { fieldLabel, isObjectListSchema, itemFieldDefinitions, itemOrder } from './object-list';
import { isIpv4 } from '@shell/utils/string';
import { isValidCIDR, isValidMac } from '@shell/utils/validators/cidr';
import formRulesGenerator from '@shell/utils/validators/formRules/index';
// import { CP_VERSIONS } from './../types/capi';
// import semver from 'semver';

/**
 *
 * @param t this.$store.getters[i18n/t]
 * @param param1 param1.key should be the (already localized) label of the field being validated
 * @param openAPIV3Schema cluster class variable schema.openapiv3schema
 *
 * @returns an array of validator functions that work with the form-validation mixin. These can be supplied to any component wth the labeled-form-element mixin using the rules prop
 */
export const openAPIV3SchemaValidators = function(
  t,
  { key = 'Value' },
  openAPIV3Schema
) {
  const {
    exclusiveMinimum,
    exclusiveMaximum,
    maxItems,
    maxLength,
    maximum,
    minItems,
    minLength,
    minimum,
    pattern,
    uniqueItems,
    required: requiredFields,
    format,
  } = openAPIV3Schema;

  const out = [];
  // an empty value is checked by the separate required rule; Number('') is 0, which would fail a minimum
  const isEmptyNumber = (val) => val === undefined || val === null || val === '';

  if (maximum) {
    if (exclusiveMaximum) {
      out.push((val) => !isEmptyNumber(val) && Number(val) >= Number(maximum) ? t('validation.exclusiveMaxValue', { key, maximum }) : undefined
      );
    } else {
      out.push((val) => !isEmptyNumber(val) && Number(val) > Number(maximum) ? t('validation.maxValue', { key, max: maximum }) : undefined
      );
    }
  }

  if (minimum !== undefined) {
    if (exclusiveMinimum) {
      out.push((val) => !isEmptyNumber(val) && Number(val) <= Number(minimum) ? t('validation.exclusiveMinValue', { key, minimum }) : undefined
      );
    } else {
      out.push((val) => !isEmptyNumber(val) && Number(val) < Number(minimum) ? t('validation.minValue', { key, min: minimum }) : undefined
      );
    }
  }
  if (minLength !== undefined) {
    out.push((val) => val && val.length < Number(minLength) ? t('validation.minLength', { key, min: minLength }) : undefined
    );
  }
  if (maxLength) {
    out.push((val) => val && val.length > Number(maxLength) ? t('validation.maxLength', { key, max: maxLength }) : undefined
    );
  }
  if (maxItems) {
    out.push((val) => val && val.length > maxItems ? t('validation.maxItems', { key, maxItems }) : undefined
    );
  }

  if (minItems !== undefined) {
    out.push((val) => val && val.length < minItems ? t('validation.minItems', { key, minItems }) : undefined
    );
  }

  if (pattern) {
    out.push(
      regexValidator(
        t('validation.pattern', { key, pattern }),
        new RegExp(pattern)
      )
    );
  }

  if (format && stringFormatValidators(t, { key }, format)) {
    out.push(stringFormatValidators(t, { key }, format));
  }

  if (uniqueItems) {
    out.push((val) => val && val.filter((item, index) => val.indexOf(item) !== index).length ? t('validation.uniqueItems', { key }) : undefined
    );
  }

  if (requiredFields) {
    out.push((val) => requiredFields.find((key) => val[key] === undefined) ? t('validation.requiredFields', {
      key,
      requiredFields: requiredFields.toString(),
    }) : undefined
    );
  }

  return out;
};

const regexValidator = function(
  errorMessage,
  regexp
) {
  return (val) => val && !val.match(regexp) ? errorMessage : undefined;
};

// strings can be evaluated against regular expressions by defining 'pattern' or validated against a common set of regexp using 'format'
/**
 *
 * @param t this.$store.getters[i18n/t]
 * @param param1 param1.key should be the (already localized) label of the field being validated
 * @param format one of a set list of string formats defined here https://github.com/kubernetes/apiextensions-apiserver/blob/master/pkg/apiserver/validation/formats.go
 *
 * @returns a form validator for the string format, OR undefined if the format specified is invalid or a format we're not validating for practical reasons
 */
const stringFormatValidators = function(
  t,
  { key = 'Value' },
  format
) {
  const formRules = formRulesGenerator(t, { key });
  const errorMessage = t('validation.stringFormat', { key, format });

  // there are actually 24 formats in total validated on the backend with some odd options eg ISBN, creditcard
  // this subset of formats are the most universal, which we can be confident we are validating correctly
  switch (format) {
  case 'hostname':
    return (val) => formRules.wildcardHostname(val);
  case 'ipv4':
    return (val) => (val && !isIpv4(val) ? errorMessage : undefined);
  case 'cidr':
    return (val) => (val && !isValidCIDR(val)) || val === '' ? errorMessage : undefined;
  case 'mac':
    return (val) => val && !isValidMac(val) ? errorMessage : undefined;
  case 'uuid':
    return regexValidator(
      errorMessage,
      /^[0-9a-f]{8}-?[0-9a-f]{4}-?[0-9a-f]{4}-?[0-9a-f]{4}-?[0-9a-f]{12}$/i
    );
  case 'uuid3':
    return regexValidator(
      errorMessage,
      /^[0-9a-f]{8}-?[0-9a-f]{4}-?3[0-9a-f]{3}-?[0-9a-f]{4}-?[0-9a-f]{12}$/i
    );
  case 'uuid4':
    return regexValidator(
      errorMessage,
      /^[0-9a-f]{8}-?[0-9a-f]{4}-?4[0-9a-f]{3}-?[89ab][0-9a-f]{3}-?[0-9a-f]{12}$/i
    );
  case 'uuid5':
    return regexValidator(
      errorMessage,
      /^[0-9a-f]{8}-?[0-9a-f]{4}-?5[0-9a-f]{3}-?[89ab][0-9a-f]{3}-?[0-9a-f]{12}$/i
    );
  default:
    return undefined;
  }
};

export const isDefined = (val) => val || val === false || !isEmpty(val);

// an empty default is no default: a required variable with default '' still needs input
export const isEmptyValue = (val) => val === undefined || val === null || val === '' || (Array.isArray(val) && !val.length);

// a value equal to a non-empty schema default is not validated
export const isDefaultValue = (schema = {}, value) => !isEmptyValue(schema.default) && isEqual(schema.default, value);

/**
 * validation rules for a template variable, as passed to an input's rules prop
 * an override input falls back to the global value, so it is never required
 */
export const variableRules = (t, variable, { isResourceOverride = false, key } = {}) => {
  const label = key || fieldLabel(variable);
  const rules = openAPIV3SchemaValidators(t, { key: label }, variable?.schema?.openAPIV3Schema || {});

  if (variable?.required && !isResourceOverride) {
    rules.push((val) => !isDefined(val) ? t('validation.required', { key: label }) : undefined);
  }

  return rules;
};

/**
 * error messages for a template variable's value, including the fields of every array item
 * a value equal to a non-empty schema default is not validated
 */
export const variableErrors = (t, variable, value, { isResourceOverride = false, key } = {}) => {
  const schema = variable?.schema?.openAPIV3Schema || {};

  if (isDefaultValue(schema, value)) {
    return [];
  }

  const label = key || fieldLabel(variable);
  const errors = variableRules(t, variable, { isResourceOverride, key: label }).map((rule) => rule(value)).filter((e) => !!e);

  if (isObjectListSchema(schema) && Array.isArray(value)) {
    const fields = itemFieldDefinitions(schema.items, itemOrder(variable));

    value.forEach((item, i) => {
      fields.forEach((field) => {
        errors.push(...variableErrors(t, field, item?.[field.name], { key: `${ label } ${ i + 1 }: ${ fieldLabel(field) }` }));
      });
    });
  }

  return errors;
};

// export const versionValidator = function(
//   t,
//   type
// ) {
//   return (version) => {
//     try {
//       if (!version || !version.startsWith('v')) {
//         return t('validation.version');
//       }

//       const validBuilds = CP_VERSIONS[type];

//       const parsedVersion = semver.parse(version);

//       if (validBuilds) {
//         return validBuilds.includes(parsedVersion?.build?.[0]) ? '' : t('validation.version');
//       }

//       return parsedVersion ? '' : t('validation.version');
//     } catch {
//       return t('validation.version');
//     }
//   };
// };

export const hostValidator = function(t) {
  return stringFormatValidators(t, { key: 'Host' }, 'hostname');
};

export const portValidator = function(t) {
  return (val) => val && isNaN(val) ? t('validation.port') : undefined;
};

export const cidrValidator = function(t) {
  return stringFormatValidators(t, { key: 'Value' }, 'cidr');
};

export const urlValidator = function(t) {
  return (val) => val && !val.match(/^https?:\/\/(.*)$/) ? t('validation.url') : undefined;
};

export const providerVersionValidator = function(t) {
  return (val) => val &&
    !val.match(
      /^v(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(?:-((?:0|[1-9]\d*|\d*[a-zA-Z-][0-9a-zA-Z-]*)(?:\.(?:0|[1-9]\d*|\d*[a-zA-Z-][0-9a-zA-Z-]*))*))?(?:\+([0-9a-zA-Z-]+(?:\.[0-9a-zA-Z-]+)*))?$/
    ) ? t('validation.version') : undefined;
};

export const providerNameValidator = function(t) {
  return (val) => val &&
    !val.match(
      /^[a-z0-9]([-a-z0-9]*[a-z0-9])?(\.[a-z0-9]([-a-z0-9]*[a-z0-9])?)*$/
    ) ? t('validation.name') : undefined;
};
