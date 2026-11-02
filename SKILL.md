---
name: ui-template-authoring
description: Write, change, review or validate a toboggan.md/v1 Template resource for the ui-templates Rancher extension, the YAML that defines a "Create from Template" form and the manifests it generates, including series and versions, the default version, object lists, values for "Edit with Template", and RKE2, K3s and CAPA cluster templates. Use when asked to write, fix, extend, review or test a ui-templates template, its variables, annotations, resources or patches. Does not cover writing extension code or new input components.
---

# ui-template-authoring

A Template is a namespaced `toboggan.md/v1` `Template` resource. The ui-templates extension renders it as a
form, builds Kubernetes manifests from the form values, shows them in Review YAML, and applies them.
Everything here is done in the Template YAML.

Source of truth for behaviour, in this repo:

| file | covers |
| --- | --- |
| `pkg/ui-templates/resources/template-crd.yaml` | allowed fields; anything else is pruned by the API server |
| `pkg/ui-templates/components/UITemplate.vue` | series and version selects, resource instances, review, save |
| `pkg/ui-templates/components/Variables/` | inputs, sections, groups, object lists, field visibility |
| `pkg/ui-templates/utils/generate-manifest.js` | patches and Handlebars helpers |
| `pkg/ui-templates/utils/template-variables.js`, `utils/validators.js` | input choice, validation, collapse rule |
| `pkg/ui-templates/utils/template-series.js` | series, versions, default version, values ConfigMap |
| `pkg/*/formatters/` | components for `toboggan.md/component` |

Read the file before relying on a behaviour not described here.

## 1. How a template is used

1. The CRD must exist in the cluster that holds the template.
2. The template must be in the cluster whose list page uses it. Cluster Management and other global pages
   (for example `provisioning.cattle.io.cluster`) read templates from the **local** cluster; pages inside a
   cluster read them from that cluster.
3. "Create from Template" appears on the list page of a type when a template has a resource with that
   `k8s-type` and `min > 0` (`targetTypes` in `models/toboggan.md.template.js`), and the schema of the type
   allows POST.
4. The user picks a series and version, fills the form, chooses Review YAML, then Create. Create applies
   every generated document as the user, so the user needs create permission on each of them.
5. Edits made in the Review YAML editor are not applied.
6. Create also writes a values ConfigMap and annotates the created resources (section 7).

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
      k8s-type: configmap              # steve type id; puts the template on that list page
      min: 1
      max: 1
      required: true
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
    - target: thing
      path: metadata.name
      template: '{{variables.name}}'
