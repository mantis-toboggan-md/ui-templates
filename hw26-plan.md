# hw26 implementation plan: template versions, 3-way merge, updating applies

Implementation plan for the work sketched in `hw26.md`. Written 2026-11-20 from the working tree of ui-templates
(branch `clauded`) and dashboard (`master`, with local changes). Nothing in this plan is implemented yet.

## 0. How to use this plan

- Phases run in order. Each phase ends with **Done when** checks. Run them before the next phase starts.
- **Decision**: settled by the user in `hw26.md`. Do not reopen.
- **Assumption**: not settled. Implement it as written. Each one names the single place to change it. List every
  assumption you relied on in the final report. Do not stop work to ask about them.
- **Verified**: read or run while this plan was written. **Inferred** or **recalled**: not checked. Each of those
  names the check that settles it.
- Line numbers are from 2026-11-20. Read a file again before editing it.
- Day split: day 1 = phases 0 to 2, day 2 = phases 3 and 4, day 3 = phase 5, day 4 = phases 6 and 7. When behind,
  drop the items marked *stretch*.

## 1. Goal

Three features. They must be demo-able; hacky code inside the extension is acceptable.

1. **Templates are immutable.** No path in the UI or the API changes the `spec` of an existing template. Labels and
   annotations stay editable: the `toboggan.md/default-version` label depends on that.
2. **Merge view.** Edit on a template opens a 3-way merge of two versions of its series:
   - base: the version both were made from;
   - yours: the opened version;
   - theirs: another version.

   The view has a source pick per row, one picker at the top that decides conflicts, a YAML edit per row, inline
   preview and diffs, and patch reordering. Invalid defaults are dropped with a warning. The result is saved as a new
   version.
3. **Update an apply.** In Edit with Template, a button next to the Version select opens the same merge view:
   - base: the applied version;
   - yours: the applied version with this resource's form values as defaults;
   - theirs: a version picked in the view.

   Saving creates the new version, switches the form to it, and shows the diff between the new output and the live
   resources. The existing Save then updates the resources.

## 2. Decisions (from hw26.md)

| # | Decision | Where in this plan |
| --- | --- | --- |
| D1 | 3-way merge. The result is a new version, with a required version and name input. | §7, §8.1 |
| D2 | Always a new version. Editing templates is blocked. | Phase 1.2 (API), Phase 4.3 (edit route) |
| D3 | Both inputs come from the same series. | candidate filter in §8.1 |
| D4 | Source pick per row. One picker at the top sets the default. | §7.4 |
| D5 | Full variable definitions are editable, with a simple YAML editor. | Phase 5.3 |
| D6 | Patches get a required `name`. | Phase 1.1, Phase 1.3 |
| D7 | Patch order: theirs' order with yours' additions. Manual reorder is allowed. | §7.5, Phase 5.6 |
| D8 | A merged default that fails the merged schema is dropped, with a warning. | Phase 3.4 |
| D9 | Resource-scoped variables are not shown a second time under their resource. | §7.1 (A3 says where they are shown) |
| D10 | Row details expand inline. No drawer. | §8.2 |
| D11 | "Changed" uses the intra-line change color. | §8.3 |
| D12 | The variable preview uses the current form values when there are any. | Phase 5.4 |
| D13 | The template edit route loads the merge view. Edit with Template gets a button next to the Version select. | Phase 4.3, Phase 6.2 |
| D14 | Updating an apply creates the new version and shows the diff between the new output and the existing resources. | Phase 6 |
| D15 | Work happens on a new Rancher instance. Any resource the given user can manage may be added or removed. | Phase 0, §10 |
| D16 | Dashboard shell changes are allowed but kept to a minimum. Hacky code in the extension is preferred. | No shell change is planned. |

## 3. Assumptions

These come from follow-up questions that were asked on 2026-11-20 and not answered.

| # | Assumption | Change it in |
| --- | --- | --- |
| A1 | Superseded 2026-12-02 by a user decision; it replaces the `derived-from` / `merged-from` annotations named in Phase 3 and §8.1. Each version names its parents in the labels `toboggan.md/parent` (the version saved from) and `toboggan.md/merge-parent` (the version merged in). The values are names in the same namespace. Theirs is chosen first: the series default, leaving out yours and yours' ancestors. Base = the nearest shared ancestor of yours and theirs (git merge-base; the newest when several), recomputed when theirs changes until the base is picked by hand. Without one: the version whose `spec.version` plus `-` is the longest prefix of yours', else empty. A merge view save sets both labels. Save as new version sets `parent`. Save as new template sets neither. | `mergeBase`, `ancestorsOf` (template-merge.js), `setParentLabels` (template-series.js), `baseFor` (TemplateMerge.vue) |
| A2 | A change made on one side only is picked automatically: the side that changed. The top picker ("On conflict use: Yours / Theirs") decides conflicts only, and only on rows the user has not touched. Default: Theirs in template mode, Yours in apply mode. | `defaultPick`, `applyPrefer` (template-merge.js) |
| A3 | Resource-scoped variables are rows in the Variables section, under one sub-heading per resource, keyed `<resource>/<name>`. Resource rows compare everything except `variables`. | `indexSpec` |
| A4 | A variable that exists in all three versions is merged in two parts, definition and default, each with its own pick. "Yours changed the default, theirs changed the validation" is then not a conflict. All other rows are merged as a whole. | `splitVariable`, `buildRows` |
| A5 | Apply mode: base = the nearest shared ancestor of the applied version X and theirs, else X (changed 2026-12-02, A1); yours = `specWithDefaults(X.spec, form values)`; theirs = a select, prefilled with the series default, else the newest other version. The version input is prefilled `<theirs version>-<resource name>`. After the new version Z is saved, the form loads Z's defaults as its values (those defaults hold the merged values). The resources' annotations then point at Z. | Phase 6 |
| A6 | The live-resource diff compares each new output object with the live object, projected onto the keys the output sets. Status and controller-added fields are therefore hidden. An object the applied version produced that the new version does not produce is listed as "stays in the cluster". | `projectOnto` (template-merge.js), OutputDiff.vue |
| A7 | Value changes that a version switch makes silently today (values dropped, values following a new default) are shown: dropped defaults in the merge warnings, value changes in the output diff. | Phase 6 |
| A8 | Manual patch reorder uses up and down buttons. | MergeRow.vue |
| A9 | Row color is the result compared with base: added, removed or changed. Badges say which side made the change. | `resultClass` |
| A10 | The apply-mode button is enabled only while the Version select shows the applied version. | UITemplate.vue |
| A11 | `resourceDefaults` gives one row per resource name. The row's item is that resource's entries, in a normal form: empty `variables` and `overrides` lists are dropped, and so are overrides whose value is empty. Without this, updating an apply to `1.1.0-log-shipping` conflicts on the whole array, and picking Yours drops the new `LogShipperConfig` instance (checked against the example files). | `indexSpec`, `canonicalDefaults` |

## 4. Ground rules

Repositories and state

- All work is in `/Users/Nancy.Butler/github/ui-templates`.
  - `node_modules/@rancher/shell` is a symlink to `~/.config/yarn/link/@rancher/shell` (verified). That this points
    to `/Users/Nancy.Butler/github/dashboard/shell` is inferred; check with `readlink`.
  - `@shell/...` and `@components/...` therefore resolve to the dashboard working tree, which has local changes in
    `shell/components/CruResource.vue` and `shell/assets/styles/global/_layout.scss`.
  - Do not edit the dashboard.
- The ui-templates working tree has uncommitted work: 12 modified files, plus untracked files including
  `FormSummary.vue`, `form-summary.js`, `TemplateArrayList.vue`, the `deployment-with-services*.yaml` examples and
  `hw26.md`.
  - Do not stash, reset, check out or discard anything.
  - Ask the user whether to commit first (phase 0). The user commits. Commit only when asked.

