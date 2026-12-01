<!-- eslint-disable n/no-callback-literal -->
<script>
import AsyncButton from '@shell/components/AsyncButton';
import LabeledSelect from '@shell/components/form/LabeledSelect';
import { Banner } from '@components/Banner';
import { RcButton } from '@components/RcButton';
import { RcSection } from '@components/RcSection';
import { LabeledInput } from '@components/Form/LabeledInput';
import { Checkbox } from '@components/Form/Checkbox';
import MergeRow from './MergeRow.vue';
import { ANNOTATIONS } from '../../labels-annotations.js';
import {
  applyPrefer, assembleSpec, buildRows, danglingRefs, defaultValues, jsonClone, moveKey, patchReads, requestedResourcesFromDefaults,
  resolve, resultClass, rowIdOf, rowStatus, suggestBase, suggestTheirs, variableRefs, whenReads
} from '../../utils/template-merge';
import { dropInvalidDefaults } from '../../utils/merge-validation';
import { saveTemplateVersion } from '../../utils/template-version';
import {
  defaultVersion, seriesOf, sortVersions, toResourceName, versionLabel
} from '../../utils/template-series';

export default {
  name: 'TemplateMerge',

  emits: ['saved', 'cancel'],

  components: {
    AsyncButton, LabeledSelect, Banner, RcButton, RcSection, LabeledInput, Checkbox, MergeRow
  },

  props: {
    // 'template': merge two versions; 'apply': update the resources created from ours TODO nb review
    mode: {
      type:    String,
      default: 'template'
    },
    ours: {
      type:     Object,
      required: true
    },
    oursSpec: {
      type:     Object,
      required: true
    },
    candidates: {
      type:    Array,
      default: () => []
    },
    // { variables, resources } of the form, or null TODO nb review
    formValues: {
      type:    Object,
      default: null
    },
    applyName: {
      type:    String,
      default: ''
    },
  },

  data() {
    const isApply = this.mode === 'apply';
    const series = seriesOf(this.ours);
    const others = sortVersions(this.candidates.filter((t) => seriesOf(t) === series && t.id !== this.ours.id));
    const base = isApply ? this.ours : suggestBase(this.ours, others, [ANNOTATIONS.MERGED_FROM, ANNOTATIONS.DERIVED_FROM]);
    const theirs = isApply ? (defaultVersion(others) || null) : suggestTheirs(this.ours, base, others);

    return {
      others,
      baseId:               base?.id || null,
      theirsId:             theirs?.id || null,
      prefer:               isApply ? 'ours' : 'theirs',
      rows:                 [],
      order:                {},
      showUnchanged:        false,
      expanded:             {},
      version:              '',
      suggestedVersion:     '',
      name:                 '',
      suggestedName:        '',
      description:          '',
      suggestedDescription: '',
      makeDefault:          false,
      errors:               [],
    };
  },

  created() {
    this.rebuild();
  },

  watch: {
    baseId() {
      this.rebuild();
    },
    theirsId() {
      this.rebuild();
    },
    prefer(neu) {
      applyPrefer(this.rows, neu);
    },
    // the name follows the version until it is edited TODO nb review
    version(neu) {
      const suggestion = toResourceName(`${ this.seriesName }-${ neu }`, 63);

      if (!this.name || this.name === this.suggestedName) {
        this.name = suggestion;
      }
      this.suggestedName = suggestion;
    },
  },

  computed: {
    isApply() {
      return this.mode === 'apply';
    },

    seriesName() {
      return seriesOf(this.ours).split('/').pop();
    },

    base() {
      return this.isApply ? this.ours : this.others.find((t) => t.id === this.baseId) || null;
    },

    theirs() {
      return this.others.find((t) => t.id === this.theirsId) || null;
    },

    baseOptions() {
      const list = this.isApply ? [this.ours] : this.others.filter((t) => t.id !== this.theirsId);

      return list.map((t) => ({ label: versionLabel(t), value: t.id }));
    },

    theirsOptions() {
      return this.others.filter((t) => t.id !== this.baseId).map((t) => ({ label: versionLabel(t), value: t.id }));
    },

    oursLabel() {
      const version = versionLabel(this.ours);

      return this.isApply ? this.t('uitemplate.merge.oursApply', { version, name: this.applyName }) : this.t('uitemplate.merge.ours', { version });
    },

    preferOptions() {
      return [
        { labelKey: 'uitemplate.merge.preferOurs', value: 'ours' },
        { labelKey: 'uitemplate.merge.preferTheirs', value: 'theirs' },
      ];
    },

    byId() {
      return this.rows.reduce((all, row) => {
        all[row.id] = row;

        return all;
      }, {});
    },

    info() {
      return this.rows.reduce((all, row) => {
        all[row.id] = {
          status: rowStatus(row), result: resolve(row), cls: resultClass(row)
        };

        return all;
      }, {});
    },

    counts() {
      const statuses = Object.values(this.info).map((i) => i.status);

      return {
        conflicts: statuses.filter((s) => s === 'conflict').length,
        changed:   statuses.filter((s) => s === 'changed').length,
        unchanged: statuses.filter((s) => s === 'unchanged').length,
      };
    },

    merged() {
      const assembled = this.rows.length ? assembleSpec(this.rows, this.order) : {};
      // the global t reads this.$store, so it is called through the component TODO nb review
      const { spec, warnings } = dropInvalidDefaults((...args) => this.t(...args), assembled);
      const dangling = danglingRefs(spec).map((d) => ({
        key:     d.key,
        message: this.t('uitemplate.merge.dangling', {
          type: d.type, key: d.key, ref: d.ref
        })
      }));

      return { spec, warnings: [...warnings, ...dangling] };
    },

    sections() {
      const rowsOf = (kind, keys = []) => keys.map((k) => this.byId[rowIdOf(kind, k)]).filter((r) => r && this.isVisible(r));
      const scoped = (this.order.resource || []).filter((r) => this.order[`variable:${ r }`]).map((r) => ({ title: r, rows: rowsOf('variable', this.order[`variable:${ r }`]) })).filter((g) => g.rows.length);

      return [
        { key: 'variables', groups: [{ title: '', rows: rowsOf('variable', this.order.variable) }, ...scoped] },
        { key: 'resources', groups: [{ title: '', rows: rowsOf('resource', this.order.resource) }] },
        { key: 'patches', groups: [{ title: '', rows: rowsOf('patch', this.order.patch) }] },
        { key: 'resourceDefaults', groups: [{ title: '', rows: rowsOf('resourceDefaults', this.order.resourceDefaults) }] },
      ];
    },

    previewValues() {
      return this.formValues?.variables || defaultValues(this.merged.spec);
    },

    previewResources() {
      return this.formValues?.resources || requestedResourcesFromDefaults(this.merged.spec);
    },

    canSave() {
      return !!this.base && !!this.theirs;
    },
  },

  methods: {
    rebuild() {
      if (!this.base || !this.theirs) {
        this.rows = [];
        this.order = {};

        return;
      }
      const { rows, order } = buildRows({
        base: jsonClone(this.base.spec), ours: jsonClone(this.oursSpec), theirs: jsonClone(this.theirs.spec)
      }, this.prefer);

      this.rows = rows;
      this.order = order;
      this.expanded = {};
      this.suggestInputs();
    },

    // inputs follow the chosen versions until they are edited TODO nb review
    suggestInputs() {
      const theirsVersion = versionLabel(this.theirs);
      const version = this.isApply ? `${ theirsVersion }-${ this.applyName }` : '';
      const description = this.t('uitemplate.merge.defaultDescription', { ours: versionLabel(this.ours), theirs: theirsVersion });

      if (!this.version || this.version === this.suggestedVersion) {
        this.version = version;
      }
      this.suggestedVersion = version;
      if (!this.description || this.description === this.suggestedDescription) {
        this.description = description;
      }
      this.suggestedDescription = description;
    },

    isVisible(row) {
      return this.showUnchanged || this.info[row.id]?.status !== 'unchanged' || row.edited !== undefined || !!this.expanded[row.id];
    },

    toggle(row) {
      this.expanded = { ...this.expanded, [row.id]: !this.expanded[row.id] };
    },

    pick(row, part, side) {
      row.pick[part] = side;
      row.edited = undefined;
      row.touched = true;
    },

    edit(row, item) {
      row.edited = item;
      row.touched = true;
    },

    discard(row) {
      row.edited = undefined;
    },

    isPresentPatch(key) {
      return this.info[rowIdOf('patch', key)]?.result !== undefined;
    },

    patchMoves(row) {
      if (row.kind !== 'patch') {
        return { up: null, down: null };
      }
      const present = (this.order.patch || []).filter((k) => this.isPresentPatch(k));
      const at = present.indexOf(row.key);

      return { up: at > 0, down: at !== -1 && at < present.length - 1 };
    },

    move(row, delta) {
      this.order = { ...this.order, patch: moveKey(this.order.patch, row.key, delta, (k) => this.isPresentPatch(k)) };
    },

    async goTo(id) {
      this.expanded = { ...this.expanded, [id]: true };
      await this.$nextTick();
      this.$el.querySelector(`[data-row-id="${ CSS.escape(id) }"]`)?.scrollIntoView({ block: 'center' });
    },

    variableName(row) {
      return row.scope ? row.key.slice(row.scope.length + 1) : row.key;
    },

    // patches and resource conditions that read a variable TODO nb review
    // those reading it only in an input version keep their row status TODO nb review
    readers(row) {
      const name = this.variableName(row);
      const sides = (r) => [this.info[r.id]?.result, r.items.base, r.items.ours, r.items.theirs];
      const inScope = (p) => !row.scope || p?.target === row.scope || p?.iterate === row.scope;
      const patches = this.rows.filter((r) => r.kind === 'patch' && sides(r).some((p) => p && inScope(p) && patchReads(p).includes(name)));
      const resources = this.rows.filter((r) => r.kind === 'resource' && sides(r).some((res) => res && (!row.scope || res.name === row.scope) && whenReads(res).includes(name)));

      return [...patches, ...resources].map((r) => ({
        id: r.id, label: r.key, status: this.info[r.id]?.cls
      }));
    },

    reads(row) {
      const result = this.info[row.id]?.result;
      const text = row.kind === 'patch' ? result?.template : result?.when;
      const scope = row.kind === 'patch' ? result?.target : result?.name;

      return variableRefs(text).map((n) => {
        const scopedId = rowIdOf('variable', `${ scope }/${ n }`);
        const id = this.byId[scopedId] ? scopedId : rowIdOf('variable', n);

        return { id, label: n };
      });
    },

    references(row) {
      if (row.kind === 'variable') {
        return { list: this.readers(row), label: this.t('uitemplate.merge.readBy') };
      }
      if (row.kind === 'patch' || row.kind === 'resource') {
        return { list: this.reads(row), label: this.t('uitemplate.merge.reads') };
      }

      return { list: [], label: '' };
    },

    previewFor(row) {
      const variable = this.info[row.id]?.result;

      if (row.kind !== 'variable' || !variable) {
        return null;
      }
      const formValue = row.scope ? undefined : (this.formValues?.variables || []).find((v) => v.name === row.key)?.value;

      return {
        variable,
        value:                 formValue !== undefined ? formValue : variable.schema?.openAPIV3Schema?.default,
        allDefinitions:        this.merged.spec.variables || [],
        globalVariables:       this.previewValues,
        uitemplate:            { metadata: this.ours.metadata, spec: this.merged.spec },
        resourceConfiguration: this.previewResources,
      };
    },

    async save(cb) {
      this.errors = [];
      if (!this.version) {
        this.errors.push(this.t('uitemplate.merge.versionRequired'));
      }
      if (!this.name) {
        this.errors.push(this.t('uitemplate.merge.nameRequired'));
      }
      if (this.errors.length) {
        cb(false);

        return;
      }

      try {
        const saved = await saveTemplateVersion(this.$store, this.ours, this.merged.spec, {
          version:     this.version,
          name:        this.name,
          description: this.description,
          makeDefault: this.makeDefault,
          derivedFrom: this.ours.id,
          mergedFrom:  this.theirs.id,
        });

        cb(true);
        this.$emit('saved', saved);
      } catch (e) {
        this.errors = [e];
        cb(false);
      }
    },
  },
};
</script>

