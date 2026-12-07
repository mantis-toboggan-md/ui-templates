---
name: ui-template-authoring
description: Write, change, review or validate a toboggan.md/v1 Template resource for the ui-templates Rancher extension, the YAML that defines a "Create from Template" form and the manifests it generates, including series and versions, the default version, object lists, conditional resources, values for "Edit with Template", and RKE2, K3s and CAPA cluster templates. Use when asked to write, fix, extend, review or test a ui-templates template, its variables, annotations, resources or patches. Does not cover writing extension code or new input components.
---

# ui-template-authoring

A Template is a namespaced `toboggan.md/v1` `Template`. The ui-templates extension renders it as a form,
builds manifests from the form values, shows them in Review YAML, and applies them.

Source of truth, in this repo. Read the file before relying on a behaviour not described here.

| file | covers |
| --- | --- |
| `pkg/ui-templates/resources/template-crd.yaml` | allowed fields; the API server prunes anything else |
| `pkg/ui-templates/components/UITemplate.vue` | series and version selects, resource instances, review, save |
| `pkg/ui-templates/components/Variables/` | inputs, sections, groups, object lists, field visibility |
| `pkg/ui-templates/utils/generate-manifest.js` | `when`, patches, Handlebars helpers |
| `pkg/ui-templates/utils/template-variables.js`, `utils/validators.js` | input choice, validation, collapse rule |
| `pkg/ui-templates/utils/template-series.js` | series, versions, default version, values ConfigMap |
| `pkg/*/formatters/` | components for `toboggan.md/component` |

## 1. How a template is used

1. The CRD and the template must be in the cluster whose list page uses the template. Cluster Management
   and other global pages (for example `provisioning.cattle.io.cluster`) read the **local** cluster; pages
   inside a cluster read that cluster. A CRD older than the template prunes the fields it does not know.
2. "Create from Template" appears on a type's list page when a template has a resource with that
   `k8s-type` and `min > 0` (`targetTypes` in `models/toboggan.md.template.js`) and the type's schema
   allows POST.
3. The user picks a series and version, fills the form, chooses Review YAML, then Create. Every document is
   applied as the user, who needs create permission on each. Edits in the Review YAML editor are not
   applied.
4. Create also writes a values ConfigMap and annotates the created resources (section 7).

## 2. Skeleton

```yaml
apiVersion: toboggan.md/v1
kind: Template
metadata:
  name: my-template-1.0.0              # at most 63 characters
  namespace: default
  annotations:
    field.cattle.io/description: Shown under the series and version selects.
spec:
  series: my-template
  version: 1.0.0
  resources:
    - name: thing                      # used by patches (target, iterate) and resourceDefaults
      k8s-type: configmap              # steve type id; with min > 0 puts the template on that list page
      min: 1
      max: 1
      required: true
      # when: '{{variables.enabled}}'  # optional, section 3
      template: |-                     # YAML string: the starting object of each instance
        apiVersion: v1
        kind: ConfigMap
        metadata:
          name: REPLACE_ME
          namespace: default
        data: {}
  resourceDefaults:
    - name: thing                      # an instance exists only if listed here or added in the form
  variables:
    - name: name
      required: true
      metadata:
        annotations:
          toboggan.md/section: General
          toboggan.md/label: Name
      schema:
        openAPIV3Schema:
          type: string
          description: Shown as help text below the input.
  patches:
    - name: 'thing:metadata.name'      # required, unique; same name for the same patch in every version
      target: thing
      path: metadata.name
      template: '{{variables.name}}'
```

- Name the primary resource from a variable. With `generateName`, every "Edit with Template" save creates
  a new object.
- Without `variables` or without `patches` no manifest is generated (`generateObjects` returns null).
- CRD types: `minimum` and `maximum` are integers; `exclusiveMinimum` and `exclusiveMaximum` are booleans.

`resources[].required` is in the skeleton and the CRD, but nothing in
`pkg/ui-templates` reads it: every `.required` read there is a variable's or an object list item's.
Either drop it from the skeleton or say what it is meant to do.

