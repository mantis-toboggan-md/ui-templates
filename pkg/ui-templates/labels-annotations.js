
export const ANNOTATIONS = {
  GROUP:               'toboggan.md/group', // group in a sub-section
  SECTION:             'toboggan.md/section', // add to existing top-level section or insert new one
  HIGHLIGHT:           'toboggan.md/highlight', // show description more prominently and with info, warning, or error icon + colors
  LABEL:               'toboggan.md/label', // human-readable label
  DOCS:                'toboggan.md/docs', // link out to documentation
  TOGGLED_BY:          'toboggan.md/toggled-by', // gate visibility on a boolean var - template responsible for grouping
  SEARCH_TYPE:         'toboggan.md/type', // k8s resource type to search for and populate labeledselect w/
  DASHBAORD_COMPONENT: 'toboggan.md/component', // dashboard compon ent to render as the form input. Should be a component that lives in a formatter folder. Can load components from other extensions
  WIDEST:              'toboggan.md/widest', // render this component using the full width of the form, instead of half width as usual. Incompatible with highlight
  ITEM_LABEL:          'toboggan.md/item-label', // handlebars title of each item of an array of objects; context is item and index (1-based)
  COMPACT:             'toboggan.md/compact', // on an array of objects: render the single inputs of each item two to a row
  ITEM_ORDER:          'toboggan.md/item-order', // comma-separated field order of each item of an array of objects
  TEMPLATE:            'toboggan.md/template', // on created resources: namespace/name of the template that created them
  TEMPLATE_VALUES:     'toboggan.md/template-values', // on created resources: namespace/name of the configmap holding the form values
};

export const LABELS = {
  // on templates: utc time the version became the default of its series, e.g. 20261030T221034Z
  DEFAULT_VERSION: 'toboggan.md/default-version',
  // on templates: name of the version this one was saved from, in the same namespace  
  PARENT:          'toboggan.md/parent',
  // on templates: name of the version merged into the parent to make this one, in the same namespace  
  MERGE_PARENT:    'toboggan.md/merge-parent',
};