Code conventions

- **Vue:** new components use the Options API, like `UITemplate.vue` and `Variable.vue`, which they sit beside and
  call into. File order: script, template, style. Style blocks are `lang="scss" scoped`. Exception: `TextDiff.vue`
  (gotcha F2).
- **Components** (all verified in the dashboard source):
  - `RcButton`: `variant` primary | secondary | tertiary | link | multiAction | ghost; `size` small | medium | large;
    `left-icon`, `right-icon`.
  - `RcSection`: props `type`, `mode`, `expandable`, `expanded` (v-model), `unmount-on-hide`, `title`; slots
    `title`, `counter`, `badges`, `actions`, default.
  - `RcSectionBadges`: `badges: [{ label, status }]`, status info | success | warning | error | unknown | none.
  - Also: `Banner`, `LabeledInput`, `LabeledSelect`, `Checkbox`, `AsyncButton`, `YamlEditor`.
  - Import paths as in `UITemplate.vue:2-14` and `CreateTemplateDialog.vue:3-9`.
  - Icon names exist for `chevron-down`, `chevron-right` and `chevron-up` (RcIcon/types.ts).
- **CSS:**
  - Never use `:deep`.
  - Spacing: `var(--gap)`, `var(--gap-md)` and the `mm*-<n>` classes (e.g. `mmb-4`).
  - No magic-number `calc()`.
  - No `sub-label` / `subLabel` on inputs (absolutely positioned, overlaps the next element).
  - Use CSS before JavaScript.
- **Comments:** default to none. A needed comment is lowercase, terse, one fact per line, explains a constraint, and
  contains ` `.
- **Test ids:** add `data-testid` to new buttons, selects, inputs and rows.
- **Tests:** do not add any; none were requested. Offline checks run from the agent's scratchpad and are not
  committed.

Commands

- **Lint** after each edit to a `.js` or `.vue` file (verified to work in the sandbox):
  `yarn --cwd /Users/Nancy.Butler/github/ui-templates eslint --fix <path relative to ui-templates>`
- **Build check:** `yarn --cwd /Users/Nancy.Butler/github/ui-templates build-pkg ui-templates`. Inferred from the
  `build-pkg` script and the shell's build-pkg convention; not run.
- **Bash:** one command per call, absolute paths, `git -C <repo>`. No `cd`, shell variables or loops.
- **Browser:** ask the user to start the extension dev server before any browser step, including after their own git
  operations. Playwright MCP can only read and write files under `/Users/Nancy.Butler/github/dashboard` and its
  `.playwright-mcp` folder. `browser_run_code_unsafe` has no dynamic `import()`.
- **Session record:** keep a list of rejected commands and of commands the user approved by hand. Report both at the
  end, with whether new `TODO nb` instances were added.

## 5. Facts and gotchas (verified unless marked)

| # | Fact | Consequence |
| --- | --- | --- |
| F1 | Dashboard `FileDiff.vue:54` draws into `document.getElementById('diffElement')`. It redraws only when `sideBySide` changes, and `autoResize` stretches it to the bottom of the window. `YamlEditor` in `DIFF_CODE` mode uses `FileDiff` (`YamlEditor.vue:8, 242`). `getElementById` returns the first match, so a second diff on the same page draws into the first. | Every diff in this work uses the new `TextDiff.vue` (Phase 3.5). Do not use `FileDiff` or `YamlEditor` `DIFF_CODE` in the merge view or the output diff. |
| F2 | diff2html inserts its markup with `innerHTML`, so scoped styles do not reach it. `FileDiff` styles it with `:deep()`, which is not allowed here. | `TextDiff.vue` uses an unscoped style block limited by its root class. |
| F3 | `variableErrors` (`validators.js:195`) returns `[]` when the value equals a non-empty schema default. The validators check neither `enum` membership nor `type` (`validators.js:18-106`). | To validate a default, pass a copy of the definition without `default`, then add the enum and type checks yourself (Phase 3.4). |
| F4 | `generateObjects` sets `objectToBePatched` on the instance objects of `requestedResources` (`generate-manifest.js:143-146`). It needs the store and `@shell` imports, so it runs only in the extension. | Pass deep copies when rendering for a diff. |
| F5 | Recalled: `structuredClone` throws on Vue reactive proxies. | Clone with `JSON.parse(JSON.stringify(x))`. |
| F6 | In edit mode, changing version keeps the form values (`UITemplate.vue:137-150`). `Variables/index.vue:475-527` then drops values of variables the new version does not define; a value equal to the old default follows the new default when both exist (compared with `===`, so arrays and objects never follow); a missing value gets the new default. | Apply mode loads Z's defaults through `pendingValues` instead of relying on this (Phase 6.4). |
| F7 | Edit mode loads saved values through `pendingValues`, which the `selectedTemplate` watcher consumes (`UITemplate.vue:129-135, 264-288`). | Reuse the same path for Z. |
| F8 | ResourceDetail: for a type with a custom edit component and no custom detail, create, clone, edit and view all render the edit component with `as=config` (`ResourceDetail/index.vue:118-134`). Props passed: `value` (a clone), `mode`, `real-mode`, `initial-value`, `live-value`, `done-route`, `done-params` (`:533-549`). `?as=yaml` still renders `ResourceYaml`. | The new edit component handles create, view and edit (Phase 4.3). |
| F9 | `CruResource` shows "Edit as YAML" when `canYaml` (default true) and the schema allows PUT (`CruResource.vue:254-260`). The model is not consulted. | Create mode can rely on CruResource's own YAML editor. |
| F10 | The detail drawer's config tab uses the edit component only when the type also has a custom detail (`Drawer/ResourceDetailDrawer/composables.ts:35`). | The drawer is not affected. |
| F11 | `CreateTemplateDialog` saves a new version by cloning the source model, calling `cleanForNew()`, setting the fields and calling `model.save()` (`CreateTemplateDialog.vue:70-187`). Nothing in the extension PUTs a template. `save-objects.js` PUTs only the resources a template produces. | Making the spec immutable breaks no existing extension path. |
| F12 | 24 Template documents under `example-templates/` hold 910 patches. None has a `name`. No template has two patches with the same `(target, path, iterate)`. | Names generated from those three fields are unique (Phase 1.3; script tested, appendix A). |
| F13 | Prototype run: a 3-way merge keyed by name (patches by `(target, path, iterate)`) of base 2.0.0, ours 2.0.0-happycorp, theirs 2.1.0 has 0 conflicts. It equals `rke2-capa-2.1.0-happycorp.yaml` in `variables`, `resources`, `patches` and `resourceDefaults`, except one patch. That patch is the awsCluster `spec.additionalTags` patch, where the result has `rancher-template/rke2-capa-2.0.0-happycorp` and the file has `...-2.1.0-happycorp`. The order rule in §7.5 reproduces the file's order of variables, resources and patches. | This is the phase 2 acceptance check and demo A. |
| F14 | Prototype run: base 2.1.0, ours 2.1.0-happycorp, theirs 2.2.0 gives 8 conflict rows: <ul><li>variables `sshKeyName` and `httpTokens` (removed by ours, changed by theirs);</li><li>variables `additionalControlPlaneIngressRules`, `additionalNodeIngressRules`, `nonRootVolumes` and `machineTags` (schema changed on both sides; still conflicts with the A4 split);</li><li>resource `machinePool` (without its variables);</li><li>patch awsCluster `spec.network.additionalNodeIngressRules`.</li></ul> | Demo B for the conflict UI. |
| F15 | Theme variables, defined in dashboard `themes/_light.scss:433-447` and present in `_dark.scss` and `_modern.scss`: `--diff-ins-bg`, `--diff-ins-border`, `--diff-del-bg`, `--diff-del-border`, `--diff-chg-ins` (success tint), `--diff-chg-del` (warning tint), `--diff-header-bg`, `--diff-border`, `--diff-linenum*`, `--diff-line-ins-bg`, `--diff-line-del-bg`. | §8.3 |
| F16 | `edit` is an auto-import folder (dashboard `shell/pkg/auto-import.js:3`). Top-level folders are not watched in dev (`auto-import.js:142`). | `pkg/ui-templates/edit/toboggan.md.template.vue` becomes the template type's edit component. Restart the dev server after creating `edit/`. |
| F17 | The template type id is `toboggan.md.template` (`UITemplate.vue:32`). Its store is `this.$store.getters['currentStore']('toboggan.md.template')` (`CreateTemplateDialog.vue:71`). | |
| F18 | `schemaFor` in `save-objects.js:6` is not exported. | Export it for the live fetch (Phase 3.6). |
| F19 | Templates are sorted by `creationTimestamp`, which has a resolution of one second. | Once the spec is immutable, a changed demo file must be deleted and created again, which changes its place in the Version select. Default-version labels are not affected. |
| F20 | Recalled, not verified: a CRD validation rule that reads `oldSelf` is a transition rule, evaluated on update only. The API server rejects a CRD whose rule has a static cost estimate over the limit, and lists or strings without `maxItems` / `maxLength` raise the estimate. | Phase 1.2 has a fallback. |

