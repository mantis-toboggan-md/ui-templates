// no imports: the file also runs in plain node TODO nb review

export const jsonClone = (x) => (x === undefined ? undefined : JSON.parse(JSON.stringify(x)));

const isPlainObject = (x) => !!x && typeof x === 'object' && !Array.isArray(x);

export const deepEqual = (a, b) => {
  if (a === b) {
    return true;
  }
  if (!a || !b || typeof a !== 'object' || typeof b !== 'object' || Array.isArray(a) !== Array.isArray(b)) {
    return false;
  }
  if (Array.isArray(a)) {
    return a.length === b.length && a.every((x, i) => deepEqual(x, b[i]));
  }
  const ka = Object.keys(a).filter((k) => a[k] !== undefined);
  const kb = Object.keys(b).filter((k) => b[k] !== undefined);

  return ka.length === kb.length && ka.every((k) => deepEqual(a[k], b[k]));
};

const unique = (list) => [...new Set(list)];

export const legacyPatchName = (p = {}) => `${ p.target }:${ p.path }${ p.iterate ? `@${ p.iterate }` : '' }`;

export const patchKey = (p = {}) => p.name || legacyPatchName(p);

const namedPatch = (p) => {
  const { name, ...rest } = p;

  return { name: name || legacyPatchName(p), ...rest };
};

export const canonicalDefaults = (entry = {}) => {
  const out = { name: entry.name };
  const variables = (entry.variables || []).filter((v) => v?.value !== undefined);
  const overrides = (entry.overrides || []).filter((o) => o?.value !== undefined && o?.value !== null && o?.value !== '');

  if (variables.length) {
    out.variables = variables;
  }
  if (overrides.length) {
    out.overrides = overrides;
  }

  return out;
};

export const rowIdOf = (kind, key) => `${ kind }:${ key }`;

export const indexSpec = (spec = {}) => {
  const items = {};
  const order = {
    variable: [], resource: [], patch: [], resourceDefaults: []
  };
  const add = (kind, key, scope, item, list) => {
    items[rowIdOf(kind, key)] = {
      kind, key, scope, item
    };
    list.push(key);
  };

  (spec.variables || []).forEach((v) => add('variable', v.name, null, v, order.variable));

  (spec.resources || []).forEach((r) => {
    const { variables, ...rest } = r;

    add('resource', r.name, null, rest, order.resource);
    if (variables?.length) {
      const list = order[`variable:${ r.name }`] = [];

      variables.forEach((v) => add('variable', `${ r.name }/${ v.name }`, r.name, v, list));
    }
  });

  (spec.patches || []).forEach((p) => add('patch', patchKey(p), null, namedPatch(p), order.patch));

  (spec.resourceDefaults || []).forEach((entry) => {
    const id = rowIdOf('resourceDefaults', entry.name);

    if (!items[id]) {
      add('resourceDefaults', entry.name, null, [], order.resourceDefaults);
    }
    items[id].item.push(canonicalDefaults(entry));
  });

  return { items, order };
};

export const splitVariable = (v) => {
  if (v === undefined) {
    return { definition: undefined, default: undefined };
  }
  const definition = jsonClone(v);
  const schema = definition.schema?.openAPIV3Schema;
  const dflt = schema?.default;

  if (schema) {
    delete schema.default;
  }

  return { definition, default: dflt };
};

export const joinVariable = (definition, dflt) => {
  if (definition === undefined) {
    return undefined;
  }
  const out = jsonClone(definition);

  if (dflt === undefined) {
    delete out.schema?.openAPIV3Schema?.default;
  } else {
    out.schema = out.schema || {};
    out.schema.openAPIV3Schema = out.schema.openAPIV3Schema || {};
    out.schema.openAPIV3Schema.default = jsonClone(dflt);
  }

  return out;
};

export const classify = (b, o, t) => {
  const oursChanged = !deepEqual(o, b);
  const theirsChanged = !deepEqual(t, b);

  if (!oursChanged && !theirsChanged) {
    return 'unchanged';
  }
  if (!theirsChanged) {
    return 'ours';
  }
  if (!oursChanged) {
    return 'theirs';
  }

  return deepEqual(o, t) ? 'both-same' : 'conflict';
};

export const rowStatus = (row) => {
  const statuses = row.parts.map((p) => row.partStatus[p]);

  if (statuses.includes('conflict')) {
    return 'conflict';
  }

  return statuses.some((s) => s !== 'unchanged') ? 'changed' : 'unchanged';
};

