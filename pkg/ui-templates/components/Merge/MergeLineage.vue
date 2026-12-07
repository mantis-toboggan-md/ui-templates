<script>
import day from 'dayjs';
import RcStatusBadge from '@components/Pill/RcStatusBadge';
import { DATE_FORMAT, TIME_FORMAT } from '@shell/store/prefs';
import { LABELS } from '../../labels-annotations.js';
import { LINEAGE_RESULT, lineageGraph } from '../../utils/template-merge';
import { versionLabel } from '../../utils/template-series';

// svg geometry in px: LANE between lanes, ROW per version; the label rows take ROW through --merge-lineage-row  
const LANE = 20;
const ROW = 44;
const DOT = 5;

// the versions of a merge and the versions they were made from, as a git graph: oldest at the top, the new version at the bottom  
// lineageGraph places versions in time order and lanes in bands; here time runs down the rows, and the bands run left to right:  
// versions only theirs was made from, versions both were made from, versions only yours was made from  
export default {
  name: 'MergeLineage',

  components: { RcStatusBadge },

  props: {
    ours: {
      type:     Object,
      required: true
    },
    theirs: {
      type:    Object,
      default: null
    },
    base: {
      type:    Object,
      default: null
    },
    // every version a parent label may name  
    versions: {
      type:    Array,
      default: () => []
    },
    // adds the version the merge will save, made from ours and theirs  
    withResult: {
      type:    Boolean,
      default: false
    },
    resultLabel: {
      type:    String,
      default: ''
    },
  },

  data() {
    return { dot: DOT, rowHeight: ROW };
  },

  computed: {
    graph() {
      return lineageGraph({
        ours:         this.ours,
        theirs:       this.theirs,
        base:         this.base,
        withResult:   this.withResult,
        versions:     this.versions,
        parentLabels: [LABELS.PARENT, LABELS.MERGE_PARENT],
      });
    },

    // the user's date format without the weekday is shown; the full date and time are in the tooltip  
    dateFormats() {
      const date = this.$store.getters['prefs/get'](DATE_FORMAT);

      return { short: date.replace(/ddd,?\s*/, ''), full: `${ date } ${ this.$store.getters['prefs/get'](TIME_FORMAT) }` };
    },

    width() {
      return this.graph.slots * LANE;
    },

    height() {
      return this.graph.columns * ROW;
    },

    nodes() {
      const labelOf = (n) => (n.key === LINEAGE_RESULT ? this.resultLabel : versionLabel(n.template));
      const createdOf = (ts) => (ts ? { short: day(ts).format(this.dateFormats.short), full: day(ts).format(this.dateFormats.full) } : null);

      return this.graph.nodes.map((n) => {
        const parents = this.graph.edges.filter((e) => e.from.x === n.x).map((e) => labelOf(this.graph.nodes[e.to.x]));
        const roles = n.roles.map((role) => ({ role, label: this.t(`uitemplate.merge.lineage.role.${ role }`) }));
        // yours and theirs are shown by the colour of their dots; screen readers still hear every role  
        const badges = roles.filter((b) => b.role === 'base' || b.role === 'result');

        return {
          ...n,
          isResult: n.key === LINEAGE_RESULT,
          label:    labelOf(n),
          // the new version has no creation time yet  
          created:  createdOf(n.template?.metadata?.creationTimestamp),
          badges,
          // theirs' versions are labelled left of the graph, next to their lanes; every other version right of it  
          left:     n.band === 'theirs',
          // the row is the version's place in time, so the oldest is on the first row  
          row:      n.x,
          text:     [labelOf(n), ...roles.map((b) => b.label)].filter(Boolean).join(', '),
          madeFrom: parents.length ? this.t('uitemplate.merge.lineage.madeFrom', { versions: parents.join(', ') }) : '',
          cx:       this.px(n.y),
          cy:       this.py(n.x),
        };
      });
    },

    paths() {
      return this.graph.edges.map((e) => ({
        d: this.pathOf(e), result: e.result, band: e.band
      }));
    },
  },

  methods: {
    px(lane) {
      return LANE / 2 + lane * LANE;
    },

    py(row) {
      return ROW / 2 + row * ROW;
    },

    curve(lane1, row1, lane2, row2) {
      const mid = (this.py(row1) + this.py(row2)) / 2;

      return `C ${ this.px(lane1) } ${ mid } ${ this.px(lane2) } ${ mid } ${ this.px(lane2) } ${ this.py(row2) }`;
    },

    // a line bends into its lane above the child, runs up the lane and bends into the parent below it  
    pathOf({ from, to, laneY }) {
      const [childRow, parentRow] = [from.x, to.x];
      const start = `M ${ this.px(from.y) } ${ this.py(childRow) }`;

      if (childRow - parentRow <= 1) {
        return `${ start } ${ this.curve(from.y, childRow, to.y, parentRow) }`;
      }

      return `${ start } ${ this.curve(from.y, childRow, laneY, childRow - 1) } L ${ this.px(laneY) } ${ this.py(parentRow + 1) } ${ this.curve(laneY, parentRow + 1, to.y, parentRow) }`;
    },
  },
};
</script>