## 6. Phases

### Phase 0: preparation (day 1, before any code)

1. Ask the user, in one message:
   - Commit the current ui-templates working tree first?
   - URL and user of the new Rancher instance.
   - A kubeconfig for its local cluster, or should the user run the `kubectl` commands?
   - The Kubernetes version of the local cluster (for F20).
   - May a cluster-scoped `ValidatingAdmissionPolicy` be created there, if needed?
2. Read `hw26.md`, this plan, `README.md`, `SKILL.md` (template authoring rules), and every file named in §5.
3. Phases 1.1, 1.3 and 2 need no instance. Do not wait for the answers.

### Phase 1: CRD, patch names, immutability (day 1)

**1.1 Patch `name` in the CRD** (`pkg/ui-templates/resources/template-crd.yaml`, `patches` at about line 799).
Add the `name` property, make it required, and make the list a map keyed by name, so the API server rejects
duplicates:

```yaml
                patches:
                  type: array
                  x-kubernetes-list-type: map
                  x-kubernetes-list-map-keys:
                    - name
                  items:
                    type: object
                    required:
                      - name
                    properties:
                      name:
                        type: string
                        minLength: 1
                        description: Identifies the patch across the versions of a series. Unique within a template.
                      op:
                        # unchanged from here
```

**1.2 Immutable spec.** On `spec` (about line 15):

```yaml
            spec:
              type: object
              x-kubernetes-validations:
                - rule: self == oldSelf
                  message: The spec of a template cannot be changed. Save a new version instead.
              properties:
```

If the API server rejects the CRD with a cost error (F20), work through these in order:

1. Add bounds and apply again: `maxItems` on `variables` (500), `resources` (50), `patches` (500) and
   `resourceDefaults` (200); `maxLength` on `resources[].template` and `patches[].template` (262144).
2. If it is still rejected, remove the rule and add `pkg/ui-templates/resources/template-immutable-policy.yaml`
   (needs Kubernetes 1.30 or later, recalled):

```yaml
apiVersion: admissionregistration.k8s.io/v1
kind: ValidatingAdmissionPolicy
metadata:
  name: toboggan-template-spec-immutable
spec:
  failurePolicy: Fail
  matchConstraints:
    resourceRules:
      - apiGroups: [toboggan.md]
        apiVersions: [v1]
        operations: [UPDATE]
        resources: [templates]
  validations:
    - expression: object.spec == oldObject.spec
      message: The spec of a template cannot be changed. Save a new version instead.
---
apiVersion: admissionregistration.k8s.io/v1
kind: ValidatingAdmissionPolicyBinding
metadata:
  name: toboggan-template-spec-immutable
spec:
  policyName: toboggan-template-spec-immutable
  validationActions: [Deny]
```

Record which variant was used in the final report and in README.

**1.3 Name every patch in `example-templates/`.**
- Name format: `'<target>:<path>'`, plus `@<iterate>` when `iterate` is set. Example: `'cluster:spec.kubernetesVersion'`.
- The same patch gets the same name in every version, so `diff` between versions still shows only real changes.
- Use the script in appendix A. It was run in dry-run mode on all 24 files: all OK, 910 patches.
- Run it with `--write` on all yaml files under `example-templates/` (the `find` command in appendix A).
- Then run it again in dry-run mode: every file must report `SKIP ... already have a name`.

**1.4 Docs.** Keep the edits minimal. Both files have uncommitted changes, so edit them with the Edit tool and never
rewrite them.
- **README.md, "Patch templates":** a patch needs a `name`, unique in the template, kept the same across versions.
- **README.md, new short section "Versions are immutable":** a template's spec cannot change; Edit opens the merge
  view; labels and annotations stay editable.
- **SKILL.md:** add `name` to the skeleton's patch (section 2) and to the patch fields (section 10). Add to section 6:
  the spec is immutable; to change a version, save a new one; reapplying a changed file needs delete and create
  (F19).

**1.5 On the instance**, when it is available:
1. Apply the CRD, then the templates, in the README "Apply" order.
2. Check that:
   - a template without patch names is rejected;
   - a template with a duplicate patch name is rejected;
   - `kubectl patch` of `spec.version` is rejected with the message above;
   - `kubectl label ... toboggan.md/default-version=<time> --overwrite` succeeds.

**Done when:** the dry run in 1.3 reports every file as already named. On the instance, the four checks in 1.5 pass,
or they are listed as pending in the report.

### Phase 2: merge engine, pure JavaScript (day 1)

1. Create `pkg/ui-templates/utils/template-merge.js` as specified in §7.
   - **It has no imports at all.** It then runs both in the extension and in plain node (see the harness below).
     Write `deepEqual` and `jsonClone` in the file.
   - Exports: everything named in §7.
2. Offline check harness: `check-merge.mjs` in the agent's scratchpad, not committed. Run it with `node`; Node 24 is
   installed. A data-URL import was verified to work.

```js
import fs from 'fs';
import { createRequire } from 'module';

const require = createRequire('/Users/Nancy.Butler/github/ui-templates/package.json');
const yaml = require('js-yaml');
const src = fs.readFileSync('/Users/Nancy.Butler/github/ui-templates/pkg/ui-templates/utils/template-merge.js', 'utf8');
const m = await import(`data:text/javascript,${ encodeURIComponent(src) }`);
const load = (f) => yaml.loadAll(fs.readFileSync(`/Users/Nancy.Butler/github/ui-templates/example-templates/demo/${ f }`, 'utf8')).find((d) => d?.kind === 'Template');
// build rows for (base, ours, theirs), assemble with default picks, compare with the expected file
```

