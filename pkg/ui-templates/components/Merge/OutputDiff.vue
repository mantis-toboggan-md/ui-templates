<script>
import Loading from '@shell/components/Loading';
import { Banner } from '@components/Banner';
import { RcSection, RcSectionBadges } from '@components/RcSection';
import TextDiff from './TextDiff.vue';

const BADGE_STATUS = {
  new: 'success', changed: 'info', unchanged: 'none', kept: 'warning', error: 'error'
};

export default {
  name: 'OutputDiff',

  components: {
    Loading, Banner, RcSection, RcSectionBadges, TextDiff
  },

  props: {
    // [{ id, status, orig, neu, error }] TODO nb review
    entries: {
      type:    Array,
      default: () => []
    },
    loading: {
      type:    Boolean,
      default: false
    },
  },

  methods: {
    badges(entry) {
      return [{ label: this.t(`uitemplate.merge.output.${ entry.status }`), status: BADGE_STATUS[entry.status] }];
    },
  },
};
</script>

<template>
  <RcSection
    type="primary"
    mode="with-header"
    :expandable="false"
    :title="t('uitemplate.merge.output.title')"
    data-testid="uitemplate-output-diff"
  >
    <Loading
      v-if="loading"
      mode="relative"
    />
    <RcSection
      v-for="entry in entries"
      v-else
      :key="entry.id"
      type="secondary"
      mode="with-header"
      :expandable="true"
      :expanded="entry.status === 'new' || entry.status === 'changed'"
      :unmount-on-hide="true"
      :title="entry.id"
      :data-testid="`uitemplate-output-diff-${ entry.id }`"
    >
      <template #badges>
        <RcSectionBadges :badges="badges(entry)" />
      </template>
      <Banner
        v-if="entry.error"
        color="error"
        class="m-0"
        :label="entry.error"
      />
      <TextDiff
        v-else
        :orig="entry.orig"
        :neu="entry.neu"
      />
    </RcSection>
  </RcSection>
</template>
