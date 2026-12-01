<script setup>
import { computed, onBeforeUnmount, onMounted, ref } from 'vue';
import { useStore } from 'vuex';
import { RcIcon } from '@components/RcIcon';
import Checkbox from '@components/Form/Checkbox/Checkbox.vue';
import { useI18n } from '@shell/composables/useI18n';

const props = defineProps({
  // see summaryEntries in utils/form-summary.js
  //  
  entries: {
    type:    Array,
    default: () => []
  },

  canPreview: {
    type:    Boolean,
    default: false
  },
});

const emit = defineEmits(['preview', 'go-to']);

const { t } = useI18n(useStore());

const root = ref(null);
const open = ref(false);
const includeOptional = ref(false);
const listOpen = ref({ todo: true, filled: false });

const inScope = computed(() => (includeOptional.value ? props.entries : props.entries.filter((e) => e.required)));
const todo = computed(() => inScope.value.filter((e) => !e.filled));
const filled = computed(() => inScope.value.filter((e) => e.filled));
const percent = computed(() => (inScope.value.length ? Math.round(100 * filled.value.length / inScope.value.length) : 100));
const lists = computed(() => [
  {
    key: 'todo', items: todo.value, label: t('uitemplate.summary.todo', { count: todo.value.length })
  },
  {
    key: 'filled', items: filled.value, label: t('uitemplate.summary.filled', { count: filled.value.length })
  },
]);
const errorCount = computed(() => inScope.value.filter((e) => e.errors.length).length);

// changes are counted over every variable, whichever variables the checkbox includes
//  
const changeCount = computed(() => props.entries.filter((e) => e.changed).length);

function goTo(entry) {
  open.value = false;
  emit('go-to', entry.id);
}

function onPointerDown(e) {
  if (open.value && root.value && !root.value.contains(e.target)) {
    open.value = false;
  }
}

function onKeydown(e) {
  if (open.value && e.key === 'Escape') {
    open.value = false;
  }
}

onMounted(() => {
  document.addEventListener('pointerdown', onPointerDown);
  document.addEventListener('keydown', onKeydown);
});

onBeforeUnmount(() => {
  document.removeEventListener('pointerdown', onPointerDown);
  document.removeEventListener('keydown', onKeydown);
});
</script>

<template>
  <div
    ref="root"
    class="form-summary"
    data-testid="form-summary"
  >
    <div
      v-if="open"
      class="summary-panel"
      role="dialog"
      :aria-label="t('uitemplate.summary.panelLabel')"
      data-testid="form-summary-panel"
    >
      <div class="progress-label">
        {{ t('uitemplate.summary.completed', { percent }) }}
      </div>
      <div
        class="bar"
        role="progressbar"
        :aria-valuenow="percent"
        aria-valuemin="0"
        aria-valuemax="100"
      >
        <div
          class="bar-fill"
          :style="{ width: `${ percent }%` }"
        />
      </div>
      <Checkbox
        v-model:value="includeOptional"
        class="mmt-4"
        :label="t('uitemplate.summary.includeOptional')"
        data-testid="form-summary-include-optional"
      />
      <div class="lists">
        <div
          v-for="list in lists"
          :key="list.key"
          class="list"
        >
          <button
            type="button"
            class="list-toggle"
            :aria-expanded="listOpen[list.key]"
            :data-testid="`form-summary-list-${ list.key }`"
            @click="listOpen[list.key] = !listOpen[list.key]"
          >
            <RcIcon
              :type="listOpen[list.key] ? 'chevron-down' : 'chevron-right'"
              size="small"
            />
            {{ list.label }}
          </button>
          <ul v-if="listOpen[list.key] && list.items.length">
            <li
              v-for="entry in list.items"
              :key="entry.id"
            >
              <a
                href="#"
                class="entry"
                :class="{ filled: entry.filled && !entry.errors.length }"
                :data-testid="`form-summary-entry-${ entry.id }`"
                @click.prevent="goTo(entry)"
              >
                <RcIcon
                  v-if="entry.errors.length"
                  type="error"
                  size="small"
                  status="error"
                />
                <RcIcon
                  v-else-if="entry.filled"
                  type="confirmation-alt"
                  size="small"
                  class="entry-done"
                />
                <span
                  v-else
                  class="entry-todo"
                  aria-hidden="true"
                />
                <span class="entry-path">{{ entry.path.join(' / ') }}</span>
              </a>
            </li>
          </ul>
        </div>
      </div>
    </div>

    <div class="summary-card">
      <button
        type="button"
        class="card-toggle"
        :aria-expanded="open"
        data-testid="form-summary-card"
        @click="open = !open"
      >
        <span class="card-title">{{ t('uitemplate.summary.title') }}</span>
        <span>{{ t('uitemplate.summary.completed', { percent }) }}</span>
        <span
          class="bar"
          aria-hidden="true"
        >
          <span
            class="bar-fill"
            :style="{ width: `${ percent }%` }"
          />
        </span>
        <span data-testid="form-summary-errors">{{ t('uitemplate.summary.errors', { count: errorCount }) }}</span>
        <span data-testid="form-summary-changes">{{ t('uitemplate.summary.changes', { count: changeCount }) }}</span>
      </button>
      <button
        type="button"
        class="text-button preview"
        :disabled="!canPreview"
        data-testid="form-summary-preview"
        @click="emit('preview')"
      >
        {{ t('uitemplate.summary.preview') }}
      </button>
    </div>
  </div>