```

- Give the primary resource a fixed `metadata.name` from a variable. With `generateName`, every save of
  "Edit with Template" creates a new object.
- A template without `variables` or without `patches` generates no manifest (`generateObjects` returns null).
- CRD types to respect: `minimum` and `maximum` are integers; `exclusiveMinimum` and `exclusiveMaximum`
  are booleans (OpenAPI 3.0 style).

## 3. Resources and instances

- `resources[].template` is parsed as YAML once per instance; patches then change each instance.
- Instances come only from `resourceDefaults` and from the form's add button. `min: 1` does not create one.
  A patch whose target has no instance does nothing, so the document is silently missing from the
  manifest. List every resource in `resourceDefaults`, including single resources.
- The manifest has one document per instance, in the order resources first appear in `resourceDefaults`.
- A resource gets its own form section only if it has `variables` or `overrides`. Add stops at `max`,
  remove stops at `min`.
- The section title is the translation `uitemplate.resourceName.<name>` if one exists (only
  `machinePool`), otherwise the name. Choose a name that reads well.
- `resources[].variables`: set per instance. A resource variable with the name of a global variable wins
  for that instance.
- `resources[].overrides`: names of global variables each instance may override, shown in an "Override
  global values" block with the global value as placeholder. An override left empty uses the global value.
- `resourceDefaults[].variables` and `.overrides`: `{name, value}` lists that pre-fill an instance.

## 4. Variables

### Input chosen from the schema

| schema | input |
| --- | --- |
| `enum` (any type) | select; an `''` option shows as "None" |
| `string`, `integer`, `number` | text or number input |
| `boolean` | checkbox; a toggle switch if another variable lists it in `toboggan.md/toggled-by`, or if its name contains `toggle` |
| `array` with `items.type` `string`, `int` or `boolean` | list with add and remove rows |
| `array` with `items.type: object` and `items.properties` | object list (section 5) |
| other `array` (including `items.type: integer`) | YAML editor |
| `object` with `additionalProperties` | key/value list; a YAML editor per value when `additionalProperties.properties` is set |
| `object` with `toboggan.md/type` and only `name` (and `namespace`) properties | resource picker |
| other `object` | YAML editor, pre-filled from `properties` |

`enum` wins over `toboggan.md/component`; the component wins over the schema type.

### Values, defaults, validation

- `default` sets the initial value. A boolean without a default starts as `false`.
- A value equal to a non-empty `default` is not validated, including `required` (`isDefaultValue` in
  `utils/validators.js`). An empty default (`''`, `null`, `[]`) counts as no default, so a required
  variable with `default: ''` still needs input, and an empty list with `minItems` fails.
- `required: true` blocks Review YAML until set. Not applied to override inputs.
- Checked from the schema: `minimum`, `maximum` (with the exclusive flags), `minLength`, `maxLength`,
  `minItems`, `maxItems`, `uniqueItems`, `pattern`, object `required`, and `format` values `hostname`,
  `ipv4`, `cidr`, `mac`, `uuid`, `uuid3`, `uuid4`, `uuid5`. Empty values skip the number checks.

### Annotations (`metadata.annotations`, string values)

| annotation | effect |
| --- | --- |
| `toboggan.md/section` | Top-level section of a global variable. Sections appear in the order of their first variable, before resource sections. Default `General`. |
| `toboggan.md/group` | Nested section inside the section. One level only. |
| `toboggan.md/label` | Input label. Default: the variable name, or a `capi.variables` translation key. |
| `toboggan.md/docs` | http(s) URL; adds "Learn more" after the description. |
| `toboggan.md/highlight` | `warning` or `error`: the description is shown in a banner of that colour above the input. |
| `toboggan.md/toggled-by` | Comma-separated variable names; shown only while all are truthy. |
| `toboggan.md/type` | Steve type for the resource picker. |
| `toboggan.md/component` | Name of a formatter component (section 9). Unknown names fall back to the schema input. |
| `toboggan.md/widest` | With `component`: full width. |
| `toboggan.md/item-label` | Object lists: Handlebars title per item (section 5). |
| `toboggan.md/item-order` | Object lists: comma-separated field order (section 5). |
| `toboggan.md/compact` | Object lists: `'true'` puts single inputs two to a row (section 5). |

### Layout

- `schema.openAPIV3Schema.description` is the help text: 12px text below the input or under a checkbox
  label, or body-size text first inside a list's section. One or two sentences; the link goes in
  `toboggan.md/docs`. With `toboggan.md/highlight` it is a banner above the input instead.
- Lists, key/value lists and object lists are each shown in a collapsible section titled with the label,
  so each is also an entry in the table of contents. The section follows the rule below.
- Single inputs take half the width, one per row. Lists, YAML editors, resource pickers and `widest`
  components take the full width.
- Adjacent variables with the same `toboggan.md/toggled-by` value render as one inset block. Put them
  directly after their switch, in the same section and group.
- A hidden toggled variable keeps its value and still reaches patches. Guard its patches with
  `{{#if variables.<switch>}}`.
- Every section and group is an entry in the form's table of contents.

### Which sections start open

- Every collapsible section starts collapsed: top-level `toboggan.md/section` sections, resource sections
  (Machine Pools), groups, list sections, object list items, resource instances, the "Override global
  values" block. The Template section is not collapsible.
- A section starts open only if it was added with an Add button or contains a required input with no
  default that is shown. A top-level section counts every variable in its groups; a resource section opens
  when one of its instances does. A required input hidden by a `toggled-by` switch that is off does not
  open its section; the switch's value, else its default, decides.
- Defaults are the schema `default`, `resourceDefaults` values and the items of a list variable's
  `default`. `''`, `null` and `[]` count as no default. Booleans always have a value.
- Decided once, when the section is first shown, so turning a switch off inside an open group does not close
  it. Values loaded for "Edit with Template" count as filled.

Design consequence: a form whose inputs all have defaults opens with every section collapsed. A required
input without a default opens its section and group, which is how a preset points the user at the inputs
left to fill.

### Field visibility

The "Show all fields / Hide optional fields" buttons hide every input that needs no input from the user,
including required inputs that already have a value. Inputs in error stay visible, with the switches that
show them.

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

- Each item is a collapsible section with remove; add and remove respect `minItems` and `maxItems`.
- Item fields are rendered like variables: `description` is the help text, `items.required` marks required
  fields, and a field may carry `metadata.annotations` (including `toggled-by` naming sibling fields, and the
  list annotations for a nested object list).
- `toboggan.md/item-order` is always needed: the API server returns `properties` keys sorted.
- `toboggan.md/item-label` has `item` and `index` (1-based). Only an empty result falls back to
  "<label> <index>"; a partial result such as `tcp/` is shown as is. Wrap the label in
  `{{#if item.<field>}}...{{/if}}` so it stays empty until filled.
- New items start with the field defaults. Emptied fields are left out of the item. `integer` and `number`
  fields are stored as numbers.
- Do not combine `required` with `toggled-by` on item fields: hidden item fields are still validated.
- In patches, write item fields by name inside `{{#each}}`, not `{{{json this}}}`, so helper fields used
  only for `toggled-by` do not reach the manifest.

## 6. Series, versions and the default version

- `spec.series` groups templates as versions; `spec.version` names the version. A template without a
  series is a series of its own. The Template select lists series; the Version select lists the series'
  templates, newest first by `creationTimestamp`.
- **Default version.** The label `toboggan.md/default-version` holds the UTC time the version became the
  default, ISO 8601 basic format, quoted: `'20261030T221034Z'` (`'20261030'` is midnight UTC). Choosing a
  series selects the version with the latest label time; versions without the label are ignored; with no
  label in the series, the newest version is selected. The effective default shows as `<version> (default)`.
- Older labels stay on their templates as history; the latest time wins. To change the default, label
  another version with a later time; there is no need to edit the previous default.
- `creationTimestamp` has one-second resolution. When applying several versions of a series, apply them in
  order and at least ~1.1 s apart; templates created in the same second have no defined order.
- The `field.cattle.io/description` annotation is shown under the selects. Say what the version is for and
  what it changes from its parent.
- **Save as a new version** copies the open template with every current form value as a variable default
  and the current resource instances as `resourceDefaults`, in the same series. Per-instance values such as
  the cluster name become defaults too. The copy never keeps the source's default label; the dialog's
  "Make this the default version" checkbox writes a new one with the current time. The copy loses
  `field.cattle.io/...` annotations (`cleanForNew` drops cattle keys); the dialog's description field sets a
  new one.
- Switching version: a value equal to the old version's default follows the new default only when the new
  version has one; otherwise the value is kept.
- Derived versions: change only what the new owner changes, so `diff` between parent and child shows the
  policy. Put the `diff` command in a header comment.
- To fix a value in a derived version, remove the variable and hard-code the value in the patch. Exception:
  variables read by components by fixed name (section 9) must stay; restrict them with a one-value `enum`.

## 7. Editing resources created from a template

- Created resources get `toboggan.md/template` (`<namespace>/<template name>`) and
  `toboggan.md/template-values` (`<namespace>/<configmap name>`). Users need
  ConfigMap create, get and update there; without create the resources are still created, with a warning,
  and cannot be edited with the template.
- "Edit with Template" in the resource's action menu reopens the form at
  `/c/:cluster/:product/:resource/:namespace/:id/template` with the saved values and the template they were
  saved with, not the series default. Saving updates existing resources and creates new ones; resources
  removed from the form are not deleted.

## 8. Designing the content

Within a section, ungrouped variables render as one block; that block and each group are placed in the
order of their first variable in `variables`.

- No group with a single variable. Leave it ungrouped or move it into a related group.
- Define a section's ungrouped variables before its first grouped variable; ungrouped inputs after a group
  read as part of it.
- A group with 4 or more inputs can often be split by what the inputs configure. Split only where each
  resulting group has at least 2 inputs.
- No `toboggan.md/docs` without a `description`.
- A boolean that enables a feature has a description: what it does and what changes when it is on.
- No run of 3 or more adjacent checkboxes or switches without descriptions.
- Use `toboggan.md/highlight: warning` for choices that cannot be changed after creation or that block
  provisioning when wrong; `error` for choices that break the cluster when wrong.

## 9. Components for `toboggan.md/component`

Usable only when the providing extension is installed. Some read other global variables by fixed name;
those variables must exist with exactly that name and cannot be removed to fix a value.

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

- A global variable read by a component is treated as unset while one of its `toggled-by` switches is off.
- Picker components clear a default id that their live list does not contain. A default VPC, subnet or
  security group id must exist for the user's credential and region, or it is emptied.
- `enum` replaces the component with a select (`componentForType` checks `enum` first), so a one-value
  `enum` fixes a fixed-name variable, and a short `enum` restricts a picker such as the region.

## 10. Patches

```yaml
- target: <resource name>    # instances to change
  path: spec.a.b             # dot path; created if missing
  op: replace                # default; append pushes onto an array, creating it
  iterate: <resource name>   # optional: run once per instance of that resource
  template: '...'            # Handlebars; the output is parsed as YAML
```

- Patches run in list order. `iterate.resource` is the iterated instance after earlier patches, so name an
  instance before a patch refers to that name.
- Context: `variables.<name>` (globals, replaced by the target instance's resource variables and set
  overrides), `iterate.resource`, `iterate.overrides` (all values for the iterated instance),
  `iterate.index`, `instance.index` (position among the instances of the target resource).
- Helpers: Handlebars built-ins plus `eq` and `json`.
- Output: parsed as YAML; if parsing fails the raw string is set. Empty output leaves the key out.
  A duplicate key in the output fails the parse, so the whole output is set as one string.
- `{{x}}` HTML-escapes `& < > " ' \` =`. Use `{{{x}}}` for values that may contain them.

### Recipes

| need | template |
| --- | --- |
| string that YAML would read as a number or boolean (`"16"`, `"true"`, `"1.10"`) | `'{{{json variables.x}}}'` |
| string with `:` `#` quotes or newlines | `'{{{json variables.x}}}'` |
| optional field | `'{{#if variables.x}}{{{json variables.x}}}{{/if}}'` |
| array or object, omitted when empty | `'{{#if variables.list}}{{{json variables.list}}}{{/if}}'` |
| boolean written as a string (`'true'`) | `'{{#if variables.enabled}}"true"{{else}}"false"{{/if}}'` |
| JSON document stored in a string field (ConfigMap data) | `'{{#if variables.rules}}{{{json (json variables.rules)}}}{{/if}}'` |
| map a select value to another value | `'{{#if (eq variables.size "large")}}m7i.xlarge{{else if (eq variables.size "medium")}}m7i.large{{else}}t3.medium{{/if}}'` |
| list built from booleans | block template, one `{{#unless variables.a}}\n- a\n{{/unless}}` per item |
| unique names without asking | `'{{variables.name}}-pool{{instance.index}}'` on the instance; `pool{{iterate.index}}` when referring to it from an iterate patch |
| one entry per instance in another object | `iterate: <resource>`, `op: append`, `target: <parent>`, block template using `iterate.overrides.*` and `iterate.resource.metadata.name` |
| fixed entries plus user entries | block template: the fixed entries, then `{{#each variables.list}}` writing fields by name, skipping keys the fixed entries own |

## 11. Provisioning reference

Facts below were read from the rancher repo (`pkg/apis/provisioning.cattle.io/v1`, `pkg/apis/rke.cattle.io/v1`),
the capa extension in this repo and the CAPA v1beta2 CRDs. Check the source before adding a field not listed.

### RKE2 and K3s (`provisioning.cattle.io/v1` `Cluster`, namespace `fleet-default`)

- Kubernetes versions: RKE2 from `/v1-rke2-release/releases`, K3s from `/v1-k3s-release/releases`.
  `spec.kubernetesVersion` takes the version string, for example `v1.33.5+rke2r1`.
- `spec.cloudCredentialSecretName` takes the credential id (`cattle-global-data:cc-xxxxx`).
- Distribution settings go in `spec.rkeConfig.machineGlobalConfig` (all machines) and
  `spec.rkeConfig.machineSelectorConfig[]` (`machineLabelSelector` plus `config`). Values that RKE2 reads as
  strings, such as `disable-cloud-controller`, must be written as quoted strings.
- Node driver pools (`k3s-aws-*.yaml`): one `rke-machine-config.cattle.io` `Amazonec2Config` per pool,
  referenced from `spec.rkeConfig.machinePools[].machineConfigRef` (kind `Amazonec2Config`), with
  `controlPlaneRole`, `etcdRole`, `workerRole` and `quantity`. `hostnameLengthLimit` applies only to these
  node driver pools.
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
- IPv6 goes at `spec.network.vpc.ipv6`, and existing security groups at `sourceSecurityGroupIds`. The capa
  extension's own form writes `spec.network.ipv6` and `sourceSecurityGroupIDs`; do not copy those.
- Provisioning `Cluster`: `machineSelectorConfig` sets `cloud-provider-name: external` for all machines and
  `disable-cloud-controller: 'true'` for control plane and etcd; `additionalManifest` installs the
  aws-cloud-controller-manager HelmChart.
- `AWSMachineTemplate` defaults: `privateDnsName.hostnameType: resource-name`,
  `insecureSkipSecretsManager: true`, `instanceMetadataOptions.httpTokens: required`, `t3.medium`, a 32 GiB
  gp3 root volume. IAM instance profiles from clusterawsadm: `control-plane.cluster-api-provider-aws.sigs.k8s.io`
  for control plane pools, `nodes.cluster-api-provider-aws.sigs.k8s.io` for others.
- Purchasing: `CapacityBlock` needs `capacityReservationId`; a capacity reservation is accepted with
  OnDemand and CapacityBlock and rejected with Spot.
- Machine `additionalTags` are merged over the cluster's `additionalTags`.
- Ubuntu AMI owner: Canonical, `099720109477`.

## 12. Pitfalls

- `resourceDefaults` missing a resource: its documents are silently absent.
- A boolean in `resources[].overrides` always overrides: each instance starts with the schema default. Use a
  resource variable.
- `int` is not an OpenAPI type for variables; use `integer`. Arrays of integers get a YAML editor.
- Each `template: |-` resource block must be valid YAML on its own. Handlebars inside it is not processed.
- `generateName` on the primary resource breaks "Edit with Template".
- Applying versions of one series in the same second leaves their order undefined.
- Label values allow only `[A-Za-z0-9._-]`, at most 63 characters: write the default-version time in basic
  format, not `2026-10-30T22:10:34Z`.

## 13. Validate before handing over

Offline (node with the repo's `js-yaml`):

1. Parse the Template and every `resources[].template` string.
2. `metadata.name` at most 63 characters; label values valid.
3. String defaults satisfy their `maxLength`, `pattern` and `enum`.
4. Every `target` and `iterate` names a resource; every resource is in `resourceDefaults`; every `overrides`
   entry names a global variable; every `toggled-by` names a boolean variable or sibling field.
5. Every variable a patch reads exists; every variable is read by a patch or a component.
6. Section 8 per section and group. Open each `toboggan.md/docs` URL and confirm the anchor exists.

In a cluster:

7. Apply with `kubectl apply -f`, or POST (PUT when it exists) to `/v1/toboggan.md.templates` for `local`,
   `/k8s/clusters/<id>/v1/toboggan.md.templates` for a downstream cluster. Versions of one series one at a
   time, ~1.1 s apart.
8. Open Create from Template on the target list page. Check the series list, the version list and its
   `(default)` marker, the description, and that no error banner shows.
9. Fill the form; try each select value and each switch at least once; read Review YAML per document.
10. For editable templates: create, then Edit with Template, change a value, save, and confirm the resource
    and the values ConfigMap changed.
11. Do not choose Create on templates that provision infrastructure (EC2, CAPA) unless the resources are
    meant to exist. Review YAML is enough to check the manifest.