const VALIDATION_KEYS = [
  'type', 'enum', 'pattern', 'format', 'minimum', 'maximum', 'exclusiveMinimum', 'exclusiveMaximum', 'minLength', 'maxLength',
  'minItems', 'maxItems', 'uniqueItems', 'required', 'items', 'properties', 'additionalProperties', 'x-kubernetes-int-or-string',
  'x-kubernetes-preserve-unknown-fields', 'allOf', 'anyOf', 'oneOf', 'not'
];
const PATCH_KEYS = ['template', 'path', 'target', 'op', 'iterate'];
const RESOURCE_KEYS = ['template', 'min', 'max', 'when', 'k8s-type', 'overrides', 'required'];

const differingKeys = (from, to, keys) => keys.filter((k) => !deepEqual(from?.[k], to?.[k]));

export const changeCategories = (kind, from, to) => {
  if (from === undefined && to === undefined) {
    return [];
  }
  if (from === undefined) {
    return ['added'];
  }
  if (to === undefined) {
    return ['removed'];
  }
  if (deepEqual(from, to)) {
    return [];
  }

  let out = [];

  if (kind === 'variable') {
    const a = from.schema?.openAPIV3Schema || {};
    const b = to.schema?.openAPIV3Schema || {};

    if (a.default === undefined && b.default !== undefined) {
      out.push('default-added');
    } else if (a.default !== undefined && b.default === undefined) {
      out.push('default-removed');
    } else if (!deepEqual(a.default, b.default)) {
      out.push('default-changed');
    }
    if (differingKeys(a, b, VALIDATION_KEYS).length || !deepEqual(from.required, to.required)) {
      out.push('validation');
    }
    if (differingKeys(a, b, ['description', 'example']).length || !deepEqual(from.metadata, to.metadata)) {
      out.push('presentation');
    }
  } else if (kind === 'patch') {
    out = differingKeys(from, to, PATCH_KEYS);
  } else if (kind === 'resource') {
    out = differingKeys(from, to, RESOURCE_KEYS);
  } else {
    return ['changed'];
  }

  return out.length ? out : ['other'];
};

export const defaultPick = (status, prefer) => ({
  unchanged:   'base',
  ours:        'ours',
  theirs:      'theirs',
  'both-same': 'ours',
  conflict:    prefer,
}[status]);

const partValue = (row, side, part) => (part === 'item' ? row.items[side] : splitVariable(row.items[side])[part]);

export const applyPrefer = (rows, prefer) => {
  rows.forEach((row) => {
    if (!row.touched) {
      row.parts.forEach((part) => {
        row.pick[part] = defaultPick(row.partStatus[part], prefer);
      });
    }
  });
};

export const resolve = (row) => {
  if (row.edited !== undefined) {
    return row.edited;
  }
  if (row.parts.includes('item')) {
    return row.items[row.pick.item];
  }

  return joinVariable(splitVariable(row.items[row.pick.definition]).definition, splitVariable(row.items[row.pick.default]).default);
};

export const resultClass = (row) => {
  const base = row.items.base;
  const result = resolve(row);

  if (base === undefined && result === undefined) {
    return 'unchanged';
  }
  if (base === undefined) {
    return 'added';
  }
  if (result === undefined) {
    return 'removed';
  }

  return deepEqual(base, result) ? 'unchanged' : 'changed';
};

const sameRelativeOrder = (a, b) => {
  const inA = a.filter((k) => b.includes(k));
  const inB = b.filter((k) => a.includes(k));

  return inA.every((k, i) => k === inB[i]);
};

// order: theirs, then keys of ours and base after their nearest preceding key TODO nb review
// ours goes first when only ours reordered keys of base TODO nb review
export const mergeOrder = (theirs = [], ours = [], base = []) => {
  const oursFirst = sameRelativeOrder(theirs, base) && !sameRelativeOrder(ours, base);
  const [first, second] = oursFirst ? [ours, theirs] : [theirs, ours];
  const out = [...first];
  const insertFrom = (src) => src.forEach((key, i) => {
    if (out.includes(key)) {
      return;
    }
    let at = 0;

    for (let j = i - 1; j >= 0; j--) {
      const found = out.indexOf(src[j]);

      if (found !== -1) {
        at = found + 1;
        break;
      }
    }
    out.splice(at, 0, key);
  });

  insertFrom(second);
  insertFrom(base);

  return out;
};

