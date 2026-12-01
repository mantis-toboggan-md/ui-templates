<script setup>
import { computed } from 'vue';
import { useStore } from 'vuex';
import ArrayList from '@shell/components/form/ArrayList.vue';
import { RcButton } from '@components/RcButton';
import { RcIcon } from '@components/RcIcon';
import { useI18n } from '@shell/composables/useI18n';

// every other ArrayList prop passes through $attrs
//  
defineOptions({ inheritAttrs: false });

const props = defineProps({
  value: {
    type:    Array,
    default: null
  },

  maxItems: {
    type:    Number,
    default: undefined
  },
});

const emit = defineEmits(['update:value']);

const { t } = useI18n(useStore());

const items = computed(() => (Array.isArray(props.value) ? props.value : []));

const canClone = computed(() => props.maxItems === undefined || items.value.length < props.maxItems);

// ArrayList has no insert method, so the new list is built here
// row.value is used for the cloned row: ArrayList emits typed text after a 50ms debounce, so value can be behind
//  
function clone(i, row) {
  const current = typeof row.value === 'string' ? row.value.trim() : row.value;
  const next = [...items.value];

  next[i] = current;
  next.splice(i + 1, 0, current);

  emit('update:value', next);
}
</script>

<template>
  <ArrayList
    v-bind="$attrs"
    class="template-array-list"
    :value="value"
    @update:value="(v) => emit('update:value', v)"
  >
    <template #remove-button="{ remove, i, row }">
      <div class="row-actions">
        <RcButton
          variant="link"
          size="medium"
          class="icon-action"
          :disabled="!canClone"
          :aria-label="t('uitemplate.arrayList.clone', { index: i + 1 })"
          :data-testid="`template-array-list-clone-${ i }`"
          @click="clone(i, row)"
        >
          <RcIcon
            type="copy"
            size="medium"
          />
        </RcButton>
        <RcButton
          variant="link"
          size="medium"
          class="icon-action"
          :aria-label="t('generic.ariaLabel.remove', { index: i + 1 })"
          :data-testid="`template-array-list-remove-${ i }`"
          @click="remove"
        >
          <RcIcon
            type="trash"
            size="medium"
          />
        </RcButton>
      </div>
    </template>
  </ArrayList>
</template>

<style lang="scss" scoped>
.row-actions {
  display: flex;
  gap: var(--gap);
}
</style>