3. Checks, all of which must pass:
   - **Demo A** (F13): `buildRows` on the specs of 2.0.0, 2.0.0-happycorp and 2.1.0, with prefer `'theirs'`, has 0
     conflict rows. `assembleSpec` equals `rke2-capa-2.1.0-happycorp.yaml`'s `variables`, `resources`, `patches` and
     `resourceDefaults`, except the patch `awsCluster:spec.additionalTags`. Compare `resourceDefaults` after
     `canonicalDefaults` on both sides. The order of every list matches.
   - **Demo B** (F14): base 2.1.0, ours 2.1.0-happycorp, theirs 2.2.0 gives exactly the 8 conflict rows listed in
     F14.
   - **Identity:** `buildRows(X, X, X)` gives only unchanged rows, and `assembleSpec` equals X, for every file in
     `demo/`. Compare `resourceDefaults` after `canonicalDefaults`.
   - **`resourceDefaults` rows** (checked with a prototype): every row is unchanged in demo A and in demo B. Demo B
     therefore still has exactly the 8 conflict rows of F14. Its `machinePool` resource-scoped variables give 2 rows
     changed by ours, 2 changed by theirs, 0 conflicts.
   - **Legacy names:** removing `name` from every patch of the three inputs gives the same results. `patchKey` falls
     back to the generated name, and `assembleSpec` writes it.
   - **`specWithDefaults`:** with values `[{ name: 'region', value: 'us-west-2' }]`, the output default of `region`
     is `us-west-2`. `resourceDefaults` equals the instances passed in.

**Done when:** all checks pass and lint passes.

### Phase 3: shared pieces (day 2)

1. **`labels-annotations.js`:** add `DERIVED_FROM: 'toboggan.md/derived-from'` and
   `MERGED_FROM: 'toboggan.md/merged-from'` to `ANNOTATIONS` (A1).
2. **`CreateTemplateDialog.vue` `save()`:** before `model.save()`, set `annotations[DERIVED_FROM] = uitemplate.id` and
   delete `annotations[MERGED_FROM]`. A clone would otherwise inherit the source's merged-from. Nothing else changes.
3. **New `utils/template-version.js`,**
   `saveTemplateVersion(store, source, spec, { version, name, description, makeDefault, derivedFrom, mergedFrom })`.
   Mirror `CreateTemplateDialog.save`:
   - clone `source` through the store and call `cleanForNew()`;
   - `metadata.name = name`; `metadata.namespace = source.metadata.namespace`;
   - `spec = { ...jsonClone(spec), series: seriesOf(source), version }`;
   - labels: copy, delete `LABELS.DEFAULT_VERSION`, set it to `defaultVersionLabelValue()` when `makeDefault`;
   - annotations: set the `DESCRIPTION` annotation (`@shell/config/labels-annotations`) and set or delete
     `DERIVED_FROM` and `MERGED_FROM`;
   - `return model.save()`.
4. **New `utils/merge-validation.js`** (imports `validators.js`, so it runs in the extension only):
   - `defaultErrors(t, def)`: errors of `def.schema.openAPIV3Schema.default` against its own schema.
     - Call `variableErrors(t, copyWithoutDefault, value)` (F3).
     - Add an enum check: `enum` set and no entry `deepEqual` to the value.
     - Add a type check: integer → `Number.isInteger`; number → `typeof 'number'`; boolean, string → `typeof`; array
       → `Array.isArray`; object → a plain object.
   - `dropInvalidDefaults(t, spec)` returns `{ spec, warnings }`. Each warning is `{ key, message }`. It works on a
     copy of the spec and:
     - deletes invalid defaults of global and resource-scoped variables;
     - drops `resourceDefaults` entries naming a resource the spec does not define;
     - in each `resourceDefaults` entry, drops `variables` values that fail the resource variable's definition or
       name no resource variable;
     - drops `overrides` that are not listed in the resource's `overrides` or that fail the global definition.
5. **New `components/Merge/TextDiff.vue`.** Must not use `FileDiff` (F1, F2):

```vue
<script>
import { createPatch } from 'diff';
import { Diff2HtmlUI } from 'diff2html/lib/ui/js/diff2html-ui-slim.js';
import 'diff2html/bundles/css/diff2html.min.css';

export default {
  name:  'TextDiff',
  props: {
    orig:       { type: String, default: '' },
    neu:        { type: String, default: '' },
    sideBySide: { type: Boolean, default: false },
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
  <p v-if="orig === neu" class="text-deemphasized">{{ t('uitemplate.merge.noChanges') }}</p>
  <div v-else ref="root" class="template-text-diff" data-testid="template-text-diff" />
</template>

<style lang="scss">
// placeholder: copy the .d2h-* rules of dashboard shell/components/FileDiff.vue:123-183 here, under .template-text-diff instead of :deep()
</style>
```

   - `diff` and `diff2html` are in `ui-templates/node_modules`, verified. They are dependencies of the shell, not of
     the extension. Acceptable for a demo; note it in the report.
   - If the CSS import fails to build, use `@import` in the style block with the path the build accepts.
6. **`utils/save-objects.js`:**
   - export `schemaFor`;
   - add `fetchExisting(store, storeName, obj)`: a GET of `${ schema.links.collection }/${ id }`, the same request
     `saveObjects` makes at `:34`. Return the response, or `null` on 404.

**Done when:** lint passes and the build check passes.

### Phase 4: merge view and template edit route (day 2)

1. **`components/Merge/TemplateMerge.vue`:** the view described in §8.1. In this phase:
   - selects and the top picker;
   - rows with headers and source picks, no expanded body yet;
   - the version, name, description and make-default inputs;
   - the warnings banner;
   - Save, which calls `saveTemplateVersion` and emits `saved`.
2. **`components/Merge/MergeRow.vue`:** the collapsed header in §8.2.
3. **`edit/toboggan.md.template.vue`** (F8, F16):
   - **edit mode:**
     - `fetch()` loads every template: `findAll` on the store in F17.
     - It renders `<TemplateMerge mode="template" :ours="value" :ours-spec="value.spec" :candidates="templates" />`
       inside a plain `div`. ResourceDetail already renders the masthead.
     - On `saved`, go to `this.$router.replace(saved.detailLocation)`. Inferred: `detailLocation` is a model getter
       (`resource-class.js:1570` uses it); check it in the browser. On `cancel`, go to `this.value.listLocation`.
   - **create and clone modes:** render `<CruResource :resource="value" :mode="mode" :validation-passed="false">`
     containing a `Banner` that says templates are created from YAML or with Save as template in a Create from
     Template form. The disabled Create button forces the "Edit as YAML" path (F9). Verify that "Edit as YAML" appears
     and a template can be created from it.
   - **view mode:** a read-only `YamlEditor` (`editor-mode="VIEW_CODE"`) showing the template as YAML.
4. **`l10n/en-us.yaml`:** add the keys in §9.
5. Restart the dev server (F16). Inferred route, from `goToEdit`, not opened yet:
   `/c/local/explorer/toboggan.md.template/<namespace>/<name>?mode=edit`. Get the real one from the list page's
   Edit action.

**Done when** (browser, instance):
- The edit route of 2.0.0-happycorp opens the merge view.
- Base is prefilled with 2.0.0.
- Choosing 2.1.0 as theirs shows 0 conflicts; the etcdS3 variables show as added by theirs.
- Saving as version `2.1.0-happycorp-merged` creates a template. Its spec matches `rke2-capa-2.1.0-happycorp.yaml`
  except that one patch (F13), the name, version and description.
- The edit route of the new version prefills base 2.1.0 (from merged-from).
- Opening a template with "Edit YAML" and saving a change fails with the immutability message.

### Phase 5: row details (day 3)

1. Expand and collapse each row (§8.2). Several rows may be open; collapsed bodies are not rendered (`v-if`).
2. **Definition diff.** A select chooses the pair: base → result (default), base → yours, base → theirs,
   yours → theirs. Show a `TextDiff` of `jsyaml.dump` of the two items; an absent side is `''`.
3. **YAML edit** (D5).
   - A `YamlEditor` (`EDIT_CODE`) is seeded with the resolved item's YAML. "Apply edit" parses it and sets
     `row.edited` and `row.touched`.
   - A parse error shows a `Banner` and keeps the previous state.
   - The edited item must keep its key. A variable keeps `name` (and stays in its scope), a patch keeps `name`, a
     resource keeps `name`. A changed key shows an error.
   - `resourceDefaults` must stay an array.
   - "Discard edit" clears `edited`.