export const buildRows = ({ base = {}, ours = {}, theirs = {} }, prefer = 'theirs') => {
  const idx = {
    base: indexSpec(base), ours: indexSpec(ours), theirs: indexSpec(theirs)
  };
  const ids = unique([...Object.keys(idx.theirs.items), ...Object.keys(idx.ours.items), ...Object.keys(idx.base.items)]);

  const rows = ids.map((id) => {
    const entry = idx.ours.items[id] || idx.theirs.items[id] || idx.base.items[id];
    const items = {
      base: idx.base.items[id]?.item, ours: idx.ours.items[id]?.item, theirs: idx.theirs.items[id]?.item
    };
    const partMode = entry.kind === 'variable' && items.base !== undefined && items.ours !== undefined && items.theirs !== undefined;
    const row = {
      id,
      kind:       entry.kind,
      key:        entry.key,
      scope:      entry.scope,
      items,
      parts:      partMode ? ['definition', 'default'] : ['item'],
      partStatus: {},
      pick:       {},
      edited:     undefined,
      touched:    false,
      categories: {
        ours:   changeCategories(entry.kind, items.base, items.ours),
        theirs: changeCategories(entry.kind, items.base, items.theirs),
      },
    };

    row.parts.forEach((part) => {
      row.partStatus[part] = classify(partValue(row, 'base', part), partValue(row, 'ours', part), partValue(row, 'theirs', part));
      row.pick[part] = defaultPick(row.partStatus[part], prefer);
    });

    return row;
  });

  const lists = unique([...Object.keys(idx.theirs.order), ...Object.keys(idx.ours.order), ...Object.keys(idx.base.order)]);
  const order = lists.reduce((all, list) => {
    all[list] = mergeOrder(idx.theirs.order[list], idx.ours.order[list], idx.base.order[list]);

    return all;
  }, {});

  return { rows, order };
};

export const assembleSpec = (rows, order) => {
  const byId = rows.reduce((all, row) => ({ ...all, [row.id]: row }), {});
  const resolved = (kind, key) => {
    const row = byId[rowIdOf(kind, key)];

    return row ? jsonClone(resolve(row)) : undefined;
  };
  const present = (x) => x !== undefined;

  const variables = (order.variable || []).map((k) => resolved('variable', k)).filter(present);

  const resources = (order.resource || []).map((k) => {
    const r = resolved('resource', k);

    if (!r) {
      return undefined;
    }
    const scoped = (order[`variable:${ k }`] || []).map((vk) => resolved('variable', vk)).filter(present);

    delete r.variables;
    if (scoped.length) {
      r.variables = scoped;
    }

    return r;
  }).filter(present);

  const patches = (order.patch || []).map((k) => resolved('patch', k)).filter(present).map(namedPatch);

  const resourceDefaults = (order.resourceDefaults || []).map((k) => resolved('resourceDefaults', k)).filter(present).flat();

  return {
    variables, resources, patches, resourceDefaults
  };
};

export const moveKey = (list, key, delta, isPresent = () => true) => {
  const present = list.filter(isPresent);
  const from = present.indexOf(key);
  const to = from + delta;

  if (from === -1 || to < 0 || to >= present.length || delta === 0) {
    return [...list];
  }
  const target = present[to];
  const out = list.filter((k) => k !== key);
  const at = out.indexOf(target);

  out.splice(delta > 0 ? at + 1 : at, 0, key);

  return out;
};

const VARIABLE_REF = /\bvariables\.([A-Za-z_$][\w$]*)/g;
const ITERATE_REF = /\biterate\.overrides\.([A-Za-z_$][\w$]*)/g;

const matches = (text, re) => [...`${ text || '' }`.matchAll(re)].map((m) => m[1]);

export const variableRefs = (text) => unique([...matches(text, VARIABLE_REF), ...matches(text, ITERATE_REF)]);

export const patchReads = (patch) => variableRefs(patch?.template);

export const whenReads = (resource) => variableRefs(resource?.when);

const toggledBy = (v) => `${ v?.metadata?.annotations?.['toboggan.md/toggled-by'] || '' }`.split(',').map((n) => n.trim()).filter((n) => !!n);

