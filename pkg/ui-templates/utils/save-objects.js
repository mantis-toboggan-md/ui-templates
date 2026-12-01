import { SCHEMA } from '@shell/config/types';

const isNotFound = (e) => e?._status === 404 || e?.status === 404;

// the steve schema for an object's apiVersion and kind
export const schemaFor = (store, storeName, obj) => {
  const apiVersion = obj?.apiVersion || '';
  const group = apiVersion.includes('/') ? apiVersion.split('/')[0] : '';

  return store.getters[`${ storeName }/all`](SCHEMA).find((s) => s.attributes?.kind === obj?.kind && (s.attributes?.group || '') === group);
};

const objectUrl = (schema, obj) => {
  const { namespace, name } = obj.metadata || {};

  return `${ schema.links?.collection }/${ namespace ? `${ namespace }/${ name }` : name }`;
};

// the object as it is in the cluster, or null when it does not exist TODO nb review
export const fetchExisting = async(store, storeName, obj) => {
  const schema = schemaFor(store, storeName, obj);

  if (!schema) {
    throw new Error(`No schema found for ${ obj?.apiVersion } ${ obj?.kind }`);
  }

  try {
    return await store.dispatch(`${ storeName }/request`, { url: objectUrl(schema, obj) });
  } catch (e) {
    if (isNotFound(e)) {
      return null;
    }
    throw e;
  }
};

/**
 * create each object in order, or with update, replace those that exist; requests are made as the current user
 * the cluster apply action needs read access to the management cluster, which standard users do not have
 * creating does not read first: a user may be allowed to create a type but not to read it
 * an updated object keeps the labels and annotations it has and gains the template's
 */
export const saveObjects = async(store, storeName, objects = [], { update = false } = {}) => {
  for (const obj of objects) {
    const schema = schemaFor(store, storeName, obj);

    if (!schema) {
      throw new Error(`No schema found for ${ obj?.apiVersion } ${ obj?.kind }`);
    }

    const { namespace, name } = obj.metadata || {};
    const id = namespace ? `${ namespace }/${ name }` : name;
    const collection = schema.links?.collection;
    let existing;

    if (update) {
      try {
        existing = await store.dispatch(`${ storeName }/request`, { url: `${ collection }/${ id }` });
      } catch (e) {
        if (!isNotFound(e)) {
          throw e;
        }
      }
    }

    const body = { ...obj, type: schema.id };

    if (existing) {
      body.metadata = {
        ...obj.metadata,
        resourceVersion: existing.metadata?.resourceVersion,
        labels:          { ...(existing.metadata?.labels || {}), ...(obj.metadata?.labels || {}) },
        annotations:     { ...(existing.metadata?.annotations || {}), ...(obj.metadata?.annotations || {}) },
      };
      await store.dispatch(`${ storeName }/request`, {
        url: `${ collection }/${ id }`, method: 'PUT', data: body
      });
    } else {
      await store.dispatch(`${ storeName }/request`, {
        url: collection, method: 'POST', data: body
      });
    }
  }
};