4. **Variable preview** (D12): `<Variable>` from `components/Variables/Variable.vue`, rendered with the props in §8.2.
   It is wrapped in a component with an `errorCaptured` hook that returns `false` and shows
   `uitemplate.merge.previewUnavailable`, because a custom formatter may throw outside a form.
5. **Read by and Reads.**
   - A variable row lists the patches whose `template` reads it, and resources whose `when` reads it, in the result.
     Patches that read it only in base or theirs are listed with their row status.
   - A patch row lists the variables its template reads.
   - Clicking an entry expands that row and scrolls it into view (`scrollIntoView({ block: 'center' })`).
6. **Patch reorder** (D7, A8): up and down buttons on patch rows, using `moveKey` (§7.6). Disabled at the ends.
7. **Two pickers** on variable rows in part mode (A4): Definition and Default.
8. **Warnings banner:** `dropInvalidDefaults` warnings plus `danglingRefs` (§7.7). The banner is above the rows and
   collapsed into a count when there are more than 5.
9. *Stretch.* "Compare result with theirs": a `TextDiff` of `jsyaml.dump(theirs.spec)` against
   `jsyaml.dump(mergedSpec)`.
10. *Stretch.* Edit the default through the preview: `@update:value` on the preview writes the default into
    `row.edited`.

**Done when:** demo B (§10) works in the browser. The 8 conflicts are shown, each can be resolved by a pick or a YAML
edit, a dropped default appears in the warnings, a patch can be moved, and the saved version has the chosen content.

### Phase 6: update an apply (day 4)

1. **`UITemplate.vue` data:** add `appliedTemplate: null`, `appliedValues: null`, `merging: false`,
   `outputDiff: null`, `outputDiffLoading: false`. In `loadEditValues`, after `parseValuesConfigMap`, set
   `this.appliedTemplate = template` and `this.appliedValues = jsonClone(values)`.
2. **Button** (D13, A10).
   - Place it in the Template section, next to the Version select. Wrap the Version select and the button in one
     `div` (class `half`), with `display: flex; gap: var(--gap); align-items: center`, and let the select grow.
   - Show it only when `isEdit`.
   - Enable it only when `selectedTemplate?.id === appliedTemplate?.id`; when disabled, show
     `uitemplate.merge.updateApplyDisabled` as its title.
   - Clicking sets `merging = true`.
3. **Merge branch.**
   - In the CruResource default slot, add `<template v-if="merging">` before `v-if="manifest"`. It renders
     `<TemplateMerge mode="apply" ...>` with:
     - `:ours="appliedTemplate"`;
     - `:ours-spec="specWithDefaults(appliedTemplate.spec, configuredVariables, requestedResources)"`, computed once
       when merging starts and kept in data;
     - `:candidates="templates"`;
     - `:form-values="{ variables: configuredVariables, resources: requestedResources }"`;
     - `:apply-name="editResource.metadata.name"`.
   - Set `:show-toc` to `!manifest && !merging && !!selectedTemplate`.
   - Hide the footer action buttons while merging: TemplateMerge has its own actions.
4. **On `saved(z)`:**
   1. `this.pendingValues = { variables: defaultValues(z.spec), resources: requestedResourcesFromDefaults(z.spec) }`.
   2. `this.selectedTemplate = this.templates.find((t) => t.id === z.id) || z`, then `this.merging = false`.
   3. `await this.$nextTick()` twice, so the `selectedTemplate` watcher and `Variables/index.vue` have applied the
      values (F6, F7).
   4. Call `this.generate()`, then `this.computeOutputDiff()`.
   - Check once in the browser that `configuredVariables` equals Z's defaults before `generate()` runs.
5. **`computeOutputDiff()` and `components/Merge/OutputDiff.vue`** (A6):
   - New objects: `jsyaml.loadAll(this.manifest)`. These carry the template annotations that `generate()` adds.
   - Old objects:
     `generateObjects(store, appliedTemplate, jsonClone(appliedValues.variables), jsonClone(appliedValues.resources))`,
     which returns `[{ resourceName, object }]` (`generate-manifest.js:57-60`, F4).
   - Match objects by `apiVersion`, `kind`, `metadata.namespace` and `metadata.name`.
   - For each new object: `live = await fetchExisting(...)`. Build an entry
     `{ id: '<Kind> <ns>/<name>', status, orig, neu }`:
     - status `new` when `live` is null;
     - otherwise `changed` or `unchanged`, from `deepEqual(projectOnto(live, obj), obj)`.
     - `orig = live ? jsyaml.dump(projectOnto(live, obj)) : ''`; `neu = jsyaml.dump(obj)`.
   - For each old object with no new match: status `kept` (stays in the cluster, not updated).
   - Render each entry as an `RcSection` (secondary, expandable, `unmount-on-hide`), expanded for `new` and `changed`,
     with a `TextDiff` inside and the status as an `RcSectionBadges` badge: new → success, changed → info,
     unchanged → none, kept → warning.
   - Show the list above the existing `YamlEditor` in the review branch. A fetch error becomes the entry's message,
     not a page error.
6. **Save** is the existing `saveManifest`. Check after saving:
   - the resources have `toboggan.md/template` set to Z's id;
   - the values ConfigMap's `data.template` is Z's id.

**Done when:** demo C (§10) works.

### Phase 7: docs and demo preparation (day 4)

1. **README.md:**
   - a short "Merging versions" section: entry point, base, yours, theirs, conflict picker, YAML edit, drop and warn;
   - a short "Updating a resource to another version" section;
   - the `derived-from` and `merged-from` annotations.
2. **SKILL.md section 6:** one paragraph on the merge view and the annotations.
3. Run the whole demo script (§10) once on the instance. Fix what fails.
4. Final report (§12).

## 7. Merge engine specification (`utils/template-merge.js`)

### 7.1 Keys and items

| kind | key | item |
| --- | --- | --- |
| `variable` (global) | `<name>` | the variable |
| `variable` (resource-scoped, A3) | `<resource>/<name>` | the variable from `resources[r].variables` |
| `resource` | `<name>` | the resource without `variables` |
| `patch` | `patchKey(p)`: `p.name`, else `legacyPatchName(p)` = `<target>:<path>` plus `@<iterate>` when set | the patch |
| `resourceDefaults` (A11) | `<resource name>` | the array of that resource's entries, each passed through `canonicalDefaults` |

`canonicalDefaults(entry)` returns `{ name }`, plus `variables` and `overrides` when they are non-empty.
- Variables whose value is `undefined` are dropped.
- Overrides whose value is `undefined`, `null` or `''` are dropped. An empty override falls back to the global value
  (`setOverrides`, `generate-manifest.js:35`), so dropping it changes nothing.

`indexSpec(spec)` returns `{ items: { [rowId]: { kind, key, scope, item } }, order }`:
- `rowId` = `<kind>:<key>`.
- `order` has `variable`, `resource`, `patch`, `resourceDefaults`, and `variable:<resource>` for each resource with
  variables. Each is an array of keys in spec order. For `resourceDefaults` this is the order in which each resource
  name first appears.

### 7.2 Rows

`buildRows({ base, ours, theirs }, prefer)` takes three specs. Pass `jsonClone`d plain objects. It returns
`{ rows, order }`, with one row per row id present on any side:

```js
{
  id, kind, key, scope,
  items: { base, ours, theirs },   // undefined where absent
  parts: ['definition', 'default'] | ['item'],
  partStatus: { [part]: status },
  pick: { [part]: 'base' | 'ours' | 'theirs' },
  edited: undefined,               // set by the YAML editor; wins over picks
  touched: false,                  // set when the user changes a pick or applies an edit
  categories: { ours: [], theirs: [] },
}
```

