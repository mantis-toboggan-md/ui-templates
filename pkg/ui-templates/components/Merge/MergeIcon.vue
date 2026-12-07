<script>
import { RcIcon } from '@components/RcIcon';
import { RcButton } from '@components/RcButton';

// what changed in a row of the merge, and which version the new version takes it from  
// the icon names the kind of item, the modifier on its upper right corner the change, and the colour the version  
// with an action it is a button that switches to the next version; without one there is nothing to switch to  
export default {
  name: 'MergeIcon',

  components: { RcIcon, RcButton },

  props: {
    // an RcIcon type: document for a variable definition, code for a patch  
    icon: {
      type:     String,
      required: true
    },
    // an RcIcon type: plus for added, edit for modified, minus for removed  
    modifier: {
      type:    String,
      default: ''
    },
    // ours, theirs, base, or edited for a change made by hand in the merge, which belongs to the new version only  
    side: {
      type:     String,
      required: true
    },
    // also the accessible name, so it says what the icon shows and what selecting it does  
    tooltip: {
      type:     String,
      required: true
    },
    action: {
      type:    Function,
      default: null
    },
    // shown after the glyph in colorblind mode, so the version does not depend on colour alone; the tooltip already names it  
    initial: {
      type:    String,
      default: ''
    },
  },
};
</script>

<template>
  <RcButton
    v-if="action"
    v-clean-tooltip="tooltip"
    variant="secondary"
    size="medium"
    class="merge-icon"
    :class="`merge-icon--${ side }`"
    :aria-label="tooltip"
    data-testid="merge-icon"
    :data-side="side"
    :data-icon="icon"
    :data-modifier="modifier"
    @click="action"
  >
    <span class="merge-icon__glyph">
      <RcIcon
        :type="icon"
        size="inherit"
        class="merge-icon__base"
      />
      <RcIcon
        v-if="modifier"
        :type="modifier"
        size="inherit"
        class="merge-icon__modifier"
      />
    </span>
    <span
      v-if="initial"
      class="merge-icon__initial"
      aria-hidden="true"
    >{{ initial }}</span>
  </RcButton>
  <span
    v-else
    v-clean-tooltip="tooltip"
    class="merge-icon"
    :class="`merge-icon--${ side }`"
    role="img"
    :aria-label="tooltip"
    data-testid="merge-icon"
    :data-side="side"
    :data-icon="icon"
    :data-modifier="modifier"
  >
    <span class="merge-icon__glyph">
      <RcIcon
        :type="icon"
        size="inherit"
        class="merge-icon__base"
      />
      <RcIcon
        v-if="modifier"
        :type="modifier"
        size="inherit"
        class="merge-icon__modifier"
      />
    </span>
    <span
      v-if="initial"
      class="merge-icon__initial"
      aria-hidden="true"
    >{{ initial }}</span>
  </span>
</template>

<style lang="scss" scoped>
// the colours are set on .template-merge; --merge-icon-section-bg by the section the icon is in  
// a plain icon is drawn in the version's colour on the section; a button is outlined in it, on the page background  
// RcButton's secondary variant reads --secondary, --secondary-hover, --secondary-border and --on-secondary, so they colour it  
// the strong colours keep 3:1 contrast on the page background in both themes  
.merge-icon {
  --merge-icon-bg: var(--merge-icon-section-bg, var(--body-bg));
  --secondary: var(--body-bg);
  --secondary-hover: color-mix(in srgb, var(--merge-icon-color) 10%, var(--body-bg));
  --secondary-border: var(--merge-icon-color);
  --on-secondary: var(--merge-icon-color);
  // 4px on every side of the 26px glyph box makes a square button about a tenth larger than a medium one  
  --rc-button-padding: 4px;

  display: inline-flex;
  color: var(--merge-icon-color);

  // RcButton tints the background on hover and focus; the modifier's cut-out follows it  
  &:is(button) {
    --merge-icon-bg: var(--secondary);
  }

  &:is(button):hover,
  &:is(button):focus {
    --merge-icon-bg: var(--secondary-hover);
  }

  &--ours {
    --merge-icon-color: var(--merge-ours-strong);
  }

  &--theirs {
    --merge-icon-color: var(--merge-theirs-strong);
  }

  &--base {
    --merge-icon-color: var(--merge-base-strong);
  }

  &--edited {
    --merge-icon-color: var(--merge-new-strong);
  }
}

// the same padding on every side keeps the icon centred, and leaves the modifier its corner  
// the icon is 18px, between RcIcon's 16px medium and 24px large  
.merge-icon__glyph {
  position: relative;
  display: inline-flex;
  padding: 4px;
  font-size: 18px;
}

// beside the glyph, bold so a single letter reads at a glance; the button keeps its 4px padding on the right of it  
.merge-icon__initial {
  align-self: center;
  padding-right: 4px;
  font-weight: bold;
  line-height: 1;
}

// a block of the icon's own height, so the button's line height adds no space above or below it  
.merge-icon__base {
  display: block;
  line-height: 1;
}

// a ring in the background colour cuts the modifier out of the icon where they overlap  
.merge-icon__modifier {
  position: absolute;
  top: 0;
  right: 0;
  font-size: 11px;
  line-height: 1;
  text-shadow:
    1px 1px 0 var(--merge-icon-bg),
    -1px -1px 0 var(--merge-icon-bg),
    1px -1px 0 var(--merge-icon-bg),
    -1px 1px 0 var(--merge-icon-bg);
}
</style>
