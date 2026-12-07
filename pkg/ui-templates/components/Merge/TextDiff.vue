<script>
import { createPatch } from 'diff';
import { Diff2HtmlUI } from 'diff2html/lib/ui/js/diff2html-ui-slim.js';
import 'diff2html/bundles/css/diff2html.min.css';

export default {
  name: 'TextDiff',

  props: {
    orig: {
      type:    String,
      default: ''
    },
    neu: {
      type:    String,
      default: ''
    },
    sideBySide: {
      type:    Boolean,
      default: false
    },
  },

  // post flush: the root div exists only while orig and neu differ  
  watch: {
    orig:       { handler: 'draw', flush: 'post' },
    neu:        { handler: 'draw', flush: 'post' },
    sideBySide: { handler: 'draw', flush: 'post' },
  },

  mounted() {
    this.draw();
  },

  methods: {
    draw() {
      if (!this.$refs.root || this.orig === this.neu) {
        return;
      }
      const patch = createPatch('value', this.orig, this.neu);

      new Diff2HtmlUI(this.$refs.root, patch, {
        outputFormat: this.sideBySide ? 'side-by-side' : 'line-by-line', drawFileList: false, matching: 'words'
      }).draw();
    },
  },
};
</script>

<template>
  <p
    v-if="orig === neu"
    class="text-deemphasized"
  >
    {{ t('uitemplate.merge.noChanges') }}
  </p>
  <div
    v-else
    ref="root"
    class="template-text-diff"
    data-testid="template-text-diff"
  />
</template>

<!-- diff2html inserts its markup with innerHTML, which scoped styles do not reach   -->
<style lang="scss">
// diff2html line numbers are position: absolute; this keeps them inside the element that scrolls  
.template-text-diff {
  max-width: 100%;
  position: relative;
  overflow: auto;

  .d2h-file-header {
    display: none;
  }

  .d2h-file-wrapper {
    border-color: var(--diff-border);
    margin-bottom: 0;
  }

  .d2h-diff-table {
    font-family: Menlo, Consolas, monospace;
    font-size: 13px;
  }

  .d2h-emptyplaceholder, .d2h-code-side-emptyplaceholder {
    border-color: var(--diff-linenum-border);
    background-color: var(--diff-empty-placeholder);
  }

  .d2h-code-linenumber,
  .d2h-code-side-linenumber {
    background-color: var(--diff-linenum-bg);
    color: var(--diff-linenum);
    border-color: var(--diff-linenum-border);
    border-left: 0;
  }

  .d2h-code-line del, .d2h-code-side-line del {
    background-color: var(--diff-line-del-bg);
  }

  .d2h-code-line ins, .d2h-code-side-line ins {
    background-color: var(--diff-line-ins-bg);
  }

  .d2h-del {
    background-color: var(--diff-del-bg);
    border-color: var(--diff-del-border);
    color: var(--body-text);
  }

  .d2h-ins {
    background-color: var(--diff-ins-bg);
    border-color: var(--diff-ins-border);
    color: var(--body-text);
  }

  .d2h-info {
    background-color: var(--diff-header-bg);
    color: var(--diff-header);
    border-color: var(--diff-header-border);
  }

  .d2h-file-diff .d2h-del.d2h-change {
    background-color: var(--diff-chg-del);
  }

  .d2h-file-diff .d2h-ins.d2h-change {
    background-color: var(--diff-chg-ins);
  }
}
</style>
