import { ANNOTATIONS, LABELS } from '../labels-annotations.js';

// a template without spec.series is a series of its own
export const seriesOf = (template) => template?.spec?.series || template?.id || '';

export const versionLabel = (template) => template?.spec?.version || template?.metadata?.name || '';

// newest first
export const sortVersions = (templates = []) => [...templates].sort((a, b) => {
  return (b.metadata?.creationTimestamp || '').localeCompare(a.metadata?.creationTimestamp || '');
});

// label value: the utc time the version became the default, in iso 8601 basic format, e.g. 20261030T221034Z
// label values cannot contain ':', so the extended format is not possible
export const defaultVersionLabelValue = (date = new Date()) => date.toISOString().replace(/\.\d+/, '').replace(/[-:]/g, '');

// ms since epoch from the default version label; 0 when absent or invalid
// a date without a time (20261030) is midnight utc
export const defaultSince = (template) => {
  const value = template?.metadata?.labels?.[LABELS.DEFAULT_VERSION] || '';
  const m = value.match(/^(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2})(\d{2})Z)?$/);

  if (!m) {
    return 0;
  }

  const [, y, mo, d, h = 0, mi = 0, s = 0] = m;
  const time = Date.UTC(+y, mo - 1, +d, +h, +mi, +s);

  return Number.isNaN(time) ? 0 : time;
};

// the version a series opens with: the most recently labelled default, else the newest
// earlier default labels are kept, so the label with the latest time wins
export const defaultVersion = (templates = []) => {
  const sorted = sortVersions(templates);

  return sorted.reduce((best, t) => (defaultSince(t) > defaultSince(best) ? t : best), sorted[0]) || null;
};

// a kubernetes label value holds at most 63 characters  
export const LABEL_VALUE_MAX = 63;

/**
 * sets or removes the parent labels on a copy that keeps its source's labels  
 * a label value cannot hold a namespace or a longer name, so such a parent is not recorded  
 */
export const setParentLabels = (labels, namespace, parent, mergeParent) => {
  [[LABELS.PARENT, parent], [LABELS.MERGE_PARENT, mergeParent]].forEach(([label, t]) => {
    const name = t?.metadata?.name || '';

    if (name && name.length <= LABEL_VALUE_MAX && t.metadata.namespace === namespace) {
      labels[label] = name;
    } else {
      delete labels[label];
    }
  });
};

// lowercase RFC 1123 subdomain: invalid characters become hyphens
export const toResourceName = (value = '', maxLength = 253) => {
  return value.toLowerCase().replace(/[^a-z0-9.-]+/g, '-').replace(/^[^a-z0-9]+/, '').slice(0, maxLength)
    .replace(/[^a-z0-9]+$/, '');
};

/**
 * namespace/name of the configmap that keeps the form values of resources created from a template
 * it goes in the namespace of the first resource of the type the form was opened for,
 * else the first namespaced resource, else default
 * @param entries [{ resourceName, object }] from generateObjects
 */
export const defaultValuesRef = (entries = [], uitemplate = {}, resourceType = '') => {
  const typeOf = (resourceName) => (uitemplate.spec?.resources || []).find((r) => r.name === resourceName)?.['k8s-type'];
  const primary = entries.find((e) => typeOf(e.resourceName) === resourceType)?.object;
  const namespace = primary?.metadata?.namespace || entries.find((e) => e.object?.metadata?.namespace)?.object.metadata.namespace || 'default';
  const kind = (primary?.kind || 'resource').toLowerCase();
  const name = toResourceName(`${ kind }-${ primary?.metadata?.name || uitemplate.metadata?.name }-template-values`);

  return { namespace, name };
};

// requested resources without the patched objects generateObjects attaches to them
const resourceValues = (requestedResources = {}) => Object.keys(requestedResources).reduce((all, name) => {
  all[name] = (requestedResources[name] || []).map((r) => ({ variables: r.variables || [], overrides: r.overrides || [] }));

  return all;
}, {});

export const valuesConfigMap = (ref, templateId, variables = [], requestedResources = {}) => ({
  apiVersion: 'v1',
  kind:       'ConfigMap',
  metadata:   {
    name:        ref.name,
    namespace:   ref.namespace,
    annotations: { [ANNOTATIONS.TEMPLATE]: templateId }
  },
  data: {
    template:  templateId,
    variables: JSON.stringify(variables.reduce((all, v) => {
      if (v.value !== undefined) {
        all[v.name] = v.value;
      }

      return all;
    }, {}), null, 2),
    resources: JSON.stringify(resourceValues(requestedResources), null, 2),
  }
});

// form values from a configmap written by valuesConfigMap
export const parseValuesConfigMap = (configMap) => {
  const data = configMap?.data || {};
  const variables = JSON.parse(data.variables || '{}');

  return {
    templateId: data.template,
    variables:  Object.keys(variables).map((name) => ({ name, value: variables[name] })),
    resources:  JSON.parse(data.resources || '{}'),
  };
};
