<!-- eslint-disable @typescript-eslint/no-empty-function -->
<script>
import Handlebars from 'handlebars';
import cloneDeep from 'lodash/cloneDeep';
import { mapGetters } from 'vuex';
import { RcButton } from '@components/RcButton';
import { RcSection, RcSectionActions } from '@components/RcSection';
import { _CREATE, _VIEW } from '@shell/config/query-params';
import Variable from './Variable.vue';
import { ANNOTATIONS } from '../../labels-annotations.js';
import { defaultItem, fieldValue, itemFieldDefinitions, itemOrder } from '../../utils/object-list';
import { needsInputIn } from '../../utils/template-variables';
import { isEmptyValue } from '../../utils/validators';

let nextKey = 0;

export default {
  name: 'TemplateObjectList',

  emits: ['update:value'],

  components: {
    RcButton, RcSection, RcSectionActions, Variable
  },

  props: {
    value: {
      type:    Array,
      default: () => []
    },

    // template variable, or item field, whose schema is an array of objects
    variable: {
      type:     Object,
      required: true
    },

    label: {
      type:    String,
      default: ''
    },

    required: {
      type:    Boolean,
      default: false
    },

    mode: {
      type:    String,
      default: _CREATE
    },

    uitemplate: {
      type:    Object,
      default: () => ({})
    },

    globalVariables: {
      type:    Array,
      default: () => []
    },

    resourceConfiguration: {
      type:    Object,
      default: () => ({})
    },

    clusterNamespace: {
      type:    String,
      default: ''
    },

    registerBeforeHook: {
      type:    Function,
      default: () => {}
    },

    registerAfterHook: {
      type:    Function,
      default: () => {}
    },
  },

  data() {
    // openKeys: items that start open, decided once per item so a section does not close while it is filled in
    return {
      keys: [], openKeys: [], adding: false
    };
  },

  watch: {
    // keys keep each item's section mounted when an earlier item is removed
    'items.length': {
      handler(length) {
        while (this.keys.length < length) {
          if (this.adding || needsInputIn(this.fields, this.items[this.keys.length])) {
            this.openKeys.push(nextKey);
          }
          this.keys.push(nextKey++);
        }
        this.adding = false;
        this.keys.splice(length);
      },
      immediate: true
    }
  },

  computed: {
    ...mapGetters({ t: 'i18n/t' }),

    schema() {
      return this.variable?.schema?.openAPIV3Schema || {};
    },
    items() {
      return Array.isArray(this.value) ? this.value : [];
    },

    fields() {
      return itemFieldDefinitions(this.schema.items, itemOrder(this.variable));
    },

    titleTemplate() {
      const expression = this.variable?.metadata?.annotations?.[ANNOTATIONS.ITEM_LABEL];

      if (!expression) {
        return null;
      }

      try {
        return Handlebars.compile(expression, { noEscape: true });
      } catch {
        return null;
      }
    },

    // present and not 'false'
    compact() {
      const value = this.variable?.metadata?.annotations?.[ANNOTATIONS.COMPACT];

      return value !== undefined && value !== 'false';
    },

    isView() {
      return this.mode === _VIEW;
    },

    canAdd() {
      return this.schema.maxItems === undefined || this.items.length < this.schema.maxItems;
    },

    canRemove() {
      return this.items.length > (this.schema.minItems || 0);
    },
  },

  methods: {
    itemTitle(item, idx) {
      let title = '';

      if (this.titleTemplate) {
        try {
          title = this.titleTemplate({ item, index: idx + 1 }).trim();
        } catch {}
      }

      return title || `${ this.label } ${ idx + 1 }`;
    },

    // sibling fields, in the shape toboggan.md/toggled-by reads
    fieldValues(item) {
      return this.fields.map((field) => ({ name: field.name, value: item?.[field.name] }));
    },

    itemActions(item, idx) {
      const title = this.itemTitle(item, idx);
      const actions = [];

      if (this.canAdd) {
        actions.push({
          icon:      'copy',
          ariaLabel: this.t('uitemplate.objectList.clone', { item: title }),
          action:    () => this.clone(idx)
        });
      }
      if (this.canRemove) {
        actions.push({
          icon:      'trash',
          ariaLabel: this.t('uitemplate.objectList.remove', { item: title }),
          action:    () => this.remove(idx)
        });
      }

      return actions;
    },

    setField(idx, name, val) {
      const items = [...this.items];
      const item = { ...items[idx] };
      const schema = this.fields.find((f) => f.name === name)?.schema?.openAPIV3Schema;

      // an emptied field is left out of the item, so the patch does not write empty strings or lists
      if (isEmptyValue(val)) {
        delete item[name];
      } else {
        item[name] = fieldValue(schema, val);
      }
      items[idx] = item;

      this.$emit('update:value', items);
    },

    add() {
      this.adding = true;
      this.$emit('update:value', [...this.items, defaultItem(this.schema.items)]);
    },

    // the items.length watcher only appends keys, so the copy's key is inserted here, before the emit
    //  
    clone(idx) {
      const items = [...this.items];
      const key = nextKey++;

      items.splice(idx + 1, 0, cloneDeep(items[idx]));
      this.keys.splice(idx + 1, 0, key);
      this.openKeys.push(key);

      this.$emit('update:value', items);
    },

    remove(idx) {
      const items = [...this.items];

      items.splice(idx, 1);
      this.keys.splice(idx, 1);

      this.$emit('update:value', items);
    },
  }
};
</script>

<template>
  <div class="object-list">
    <RcSection
      v-for="(item, i) in items"
      :key="keys[i]"
      type="secondary"
      mode="with-header"
      :expandable="true"
      :expanded="openKeys.includes(keys[i])"
      :title="itemTitle(item, i)"
    >
      <template
        v-if="!isView && (canRemove || canAdd)"
        #actions
      >
        <RcSectionActions :actions="itemActions(item, i)" />
      </template>
      <div :class="compact ? 'item-fields-compact' : 'item-fields'">
        <Variable
          v-for="field in fields"
          :key="field.name"
          :compact="compact"
          :variable="field"
          :value="item[field.name]"
          :all-variables="fieldValues(item)"
          :all-definitions="fields"
          :global-variables="globalVariables"
          :uitemplate="uitemplate"
          :resource-configuration="resourceConfiguration"
          :cluster-namespace="clusterNamespace"
          :register-before-hook="registerBeforeHook"
          :register-after-hook="registerAfterHook"
          :mode="mode"
          @update:value="(val) => setField(i, field.name, val)"
        />
      </div>
    </RcSection>
    <div v-if="!isView">
      <RcButton
        type="button"
        variant="secondary"
        left-icon="plus"
        :disabled="!canAdd"
        :aria-label="t('uitemplate.objectList.addTo', { label })"
        @click="add"
      >
        {{ t('uitemplate.objectList.add') }}
      </RcButton>
    </div>
  </div>
</template>

<style lang="scss" scoped>
.object-list {
  display: flex;
  flex-direction: column;
  gap: var(--gap-md);
}

.item-fields {
  display: flex;
  flex-direction: column;
  gap: var(--gap-md);
}

.item-fields-compact {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: var(--gap-md);

  // Variable roots are children of this component's grid, so the scoped selector reaches them
  // each field spans a banner row, an input row and a help row, so inputs side by side align when only one has a banner
  & > * {
    display: grid;
    grid-row: span 3;
    grid-template-rows: subgrid;
    row-gap: 0;
  }

  & > .compact-wide {
    grid-column: 1 / -1;
  }
}
</style>