## 3. Resources and instances

- `resources[].template` is parsed as YAML once per instance, so it must be valid YAML on its own;
  Handlebars inside it is not processed. Patches then change each instance.
- Instances come only from `resourceDefaults` and the form's add and copy buttons. `min: 1` does not create
  one. A resource without an instance is silently missing from the manifest: list every resource in
  `resourceDefaults`.
- The manifest has one document per instance, in the order resources first appear in `resourceDefaults`.
- A resource has a form section only if it has `variables` or `overrides`. Add and copy stop at `max`,
  remove stops at `min`. The title is the translation `uitemplate.resourceName.<name>` (only `machinePool`
  exists), otherwise the name.
- `resources[].variables`: set per instance; wins over a global variable of the same name.
- `resources[].overrides`: names of global variables an instance may override, shown in an "Override
  global values" block with the global value as placeholder. Left empty, the global value is used. A
  boolean override always overrides, because each instance starts with the schema default; use a resource
  variable instead.
- `resourceDefaults[].variables` and `.overrides`: `{name, value}` lists that pre-fill an instance.

### Conditional resources (`when`)

- `resources[].when` is a Handlebars template rendered per instance with the context of a patch on that
  instance. Trimmed output that is empty or `false` leaves the instance out.
- Left-out instances are removed before any patch runs: not patched, not iterated, not counted in
  `instance.index`.
