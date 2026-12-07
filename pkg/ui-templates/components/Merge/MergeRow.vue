<script>
import jsyaml from 'js-yaml';
import LabeledSelect from '@shell/components/form/LabeledSelect';
import YamlEditor from '@shell/components/YamlEditor';
import { RcButton } from '@components/RcButton';
import RcStatusBadge from '@components/Pill/RcStatusBadge';
import { Banner } from '@components/Banner';
import TextDiff from './TextDiff.vue';
import MergePreview from './MergePreview.vue';
import { ANNOTATIONS } from '../../labels-annotations.js';

const SIDES = ['base', 'ours', 'theirs'];
const SOURCE_KEYS = {
  base: 'uitemplate.merge.source.base', ours: 'uitemplate.merge.source.ours', theirs: 'uitemplate.merge.source.theirs'
};
const COMPARE = {
  baseResult: ['base', 'result'],
  baseOurs:   ['base', 'ours'],
  baseTheirs: ['base', 'theirs'],
  oursTheirs: ['ours', 'theirs'],
};

const dump = (item) => (item === undefined ? '' : jsyaml.dump(item));

export default {
  name: 'MergeRow',

  emits: ['toggle', 'pick', 'edit', 'discard', 'move', 'go-to'],

  components: {
    LabeledSelect, YamlEditor, RcButton, RcStatusBadge, Banner, TextDiff, MergePreview
  },

  props: {
    row: {
      type:     Object,
      required: true
    },
    status: {
      type:    String,
      default: 'unchanged'
    },
    result: {
      type:    [Object, Array],
      default: undefined
    },
    resultClass: {
      type:    String,
      default: 'unchanged'
    },
    expanded: {
      type:    Boolean,
      default: false
    },
    // false: always expanded, without a toggle  
    collapsible: {
      type:    Boolean,
      default: true
    },
    // null: the row cannot be moved  
    canMoveUp: {
      type:    Boolean,
      default: null
    },
    canMoveDown: {
      type:    Boolean,
      default: null
    },
    // [{ id, label, status }]  
    references: {
      type:    Array,
      default: () => []
    },
    referencesLabel: {
      type:    String,
      default: ''
    },
    preview: {
      type:    Object,
      default: null
    },
    // the versions a part can be taken from; without a version merged in, theirs is the base and is left out  
    sides: {
      type:    Array,
      default: () => SIDES
    },
  },

  data() {
    return {
      compare: 'baseResult', yaml: '', yamlErrors: []
    };
  },

  watch: {
    expanded: {
      handler(neu) {
        if (neu) {
          this.seedYaml();
        }
      },
      immediate: true
    },

    // the dumped text changes only when the content does, so a new but equal result keeps unapplied typing  
    resultYaml() {
      if (this.expanded) {
        this.seedYaml();
      }
    },
  },

  computed: {
    resultYaml() {
      return dump(this.result);
    },

    label() {
      const item = this.result || this.row.items.ours || this.row.items.theirs || this.row.items.base;

      return this.row.kind === 'variable' ? item?.metadata?.annotations?.[ANNOTATIONS.LABEL] || '' : '';
    },

    title() {
      return this.row.scope ? this.row.key.slice(this.row.scope.length + 1) : this.row.key;
    },

    badges() {
      const out = [];

      // a change badge takes the colour of the version that made it; the category is in its text  
      [['ours', 'uitemplate.merge.badge.ours'], ['theirs', 'uitemplate.merge.badge.theirs']].forEach(([side, key]) => {
        (this.row.categories[side] || []).forEach((category) => {
          out.push({
            label: this.t(key, { category: this.t(`uitemplate.merge.category.${ category }`) }), status: 'info', side
          });
        });
      });
      if (this.status === 'conflict') {
        out.push({ label: this.t('uitemplate.merge.badge.conflict'), status: 'error' });
      }
      // green is the new version, which a hand edit belongs to  
      if (this.row.edited !== undefined) {
        out.push({ label: this.t('uitemplate.merge.badge.edited'), status: 'success' });
      }

      return out;
    },

    pickers() {
      return this.row.parts.map((part) => ({
        part,
        label: part === 'item' ? '' : this.t(`uitemplate.merge.part.${ part }`),
        sides: this.sides.map((side) => ({ side, label: this.t(SOURCE_KEYS[side]) })),
      }));
    },

    compareOptions() {
      return [
        { label: this.t('uitemplate.merge.compareBaseResult'), value: 'baseResult' },
        { label: this.t('uitemplate.merge.compareBaseOurs'), value: 'baseOurs' },
        { label: this.t('uitemplate.merge.compareBaseTheirs'), value: 'baseTheirs' },
        { label: this.t('uitemplate.merge.compareOursTheirs'), value: 'oursTheirs' },
      ].filter((o) => this.sides.includes('theirs') || !COMPARE[o.value].includes('theirs'));
    },

    diffSides() {
      const item = (side) => (side === 'result' ? this.result : this.row.items[side]);
      const [from, to] = COMPARE[this.compare];

      return { orig: dump(item(from)), neu: dump(item(to)) };
    },

    rowClasses() {
      return [`merge-row--${ this.resultClass }`, { 'merge-row--conflict': this.status === 'conflict' }];
    },

    bodyId() {
      return `merge-row-body-${ this.row.id }`;
    },
  },

  methods: {
    // YamlEditor reads its value prop only on mount, so a mounted editor is updated through updateValue  
    seedYaml() {
      this.yaml = this.resultYaml;
      this.yamlErrors = [];
      this.$refs.yamlEditor?.updateValue(this.yaml);
    },

    // the edited item keeps its name  
    // resource defaults stay a list of entries of this resource  
    keyErrors(parsed) {
      if (this.row.kind === 'resourceDefaults') {
        return Array.isArray(parsed) && parsed.every((e) => e?.name === this.row.key) ? [] : [this.t('uitemplate.merge.keyChanged')];
      }

      return parsed?.name === this.title ? [] : [this.t('uitemplate.merge.keyChanged')];
    },

    applyEdit() {
      let parsed;

      try {
        parsed = jsyaml.load(this.yaml);
      } catch (e) {
        this.yamlErrors = [this.t('uitemplate.merge.yamlError', { error: e.message })];

        return;
      }
      this.yamlErrors = this.keyErrors(parsed);
      if (!this.yamlErrors.length) {
        this.$emit('edit', parsed);
      }
    },

    discardEdit() {
      this.$emit('discard');
      this.$nextTick(() => this.seedYaml());
    },
  },
};
</script>