- **Part mode** (A4): only for a `variable` present on all three sides.
  - `splitVariable(v)` returns `{ definition: <v without schema.openAPIV3Schema.default>, default: <that value> }`.
  - `joinVariable(definition, dflt)` sets the default back, or deletes it when `dflt` is undefined.
- **Item mode:** every other row. A part value is the whole item, and `undefined` means absent.
- **Status per part:** `classify(b, o, t)` with `deepEqual`:

| ours ≠ base | theirs ≠ base | ours = theirs | status |
| --- | --- | --- | --- |
| no | no | – | `unchanged` |
| yes | no | – | `ours` |
| no | yes | – | `theirs` |
| yes | yes | yes | `both-same` |
| yes | yes | no | `conflict` |

- `rowStatus(row)`: `conflict` if any part is `conflict`; else `changed` if any part is not `unchanged`; else
  `unchanged`.

### 7.3 Change categories (badges)

`changeCategories(kind, from, to)` compares base (`from`) with one side (`to`):

| case | categories |
| --- | --- |
| absent → present | `added` |
| present → absent | `removed` |
| equal | none |

For a `variable` present on both sides, compare `s = schema.openAPIV3Schema`:
- default: `default-added` (none → set), `default-removed` (set → none) or `default-changed`;
- `validation` when any of these keys of `s` differs: `type`, `enum`, `pattern`, `format`, `minimum`, `maximum`,
  `exclusiveMinimum`, `exclusiveMaximum`, `minLength`, `maxLength`, `minItems`, `maxItems`, `uniqueItems`,
  `required`, `items`, `properties`, `additionalProperties`, `x-kubernetes-int-or-string`,
  `x-kubernetes-preserve-unknown-fields`, `allOf`, `anyOf`, `oneOf`, `not`; or when the variable's `required`
  differs;
- `presentation` when `s.description`, `s.example` or `metadata` differs;
- `other` when the items differ and none of the above applies.

For a `patch`: one category for each of `template`, `path`, `target`, `op` and `iterate` that differs.

For a `resource`: one category for each of `template`, `min`, `max`, `when`, `k8s-type`, `overrides` and `required`
that differs; `other` for anything else.

For `resourceDefaults`: `changed`.

`resultClass(row)` compares base with `resolve(row)` (A9): `added`, `removed`, `changed` or `unchanged`.

### 7.4 Picks

- `defaultPick(status, prefer)`:
  - `unchanged` → `base`;
  - `ours` → `ours`;
  - `theirs` → `theirs`;
  - `both-same` → `ours`;
  - `conflict` → `prefer`.
- `applyPrefer(rows, prefer)` sets every part pick of every row with `touched === false` (A2).
- `resolve(row)`:
  - `row.edited` when set;
  - in item mode, `items[pick.item]`, which may be `undefined` (absent);
  - in part mode, `joinVariable(splitVariable(items[pick.definition]).definition, splitVariable(items[pick.default]).default)`.

### 7.5 Order

`buildRows` builds one full key order per list. Absent results are filtered out only when assembling:

1. Start with theirs' keys, in theirs' order.
2. For each key of ours not yet in the list, in ours' order: insert it after the nearest key before it in ours' order
   that is in the list, or at index 0.
3. Do the same for base keys not yet in the list, using base's order.

This reproduces the order of `rke2-capa-2.1.0-happycorp.yaml` (F13).

### 7.6 Assembly and reorder

- `assembleSpec(rows, order)` returns `{ variables, resources, patches, resourceDefaults }` built from `resolve`d,
  `jsonClone`d items, filtered to present items, in `order`. It does not mutate rows.
  - **Resources:** each gets `variables`, from `order['variable:<name>']` and resolved rows, when there is at least
    one. Resource-scoped variable rows of an absent resource are dropped.
  - **Patches:** a patch without `name` gets `legacyPatchName(p)`, so the result passes the CRD (D6).
  - **`resourceDefaults`:** the entry arrays of the present rows, flattened in `order.resourceDefaults`. The manifest
    lists objects in the order resource names first appear in `resourceDefaults` (SKILL.md section 3).
- `moveKey(list, key, delta, isPresent)` moves `key` by `delta` positions among present keys only, and returns a new
  list.

### 7.7 References

- `variableRefs(text)`: names matched by `/\bvariables\.([A-Za-z_$][\w$]*)/g` and
  `/\biterate\.overrides\.([A-Za-z_$][\w$]*)/g`, unique.
- `patchReads(patch)` = `variableRefs(patch.template)`. `whenReads(resource)` = `variableRefs(resource.when)`.
- `danglingRefs(spec)` returns `[{ type, key, ref }]` for:
  - patches whose `target` or `iterate` names a missing resource;
  - patches or `when` reading a missing variable (global, or resource-scoped on the target);
  - `toboggan.md/toggled-by` names that do not exist;
  - resource `overrides` naming a missing global variable.

### 7.8 Helpers used by the UI

- `specWithDefaults(spec, variables, resources)`: the same result as
  `CreateTemplateDialog.addDefaultsToNewTemplate` (`CreateTemplateDialog.vue:123-142`), on a clone.
  - Every global variable with a value other than `undefined` gets that value as its schema `default`.
  - `resourceDefaults` = one `{ name, overrides, variables }` entry per instance.
- `requestedResourcesFromDefaults(spec)`: the same result as `UITemplate.initializeResourceRequests`
  (`UITemplate.vue:318-327`).
- `defaultValues(spec)`: `[{ name, value }]` for global variables with a default. A boolean without one gets `false`,
  as `Variables/index.vue:502-504` does.
- `suggestBase(ours, versions)` (A1) and `suggestTheirs(ours, base, versions)`: the newest version
  (`creationTimestamp`) that is neither ours nor base.
- `projectOnto(live, gen)` (A6):
  - when both are plain objects, keep only the keys of `gen` that `live` has, and recurse;
  - when both are arrays, project item `i` of `live` onto item `i` of `gen` while `i < gen.length`, and keep the
    remaining live items;
  - otherwise return `live`.

## 8. UI specification

### 8.1 `TemplateMerge.vue`

Props:
- `mode`: `'template'` | `'apply'`;
- `ours` (model);
- `oursSpec` (object);
- `candidates` (array of templates);
- `formValues` (`{ variables, resources }` | null);
- `applyName` (string).

Emits: `saved(model)`, `cancel`.

Candidates are the templates with `seriesOf(t) === seriesOf(ours)`, excluding `ours` (D3). The base select excludes
theirs, and the theirs select excludes base.

Layout, top to bottom (all sections are `RcSection type="primary" mode="with-header"`):

1. **Errors and warnings.** `Banner color="error"` for save errors, and `Banner color="warning"` listing
   `merged.warnings`.
2. **Section "New version"** (not expandable):
   - one row with Version (`LabeledInput`, required, half width) and Name (`LabeledInput`, required, half width);
   - Description (`LabeledInput type="multiline"`);
   - the "Make this the default version" `Checkbox`, reusing `uitemplate.dialog.makeDefault` and
     `makeDefaultDescription`.
   - **Name:** follows the version until edited, as `CreateTemplateDialog.vue:94-104` does. Use
     ``toResourceName(`${ seriesName }-${ version }`, 63)``, where `seriesName` is computed as at
     `CreateTemplateDialog.vue:113-115`.
   - **Version prefill in apply mode:** `<theirs version>-<applyName>` (A5).