<template>
  <div
    class="merge-lineage"
    :style="{ '--merge-lineage-row': `${ rowHeight }px` }"
    data-testid="merge-lineage"
  >
    <ol
      class="sr-only"
      :aria-label="t('uitemplate.merge.lineage.label')"
    >
      <li
        v-for="n in nodes"
        :key="n.key || 'result'"
      >
        {{ n.text }}<span v-if="n.created"> ({{ n.created.full }})</span>. {{ n.madeFrom }}
      </li>
    </ol>
    <svg
      class="merge-lineage__graph"
      :style="{ gridRow: `1 / span ${ graph.columns }` }"
      :width="width"
      :height="height"
      :viewBox="`0 0 ${ width } ${ height }`"
      focusable="false"
      aria-hidden="true"
    >
      <path
        v-for="(p, i) in paths"
        :key="i"
        :d="p.d"
        class="merge-lineage__edge"
        :class="[`merge-lineage__edge--${ p.band }`, { 'merge-lineage__edge--result': p.result }]"
      />
      <circle
        v-for="n in nodes"
        :key="n.key || 'result'"
        :cx="n.cx"
        :cy="n.cy"
        :r="dot"
        class="merge-lineage__dot"
        :class="[`merge-lineage__dot--${ n.band }`, { 'merge-lineage__dot--role': n.roles.length && !n.isResult, 'merge-lineage__dot--result': n.isResult }]"
      />
    </svg>
    <div
      v-for="n in nodes"
      :key="n.key || 'result'"
      class="merge-lineage__label"
      :class="n.left ? 'merge-lineage__label--left' : 'merge-lineage__label--right'"
      :style="{ gridRow: n.row + 1 }"
      aria-hidden="true"
      :data-testid="`merge-lineage-label-${ n.isResult ? 'result' : n.template.metadata.name }`"
    >
      <span
        v-if="n.label"
        class="merge-lineage__name"
      >
        {{ n.label }}
        <span
          v-if="n.created"
          v-clean-tooltip="n.created.full"
          class="merge-lineage__created"
          :data-testid="`merge-lineage-created-${ n.template.metadata.name }`"
        >{{ n.created.short }}</span>
      </span>
      <RcStatusBadge
        v-for="b in n.badges"
        :key="b.role"
        :status="b.role === 'result' ? 'success' : 'info'"
        :class="`merge-lineage__role merge-lineage__role--${ b.role }`"
        :data-testid="`merge-lineage-role-${ b.role }`"
      >
        {{ b.label }}
      </RcStatusBadge>
    </div>
  </div>
</template>

<style lang="scss" scoped>
// the graph in the middle column, spanning every row; each version's name and badges on its row, on one side of it  
// the left labels take their own width and the right labels the rest, so the diagram sits at the left edge  
.merge-lineage {
  display: grid;
  grid-template-columns: max-content max-content minmax(0, 1fr);
  grid-auto-rows: var(--merge-lineage-row);
  column-gap: var(--gap);
}

.merge-lineage__graph {
  grid-column: 2;
}

.merge-lineage__label {
  display: flex;
  align-items: center;
  gap: var(--gap);
  min-width: 0;

  // the version name sits next to the graph and the badges outside it, on both sides  
  &--left {
    grid-column: 1;
    flex-direction: row-reverse;
  }

  &--right {
    grid-column: 3;
  }
}

.merge-lineage__name {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

// lighter than the deemphasized text: the text colour at half opacity over whatever background the section has  
.merge-lineage__created {
  color: color-mix(in srgb, var(--body-text) 50%, transparent);
  font-size: 12px;
}

.merge-lineage__edge {
  fill: none;
  stroke: var(--muted);
  stroke-width: 2;

  // the colours are set on .template-merge  
  &--theirs {
    stroke: var(--merge-theirs-strong);
  }

  &--ours {
    stroke: var(--merge-ours-strong);
  }

  // the new version is not saved yet; its lines are green, as it is  
  &--result {
    stroke: var(--merge-new-strong);
    stroke-dasharray: 4 3;
  }
}

// a role badge takes the colour of its version: dark text on a light tint, the same in both themes, as the rc status badges  
// RcStatusBadge reads --rc-info through v-bind on its root, so setting it on the root recolours the badge  
// text mixed toward black and tint toward white keep 4.5:1 contrast; the new version uses the success status, which is green  
.merge-lineage__role {
  --rc-info: color-mix(in srgb, var(--merge-lineage-role) 60%, black);
  --rc-info-secondary: color-mix(in srgb, var(--merge-lineage-role) 10%, white);

  flex-shrink: 0;
  white-space: nowrap;

  &--base {
    --merge-lineage-role: black;
  }
}

.merge-lineage__dot {
  --merge-lineage-dot: var(--merge-base-strong);

  fill: var(--body-bg);
  stroke: var(--merge-lineage-dot);
  stroke-width: 2;

  &--theirs {
    --merge-lineage-dot: var(--merge-theirs-strong);
  }

  &--ours {
    --merge-lineage-dot: var(--merge-ours-strong);
  }

  &--role {
    fill: var(--merge-lineage-dot);
  }

  &--result {
    --merge-lineage-dot: var(--merge-new-strong);

    stroke-dasharray: 3 2;
  }
}
</style>