<template>
  <div
    class="merge-row"
    :class="rowClasses"
    :data-row-id="row.id"
    :data-testid="`merge-row-${ row.id }`"
  >
    <div class="merge-row__header">
      <RcButton
        v-if="collapsible"
        type="button"
        variant="ghost"
        size="small"
        :left-icon="expanded ? 'chevron-down' : 'chevron-right'"
        :aria-expanded="expanded"
        :aria-controls="bodyId"
        :data-testid="`merge-row-toggle-${ row.id }`"
        @click="$emit('toggle')"
      />
      <span class="merge-row__title">
        {{ title }}
        <span
          v-if="label"
          class="text-deemphasized"
        >{{ label }}</span>
      </span>
      <span class="merge-row__badges">
        <RcStatusBadge
          v-for="(badge, i) in badges"
          :key="i"
          :status="badge.status"
          :class="badge.side && `merge-row__badge--${ badge.side }`"
        >
          {{ badge.label }}
        </RcStatusBadge>
      </span>
      <span
        v-if="result === undefined"
        class="text-deemphasized"
      >{{ t('uitemplate.merge.resultAbsent') }}</span>
      <span class="merge-row__spacer" />
      <div
        v-for="picker in pickers"
        :key="picker.part"
        class="merge-row__picker"
        role="group"
        :aria-label="picker.label || title"
      >
        <span
          v-if="picker.label"
          class="text-deemphasized"
        >{{ picker.label }}</span>
        <RcButton
          v-for="s in picker.sides"
          :key="s.side"
          type="button"
          size="small"
          :variant="row.pick[picker.part] === s.side && row.edited === undefined ? 'primary' : 'secondary'"
          :class="`merge-row__pick--${ s.side }`"
          :aria-pressed="row.pick[picker.part] === s.side"
          :data-testid="`merge-row-pick-${ row.id }-${ picker.part }-${ s.side }`"
          @click="$emit('pick', picker.part, s.side)"
        >
          {{ s.label }}
        </RcButton>
      </div>
      <RcButton
        v-if="row.edited !== undefined"
        type="button"
        size="small"
        variant="tertiary"
        :data-testid="`merge-row-discard-${ row.id }`"
        @click="discardEdit"
      >
        {{ t('uitemplate.merge.discardEdit') }}
      </RcButton>
      <template v-if="canMoveUp !== null">
        <RcButton
          type="button"
          size="small"
          variant="ghost"
          left-icon="chevron-up"
          :disabled="!canMoveUp"
          :aria-label="t('uitemplate.merge.moveUp')"
          :data-testid="`merge-row-up-${ row.id }`"
          @click="$emit('move', -1)"
        />
        <RcButton
          type="button"
          size="small"
          variant="ghost"
          left-icon="chevron-down"
          :disabled="!canMoveDown"
          :aria-label="t('uitemplate.merge.moveDown')"
          :data-testid="`merge-row-down-${ row.id }`"
          @click="$emit('move', 1)"
        />
      </template>
    </div>

    <div
      v-if="expanded"
      :id="bodyId"
      class="merge-row__body"
    >
      <div v-if="preview">
        <h4>{{ t('uitemplate.merge.preview') }}</h4>
        <MergePreview v-bind="preview" />
      </div>

      <div v-if="references.length">
        <h4>{{ referencesLabel }}</h4>
        <ul class="merge-row__references">
          <li
            v-for="r in references"
            :key="r.id"
          >
            <RcButton
              type="button"
              variant="link"
              size="small"
              :data-testid="`merge-row-ref-${ row.id }-${ r.id }`"
              @click="$emit('go-to', r.id)"
            >
              {{ r.label }}
            </RcButton>
            <span
              v-if="r.status && r.status !== 'unchanged'"
              class="text-deemphasized"
            >{{ t(`uitemplate.merge.category.${ r.status }`) }}</span>
          </li>
        </ul>
      </div>

      <div>
        <LabeledSelect
          v-model:value="compare"
          :options="compareOptions"
          :label="t('uitemplate.merge.compare')"
          class="merge-row__compare mmb-2"
          :data-testid="`merge-row-compare-${ row.id }`"
        />
        <TextDiff
          :orig="diffSides.orig"
          :neu="diffSides.neu"
        />
      </div>

      <div>
        <Banner
          v-for="(err, i) in yamlErrors"
          :key="i"
          color="error"
          class="m-0 mmb-2"
          :label="err"
        />
        <YamlEditor
          ref="yamlEditor"
          v-model:value="yaml"
          class="merge-row__yaml"
          :component-testid="`merge-row-yaml-${ row.id }`"
        />
        <div class="merge-row__yaml-actions mmt-2">
          <RcButton
            type="button"
            size="small"
            variant="secondary"
            :data-testid="`merge-row-apply-${ row.id }`"
            @click="applyEdit"
          >
            {{ t('uitemplate.merge.applyEdit') }}
          </RcButton>
          <RcButton
            v-if="row.edited !== undefined"
            type="button"
            size="small"
            variant="tertiary"
            @click="discardEdit"
          >
            {{ t('uitemplate.merge.discardEdit') }}
          </RcButton>
        </div>
      </div>
    </div>
  </div>
