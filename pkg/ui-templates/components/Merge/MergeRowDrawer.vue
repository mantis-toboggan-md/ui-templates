<script>
import MergeRow from './MergeRow.vue';

// one merge row and the patches that read it, opened from the expanded view in the slide-in panel  
// the panel renders outside TemplateMerge, so rows are read through functions of TemplateMerge  
export default {
  name: 'MergeRowDrawer',

  components: { MergeRow },

  props: {
    rowId: {
      type:     String,
      required: true
    },
    // () => ids of the patches that read the row  
    related: {
      type:    Function,
      default: () => []
    },
    // (rowId, expanded) => MergeRow props, or null when the row no longer exists  
    rowProps: {
      type:     Function,
      required: true
    },
    // { pick, edit, discard, move, goTo }, each taking the row id first, except goTo  
    handlers: {
      type:     Object,
      required: true
    },
    // () => the inline colours of yours and theirs; the panel is outside TemplateMerge, so they are not inherited  
    colorStyle: {
      type:    Function,
      default: () => ({})
    },
  },

  data() {
    return { expanded: {} };
  },

  computed: {
    main() {
      return this.rowProps(this.rowId, true);
    },

    // a patch in conflict starts open  
    patches() {
      return this.related().map((id) => {
        const open = this.expanded[id] ?? this.rowProps(id, false)?.status === 'conflict';

        return { id, props: this.rowProps(id, open) };
      }).filter((p) => p.props);
    },
  },

  methods: {
    toggle(id, open) {
      this.expanded = { ...this.expanded, [id]: !open };
    },

    // a patch listed here opens in place; any other reference replaces the panel's content  
    async goTo(id) {
      if (!this.patches.some((p) => p.id === id)) {
        this.handlers.goTo(id);

        return;
      }
      this.expanded = { ...this.expanded, [id]: true };
      await this.$nextTick();
      this.$el.querySelector(`[data-row-id="${ CSS.escape(id) }"]`)?.scrollIntoView({ block: 'start' });
    },
  },
};
</script>

<template>
  <div
    class="merge-row-drawer"
    :style="colorStyle()"
  >
    <MergeRow
      v-if="main"
      v-bind="main"
      :collapsible="false"
      @pick="(part, side) => handlers.pick(rowId, part, side)"
      @edit="item => handlers.edit(rowId, item)"
      @discard="handlers.discard(rowId)"
      @go-to="goTo"
    />
    <template v-if="patches.length">
      <h3 class="mmt-6">
        {{ t('uitemplate.merge.patchesReading', { count: patches.length }) }}
      </h3>
      <div
        class="merge-row-drawer__rows"
        data-testid="merge-row-drawer-patches"
      >
        <MergeRow
          v-for="p in patches"
          :key="p.id"
          v-bind="p.props"
          @toggle="toggle(p.id, p.props.expanded)"
          @pick="(part, side) => handlers.pick(p.id, part, side)"
          @edit="item => handlers.edit(p.id, item)"
          @discard="handlers.discard(p.id)"
          @move="delta => handlers.move(p.id, delta)"
          @go-to="goTo"
        />
      </div>
    </template>
  </div>
</template>

<style lang="scss" scoped>
@import './merge-colors';

.merge-row-drawer {
  @include merge-colors;

  padding: var(--gap-md);

  // MergeRow roots carry this component's scope id  
  // the parent class outranks MergeRow's own result-class backgrounds  
  .merge-row {
    background-color: transparent;
  }
}

.merge-row-drawer__rows {
  border: 1px solid var(--border);
  border-radius: var(--border-radius);
  overflow: hidden;
}
</style>
