<script>
import { mapGetters } from 'vuex';
import { Banner } from '@components/Banner';
import { ANNOTATIONS } from '../../labels-annotations.js';

const BANNER_COLORS = ['warning', 'error'];

export default {
  name: 'TemplateVariableHelp',

  components: { Banner },

  props: {
    // template variable definition
    variableDef: {
      type:     Object,
      required: true
    },

    // inside a checkbox's extra slot the text sits under the checkbox label
    inline: {
      type:    Boolean,
      default: false
    },

    // banner: only a warning or error banner; text: only plain help text; any: whichever applies
    only: {
      type:    String,
      default: 'any'
    },

    // body text size instead of the smaller help text size
    fullSize: {
      type:    Boolean,
      default: false
    }
  },

  computed: {
    ...mapGetters({ t: 'i18n/t' }),

    description() {
      return this.variableDef?.schema?.openAPIV3Schema?.description || '';
    },

    // only http(s) links: the annotation value comes from the template author
    link() {
      const link = this.variableDef?.metadata?.annotations?.[ANNOTATIONS.DOCS] || '';

      return /^https?:\/\//.test(link) ? link : '';
    },

    bannerColor() {
      const color = this.variableDef?.metadata?.annotations?.[ANNOTATIONS.HIGHLIGHT];

      return !this.inline && BANNER_COLORS.includes(color) ? color : '';
    },

    hasHelp() {
      return !!this.description || !!this.link;
    }
  }
};
</script>

<template>
  <Banner
    v-if="hasHelp && bannerColor && only !== 'text'"
    :color="bannerColor"
    class="m-0"
  >
    <span>
      {{ description }}
      <template v-if="link">
        <br v-if="description">
        <a
          :href="link"
          target="_blank"
          rel="noopener noreferrer nofollow"
        >{{ t('uitemplate.learnMore') }} <i class="icon icon-external-link icon-sm" /></a>
      </template>
    </span>
  </Banner>
  <span
    v-else-if="hasHelp && !bannerColor && only !== 'banner'"
    class="text-deemphasized"
    :class="{ 'help-text': !fullSize }"
  >
    {{ description }}
    <template v-if="link">
      <br v-if="description">
      <a
        :href="link"
        target="_blank"
        rel="noopener noreferrer nofollow"
      >{{ t('uitemplate.learnMore') }} <i class="icon icon-external-link icon-sm" /></a>
    </template>
  </span>
</template>

<style lang="scss" scoped>
// one step below the 14px body text; matches the Checkbox description text
.help-text {
  font-size: 12px;
}
</style>
