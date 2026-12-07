<!-- eslint-disable n/no-callback-literal -->
<script>
import AsyncButton from '@shell/components/AsyncButton';
import LabeledSelect from '@shell/components/form/LabeledSelect';
import ColorInput from '@shell/components/form/ColorInput';
import { Banner } from '@components/Banner';
import { RcButton } from '@components/RcButton';
import { RcSection } from '@components/RcSection';
import { LabeledInput } from '@components/Form/LabeledInput';
import { Checkbox } from '@components/Form/Checkbox';
import MergeRow from './MergeRow.vue';
import MergeRowDrawer from './MergeRowDrawer.vue';
import MergeForm from './MergeForm.vue';
import MergeVariableSection from './MergeVariableSection.vue';
import MergeSummary from './MergeSummary.vue';
import MergeLineage from './MergeLineage.vue';
import { unref, useTemplateRef } from 'vue';
import TableOfContents from '@shell/components/TableOfContents/TableOfContents.vue';
import { useFormSummary } from '@shell/components/TableOfContents/composables';
import { LABELS } from '../../labels-annotations.js';
import { VARIABLE_WRAPPER } from '../../utils/template-variables';
import {
  ancestorsOf, applyPrefer, assembleSpec, buildRows, deepEqual, defaultValues, jsonClone, mergeBase, moveKey, patchReads,
  requestedResourcesFromDefaults, resolve, resultClass, rowIdOf, rowStatus, splitVariable, variableRefs, whenReads
} from '../../utils/template-merge';
import { dropInvalidDefaults } from '../../utils/merge-validation';
import { generateManifest } from '../../utils/generate-manifest';
import MergeOutput from './MergeOutput.vue';
import { saveTemplateVersion } from '../../utils/template-version';
import {
  defaultVersion, LABEL_VALUE_MAX, seriesOf, sortVersions, toResourceName, versionLabel
} from '../../utils/template-series';

const PARENT_LABELS = [LABELS.PARENT, LABELS.MERGE_PARENT];
// the hex values of --sizzle-4 and --sizzle-6, the default colours of yours and theirs; the colour pickers need hex  
const DEFAULT_COLORS = { ours: '#f48844', theirs: '#8851a5' };
// ms; longest wait for a smooth scroll to end  
const SCROLL_TIMEOUT = 1500;