</template>

<style lang="scss" scoped>
.form-summary {
  position: relative;
}

.summary-card {
  display: flex;
  flex-direction: column;
  gap: var(--gap);
  padding: var(--gap-md);
  border-radius: var(--border-radius-lg);
  background-color: var(--primary);
  color: var(--primary-text);
}

// the card's controls read as text lines, so the global button styles are reset
//  
.card-toggle, .text-button {
  min-height: 0;
  height: auto;
  padding: 0;
  border: 0;
  background: none;
  color: inherit;
  font-size: inherit;
  font-weight: normal;
  line-height: inherit;
  text-align: left;
  cursor: pointer;
}

.card-toggle {
  display: flex;
  flex-direction: column;
  align-items: stretch;
  width: 100%;
  gap: var(--gap);
}

.card-title {
  font-size: 1.2em;
  font-weight: bold;
}

.bar {
  display: block;
  height: 6px;
  border-radius: 3px;
  background-color: var(--border);
  overflow: hidden;
}

.bar-fill {
  display: block;
  height: 100%;
  background-color: var(--primary);
}

// on the primary card the bar is drawn in the card's text color
//  
.summary-card .bar {
  background-color: color-mix(in srgb, var(--primary-text) 40%, transparent);
}

.summary-card .bar-fill {
  background-color: var(--primary-text);
}

.preview {
  align-self: flex-start;

  &:hover:not(:disabled) {
    text-decoration: underline;
  }

  &:disabled {
    cursor: not-allowed;
    opacity: 0.6;
  }
}

// opens to the left of the card, over the form content
// the shadow is the one RcDropdown gives its popover
//  
.summary-panel {
  position: absolute;
  right: 100%;
  bottom: 0;
  z-index: 10;
  width: 400px;
  max-height: 70vh;
  overflow-y: auto;
  margin-right: var(--gap);
  padding: var(--gap-md);
  border: 1px solid var(--border);
  border-radius: var(--border-radius-lg);
  background-color: var(--body-bg);
  box-shadow: 0px 6px 18px 0px rgba(0, 0, 0, 0.25), 0px 4px 10px 0px rgba(0, 0, 0, 0.15);
}

.progress-label {
  font-size: 1.2em;
  margin-bottom: var(--gap);
}

.lists {
  display: flex;
  flex-direction: column;
  gap: var(--gap);
  margin-top: var(--gap-md);
}

.list-toggle {
  display: flex;
  align-items: center;
  gap: var(--gap);
  padding: 0;
  border: 0;
  background: none;
  color: inherit;
  font-size: inherit;
  cursor: pointer;
}

ul {
  list-style: none;
  margin: var(--gap) 0 0;
  padding: 0;
}

li + li {
  margin-top: var(--gap);
}

.entry {
  display: flex;
  align-items: center;
  gap: var(--gap-md);
  color: var(--body-text);

  .entry-path {
    text-decoration: underline;
  }

  &.filled {
    color: var(--muted);
  }
}

.entry-done {
  color: var(--primary);
}

// an empty circle the size of the icons beside it
//  
.entry-todo {
  flex-shrink: 0;
  width: 1em;
  height: 1em;
  border: 1px solid var(--border);
  border-radius: 50%;
}
</style>