3. **Section "Versions to merge"** (not expandable):
   - a row with Base (`LabeledSelect`) and Merge with (`LabeledSelect`). In apply mode, Base is disabled and its only
     option is the applied version (`ours`), which the candidate filter would otherwise exclude;
   - muted text: "Your version: <ours version>"; in apply mode, `uitemplate.merge.oursApply`;
   - the conflict picker: two `RcButton`s styled as one segmented control, the same CSS as `.field-visibility` in
     `UITemplate.vue:587-603, 778-794`;
   - a "Show unchanged" `Checkbox` (default off; unchanged rows are hidden);
   - a summary line with conflict, changed and unchanged counts.
4. **Section "Variables"** (expandable, open): global variable rows in order, then one sub-heading per resource with
   its resource-scoped rows.
5. **Section "Resources"** (expandable, open).
6. **Section "Patches"** (expandable, open). Rows have reorder buttons.
7. **Section "Resource defaults"** (expandable, open). One row per resource name (A11).
8. **Actions,** at the end of the view:
   - Cancel (`RcButton` secondary), which emits `cancel`;
   - Save (`AsyncButton`). Its label is `uitemplate.merge.save`, or `uitemplate.merge.saveAndReview` in apply mode.
     It is disabled until base and theirs are chosen.

State:
- `baseId`, `theirsId`, `prefer`, `rows`, `order`, `showUnchanged`;
- `version`, `name`, `suggestedName`, `description`, `makeDefault`, `errors`.

Behaviour:
- Changing `baseId` or `theirsId` rebuilds rows. Changing `prefer` calls `applyPrefer`.
- `merged` is computed: `assembleSpec`, then `dropInvalidDefaults(this.t, …)`, plus `danglingRefs` warnings.
- Save checks that version and name are set, then calls
  `saveTemplateVersion(this.$store, this.ours, merged.spec, { …, derivedFrom: ours.id, mergedFrom: theirs.id })`
  and emits `saved`. The `AsyncButton` callback is called with `true` or `false`, as in `UITemplate.saveManifest`.

### 8.2 `MergeRow.vue`

A plain `div.merge-row` with the classes `merge-row--<resultClass>` and `merge-row--conflict`, not an `RcSection`.
An `RcSection` sets its own background, which a row tint would have to override.

**Header** (flex, `gap: var(--gap)`):
- a toggle `RcButton` (`variant="ghost"`, `left-icon="chevron-right"` or `"chevron-down"`) with `aria-expanded`;
- the title: the key, with the `toboggan.md/label` annotation muted after it;
- `RcSectionBadges` with:
  - `Yours: <category>` and `Theirs: <category>` for each category;
  - `Conflict` (error) when the row conflicts;
  - status colors: added → success, removed → warning, any other category → info;
- the source picker:
  - item mode: three small `RcButton`s, Base / Yours / Theirs; the active one is `primary`, the others `secondary`;
  - part mode: one labelled group each for Definition and Default;
- muted text `uitemplate.merge.resultAbsent` when `resolve(row)` is undefined;
- an "Edited" badge and a Discard edit button when `edited` is set;
- on patch rows, up and down `RcButton`s (`chevron-up`, `chevron-down`).

**Body** (`v-if="expanded"`), in this order:
1. Preview, variable rows only. `Variable` props:
   - `variable = resolve(row)`;
   - `value`: the variable's value in `formValues` when there is one, else the resolved default;
   - `allDefinitions`: the merged global variables;
   - `globalVariables`: `formValues.variables` or `defaultValues(merged.spec)`;
   - `uitemplate = { metadata: ours.metadata, spec: merged.spec }`;
   - `resourceConfiguration`: `formValues.resources` or `requestedResourcesFromDefaults(merged.spec)`;
   - `mode="create"`.
2. Read by, or Reads.
3. The compare pair select and its `TextDiff`.
4. The YAML editor, with Apply edit and Discard edit.

### 8.3 Colors (D11, F15)

```scss
.merge-row {
  border-left: 4px solid transparent;
  padding: var(--gap) var(--gap-md);

  &--added { background-color: var(--diff-ins-bg); border-left-color: var(--diff-ins-border); }
  &--removed { background-color: var(--diff-del-bg); border-left-color: var(--diff-del-border); }
  &--changed { background-color: var(--diff-chg-del); }
  &--conflict { border-left-color: var(--error); }
}
```

`--diff-chg-del` is the warning-tinted intra-line color. `--diff-chg-ins` (success tint) would read as "added". Check
the colors in the light and dark themes in the browser.

## 9. i18n keys (`l10n/en-us.yaml`, under `uitemplate:`)

```yaml
  merge:
    newVersion: New version
    version: Version
    name: Name
    description: Description
    defaultDescription: 'Merge of {ours} and {theirs}.'
    versionRequired: Version is required.
    nameRequired: Name is required.
    inputs: Versions to merge
    base: Common base
    merge: Merge with
    ours: 'Your version: {version}'
    oursApply: '{version} with the values of {name}'
    prefer: On conflict use
    preferOurs: Yours
    preferTheirs: Theirs
    showUnchanged: Show unchanged
    summary: '{conflicts} conflicts, {changed} changed, {unchanged} unchanged'
    noChanges: No changes.
    section:
      variables: Variables
      resources: Resources
      patches: Patches
      resourceDefaults: Resource defaults
    source:
      base: Base
      ours: Yours
      theirs: Theirs
    part:
      definition: Definition
      default: Default
    badge:
      ours: 'Yours: {category}'
      theirs: 'Theirs: {category}'
      conflict: Conflict
      edited: Edited
    category:
      added: added
      removed: removed
      default-added: new default
      default-removed: default removed
      default-changed: default changed
      validation: validation
      presentation: label or help
      template: template
      path: path
      target: target
      op: op
      iterate: iterate
      min: min
      max: max
      when: when
      k8s-type: type
      overrides: overrides
      required: required
      changed: changed
      other: other
    resultAbsent: Not in the new version
    compare: Compare
    compareBaseResult: Base and result
    compareBaseOurs: Base and yours
    compareBaseTheirs: Base and theirs
    compareOursTheirs: Yours and theirs
    applyEdit: Apply edit
    discardEdit: Discard edit
    yamlError: 'The YAML could not be read: {error}'
    keyChanged: The name cannot be changed here.
    preview: Preview
    previewUnavailable: The preview could not be shown.
    readBy: Read by
    reads: Reads
    moveUp: Move up
    moveDown: Move down
    warnings: Changes made to the new version
    droppedDefault: 'The default of {name} was removed: {error}'
    droppedResourceDefault: 'A {resource} default was removed: {error}'
    dangling: '{type} {key} refers to {ref}, which the new version does not define.'
    notInEnum: '"{key}" is not one of the allowed values.'
    wrongType: '"{key}" is not of type {type}.'
    save: Save version
    saveAndReview: Create version and review changes
    cancel: Cancel
    updateApply: Update with merge
    updateApplyDisabled: Select the version this resource was created with first.
    createBanner: New templates are created from YAML, or with Save as template in a Create from Template form.
    output:
      title: Changes to the resources
      new: will be created
      changed: will be updated
      unchanged: unchanged
      kept: no longer produced; stays in the cluster
      loadError: 'Could not read {object}: {error}'
```

## 10. Demo script (also the final acceptance test)

Setup, on the new instance:
1. Apply the CRD (and the policy if Phase 1.2 needed it).
2. Apply the named templates in the README "Apply" order, one at a time (F19).
3. Apply `deployment-with-services.yaml`, `-1.1.0.yaml` and `-1.1.0-log-shipping.yaml` to the cluster whose
   Deployments page is used in demo C.

**Demo 0, immutability.**
- `kubectl edit` a template's `spec.version`: rejected with the message from Phase 1.2.
- In the UI, the template's Edit action opens the merge view.