<template>
  <div
    class="template-merge"
    data-testid="template-merge"
  >
    <Banner
      v-for="(err, i) in errors"
      :key="`error-${ i }`"
      color="error"
      class="m-0"
      :label="err?.message || err"
    />
    <Banner
      v-if="merged.warnings.length"
      color="warning"
      class="m-0"
      data-testid="template-merge-warnings"
    >
      <div>
        <strong>{{ t('uitemplate.merge.warnings') }}</strong>
        <ul class="template-merge__warnings">
          <li
            v-for="(w, i) in merged.warnings"
            :key="i"
          >
            {{ w.message }}
          </li>
        </ul>
      </div>
    </Banner>

    <RcSection
      type="primary"
      mode="with-header"
      :expandable="false"
      :title="t('uitemplate.merge.newVersion')"
    >
      <div class="input-row">
        <LabeledInput
          v-model:value="version"
          :label="t('uitemplate.merge.version')"
          :required="true"
          class="half"
          mode="create"
          data-testid="template-merge-version"
        />
        <LabeledInput
          v-model:value="name"
          :label="t('uitemplate.merge.name')"
          :required="true"
          class="half"
          mode="create"
          data-testid="template-merge-name"
        />
      </div>
      <LabeledInput
        v-model:value="description"
        type="multiline"
        :label="t('uitemplate.merge.description')"
        mode="create"
        data-testid="template-merge-description"
      />
      <Checkbox
        v-model:value="makeDefault"
        :label="t('uitemplate.dialog.makeDefault')"
        :description="t('uitemplate.dialog.makeDefaultDescription')"
        data-testid="template-merge-make-default"
      />
    </RcSection>

    <RcSection
      type="primary"
      mode="with-header"
      :expandable="false"
      :title="t('uitemplate.merge.inputs')"
    >
      <div class="input-row">
        <LabeledSelect
          v-model:value="baseId"
          :options="baseOptions"
          :label="t('uitemplate.merge.base')"
          :disabled="isApply"
          class="half"
          data-testid="template-merge-base"
        />
        <LabeledSelect
          v-model:value="theirsId"
          :options="theirsOptions"
          :label="t('uitemplate.merge.merge')"
          class="half"
          data-testid="template-merge-theirs"
        />
      </div>
      <p class="text-deemphasized">
        {{ oursLabel }}
      </p>
      <div class="template-merge__controls">
        <span>{{ t('uitemplate.merge.prefer') }}</span>
        <div
          class="segmented"
          role="group"
          :aria-label="t('uitemplate.merge.prefer')"
        >
          <RcButton
            v-for="opt in preferOptions"
            :key="opt.value"
            type="button"
            :variant="prefer === opt.value ? 'primary' : 'secondary'"
            :aria-pressed="prefer === opt.value"
            :data-testid="`template-merge-prefer-${ opt.value }`"
            @click="prefer = opt.value"
          >
            {{ t(opt.labelKey) }}
          </RcButton>
        </div>
        <Checkbox
          v-model:value="showUnchanged"
          :label="t('uitemplate.merge.showUnchanged')"
          data-testid="template-merge-show-unchanged"
        />
      </div>
      <p
        v-if="rows.length"
        data-testid="template-merge-summary"
      >
        {{ t('uitemplate.merge.summary', counts) }}
      </p>
    </RcSection>

    <template v-if="rows.length">
      <RcSection
        v-for="section in sections"
        :key="section.key"
        type="primary"
        mode="with-header"
        :expandable="true"
        :expanded="true"
        :title="t(`uitemplate.merge.section.${ section.key }`)"
        :data-testid="`template-merge-section-${ section.key }`"
      >
        <template
          v-for="group in section.groups"
          :key="group.title"
        >
          <h4
            v-if="group.title && group.rows.length"
            class="mmt-4"
          >
            {{ group.title }}
          </h4>
          <div
            v-if="group.rows.length"
            class="template-merge__rows"
          >
            <MergeRow
              v-for="row in group.rows"
              :key="row.id"
              :row="row"
              :status="info[row.id].status"
              :result="info[row.id].result"
              :result-class="info[row.id].cls"
              :expanded="!!expanded[row.id]"
              :can-move-up="patchMoves(row).up"
              :can-move-down="patchMoves(row).down"
              :references="expanded[row.id] ? references(row).list : []"
              :references-label="references(row).label"
              :preview="expanded[row.id] ? previewFor(row) : null"
              @toggle="toggle(row)"
              @pick="(part, side) => pick(row, part, side)"
              @edit="item => edit(row, item)"
              @discard="discard(row)"
              @move="delta => move(row, delta)"
              @go-to="goTo"
            />
          </div>
        </template>
      </RcSection>
    </template>

    <div class="template-merge__actions">
      <RcButton
        type="button"
        variant="secondary"
        size="large"
        data-testid="template-merge-cancel"
        @click="$emit('cancel')"
      >
        {{ t('uitemplate.merge.cancel') }}
      </RcButton>
      <AsyncButton
        :action-label="isApply ? t('uitemplate.merge.saveAndReview') : t('uitemplate.merge.save')"
        :disabled="!canSave"
        data-testid="template-merge-save"
        @click="save"
      />
    </div>
  </div>
</template>

<style lang="scss" scoped>
.template-merge {
  display: flex;
  flex-direction: column;
  gap: var(--gap-md);
}

.template-merge__warnings {
  margin: 0;
  padding-left: var(--gap-md);
}

.template-merge__controls {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--gap-md);
}

.template-merge__rows {
  border: 1px solid var(--border);
  border-radius: var(--border-radius);
  overflow: hidden;
}

.template-merge__actions {
  display: flex;
  justify-content: flex-end;
  gap: var(--gap);
}

// RcButton roots carry this component's scope id, so the scoped selectors reach them TODO nb review
// adjacent buttons share one border and square their inner corners TODO nb review
.segmented {
  display: inline-flex;

  & > .rc-button:not(:first-child) {
    margin-left: -1px;
    border-top-left-radius: 0;
    border-bottom-left-radius: 0;
  }

  & > .rc-button:not(:last-child) {
    border-top-right-radius: 0;
    border-bottom-right-radius: 0;
  }
}

.input-row {
  display: flex;
  align-items: flex-start;
  gap: var(--gap-md);

  & > .half {
    flex: 1 1 0;
    min-width: 0;
  }
}
</style>
