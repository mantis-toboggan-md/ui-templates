<script setup>
import { computed, onBeforeUnmount, onMounted, ref } from 'vue';
import { useStore } from 'vuex';
import { RcIcon } from '@components/RcIcon';
import { useI18n } from '@shell/composables/useI18n';

const props = defineProps({
  // { id, path, group: 'conflict' | 'added' | 'removed' | 'changed', resolved, detail }  
  entries: {
    type:    Array,
    default: () => []
  },
});

const emit = defineEmits(['go-to']);

const { t } = useI18n(useStore());

const GROUPS = ['conflict', 'added', 'removed', 'changed'];

// statuses follow the badges of MergeRow  
const ICONS = {
  conflict: { type: 'error', status: 'error' },
  resolved: { type: 'confirmation-alt', status: 'success' },
  added:    { type: 'plus', status: 'success' },
  removed:  { type: 'minus', status: 'warning' },
  changed:  { type: 'edit', status: 'info' },
};

function stateOf(entry) {
  const key = entry.group === 'conflict' && entry.resolved ? 'resolved' : entry.group;
  const label = t(`uitemplate.merge.mergeSummary.state.${ key }`);

  return { ...ICONS[key], label: [label, entry.detail].filter(Boolean).join('. ') };
}

const root = ref(null);
const open = ref(false);
const listOpen = ref({
  conflict: true, added: false, removed: false, changed: false
});

const lists = computed(() => GROUPS.map((key) => {
  const items = props.entries.filter((e) => e.group === key);

  return {
    key, items, label: t(`uitemplate.merge.mergeSummary.list.${ key }`, { count: items.length })
  };
}));
const conflicts = computed(() => lists.value[0].items);
const resolved = computed(() => conflicts.value.filter((e) => e.resolved).length);
const percent = computed(() => (conflicts.value.length ? Math.round(100 * resolved.value / conflicts.value.length) : 100));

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
    class="merge-summary"
    data-testid="merge-summary"
  >
    <div
      v-if="open"
      class="summary-panel"
      role="dialog"
      :aria-label="t('uitemplate.merge.mergeSummary.panelLabel')"
      data-testid="merge-summary-panel"
    >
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
            :data-testid="`merge-summary-list-${ list.key }`"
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
                :class="{ resolved: entry.resolved }"
                :data-testid="`merge-summary-entry-${ entry.id }`"
                @click.prevent="goTo(entry)"
              >
                <span
                  v-clean-tooltip="stateOf(entry).label"
                  class="entry-state"
                  :data-testid="`merge-summary-state-${ entry.id }`"
                >
                  <RcIcon
                    :type="stateOf(entry).type"
                    :status="stateOf(entry).status"
                    size="small"
                  />
                </span>
                <span class="entry-path">{{ entry.path.join(' / ') }}</span>
                <!-- the tooltip is shown on hover only; this gives the state to keyboard and screen reader users   -->
                <span class="sr-only">{{ stateOf(entry).label }}</span>
              </a>
            </li>
          </ul>
        </div>
      </div>
    </div>

    <button
      type="button"
      class="summary-card"
      :aria-expanded="open"
      data-testid="merge-summary-card"
      @click="open = !open"
    >
      <span class="card-title">{{ t('uitemplate.merge.mergeSummary.title') }}</span>
      <template v-if="conflicts.length">
        <span data-testid="merge-summary-resolved">{{ t('uitemplate.merge.mergeSummary.resolved', { resolved, total: conflicts.length }) }}</span>
        <span
          class="bar"
          aria-hidden="true"
        >
          <span
            class="bar-fill"
            :style="{ width: `${ percent }%` }"
          />
        </span>
      </template>
      <span v-else>{{ t('uitemplate.merge.mergeSummary.noConflicts') }}</span>
      <span
        v-for="list in lists.slice(1)"
        :key="list.key"
        :data-testid="`merge-summary-count-${ list.key }`"
      >{{ list.label }}</span>
    </button>
  </div>
</template>

<style lang="scss" scoped>
.merge-summary {
  position: relative;
}

// the card reads as text lines, so the global button styles are reset  
.summary-card {
  display: flex;
  flex-direction: column;
  align-items: stretch;
  gap: var(--gap);
  width: 100%;
  min-height: 0;
  height: auto;
  padding: var(--gap-md);
  border: 0;
  border-radius: var(--border-radius-lg);
  background-color: var(--primary);
  color: var(--primary-text);
  font-size: inherit;
  font-weight: normal;
  line-height: inherit;
  text-align: left;
  cursor: pointer;
}

.card-title {
  font-size: 1.2em;
  font-weight: bold;
}

.bar {
  display: block;
  height: 6px;
  border-radius: 3px;
  background-color: color-mix(in srgb, var(--primary-text) 40%, transparent);
  overflow: hidden;
}

.bar-fill {
  display: block;
  height: 100%;
  background-color: var(--primary-text);
}

// opens to the left of the card, over the form content  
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

.lists {
  display: flex;
  flex-direction: column;
  gap: var(--gap);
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
  padding: 0 0 0 var(--gap-md);
}

li + li {
  margin-top: var(--gap);
}

.entry {
  display: flex;
  align-items: center;
  gap: var(--gap-md);
  color: var(--body-text);
  overflow-wrap: anywhere;

  .entry-path {
    text-decoration: underline;
  }

  &.resolved {
    color: var(--muted);
  }
}

.entry-state {
  display: inline-flex;
  flex-shrink: 0;
}
</style>