**Demo A, port a policy to a new release (no conflicts).**
1. Open Edit on `2.0.0-happycorp`. Base shows `2.0.0`. Choose Merge with `2.1.0`.
2. Expected rows:
   - five variables added by theirs (`etcdS3`, `etcdS3Bucket`, `etcdS3Folder`, `etcdS3Region`, `etcdS3Retention`);
   - one patch added by theirs (`cluster:spec.rkeConfig.etcd.s3`);
   - about 30 variable rows and 21 patch rows changed by yours (HappyCorp policy);
   - no conflicts.
3. Expand `awsCluster:spec.additionalTags` and edit `rke2-capa-2.0.0-happycorp` to `rke2-capa-2.1.0-happycorp` in
   the YAML.
4. Expand `etcdS3Region`: the preview shows the input, Read by lists `cluster:spec.rkeConfig.etcd.s3`.
5. Save as `2.1.0-happycorp-merged`. Show that its spec equals `rke2-capa-2.1.0-happycorp.yaml`.

**Demo B, conflicts** (F14).
1. Open Edit on `2.1.0-happycorp-merged` (or `2.1.0-happycorp`). Base shows `2.1.0`. Choose Merge with `2.2.0`.
2. Expected: 8 conflict rows.
3. Resolve:
   - `sshKeyName` and `httpTokens`: Yours (removed: HappyCorp hard-codes them);
   - `machineTags`: Theirs, then a YAML edit;
   - toggle the top picker to show untouched conflicts following it.
4. Move one patch.
5. Edit a variable to add a `pattern` its default fails, to show drop and warn.
6. Save.

**Demo C, update an apply.**
1. Create a Deployment from `deployment-with-services` `1.1.0` with a changed image and one port.
2. Edit with Template, then Update with merge. Choose `1.1.0-log-shipping`.
3. Expected: no conflicts.
   - Defaults changed by yours: your values.
   - Added by theirs: five variables (`logDirectory`, `logFiles`, `forwardLogs`, `aggregatorHost`,
     `aggregatorPort`), one resource (`LogShipperConfig`), seven patch rows, and the `LogShipperConfig` resource
     defaults row (A11).
   - A conflict on a resource defaults row means the form wrote values into an instance that theirs also changed.
     Pick Yours there.
4. Create version and review changes. Expected in the output diff:
   - the Deployment changes (sidecar, shared volume);
   - the LogShipperConfig ConfigMap will be created;
   - the Services are unchanged;
   - the annotation `toboggan.md/template` changes to the new version.
5. Save. The Deployment and the values ConfigMap point at the new version.
6. *Stretch.* Repeat from `1.0.0` to `1.1.0`. Many values are dropped, because 1.1.0 replaces `image`, `ports`,
   `envVars` and others with `containers`. This shows delete-or-modify conflicts and drop and warn.

Templates that provision infrastructure (k3s-aws, rke2-capa) are used only up to Review YAML. Do not create clusters
from them unless the user asks (SKILL.md section 12).

## 11. Out of scope

- Merging across series (D3).
- Adding or removing resources in a form. A resource row can be taken from either side or edited as YAML; nothing
  more.
- Deleting resources that a new version no longer produces (they are listed as kept).
- A drawer UI (D10).
- Server-side merge, CLI tooling, automated tests.

## 12. Final report checklist

- What was built, per phase, with the files changed.
- Phase 1.2 variant used (CRD rule, CRD rule with bounds, or admission policy).
- Assumptions relied on (§3), and any deviation from this plan with the reason.
- Checks run and their results: offline checks, lint, build, browser demos. Checks not run, with the reason.
- Whether the branch contains new `TODO nb` instances.
- The list of rejected commands and the list of commands approved by hand.
- No commit unless the user asked for one.

## Appendix A: patch naming script

Tested on 2026-11-20 against all 24 files, in dry-run mode only. Save it in the agent's scratchpad as
`name-patches.js`.

Arguments: the path to js-yaml, then `--write` (edits files in place) or an output folder (dry run), then the files.

```js
// adds `name: '<target>:<path>[@<iterate>]'` as the first key of every spec.patches item
// edits text so comments and formatting are kept; checks the result by parsing it again
const fs = require('fs');
const path = require('path');

const [yamlPath, out, ...files] = process.argv.slice(2);
const yaml = require(yamlPath);

const patchName = (p) => `${ p.target }:${ p.path }${ p.iterate ? `@${ p.iterate }` : '' }`;
const quote = (s) => `'${ s.replace(/'/g, "''") }'`;
const indentOf = (line) => line.match(/^ */)[0].length;
const isSkippable = (line) => /^\s*(#.*)?$/.test(line);

let failed = 0;

files.forEach((file) => {
  const text = fs.readFileSync(file, 'utf8');
  const docs = yaml.loadAll(text);
  const template = docs.find((d) => d && d.kind === 'Template');
  const patches = template?.spec?.patches || [];

  if (docs.filter((d) => d && d.kind === 'Template').length !== 1) {
    console.log(`SKIP ${ file }: expected one Template document`);
    failed++;

    return;
  }

  if (patches.some((p) => p.name)) {
    console.log(`SKIP ${ file }: some patches already have a name`);

    return;
  }

  const lines = text.split('\n');
  const specLine = lines.findIndex((l) => /^spec:\s*$/.test(l));
  const specIndent = lines.slice(specLine + 1).find((l) => !isSkippable(l)).match(/^ */)[0].length;
  const start = lines.findIndex((l, i) => i > specLine && indentOf(l) === specIndent && /^\s*patches:\s*$/.test(l));

  if (start === -1) {
    console.log(`SKIP ${ file }: no block spec.patches`);
    failed++;

    return;
  }

  let itemIndent = -1;
  let index = 0;

  for (let i = start + 1; i < lines.length; i++) {
    const line = lines[i];

    if (isSkippable(line)) {
      continue;
    }
    if (indentOf(line) <= specIndent) {
      break;
    }
    const m = line.match(/^( *)- (.*)$/);

    if (itemIndent === -1 && m) {
      itemIndent = m[1].length;
    }
    if (m && m[1].length === itemIndent) {
      lines[i] = `${ m[1] }- name: ${ quote(patchName(patches[index])) }\n${ m[1] }  ${ m[2] }`;
      index++;
    }
  }

  const result = lines.join('\n');
  const after = yaml.loadAll(result).find((d) => d && d.kind === 'Template');
  const afterPatches = after?.spec?.patches || [];
  const sameCount = index === patches.length && afterPatches.length === patches.length;
  const namesOk = afterPatches.every((p, i) => p.name === patchName(patches[i]));
  const restOk = afterPatches.every((p, i) => {
    const { name, ...rest } = p;

    return JSON.stringify(rest) === JSON.stringify(patches[i]);
  });
  const otherOk = JSON.stringify({ ...after, spec: { ...after.spec, patches: [] } }) === JSON.stringify({ ...template, spec: { ...template.spec, patches: [] } });
  const unique = new Set(afterPatches.map((p) => p.name)).size === afterPatches.length;

  if (!(sameCount && namesOk && restOk && otherOk && unique)) {
    console.log(`FAIL ${ file }: items=${ index }/${ patches.length } names=${ namesOk } rest=${ restOk } other=${ otherOk } unique=${ unique }`);
    failed++;

    return;
  }

  if (out === '--write') {
    fs.writeFileSync(file, result);
  } else {
    fs.writeFileSync(path.join(out, path.basename(file)), result);
  }
  console.log(`OK   ${ file }: ${ patches.length } patches`);
});

process.exitCode = failed ? 1 : 0;
```

Run it, as one Bash call (replace `<scratchpad>` with the agent's scratchpad path):

```sh
find /Users/Nancy.Butler/github/ui-templates/example-templates -name "*.yaml" -exec node <scratchpad>/name-patches.js /Users/Nancy.Butler/github/ui-templates/node_modules/js-yaml --write {} +
```
