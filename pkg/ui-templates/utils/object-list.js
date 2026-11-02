import cloneDeep from 'lodash/cloneDeep';
import { ANNOTATIONS } from '../labels-annotations.js';

// an array of objects with defined fields is edited as a list of item sections
export const isObjectListSchema = (schema = {}) => schema.type === 'array' && schema.items?.type === 'object' && !!schema.items?.properties;

/**
 * variable definitions for the fields of one array item
 * a field schema may carry metadata.annotations with the same keys a template variable uses
 * @param itemsSchema schema.openAPIV3Schema.items of an object list variable
 */
export const itemFieldDefinitions = (itemsSchema = {}, order = '') => {
  const required = itemsSchema.required || [];
  const fields = Object.entries(itemsSchema.properties || {}).map(([name, schema = {}]) => ({
    name,
    required: required.includes(name),
    metadata: schema.metadata || {},
    schema:   { openAPIV3Schema: schema },
  }));

  return sortFields(fields, order);
};

/**
 * the api server stores properties as a map and returns its keys sorted, so field order comes from the
 * toboggan.md/item-order annotation; fields it does not list follow in name order
 */
const sortFields = (fields, order = '') => {
  const names = order.split(',').map((n) => n.trim()).filter((n) => !!n);
  const position = (field) => (names.includes(field.name) ? names.indexOf(field.name) : names.length);

  return fields.sort((a, b) => position(a) - position(b) || a.name.localeCompare(b.name));
};

export const itemOrder = (definition = {}) => definition.metadata?.annotations?.[ANNOTATIONS.ITEM_ORDER] || '';

// number inputs emit strings; item values reach the manifest through json, so they keep their type
export const fieldValue = (schema = {}, val) => {
  if ((schema.type === 'integer' || schema.type === 'number') && typeof val === 'string' && val.trim() !== '' && !isNaN(Number(val))) {
    return Number(val);
  }

  return val;
};

// a new item holds the field defaults; booleans without a default start false
export const defaultItem = (itemsSchema = {}) => itemFieldDefinitions(itemsSchema).reduce((item, field) => {
  const schema = field.schema.openAPIV3Schema;

  if (schema.default !== undefined) {
    item[field.name] = cloneDeep(schema.default);
  } else if (schema.type === 'boolean') {
    item[field.name] = false;
  }

  return item;
}, {});

export const fieldLabel = (definition = {}) => definition.metadata?.annotations?.[ANNOTATIONS.LABEL] || definition.name;