export const danglingRefs = (spec = {}) => {
  const globals = new Set((spec.variables || []).map((v) => v.name));
  const resources = (spec.resources || []).reduce((all, r) => ({ ...all, [r.name]: r }), {});
  const scopedNames = (resourceName) => (resources[resourceName]?.variables || []).map((v) => v.name);
  const known = (name, resourceName) => globals.has(name) || scopedNames(resourceName).includes(name);
  const out = [];

  (spec.patches || []).forEach((p) => {
    const key = patchKey(p);

    if (p.target && !resources[p.target]) {
      out.push({
        type: 'patch', key, ref: p.target
      });
    }
    if (p.iterate && !resources[p.iterate]) {
      out.push({
        type: 'patch', key, ref: p.iterate
      });
    }
    unique(matches(p.template, VARIABLE_REF)).filter((n) => !known(n, p.target)).forEach((ref) => out.push({
      type: 'patch', key, ref
    }));
    unique(matches(p.template, ITERATE_REF)).filter((n) => !known(n, p.iterate)).forEach((ref) => out.push({
      type: 'patch', key, ref
    }));
  });

  (spec.resources || []).forEach((r) => {
    whenReads(r).filter((n) => !known(n, r.name)).forEach((ref) => out.push({
      type: 'resource', key: r.name, ref
    }));
    (r.overrides || []).filter((n) => !globals.has(n)).forEach((ref) => out.push({
      type: 'resource', key: r.name, ref
    }));
    (r.variables || []).forEach((v) => toggledBy(v).filter((n) => !known(n, r.name)).forEach((ref) => out.push({
      type: 'variable', key: `${ r.name }/${ v.name }`, ref
    })));
  });

  (spec.variables || []).forEach((v) => toggledBy(v).filter((n) => !globals.has(n)).forEach((ref) => out.push({
    type: 'variable', key: v.name, ref
  })));

  return out;
};

export const specWithDefaults = (spec = {}, variables = [], resources = {}) => {
  const out = jsonClone(spec) || {};

  (out.variables || []).forEach((v) => {
    const value = (variables || []).find((c) => c.name === v.name)?.value;

    if (value !== undefined) {
      v.schema = v.schema || {};
      v.schema.openAPIV3Schema = v.schema.openAPIV3Schema || {};
      v.schema.openAPIV3Schema.default = jsonClone(value);
    }
  });

  out.resourceDefaults = Object.keys(resources || {}).reduce((all, name) => {
    all.push(...(resources[name] || []).map((r) => ({
      name, overrides: jsonClone(r.overrides), variables: jsonClone(r.variables)
    })));

    return all;
  }, []);

  return out;
};

export const requestedResourcesFromDefaults = (spec = {}) => (spec.resourceDefaults || []).reduce((all, r) => {
  all[r.name] = all[r.name] || [];
  all[r.name].push({ overrides: jsonClone(r.overrides) || [], variables: jsonClone(r.variables) || [] });

  return all;
}, {});

// a boolean without a default is false, as in the variables form TODO nb review
export const defaultValues = (spec = {}) => (spec.variables || []).reduce((all, v) => {
  const schema = v.schema?.openAPIV3Schema || {};
  const value = schema.type === 'boolean' && !schema.default ? false : schema.default;

  if (value !== undefined) {
    all.push({ name: v.name, value: jsonClone(value) });
  }

  return all;
}, []);

const createdAt = (t) => t?.metadata?.creationTimestamp || '';

/**
 * base version for a merge into ours
 * @param annotations annotation names whose value is a template id, in priority order TODO nb review
 */
export const suggestBase = (ours, versions = [], annotations = []) => {
  const byId = (id) => versions.find((t) => t.id === id && t.id !== ours?.id);

  for (const name of annotations) {
    const found = byId(ours?.metadata?.annotations?.[name]);

    if (found) {
      return found;
    }
  }

  const oursVersion = ours?.spec?.version || '';

  return versions.filter((t) => t.id !== ours?.id && t.spec?.version && oursVersion.startsWith(`${ t.spec.version }-`))
    .sort((a, b) => b.spec.version.length - a.spec.version.length)[0] || null;
};

export const suggestTheirs = (ours, base, versions = []) => [...versions]
  .filter((t) => t.id !== ours?.id && t.id !== base?.id)
  .sort((a, b) => createdAt(b).localeCompare(createdAt(a)))[0] || null;

// live reduced to the keys gen sets, so fields added by controllers do not show as changes TODO nb review
export const projectOnto = (live, gen) => {
  if (isPlainObject(live) && isPlainObject(gen)) {
    return Object.keys(gen).filter((k) => k in live).reduce((all, k) => ({ ...all, [k]: projectOnto(live[k], gen[k]) }), {});
  }
  if (Array.isArray(live) && Array.isArray(gen)) {
    return live.map((item, i) => (i < gen.length ? projectOnto(item, gen[i]) : item));
  }

  return live;
};