export default {
  name: 'TemplateMerge',

  emits: ['saved', 'cancel', 'update:ours'],

  components: {
    AsyncButton, LabeledSelect, ColorInput, Banner, RcButton, RcSection, LabeledInput, Checkbox, MergeRow, MergeForm, MergeSummary, MergeLineage, TableOfContents
  },

  // sections below this component register with this table of contents, not with an enclosing CruResource  
  setup() {
    const { locatedComponents } = useFormSummary(useTemplateRef('merge-root'));

    return { tocAccordions: locatedComponents };
  },

  // the expanded view's form wraps each variable that has merge state  
  provide() {
    return { [VARIABLE_WRAPPER]: { component: MergeVariableSection, propsFor: (ctx) => this.variableSectionProps(ctx) } };
  },

  props: {
    // 'template': merge two versions; 'apply': update the resources created from ours  
    mode: {
      type:    String,
      default: 'template'
    },
    // null until yours is picked from oursOptions; the merge then shows the yours select only  
    ours: {
      type:    Object,
      default: null
    },
    oursSpec: {
      type:    Object,
      default: null
    },
    candidates: {
      type:    Array,
      default: () => []
    },
    // the versions yours can be picked from; without them yours is fixed, as in apply mode  
    // a pick is emitted as update:ours with the template id, and the parent remounts the merge with it  
    oursOptions: {
      type:    Array,
      default: null
    },
    // { variables, resources } of the form, or null  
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
    const others = this.ours ? sortVersions(this.candidates.filter((t) => seriesOf(t) === series && t.id !== this.ours.id)) : [];
    const versions = this.ours ? [this.ours, ...others] : [];
    // merging a version yours was made from changes nothing  
    const oursAncestors = ancestorsOf(this.ours, versions, PARENT_LABELS);
    const theirs = defaultVersion(others.filter((t) => !oursAncestors.includes(t))) || null;

    return {
      others,
      ...this.baseFor(theirs, versions),
      // set when the base is picked in its select; it then stops following theirs  
      baseByHand:           false,
      // '' is the none option of the merge select  
      theirsId:             theirs?.id || '',
      prefer:               isApply ? 'ours' : 'theirs',
      // 'compact': a row per changed item; 'expanded': the form of the merged version  
      view:                 'expanded',
      rows:                 [],
      order:                {},
      showUnchanged:        false,
      expanded:             {},
      version:              '',
      suggestedVersion:     '',
      description:          '',
      suggestedDescription: '',
      makeDefault:          false,
      errors:               [],
      // the colour and initial of yours and theirs, chosen next to their selects  
      colors:               { ...DEFAULT_COLORS },
      initials:             { ours: this.t('uitemplate.merge.initial.ours'), theirs: this.t('uitemplate.merge.initial.theirs') },
      // shows each merge icon's initial, so the versions do not depend on colour alone  
      colorblind:           false,
      // { variables, resources } in the expanded form, reported by MergeForm  
      formState:            null,
    };
  },

  created() {
    this.rebuild();
    this.drawerOpen = false;
  },

  // the panel closes itself only on a route change; in apply mode leaving the merge keeps the route  
  beforeUnmount() {
    if (this.drawerOpen && this.$store.getters['slideInPanel/isOpen']) {
      this.$store.commit('slideInPanel/close');
    }
  },

  watch: {
    theirsId() {
      if (!this.baseByHand) {
        Object.assign(this, this.baseFor(this.theirs, this.versions));
      }
    },
    // one rebuild when theirs and the base that follows it change together  
    formKey() {
      this.rebuild();
    },
    prefer(neu) {
      applyPrefer(this.rows, neu);
    },
  },

  computed: {
    isApply() {
      return this.mode === 'apply';
    },

    // inline, so it replaces the default colours of merge-colors; also passed to the compare drawer  
    colorStyle() {
      return { '--merge-ours': this.colors.ours || DEFAULT_COLORS.ours, '--merge-theirs': this.colors.theirs || DEFAULT_COLORS.theirs };
    },

    // the template name comes from the version; the series keeps it unique, as series can share version strings  
    // at most the length of a label value, so the parent labels of later versions can name it  
    resourceName() {
      return this.version ? toResourceName(`${ this.seriesName }-${ this.version }`, LABEL_VALUE_MAX) : '';
    },

    seriesName() {
      return seriesOf(this.ours).split('/').pop();
    },

    versions() {
      return this.ours ? [this.ours, ...this.others] : [];
    },

    // every version, grouped by series and newest first within a series; the namespace is named when there are several  
    oursSelectOptions() {
      const options = this.oursOptions || [];
      const namespaces = new Set(options.map((t) => t.metadata?.namespace));
      const bySeries = [...new Set(options.map(seriesOf))].sort();

      return bySeries.flatMap((series) => sortVersions(options.filter((t) => seriesOf(t) === series)).map((t) => ({
        label: `${ series.split('/').pop() } ${ versionLabel(t) }${ namespaces.size > 1 ? ` (${ t.metadata?.namespace })` : '' }`,
        value: t.id,
      })));
    },

    base() {
      return this.versions.find((t) => t.id === this.baseId) || null;
    },

    theirs() {
      return this.others.find((t) => t.id === this.theirsId) || null;
    },

    // yours is a valid base: theirs then only adds to it  
    baseOptions() {
      return this.versions.filter((t) => t.id !== this.theirsId).map((t) => ({ label: versionLabel(t), value: t.id }));
    },

    baseReasonText() {
      if (!this.theirs) {
        return '';
      }
      const key = this.baseReason === 'lineage' && this.baseCount > 1 ? 'lineageMany' : this.baseReason;

      return this.t(`uitemplate.merge.baseReason.${ key }`, { count: this.baseCount, theirs: versionLabel(this.theirs) });
    },

    // none: the new version is yours with the edits made here  
    theirsOptions() {
      return [
        { label: this.t('uitemplate.merge.noMerge'), value: '' },
        ...this.others.filter((t) => t.id !== this.baseId).map((t) => ({ label: versionLabel(t), value: t.id })),
      ];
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

    viewOptions() {
      return [
        { labelKey: 'uitemplate.merge.viewCompact', value: 'compact' },
        { labelKey: 'uitemplate.merge.viewExpanded', value: 'expanded' },
      ];
    },

    showToc() {
      return this.view === 'expanded' && !!this.rows.length;
    },

    // the merged version, with the variables it leaves out kept in place, so switching one away does not move it  
    // a left-out variable shows the last edit or a version's definition, and its section greys it out; saving uses merged  
    formUitemplate() {
      const rows = this.rows.map((r) => (r.kind === 'variable' && this.info[r.id]?.result === undefined ? { ...r, edited: r.lastEdit ?? r.items.theirs ?? r.items.ours ?? r.items.base } : r));
      const assembled = rows.length ? assembleSpec(rows, this.order) : {};

      return { metadata: this.ours.metadata, spec: dropInvalidDefaults((...args) => this.t(...args), assembled).spec };
    },

    // the form is seeded once per pair of versions  
    formKey() {
      return `${ this.baseId }|${ this.theirsId }`;
    },

    // the expanded view shows only variables  
    otherConflicts() {
      return this.rows.filter((r) => r.kind !== 'variable' && this.info[r.id]?.status === 'conflict').length;
    },

    // variable wrappers have no title; their entries are dropped and their children lifted  
    tocEntries() {
      const titled = (entries) => entries.flatMap((e) => (unref(e.label) ? [{ ...e, children: titled(e.children || []) }] : titled(e.children || [])));

      return titled(this.tocAccordions);
    },

    // every row with a change, grouped by conflict, then by its result against base  
    // resolved: a side was picked or the item edited by hand  
    summaryEntries() {
      const SECTION = {
        variable: 'variables', resource: 'resources', patch: 'patches', resourceDefaults: 'resourceDefaults'
      };

      return this.rows.filter((r) => this.info[r.id].status !== 'unchanged' || r.edited !== undefined).map((r) => {
        const { status, cls } = this.info[r.id];

        return {
          id:       r.id,
          path:     [this.t(`uitemplate.merge.section.${ SECTION[r.kind] }`), r.key],
          group:    status === 'conflict' ? 'conflict' : (['added', 'removed'].includes(cls) ? cls : 'changed'),
          resolved: !!r.touched,
          detail:   [this.categoriesText(r), r.edited !== undefined ? this.t('uitemplate.merge.badge.edited') : ''].filter(Boolean).join('. '),
        };
      });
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
      // the global t reads this.$store, so it is called through the component  
      const { spec } = dropInvalidDefaults((...args) => this.t(...args), assembled);

      return { spec };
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

    // the objects the new version would create: with the values in the expanded form, else with the preview values  
    // generateManifest sets objectToBePatched on each requested resource, so it gets copies  
    outputYaml() {
      if (!this.rows.length) {
        return '';
      }
      const values = this.view === 'expanded' && this.formState ? this.formState : { variables: this.previewValues, resources: this.previewResources };

      return generateManifest(this.$store, { metadata: this.ours.metadata, spec: this.merged.spec }, jsonClone(values.variables), jsonClone(values.resources)) || '';
    },

    canSave() {
      return !!this.base;
    },
  },

  methods: {
    // called from data(), so it reads props only  
    baseFor(theirs, versions) {
      // with nothing to merge the new version is yours with edits, so yours is the base  
      if (!theirs) {
        return {
          baseId: this.ours?.id || null, baseReason: 'none', baseCount: 0
        };
      }
      const { base, reason, count } = mergeBase(this.ours, theirs, versions, PARENT_LABELS);

      if (base && base.id === theirs?.id) {
        return {
          baseId: null, baseReason: 'contained', baseCount: 0
        };
      }
      // the resources were created from ours, so without a shared parent the merge starts from it  
      if (!base && this.mode === 'apply') {
        return {
          baseId: this.ours.id, baseReason: 'applied', baseCount: 1
        };
      }

      return {
        baseId: base?.id || null, baseReason: reason, baseCount: count
      };
    },

    pickBase(id) {
      this.baseId = id;
      this.baseReason = 'manual';
      this.baseByHand = true;
    },

    // with nothing merged, theirs is the base: every change is yours, and nothing conflicts  
    rebuild() {
      if (!this.base) {
        this.rows = [];
        this.order = {};

        return;
      }
      const { rows, order } = buildRows({
        base: jsonClone(this.base.spec), ours: jsonClone(this.oursSpec), theirs: jsonClone((this.theirs || this.base).spec)
      }, this.prefer);

      this.rows = rows;
      this.order = order;
      this.expanded = {};
      this.suggestInputs();
    },

    // inputs follow the chosen versions until they are edited  
    // with nothing merged the version is named after yours  
    suggestInputs() {
      const theirsVersion = versionLabel(this.theirs);
      const version = this.isApply ? `${ theirsVersion || versionLabel(this.ours) }-${ this.applyName }` : '';
      const description = this.theirs ? this.t('uitemplate.merge.defaultDescription', { ours: versionLabel(this.ours), theirs: theirsVersion }) : this.t('uitemplate.merge.defaultDescriptionEdit', { ours: versionLabel(this.ours) });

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

    // the edit is kept after a version is picked, so the merge icons can switch back to it  
    edit(row, item) {
      row.edited = item;
      row.lastEdit = item;
      row.touched = true;
    },

    discard(row) {
      row.edited = undefined;
      row.lastEdit = undefined;
    },

    // a value changed in the expanded form becomes the default of its variable: a hand edit of the new version  
    // an empty value and an empty default are the same, so the form filling in its inputs is not an edit  
    editDefault(name, value) {
      const row = this.byId[rowIdOf('variable', name)];
      const current = row ? resolve(row) : undefined;

      if (!current) {
        return;
      }
      const empty = (v) => v === undefined || v === null || v === '' || (Array.isArray(v) && !v.length);
      const dflt = current.schema?.openAPIV3Schema?.default;

      if (deepEqual(dflt, value) || (empty(dflt) && empty(value))) {
        return;
      }
      const item = jsonClone(current);

      item.schema = item.schema || {};
      item.schema.openAPIV3Schema = item.schema.openAPIV3Schema || {};
      if (empty(value)) {
        delete item.schema.openAPIV3Schema.default;
      } else {
        item.schema.openAPIV3Schema.default = jsonClone(value);
      }
      this.edit(row, item);
    },

    // the versions a merge icon switches between: yours, theirs, and the edit while one is kept  
    // a version with the same value as an earlier one is skipped, so every switch changes the value  
    // returns the next version and the action that uses it, or null when there is one value only  
    switchFor(row, part) {
      const value = (item) => (part === 'item' || item === undefined ? item : splitVariable(item)[part]);
      const valueOf = (side) => value(side === 'edited' ? row.lastEdit : row.items[side]);
      // with nothing merged, theirs is the base, and is named so  
      const sides = ['ours', this.theirs ? 'theirs' : 'base', ...(row.lastEdit !== undefined ? ['edited'] : [])]
        .filter((side, i, all) => !all.slice(0, i).some((s) => deepEqual(valueOf(s), valueOf(side))));

      if (sides.length < 2) {
        return null;
      }
      const current = row.edited !== undefined ? value(row.edited) : value(row.items[row.pick[part]]);
      const next = sides[(sides.findIndex((s) => deepEqual(valueOf(s), current)) + 1) % sides.length];
      // an edit replaces the whole row, so leaving it picks the version for every part  
      const parts = part === 'item' ? row.parts : [part];

      return {
        next,
        action: () => {
          if (next === 'edited') {
            row.edited = row.lastEdit;
            row.touched = true;
          } else {
            parts.forEach((p) => this.pick(row, p, next));
          }
        },
      };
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

    // a variable shown in the form is scrolled to first; every row then opens in the panel  
    // offsetParent is null for an element hidden with display: none  
    async summaryGoTo(id) {
      const el = this.$el.querySelector(`.template-merge__content [data-row-id="${ CSS.escape(id) }"]`);

      if (el?.offsetParent) {
        await this.scrollIntoViewAndWait(el);
      }
      this.openCompare(id);
    },

    // the page scrolls smoothly; this resolves when that scroll ends  
    scrollIntoViewAndWait(el) {
      let box = el.parentElement;

      while (box && !(box.scrollHeight > box.clientHeight && ['auto', 'scroll'].includes(getComputedStyle(box).overflowY))) {
        box = box.parentElement;
      }
      box = box || document.scrollingElement;

      // the scroll position block: 'center' moves to, within the scroll range  
      const rect = el.getBoundingClientRect();
      const viewTop = box === document.scrollingElement ? 0 : box.getBoundingClientRect().top + box.clientTop;
      const wanted = box.scrollTop + rect.top + rect.height / 2 - viewTop - box.clientHeight / 2;
      const target = Math.min(Math.max(wanted, 0), box.scrollHeight - box.clientHeight);

      el.scrollIntoView({ block: 'center' });

      // a row already in place does not scroll, and then no scrollend fires  
      if (Math.abs(target - box.scrollTop) < 1) {
        return Promise.resolve();
      }

      return new Promise((resolve) => {
        const finish = () => {
          clearTimeout(timer);
          document.removeEventListener('scrollend', finish, true);
          resolve();
        };
        // for browsers without the scrollend event  
        const timer = setTimeout(finish, SCROLL_TIMEOUT);

        // scrollend does not bubble from an element, so it is caught on the way down  
        document.addEventListener('scrollend', finish, true);
      });
    },

    variableName(row) {
      return row.scope ? row.key.slice(row.scope.length + 1) : row.key;
    },

    // patches and resource conditions that read a variable  
    // those reading it only in an input version keep their row status  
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

    variableSectionProps({ name, scope }) {
      const row = this.byId[rowIdOf('variable', scope ? `${ scope }/${ name }` : name)];

      return row ? this.variableSectionFor(row) : null;
    },

    // a variable has merge state when its definition changed, or a patch that reads it changed  
    // null when it has neither  
    variableSectionFor(row) {
      const status = this.info[row.id]?.status;
      const patches = this.readers(row).map((r) => this.byId[r.id]).filter((r) => r.kind === 'patch' && this.info[r.id]?.status !== 'unchanged');

      if (status === 'unchanged' && row.edited === undefined && !patches.length) {
        return null;
      }
      const definition = (part) => this.t(`uitemplate.merge.icon.${ part === 'default' ? 'default' : 'definition' }`);
      // an edit replaces every part, so it has one icon  
      const parts = row.edited !== undefined ? ['item'] : row.parts.filter((p) => row.partStatus[p] !== 'unchanged');
      const conflicts = [
        ...(status === 'conflict' ? [this.categoriesText(row)] : []),
        ...patches.filter((p) => this.info[p.id].status === 'conflict').map((p) => this.t('uitemplate.merge.icon.patch', { name: p.key })),
      ];

      return {
        rowId:    row.id,
        conflict: status === 'conflict',
        // the new version leaves the variable out; the form keeps it in place, greyed out  
        absent:   this.info[row.id]?.result === undefined,
        icons:    [
          ...parts.map((part) => this.mergeIcon(row, part, 'document', definition(part))),
          ...patches.map((p) => this.mergeIcon(p, 'item', 'code', this.t('uitemplate.merge.icon.patch', { name: p.key }))),
        ],
        badges: conflicts.length ? [{
          label: this.t('uitemplate.merge.badge.conflict'), status: 'error', tooltip: conflicts.filter(Boolean).join('. ')
        }] : [],
        // the icons switch between the versions, so the header offers only the comparison  
        compare: () => this.openCompare(row.id),
      };
    },

    categoriesText(row) {
      return ['ours', 'theirs'].filter((side) => row.categories[side]?.length).map((side) => this.t(`uitemplate.merge.badge.${ side }`, { category: row.categories[side].map((c) => this.t(`uitemplate.merge.category.${ c }`)).join(', ') })).join('. ');
    },

    // the icon of one part of a row: what changed, and in the colour of the version the new version takes it from  
    // part 'item' on a row with definition and default parts stands for the whole row  
    // the change is the result against base; when the result is base, it is the change a version made  
    mergeIcon(row, part, icon, name) {
      const value = (item) => (part === 'item' || item === undefined ? item : splitVariable(item)[part]);
      const base = value(row.items.base);
      const result = row.edited !== undefined ? value(row.edited) : value(row.items[row.pick[part]]);
      const changed = deepEqual(result, base) ? ['ours', 'theirs'].map((side) => value(row.items[side])).find((v) => !deepEqual(v, base)) : result;
      let change = 'modified';

      if (base === undefined) {
        change = 'added';
      } else if (changed === undefined) {
        change = 'removed';
      }
      const side = row.edited !== undefined ? 'edited' : row.pick[part];
      const next = this.switchFor(row, part);
      const tooltip = this.t('uitemplate.merge.icon.tooltip', {
        change: this.t(`uitemplate.merge.icon.change.${ change }`, { part: name }),
        source: this.t(`uitemplate.merge.icon.source.${ side }`),
      });

      return {
        icon,
        modifier: {
          added: 'plus', modified: 'edit', removed: 'minus'
        }[change],
        side,
        tooltip: next ? `${ tooltip } ${ this.t('uitemplate.merge.icon.next', { side: this.t(`uitemplate.merge.icon.side.${ next.next }`) }) }` : tooltip,
        action:  next?.action || null,
        initial: this.colorblind ? this.initialOf(side) : '',
      };
    },

    // yours and theirs use the initials chosen next to their selects; base and an edit have fixed ones  
    initialOf(side) {
      return this.initials[side] ?? this.t(`uitemplate.merge.initial.${ side }`);
    },

    rowProps(row, expanded) {
      const moves = this.patchMoves(row);
      const references = this.references(row);

      return {
        row,
        status:          this.info[row.id].status,
        result:          this.info[row.id].result,
        resultClass:     this.info[row.id].cls,
        expanded,
        canMoveUp:       moves.up,
        canMoveDown:     moves.down,
        references:      expanded ? references.list : [],
        referencesLabel: references.label,
        preview:         expanded ? this.previewFor(row) : null,
        // with nothing merged, theirs is the base, so it is not offered  
        sides:           this.theirs ? ['base', 'ours', 'theirs'] : ['base', 'ours'],
      };
    },

    // a reference followed in the panel opens the referenced row in the panel  
    // rows are looked up by id on each read, so a pick or edit shows at once  
    // the yaml is read on each render, so a value changed while the panel is open shows there too  
    openOutput() {
      this.$store.commit('slideInPanel/open', {
        component:      MergeOutput,
        componentProps: {
          title: this.t('uitemplate.merge.previewOutput'),
          width: 'wide',
          yaml:  () => this.outputYaml,
        }
      });
      this.drawerOpen = true;
    },

    openCompare(id) {
      const row = this.byId[id];

      if (!row) {
        return;
      }
      const withRow = (fn) => (rowId, ...args) => this.byId[rowId] && fn(this.byId[rowId], ...args);

      this.$store.commit('slideInPanel/open', {
        component:      MergeRowDrawer,
        componentProps: {
          title:      row.key,
          width:      'wide',
          rowId:      id,
          related:    () => this.relatedPatchIds(id),
          rowProps:   (rowId, expanded) => (this.byId[rowId] ? this.rowProps(this.byId[rowId], expanded) : null),
          // read on each render, so a colour picked while the panel is open shows there too  
          colorStyle: () => this.colorStyle,
          handlers:   {
            pick:    withRow((r, part, side) => this.pick(r, part, side)),
            edit:    withRow((r, item) => this.edit(r, item)),
            discard: withRow((r) => this.discard(r)),
            move:    withRow((r, delta) => this.move(r, delta)),
            goTo:    (ref) => this.openCompare(ref),
          },
        }
      });
      this.drawerOpen = true;
    },

    // patches that read a variable in any version, in the order of the merged version  
    relatedPatchIds(id) {
      const row = this.byId[id];

      if (row?.kind !== 'variable') {
        return [];
      }
      const order = this.order.patch || [];

      return this.readers(row).map((r) => this.byId[r.id]).filter((r) => r.kind === 'patch')
        .sort((a, b) => order.indexOf(a.key) - order.indexOf(b.key))
        .map((r) => r.id);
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
      if (!this.resourceName) {
        this.errors.push(this.t('uitemplate.merge.versionRequired'));
      }
      if (this.errors.length) {
        cb(false);

        return;
      }

      try {
        const saved = await saveTemplateVersion(this.$store, this.ours, this.merged.spec, {
          version:     this.version,
          name:        this.resourceName,
          description: this.description,
          makeDefault: this.makeDefault,
          parent:      this.ours,
          mergeParent: this.theirs,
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
    ref="merge-root"
    class="template-merge"
    :class="{ 'template-merge--toc': showToc, 'template-merge--apply': isApply }"
    :style="colorStyle"
    data-testid="template-merge"
  >
    <div class="template-merge__content">
      <Banner
        v-for="(err, i) in errors"
        :key="`error-${ i }`"
        color="error"
        class="m-0"
        :label="err?.message || err"
      />
      <RcSection
        type="primary"
        mode="with-header"
        :expandable="false"
        :title="t('uitemplate.merge.newVersion')"
      >
        <template v-if="ours">
          <div class="input-row">
            <div class="half">
              <LabeledInput
                v-model:value="version"
                :label="t('uitemplate.merge.version')"
                :required="true"
                mode="create"
                data-testid="template-merge-version"
              />
              <p
                v-if="resourceName"
                class="text-deemphasized mmt-1 template-merge__help"
                data-testid="template-merge-name"
              >
                {{ t('uitemplate.merge.name', { name: resourceName }) }}
              </p>
            </div>
            <Checkbox
              v-model:value="makeDefault"
              :label="t('uitemplate.dialog.makeDefault')"
              :description="t('uitemplate.dialog.makeDefaultDescription')"
              class="half template-merge__make-default"
              data-testid="template-merge-make-default"
            />
          </div>
          <div class="input-row">
            <LabeledInput
              v-model:value="description"
              :label="t('uitemplate.merge.description')"
              class="half"
              mode="create"
              data-testid="template-merge-description"
            />
            <div class="half" />
          </div>
        </template>
        <!-- yours is shown alone until it is picked, so the rest of the merge has something to start from   -->
        <div
          v-if="oursOptions"
          class="input-row"
        >
          <LabeledSelect
            :value="ours?.id || null"
            :options="oursSelectOptions"
            :label="t('uitemplate.merge.yours')"
            :required="true"
            class="half"
            data-testid="template-merge-ours"
            @update:value="$emit('update:ours', $event)"
          />
          <div class="half template-merge__side-style">
            <ColorInput
              v-model:value="colors.ours"
              :label="t('uitemplate.merge.color')"
              component-testid="template-merge-ours"
            />
            <LabeledInput
              v-model:value="initials.ours"
              :label="t('uitemplate.merge.initialLabel')"
              :maxlength="3"
              mode="create"
              data-testid="template-merge-ours-initial"
            />
          </div>
        </div>
        <template v-if="ours">
          <div class="input-row">
            <LabeledSelect
              v-model:value="theirsId"
              :options="theirsOptions"
              :label="t('uitemplate.merge.merge')"
              class="half"
              data-testid="template-merge-theirs"
            />
            <div class="half template-merge__side-style">
              <ColorInput
                v-model:value="colors.theirs"
                :label="t('uitemplate.merge.color')"
                component-testid="template-merge-theirs"
              />
              <LabeledInput
                v-model:value="initials.theirs"
                :label="t('uitemplate.merge.initialLabel')"
                :maxlength="3"
                mode="create"
                data-testid="template-merge-theirs-initial"
              />
            </div>
          </div>
          <!-- with nothing merged, the base is yours, so there is no base to choose   -->
          <div v-if="theirs">
            <div class="input-row">
              <LabeledSelect
                :value="baseId"
                :options="baseOptions"
                :label="t('uitemplate.merge.base')"
                :disabled="isApply"
                class="half"
                data-testid="template-merge-base"
                @update:value="pickBase"
              />
              <div class="half" />
            </div>
            <p
              v-if="baseReasonText && baseReason !== 'contained'"
              class="text-deemphasized mmt-1 template-merge__help"
              data-testid="template-merge-base-reason"
            >
              {{ baseReasonText }} {{ t('uitemplate.merge.baseHelp') }}
            </p>
          </div>
          <Banner
            v-if="baseReasonText && baseReason === 'contained'"
            color="info"
            class="m-0"
            :label="baseReasonText"
            data-testid="template-merge-contained"
          />
          <RcSection
            type="secondary"
            mode="with-header"
            expandable
            :title="t('uitemplate.merge.lineage.title')"
            data-testid="template-merge-lineage-section"
          >
            <MergeLineage
              :ours="ours"
              :theirs="theirs"
              :base="base"
              :versions="versions"
              :with-result="canSave"
              :result-label="version"
            />
          </RcSection>
          <p
            v-if="!oursOptions"
            class="text-deemphasized"
          >
            {{ oursLabel }}
          </p>
          <div class="template-merge__controls">
            <!-- with nothing merged nothing can conflict   -->
            <span v-if="theirs">{{ t('uitemplate.merge.prefer') }}</span>
            <div
              v-if="theirs"
              class="segmented"
              role="group"
              :aria-label="t('uitemplate.merge.prefer')"
            >
              <RcButton
                v-for="opt in preferOptions"
                :key="opt.value"
                type="button"
                :variant="prefer === opt.value ? 'primary' : 'secondary'"
                :class="`template-merge__prefer--${ opt.value }`"
                :aria-pressed="prefer === opt.value"
                :data-testid="`template-merge-prefer-${ opt.value }`"
                @click="prefer = opt.value"
              >
                {{ t(opt.labelKey) }}
              </RcButton>
            </div>
            <span>{{ t('uitemplate.merge.view') }}</span>
            <div
              class="segmented"
              role="group"
              :aria-label="t('uitemplate.merge.view')"
            >
              <RcButton
                v-for="opt in viewOptions"
                :key="opt.value"
                type="button"
                :variant="view === opt.value ? 'primary' : 'secondary'"
                :aria-pressed="view === opt.value"
                :data-testid="`template-merge-view-${ opt.value }`"
                @click="view = opt.value"
              >
                {{ t(opt.labelKey) }}
              </RcButton>
            </div>
            <Checkbox
              v-if="view === 'compact'"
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
        </template>
      </RcSection>

      <template v-if="rows.length && view === 'expanded'">
        <div class="template-merge__form-options">
          <Checkbox
            v-model:value="colorblind"
            :label="t('uitemplate.merge.colorblind')"
            :description="t('uitemplate.merge.colorblindDescription')"
            data-testid="template-merge-colorblind"
          />
        </div>
        <Banner
          v-if="otherConflicts"
          color="info"
          class="m-0"
          :label="t('uitemplate.merge.otherConflicts', { count: otherConflicts })"
          data-testid="template-merge-other-conflicts"
        />
        <MergeForm
          :key="formKey"
          :uitemplate="formUitemplate"
          :variables="previewValues"
          :resources="previewResources"
          @update:variable="editDefault"
          @update:values="formState = $event"
        />
      </template>

      <template v-else-if="rows.length">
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
                v-bind="rowProps(row, !!expanded[row.id])"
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
    </div>
    <div
      v-if="showToc"
      class="template-merge__toc"
      data-testid="template-merge-toc"
    >
      <TableOfContents
        class="template-merge__toc-list"
        :accordions="tocEntries"
      />
      <MergeSummary
        :entries="summaryEntries"
        @go-to="summaryGoTo"
      />
    </div>
    <div
      class="template-merge__actions"
      data-testid="template-merge-actions"
    >
      <RcButton
        type="button"
        variant="secondary"
        size="large"
        data-testid="template-merge-cancel"
        @click="$emit('cancel')"
      >
        {{ t('uitemplate.merge.cancel') }}
      </RcButton>
      <RcButton
        type="button"
        variant="secondary"
        size="large"
        :disabled="!rows.length"
        data-testid="template-merge-preview-output"
        @click="openOutput"
      >
        {{ t('uitemplate.merge.previewOutput') }}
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
@import './merge-colors';

// the width CruResource gives its table of contents  
$toc-width: 250px;

.template-merge {
  @include merge-colors;
}

// the prefer toggle in the colours of yours and theirs  
.template-merge__prefer {
  &--ours {
    @include merge-side-button(var(--merge-ours-strong));
  }

  &--theirs {
    @include merge-side-button(var(--merge-theirs-strong));
  }
}

.template-merge__content {
  display: flex;
  flex-direction: column;
  gap: var(--gap-md);
  min-width: 0;
}

.template-merge--toc {
  display: grid;
  grid-template-columns: 1fr $toc-width;
  gap: var(--gap-lg);
}

// .main-layout scrolls; its height is the viewport less the header and window manager rows of .dashboard-content  
// a sticky footer is at the bottom of .main-layout: the merge's own, or in apply mode CruResource's  
.template-merge__toc {
  --toc-reserved: #{$footer-height};

  position: sticky;
  top: var(--gap-lg);
  align-self: start;
  display: flex;
  flex-direction: column;
  gap: var(--gap-md);
  max-height: calc(100vh - var(--header-height) - var(--wm-height, 0px) - var(--toc-reserved) - 2 * var(--gap-lg));

  // sticky makes this a stacking context painted in dom order with the form  
  // form fields set z-index 0, so they would cover the summary panel drawn over the form  
  z-index: 1;
}

// the summary sits outside the scrolling list, so its panel, drawn left of the column, is not clipped  
.template-merge__toc-list {
  min-height: 0;
  overflow-y: auto;
  overflow-x: hidden;
}

@media (max-width: map-get($breakpoints, '--viewport-9')) {
  .template-merge--toc {
    display: block;
  }

  .template-merge__toc {
    display: none;
  }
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

// under the table of contents as well as the form, as CruResource's footer is  
.template-merge__actions {
  grid-column: 1 / -1;
  display: flex;
  justify-content: flex-end;
  align-items: center;
  gap: var(--gap);
  margin-top: var(--gap-md);
}

// a sticky footer, as CruResource's .cru__footer (shell/components/CruResource.vue): the full width of the page padding  
// in apply mode CruResource's own sticky footer is shown, so the actions stay in the page there  
.template-merge:not(.template-merge--apply) .template-merge__actions {
  position: sticky;
  bottom: 0;
  z-index: 1;
  height: $footer-height;
  box-sizing: border-box;
  margin: var(--gap-md) (-$space-m) (-$space-m);
  padding: $space-s $space-m;
  border-top: var(--header-border-size) solid var(--header-border);
  background-color: var(--header-bg);
}

// RcButton roots carry this component's scope id, so the scoped selectors reach them  
// adjacent buttons share one border and square their inner corners  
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

// options of the expanded form, on the right above its sections  
.template-merge__form-options {
  display: flex;
  justify-content: flex-end;
}

// the colour and initial of yours or theirs, next to its select, sharing the width equally  
.template-merge__side-style {
  display: flex;
  align-items: flex-start;
  gap: var(--gap-md);

  & > * {
    flex: 1 1 0;
    min-width: 0;
  }
}

// the input rows align their tops; the checkbox is centred in the height of the version and its help text  
.template-merge__make-default {
  align-self: center;
}

// help text under an input, as the template form shows it: 12px, one step below the 14px body text  
.template-merge__help {
  margin-bottom: 0;
  font-size: 12px;
}
</style>