</template>

<style lang="scss" scoped>
@import './merge-colors';

// the colours come from .template-merge, or from the compare drawer, which sets them too  
.merge-row__badge {
  &--ours {
    @include merge-side-badge(var(--merge-ours));
  }

  &--theirs {
    @include merge-side-badge(var(--merge-theirs));
  }
}

.merge-row__pick {
  &--ours {
    @include merge-side-button(var(--merge-ours-strong));
  }

  &--theirs {
    @include merge-side-button(var(--merge-theirs-strong));
  }

  &--base {
    @include merge-side-button(var(--merge-base-strong));
  }
}

.merge-row {
  border-left: 4px solid transparent;
  padding: var(--gap) var(--gap-md);

  &--added { background-color: var(--diff-ins-bg); border-left-color: var(--diff-ins-border); }
  &--removed { background-color: var(--diff-del-bg); border-left-color: var(--diff-del-border); }
  &--changed { background-color: var(--diff-chg-del); }
  &--conflict { border-left-color: var(--error); }

  & + & {
    border-top: 1px solid var(--border);
  }
}

.merge-row__header {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--gap);
}

.merge-row__title {
  font-family: Menlo, Consolas, monospace;
  overflow-wrap: anywhere;
}

.merge-row__badges {
  display: inline-flex;
  flex-wrap: wrap;
  gap: var(--gap);
}

.merge-row__spacer {
  flex-grow: 1;
}

.merge-row__picker {
  display: inline-flex;
  align-items: center;
  gap: var(--gap);
}

.merge-row__body {
  display: flex;
  flex-direction: column;
  gap: var(--gap-md);
  margin-top: var(--gap-md);
}

.merge-row__references {
  margin: 0;
  padding-left: var(--gap-md);
}

.merge-row__compare {
  max-width: 50%;
}

.merge-row__yaml-actions {
  display: flex;
  gap: var(--gap);
}
</style>
