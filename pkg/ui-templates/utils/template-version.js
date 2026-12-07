import { DESCRIPTION } from '@shell/config/labels-annotations';
import { LABELS } from '../labels-annotations.js';
import { defaultVersionLabelValue, seriesOf, setParentLabels } from './template-series';
import { jsonClone } from './template-merge';

const TEMPLATE_TYPE = 'toboggan.md.template';

// parent, mergeParent: the template models the new version is made from  
export const saveTemplateVersion = async(store, source, spec, {
  version, name, description, makeDefault = false, parent, mergeParent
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
  setParentLabels(labels, model.metadata.namespace, parent, mergeParent);
  model.metadata.labels = labels;

  const annotations = { ...(model.metadata.annotations || {}) };

  if (description) {
    annotations[DESCRIPTION] = description;
  } else {
    delete annotations[DESCRIPTION];
  }
  model.metadata.annotations = annotations;

  return model.save();
};
