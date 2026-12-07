<script>
import { RcSection, RcSectionBadges } from '@components/RcSection';
import { RcButton } from '@components/RcButton';
import { RcIcon } from '@components/RcIcon';
import MergeIcon from './MergeIcon.vue';

// a variable input with the merge state of its variable  
// the input supplies the label, so the section has no title  
export default {
  name: 'MergeVariableSection',

  components: {
    RcSection, RcSectionBadges, RcButton, RcIcon, MergeIcon
  },

  props: {
    rowId: {
      type:     String,
      required: true
    },
    // MergeIcon props, one per changed part of the variable and per changed patch that reads it  
    icons: {
      type:    Array,
      default: () => []
    },
    // [{ label, status, tooltip }], at most three are shown  
    badges: {
      type:    Array,
      default: () => []
    },
    // opens the row in the compare panel, where it can also be edited  
    compare: {
      type:    Function,
      default: null
    },
    conflict: {
      type:    Boolean,
      default: false
    },
    // the new version leaves the variable out: its input is greyed out and cannot be used; the header buttons still work  
    absent: {
      type:    Boolean,
      default: false
    },
  },
};
</script>

<template>
  <RcSection
    type="secondary"
    mode="with-header"
    :expandable="false"
    class="merge-variable-section"
    :class="{ 'merge-variable-section--conflict': conflict }"
    :data-row-id="rowId"
    :data-testid="`merge-variable-${ rowId }`"
  >
    <template
      v-if="badges.length"
      #badges
    >
      <RcSectionBadges :badges="badges" />
    </template>
    <!-- the merge icons and the compare button are all buttons, so they share the actions area   -->
    <!-- RcSectionActions draws link buttons only, so the buttons are placed here directly   -->
    <template
      v-if="icons.length || compare"
      #actions
    >
      <div class="merge-variable-section__actions">
        <MergeIcon
          v-for="(icon, i) in icons"
          :key="i"
          v-bind="icon"
        />
        <RcButton
          v-if="compare"
          v-clean-tooltip="t('uitemplate.merge.action.compare')"
          variant="secondary"
          size="medium"
          class="merge-variable-section__compare"
          :aria-label="t('uitemplate.merge.action.compare')"
          :data-testid="`merge-variable-compare-${ rowId }`"
          @click.stop="compare"
        >
          <RcIcon
            type="edit"
            size="inherit"
            class="merge-variable-section__compare-icon"
          />
        </RcButton>
      </div>
    </template>
    <!-- inert takes the input out of the tab order and the pointer's reach, as disabled does for one control   -->
    <div
      :class="{ 'merge-variable-section__input--absent': absent }"
      :inert="absent || undefined"
      :data-testid="`merge-variable-input-${ rowId }`"
    >
      <slot />
    </div>
  </RcSection>
</template>

<style lang="scss" scoped>
// the RcSection root carries this component's scope id, and the bg-primary or bg-secondary class RcSection gives it  
// RcSection puts 8px between its header and its content; without it the input sits closer under the buttons  
// .rc-section is added so this rule outranks RcSection's own, whichever stylesheet loads last  
.merge-variable-section.rc-section {
  gap: 0;
}

.merge-variable-section--conflict {
  box-shadow: inset 4px 0 0 var(--error);
}

// the section background, for the icon buttons and the cut-out around the modifier of each icon  
.merge-variable-section.bg-primary {
  --merge-icon-section-bg: var(--rc-section-background-primary);
}

.merge-variable-section.bg-secondary {
  --merge-icon-section-bg: var(--rc-section-background-secondary);
}

.merge-variable-section__input--absent {
  opacity: 0.5;
}

// RcSection's actions area puts no space between its children, so this row does  
.merge-variable-section__actions {
  display: flex;
  align-items: center;
  gap: var(--gap);
}

// RcButton's secondary variant reads these: a green outline and icon on the page background; the colours are set on .template-merge  
// 8px on every side of the 18px icon makes it the same square as the merge icons  
.merge-variable-section__compare {
  --secondary: var(--body-bg);
  --secondary-hover: color-mix(in srgb, var(--merge-new-strong) 10%, var(--body-bg));
  --secondary-border: var(--merge-new-strong);
  --on-secondary: var(--merge-new-strong);
  --rc-button-padding: 8px;
}

.merge-variable-section__compare-icon {
  display: block;
  font-size: 18px;
  line-height: 1;
}
</style>
