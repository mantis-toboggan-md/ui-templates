import { DESCRIPTION } from '@shell/config/labels-annotations';
import { ANNOTATIONS, LABELS } from '../labels-annotations.js';
import { defaultVersionLabelValue, seriesOf } from './template-series';
import { jsonClone } from './template-merge';

const TEMPLATE_TYPE = 'toboggan.md.template';

export const saveTemplateVersion = async(store, source, spec, {
  version, name, description, makeDefault = false, derivedFrom, mergedFrom
} = {}) => {
  const storeName = store.getters['currentStore'](TEMPLATE_TYPE);
  const model = await store.dispatch(`${ storeName }/clone`, { resource: source });

  model.cleanForNew();
  model.metadata.name = name;
  model.metadata.namespace = source.metadata?.namespace;
  model.spec = {
    ...jsonClone(spec), series: seriesOf(source), version
  };

  const labels = { ...(model.metadata.labels || {}) };

  delete labels[LABELS.DEFAULT_VERSION];
  if (makeDefault) {
    labels[LABELS.DEFAULT_VERSION] = defaultVersionLabelValue();
  }
  model.metadata.labels = labels;

  const annotations = { ...(model.metadata.annotations || {}) };
  const setOrDelete = (key, value) => {
    if (value) {
      annotations[key] = value;
    } else {
      delete annotations[key];
    }
  };

  setOrDelete(DESCRIPTION, description);
  setOrDelete(ANNOTATIONS.DERIVED_FROM, derivedFrom);
  setOrDelete(ANNOTATIONS.MERGED_FROM, mergedFrom);
  model.metadata.annotations = annotations;

  return model.save();
};