- `when` removes instances, it does not create them: the resource still needs a `resourceDefaults` entry.
- An object the form should not show (a Service derived from ports, an optional Ingress): no `variables`
  or `overrides`, `min: 0` (keeps the template off that type's list page), `max: 1`, plus `when`.
- One resource per variant. A patch has one `target`, so shared patches are repeated per resource. See
  `example-templates/deployment-with-services.yaml`.
- One object per list item is not possible: `when` keeps or drops instances that already exist. A list of
  new claims, for example, is limited to the instances listed in `resourceDefaults`.
- "Edit with Template" does not delete an object that a changed value leaves out.

## 4. Variables

### Input chosen from the schema

| schema | input |
| --- | --- |
| `enum` (any type) | select; an `''` option shows as "None" |
| `string`, `integer`, `number` | text or number input |
| `boolean` | checkbox; a switch if a variable lists it in `toboggan.md/toggled-by` or its name contains `toggle` |
| `array` with `items.type` `string`, `int` or `boolean` | list with add, copy and remove per row |
| `array` with `items.type: object` and `items.properties` | object list (section 5) |
| other `array` (including `items.type: integer`) | YAML editor |
| `object` with `additionalProperties` | key/value list; a YAML editor per value when `additionalProperties.properties` is set |
| `object` with `toboggan.md/type` and only `name` (and `namespace`) properties | resource picker |
| other `object` | YAML editor, pre-filled from `properties` |

`enum` wins over `toboggan.md/component`; the component wins over the schema type.

`SIMPLE_TYPES` in `utils/template-variables.js:33` is `['string', 'int', 'boolean']`.
`int` is not an OpenAPI type, so an array of `integer` gets a YAML editor. The table states what the code
does; the code looks like a typo for `integer`.

### Values, defaults, validation

- `default` sets the initial value. A boolean without one starts as `false`.
- A value equal to a non-empty `default` is not validated, including `required` (`isDefaultValue` in
  `utils/validators.js`). Empty defaults (`''`, `null`, `[]`) count as no default: a required variable with
  `default: ''` still needs input, and an empty list with `minItems` fails.
- `required: true` blocks Review YAML until set. Not applied to override inputs.
- Checked from the schema: `minimum`, `maximum` (with the exclusive flags), `minLength`, `maxLength`,
  `minItems`, `maxItems`, `uniqueItems`, `pattern`, object `required`, and `format` `hostname`, `ipv4`,
  `cidr`, `mac`, `uuid`, `uuid3`, `uuid4`, `uuid5`. Empty values skip the number checks.

### Annotations (`metadata.annotations`, string values)

| annotation | effect |
| --- | --- |
| `toboggan.md/section` | Top-level section of a global variable, default `General`. Sections appear in the order of their first variable, before resource sections. |
| `toboggan.md/group` | Nested section inside the section. One level only. |
| `toboggan.md/label` | Input label. Default: the variable name, or a `capi.variables` translation key. |
| `toboggan.md/docs` | http(s) URL; adds "Learn more" after the description. |
| `toboggan.md/highlight` | `warning` or `error`: the description becomes a banner of that colour above the input. |
| `toboggan.md/toggled-by` | Comma-separated variable names; shown only while all are truthy. |
| `toboggan.md/type` | Steve type for the resource picker. |
| `toboggan.md/component` | Formatter component name (section 9). Unknown names fall back to the schema input. |
| `toboggan.md/widest` | With `component`: full width. |
| `toboggan.md/item-label`, `item-order`, `compact` | Object lists (section 5). |

### Layout

- `schema.openAPIV3Schema.description` is the help text below the input. One or two sentences; the link
  goes in `toboggan.md/docs`.
- Single inputs take half the width, one per row. Lists, YAML editors, resource pickers and `widest`
  components take the full width.
- Lists, key/value lists and object lists each get a collapsible section titled with the label. Every
  section and group is an entry in the table of contents.
- Adjacent variables with the same `toggled-by` value render as one inset block. Put them directly after
  their switch, in the same section and group.
- A hidden toggled variable keeps its value and still reaches patches and `when`. Guard with
  `{{#if variables.<switch>}}`.

### Which sections start open

- Everything collapsible starts collapsed: sections, resource sections, groups, list sections, list
  items, resource instances, the override block. The Template section is not collapsible.
- A section starts open only if it was added with an add or copy button, or it contains a shown, required
  input without a default. A top-level section counts the inputs of its groups; a resource section opens
  when one of its instances does. A required input behind a switch that is off does not count.
- Defaults here are the schema `default`, `resourceDefaults` values and the items of a list `default`.
  Booleans always have a value.
- Decided once, when the section is first shown. Values loaded by "Edit with Template" count as filled.

Consequence: a form whose inputs all have defaults opens fully collapsed; a required input without a
default opens its section, which points the user at what is left to fill.

"added with an add or copy button": the copy case was added from the code written for
resource instances and object list items (`instanceOpen.set`, `openKeys.push`); it has not been checked
in a browser for object lists.

### Field visibility and the summary card

- "Show all fields / Hide optional fields" hides every input that needs no input from the user, including
  required inputs that already have a value. Inputs in error stay visible, with their switches.
- The summary card under the table of contents shows the share of required variables that are filled,
  the error count and the count of values changed in this session. Its panel lists each variable by
  section path; a checkbox adds optional variables to the count.

## 5. Object lists (arrays of objects)

```yaml
- name: taints
  metadata:
    annotations:
      toboggan.md/label: Taints
      toboggan.md/item-label: '{{#if item.key}}{{item.key}}={{item.value}}:{{item.effect}}{{/if}}'
      toboggan.md/item-order: key,value,effect
      toboggan.md/compact: 'true'
  schema:
    openAPIV3Schema:
      type: array
      items:
        type: object
        required: [key, effect]
        properties:
          key:    { type: string, description: Taint key. }
          value:  { type: string }
          effect: { type: string, enum: [NoSchedule, PreferNoSchedule, NoExecute], default: NoSchedule }
```

- Each item is a collapsible section with copy and remove; add, copy and remove respect `minItems` and
  `maxItems`.
- Item fields render like variables: `description`, `items.required`, and `metadata.annotations`
  (including `toggled-by` naming sibling fields, and the list annotations for a nested object list).
- An item field can be a resource picker: an `object` field with `name` (and `namespace`) properties and
  `metadata.annotations` `toboggan.md/type`. Its value is `{name, namespace}`; patches read `.name`. For a
  namespaced type the picker shows its own namespace select, which the patch can ignore.
- Arrays of objects nest: a field can itself be an object list, with its own `item-order` and other list
  annotations under the field's `metadata.annotations`.
- `item-order` is always needed: the API server returns `properties` keys sorted.
- `compact: 'true'` puts single inputs two to a row.
- `item-label` has `item` and `index` (1-based). Only an empty result falls back to "<label> <index>", so
  wrap it in `{{#if item.<field>}}...{{/if}}`.
- New items start with the field defaults. Emptied fields are left out of the item. `integer` and `number`
  fields are stored as numbers.
- Do not combine `required` with `toggled-by` on item fields: hidden item fields are still validated.
- In patches, write item fields by name inside `{{#each}}`, not `{{{json this}}}`, so helper fields used
  only for `toggled-by` stay out of the manifest.

## 6. Series, versions and the default version

- `spec.series` groups templates as versions; `spec.version` names the version. A template without a
  series is a series of its own. The Version select lists the series' templates, newest
  `creationTimestamp` first.
- `creationTimestamp` has one-second resolution: apply versions of a series in order, ~1.1 s apart.
- The spec is immutable: the API server rejects any change to `spec`. To change a version, save a new one.
  Labels and annotations stay editable. Reapplying a changed file needs delete and create, which moves the
  version to the top of the Version select.
- **Merge view.** Edit on a template merges two versions of its series with a common base and saves the
  result as a new version. Rows are matched by name, so keep variable, resource and patch names stable
  across versions. The base is the nearest version both were made from, found through two labels whose
  values are template names in the same namespace: `toboggan.md/parent` (the version saved from) and
  `toboggan.md/merge-parent` (the version merged in). The UI sets them when it saves a version. In a file,
  set them by hand when a version is made from another: `toboggan.md/parent: rke2-capa-2-0-0`. Keep names
  of versions that are parents at 63 characters or fewer (the limit of a label value).
- **Default version.** The label `toboggan.md/default-version` holds the UTC time the version became the
  default, ISO 8601 basic format, quoted: `'20261030T221034Z'` (`'20261030'` is midnight UTC). Label values
  allow only `[A-Za-z0-9._-]`, so not `2026-10-30T22:10:34Z`. The latest label time in the series wins;
  without labels, the newest version. To change the default, label another version with a later time.
- The `field.cattle.io/description` annotation is shown under the selects. Say what the version is for and
  what it changes from its parent.
- **Save as a new version** copies the open template into the same series, with every current form value
  as a variable default and the current instances as `resourceDefaults`. Per-instance values such as the
  cluster name become defaults too. The copy drops the default label and `field.cattle.io/...`
  annotations; the dialog sets a new description and, optionally, a new default label.
- Switching version: a value equal to the old version's default follows the new default only when the new
  version has one; otherwise it is kept.
- Derived versions: change only what the new owner changes, so `diff` against the parent shows the policy.
  Put the `diff` command in a header comment.
- To fix a value in a derived version, remove the variable and hard-code the value in the patch. Variables
  read by components by fixed name (section 9) must stay; restrict them with a one-value `enum`.

## 7. Editing resources created from a template

- Created resources get `toboggan.md/template` (`<namespace>/<template name>`) and
  `toboggan.md/template-values` (`<namespace>/<configmap name>`). Users need ConfigMap create, get and
  update there; without create the resources are still created, with a warning, and cannot be edited with
  the template.
- "Edit with Template" in the resource's action menu reopens the form with the saved values and the
  template they were saved with, not the series default. Saving updates existing resources and creates
  new ones. Nothing is deleted: not instances removed from the form, not instances left out by `when`.

## 8. Designing the content

Within a section, ungrouped variables render as one block; that block and each group are placed in the
order of their first variable.

- No group with a single variable.
- Define a section's ungrouped variables before its first grouped variable; ungrouped inputs after a group
  read as part of it.
- Split a group of 4 or more inputs by what they configure, only where each part keeps at least 2.
- No `toboggan.md/docs` without a `description`.
- A boolean that enables a feature has a description: what it does and what changes when it is on.
- No run of 3 or more adjacent checkboxes or switches without descriptions.
- `toboggan.md/highlight: warning` for choices that cannot be changed after creation or that block
  provisioning when wrong; `error` for choices that break the cluster when wrong.

## 9. Components for `toboggan.md/component`

Usable only when the providing extension is installed. Some read other global variables by fixed name;
those variables must exist with exactly that name.

| component | extension | value | reads |
| --- | --- | --- | --- |
| `TemplateMultilineText` | ui-templates | multi-line string | – |
| `TemplateK3sVersion` | ui-templates | K3s version; defaults to the newest | – |
| `TemplateClusterMembership` | ui-templates | none; saves cluster members after create | a resource named `cluster` |
| `TemplateCloudCredentialAws` | template-aws-formatters | cloud credential id; selects the first AWS credential when empty and not an override | – |
| `TemplateAwsRegion` | template-aws-formatters | region name | `cloudCredential` |
| `TemplateAwsZone` | template-aws-formatters | zone letter | `cloudCredential`, `region` |
| `TemplateAwsVpc` | template-aws-formatters | `{vpcId, subnetId}` | `cloudCredential`, `region`, `zone` |
| `TemplateAwsInstanceType` | template-aws-formatters | instance type | `cloudCredential`, `region` |
| `TemplateCapaIdentity` | capa | AWSClusterStaticIdentity name of the credential | `cloudCredential` |
| `TemplateCapaKubernetesVersion` | capa | RKE2 version | – |
| `TemplateCapaVpc` | capa | VPC id | `cloudCredential`, `region` |
| `TemplateCapaSubnets` | capa | subnet ids (array variable) or one subnet (string variable) | `cloudCredential`, `region`, `vpcId` |
| `TemplateCapaSecurityGroups` | capa | group ids (array) or one group (string) | `cloudCredential`, `region`, `vpcId` |
| `TemplateCapaAmi` | capa | AMI id; looks up the newest Canonical Ubuntu LTS AMI; a typed AMI is kept | `cloudCredential`, `region` |

- A variable read by a component is treated as unset while one of its `toggled-by` switches is off.
- Pickers clear a default id that their live list does not contain: a default VPC, subnet or security
  group id must exist for the user's credential and region.
- `enum` replaces the component with a select, so a one-value `enum` fixes a fixed-name variable and a
  short `enum` restricts a picker such as the region.

## 10. Patches

```yaml
- name: '<target>:<path>'    # required, unique in the template; add @<iterate> when iterate is set
  target: <resource name>    # instances to change
  path: spec.a.b             # dot path; created if missing
  op: replace                # default; append pushes onto an array, creating it
  iterate: <resource name>   # optional: run once per instance of that resource
  template: '...'            # Handlebars; the output is parsed as YAML
```

- Patches run in list order. `iterate.resource` is the iterated instance after earlier patches, so name an
  instance before a patch refers to that name.
- Context: `variables.<name>` (globals, replaced by the target instance's resource variables and set
  overrides), `instance.index` (position among the target's instances), and with `iterate`:
  `iterate.resource`, `iterate.overrides` (all values of the iterated instance), `iterate.index`.
- Helpers: Handlebars built-ins plus `(eq a b)`, `{{{json value}}}`, `(or a b ...)` (true when any
  argument is truthy; an empty array is false, as in `{{#if}}`), and `(some list "key" value)`: true when an
  item of `list` has `key` equal to `value`, or a truthy `key` when `value` is omitted. `{{some ...}}`
  renders `true` or `false`, the form `when` needs.
- Output is parsed as YAML; if parsing fails (for example a duplicate key) the raw string is set. Empty
  output with `replace` leaves the key out.
- `{{x}}` HTML-escapes `& < > " ' \` =`. Use `{{{x}}}` for values that may contain them.

with `op: append`, empty output is still pushed (`currentVal.push(patchValue)` in
`generate-manifest.js` has no empty check), so the array gets a `null` item. Either guard in the
generator or state here that an append template must always produce a value.

### Recipes

| need | template |
| --- | --- |
| string YAML would read as a number or boolean, or with `:` `#` quotes or newlines | `'{{{json variables.x}}}'` |
| optional field, array or object, omitted when empty | `'{{#if variables.x}}{{{json variables.x}}}{{/if}}'` |
| boolean written as a string (`'true'`) | `'{{#if variables.enabled}}"true"{{else}}"false"{{/if}}'` |
| JSON document stored in a string field (ConfigMap data) | `'{{#if variables.rules}}{{{json (json variables.rules)}}}{{/if}}'` |
| map a select value to another value | `'{{#if (eq variables.size "large")}}m7i.xlarge{{else if (eq variables.size "medium")}}m7i.large{{else}}t3.medium{{/if}}'` |
| list built from booleans | block template, one `{{#unless variables.a}}\n- a\n{{/unless}}` per item |
| unique names without asking | `'{{variables.name}}-pool{{instance.index}}'` on the instance; `pool{{iterate.index}}` from an iterate patch |
| one entry per instance in another object | `iterate: <resource>`, `op: append`, `target: <parent>`, block template using `iterate.overrides.*` and `iterate.resource.metadata.name` |
| object only when a list item has a value | resource `when: '{{some variables.list "key" "value"}}'`; its patch uses `{{#each variables.list}}{{#if (eq this.key "value")}}...` |
| fixed entries plus user entries | block template: the fixed entries, then `{{#each variables.list}}` writing fields by name, skipping keys the fixed entries own |
| block omitted when all its fields are empty | `{{#if (or a b c)}}resources:\n  ...{{/if}}` |
| `when` on a value in a nested list | `'{{#each variables.outer}}{{#each this.inner}}{{#if (eq this.key "value")}}true{{/if}}{{/each}}{{/each}}'`; any non-empty output keeps the instance |
| one list item rendered into two places (containers and initContainers) | `{{#*inline "name"}}...{{/inline}}` then `{{> name}}` in the `{{#each}}`; an inline partial belongs to one patch template, so repeat it per patch |
| octal permissions typed as text (`0644`) | `defaultMode: 0o{{defaultMode}}` with `pattern: '^0?[0-7]{3}$'`; YAML reads `0o` as octal |
| `{}` when every field is empty (an `emptyDir` with no options) | flow mapping: `emptyDir: { {{#if a}}a: x, {{/if}}{{#if b}}b: y{{/if}} }`; a trailing comma is valid |

## 11. Provisioning reference

Read from the rancher repo (`pkg/apis/provisioning.cattle.io/v1`, `pkg/apis/rke.cattle.io/v1`), the capa
extension and the CAPA v1beta2 CRDs. Check the source before adding a field not listed.

### RKE2 and K3s (`provisioning.cattle.io/v1` `Cluster`, namespace `fleet-default`)

- Versions: RKE2 from `/v1-rke2-release/releases`, K3s from `/v1-k3s-release/releases`.
  `spec.kubernetesVersion` takes the version string, for example `v1.33.5+rke2r1`.
- `spec.cloudCredentialSecretName` takes the credential id (`cattle-global-data:cc-xxxxx`).
- Distribution settings: `spec.rkeConfig.machineGlobalConfig` (all machines) and
  `spec.rkeConfig.machineSelectorConfig[]` (`machineLabelSelector` plus `config`). Values RKE2 reads as
  strings, such as `disable-cloud-controller`, must be quoted strings.
- Node driver pools (`k3s-aws-*.yaml`): one `rke-machine-config.cattle.io` `Amazonec2Config` per pool,
  referenced from `spec.rkeConfig.machinePools[].machineConfigRef`, with `controlPlaneRole`, `etcdRole`,
  `workerRole` and `quantity`. `hostnameLengthLimit` applies only to these pools.
- Registries: `spec.rkeConfig.registries.mirrors` and `.configs` (`authConfigSecretName` names a secret in
  `fleet-default` with `username` and `password`).

### CAPA (Rancher Turtles with the AWS provider; RKE2 only)

- Resources: `AWSCluster`, one `AWSMachineTemplate` per machine pool, and the provisioning `Cluster`, whose
  `spec.rkeConfig.infrastructureRef` and pool `machineConfigRef` use `apiVersion:
  infrastructure.cluster.x-k8s.io/v1beta2`.
- `AWSCluster.spec.identityRef` is the `AWSClusterStaticIdentity` named in the credential's annotation
  `cluster-api.cattle.io/capi-static-identity-ref` (`TemplateCapaIdentity` reads it).
- `controlPlaneLoadBalancer`: `{healthCheckProtocol: TCP, loadBalancerType: nlb, scheme: internal}`.
- Node ingress rules: RKE2 supervisor 9345, etcd 2379-2380, plus the CNI's ports
  (`spec.network.cni.cniIngressRules`).
- IPv6 goes at `spec.network.vpc.ipv6`, existing security groups at `sourceSecurityGroupIds`. The capa
  extension's own form writes `spec.network.ipv6` and `sourceSecurityGroupIDs`; do not copy those.
- Provisioning `Cluster`: `machineSelectorConfig` sets `cloud-provider-name: external` for all machines and
  `disable-cloud-controller: 'true'` for control plane and etcd; `additionalManifest` installs the
  aws-cloud-controller-manager HelmChart.
- `AWSMachineTemplate` defaults: `privateDnsName.hostnameType: resource-name`,
  `insecureSkipSecretsManager: true`, `instanceMetadataOptions.httpTokens: required`, `t3.medium`, a 32 GiB
  gp3 root volume. IAM instance profiles from clusterawsadm:
  `control-plane.cluster-api-provider-aws.sigs.k8s.io` for control plane pools,
  `nodes.cluster-api-provider-aws.sigs.k8s.io` for others.
- Purchasing: `CapacityBlock` needs `capacityReservationId`; a capacity reservation is accepted with
  OnDemand and CapacityBlock and rejected with Spot.
- Machine `additionalTags` are merged over the cluster's `additionalTags`.
- Ubuntu AMI owner: Canonical, `099720109477`.

`controlPlaneLoadBalancer` reads as a rule, but it is the fixed value in
`example-templates/rke2-capa.yaml` (`scheme: internal`). State whether templates must use it or may
choose. The `AWSMachineTemplate` "defaults" bullet has the same ambiguity: whose defaults they are is
not stated, and was not checked against the example or the CAPA CRD.

## 12. Validate before handing over

Offline (node with the repo's `js-yaml`):

1. Parse the Template and every `resources[].template` string.
2. `metadata.name` at most 63 characters; label values valid.
3. String defaults satisfy their `maxLength`, `pattern` and `enum`.
4. Every `target` and `iterate` names a resource; every resource is in `resourceDefaults`; every `overrides`
   entry names a global variable; every `toggled-by` names a boolean variable or sibling field.
5. Every variable a patch or `when` reads exists; every variable is read by a patch, a `when` or a
   component.
6. Section 8 per section and group. Open each `toboggan.md/docs` URL and confirm the anchor exists.

In a cluster:

7. Apply the CRD if the template uses a field the cluster's CRD lacks. Then `kubectl apply -f`, or POST
   (PUT when it exists) to `/v1/toboggan.md.templates` for `local`,
   `/k8s/clusters/<id>/v1/toboggan.md.templates` for a downstream cluster.
8. Open Create from Template on the target list page. Check the series list, the version list and its
   `(default)` marker, the description, and that no error banner shows.
9. Fill the form; try each select value and each switch at least once; read Review YAML per document,
   including which `when` resources are present.
10. For editable templates: create, then Edit with Template, change a value, save, and confirm the resource
    and the values ConfigMap changed.
11. Do not choose Create on templates that provision infrastructure (EC2, CAPA) unless the resources are
    meant to exist. Review YAML is enough to check the manifest.
