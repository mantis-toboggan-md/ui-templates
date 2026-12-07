## Getting started
Apply the template CRD from /pkg/ui-templates/resources/template-crd.yaml to whatever cluster you wish to use templates within. Example templates are defined in ./example-templates. Template CRs must be defined within the cluster using them - eg, these provisioning examples must be added to the local cluster; the configmap example may be added to any cluster that the template crd has beed added to.




#### Template Variable Annotations
ui-templates supports a small collection of annotations that may be applied to variables to improve their display.


|  Name | Description|
| --- | --- |
| `toboggan.md/section` | Add variables to an expandable section. Sections appear in the order their first variable is defined, above the sections for resources such as machine pools. Variables without this annotation go in a `General` section.|
| `toboggan.md/group` | Group variables within a section. Groups within groups are not supported. A group starts collapsed unless it has a required variable without a default.|
| `toboggan.md/highlight` | Use a value of `warning` or `error` to show the variable's description in a warning or error banner above the input.|
| `toboggan.md/label` | Add a label to your variable. Alternatively, name your variable one of the keys listed under `capi.variables` in ./pkg/capi/en-us.yaml|
| `toboggan.md/docs` | Add a "Learn more" link after the variable's description. Must be an http or https URL.|
| `toboggan.md/toggled-by` | Tell the UI that this variable should only be shown when other variables are truthy. This is a comma-separated list of variable names. Boolean type variables that appear in another variable's toggled-by annotation will be rendered as toggle switches instead of checkboxes. It is the responsibility of the clusterclass author to group toggled variables near their toggle.|
| `toboggan.md/type` | The value of this annotation should be a kubernetes resource type eg `infrastructure.cluster.x-k8s.io.azureclusteridentity` Tell the UI that this variable should be a reference to some kubernetes resource in the current cluster. The UI will automatically search for all instances of this resource type and provide the user a dropdown to select one, or manually enter a name if they do not have permission to view the resource but know its there. This annotation may only be used with object type variables that specify a name key and, if the resource is namespaced, a namespace key.|
| `toboggan.md/component` | Load a custom Dashboard input component for this variable. If a component matching this annotation cannot be found, the UI will default to loading a generic dashboard input component based of the variable's type.
| `toboggan.md/widest` | Used in conjunction with the component annotation to allow custom components to use the full width of the form. Other single inputs use half the width.|
| `toboggan.md/item-label` | On an array of objects: a Handlebars expression for the title of each item, with `item` (the item) and `index` (1-based). An empty result falls back to "&lt;label&gt; &lt;index&gt;". |
| `toboggan.md/item-order` | On an array of objects: comma-separated field names, the order item fields are shown in. Needed because the API server returns `properties` keys sorted. Unlisted fields follow by name. |
| `toboggan.md/compact` | On an array of objects: show the single inputs of each item two to a row. Lists, YAML and `widest` inputs still use the full width. |
A variable's `schema.openAPIV3Schema.description` is shown as help text below its input, under the label of a checkbox, or, for lists, key/value lists and arrays of objects, first inside the section that holds the list. Each of those lists is shown in a collapsible section titled with the variable's label, which starts open only when the variable is required, has no default and is empty. A `toboggan.md/highlight` banner stays above the input.

#### Arrays of objects
An array variable whose `items` is an object with `properties` is edited as a list of sections, one per item, with add and remove buttons that respect `minItems` and `maxItems`. Each field of an item is shown like a variable:
- the field's `description` is its help text, and the item schema's `required` list marks required fields
- a field may carry `metadata.annotations` with the same keys a variable uses, including `toboggan.md/toggled-by` naming sibling fields, and the list annotations above for a nested array of objects
- new items start with the field defaults; emptied fields are left out of the item; integer and number fields are stored as numbers

Every collapsible section starts collapsed: top-level sections, resource sections such as Machine Pools, groups, list sections, list items, resource instances such as each machine pool, and the "Override global values" block. A section starts open only if it was added with an add button or holds a required input without a default; a top-level section counts the inputs of its groups, and a resource section opens when one of its instances does. The Template section is not collapsible. A required input hidden by a `toboggan.md/toggled-by` switch that is off does not count. Empty defaults (`''`, `null`, `[]`) are no default, for this rule and for validation: a required variable with `default: ''` must still be filled. Defaults are the schema `default`, the items of a list variable's `default`, and `resourceDefaults` values. Booleans always have a value, so they never keep a section open. Whether a section starts open is decided when it is first shown, so it does not close while it is filled in.

#### Series and versions
`spec.series` groups templates as versions of one template, and `spec.version` names the version. The form's Template select lists series and the Version select lists the templates of the selected series, newest first. The version's `field.cattle.io/description` annotation is shown under the selects. A template without a series is a series of its own. **Save as a new version** saves the current values as the defaults of a new template in the same series.

The label `toboggan.md/default-version` marks a version as the default of its series. Its value is the UTC time the version became the default, in ISO 8601 basic format, for example `'20261030T221034Z'` (label values cannot contain `:`); a date alone, `'20261030'`, is midnight UTC. Choosing a series selects the version with the latest label time, and the Version select marks it `(default)`. Without labels, the newest version is selected. Earlier labels are kept, so the latest time wins. The **Make this the default version** checkbox in the Save as a new version dialog writes the label with the current time; a saved version never keeps the label of the version it was copied from.

#### Editing resources created from a template
Resources created from a template are annotated with `toboggan.md/template` (the template's namespace/name) and `toboggan.md/template-values` (a ConfigMap). The ConfigMap holds the form values and is created next to the resource type the form was opened for, or the first namespaced resource, or in `default`. **Edit with Template** in a resource's action menu reopens the form with those values. Users need permission to create ConfigMaps in that namespace; without it the resources are still created, with a warning. Saving an edit updates the resources that exist and creates new ones; resources removed from the form are not deleted.

#### Versions are immutable
The `spec` of a template cannot be changed after it is created; the API server rejects the update. Labels and annotations stay editable, so the `toboggan.md/default-version` label can still be moved. **Edit** on a template opens the merge view, which saves the result as a new version. To change a template file that is already applied, delete the template and create it again.

#### Merging versions
**Edit** on a template opens a 3-way merge of versions of its series: **Yours** is the opened version, **Merge with** another version, and **Common base** the version both were made from. Each version names the versions it was made from in two labels, whose values are template names in the same namespace: `toboggan.md/parent` (the version it was saved from) and `toboggan.md/merge-parent` (the version merged in, set only by a merge). **Merge with** is prefilled with the series default, leaving out yours and the versions yours was made from. **Common base** follows it: the nearest version both were made from, found through the parent labels, as `git merge-base` finds it. Without a shared parent, the base is the version whose version string plus `-` starts yours' (`2.0.0` for `2.0.0-happycorp`). A base picked by hand stays when **Merge with** changes. When the other version is one yours was made from, there is nothing to merge. Variables, resource-scoped variables, resources, patches and resource defaults are matched by name and shown as rows. A change made on one side only is taken automatically; **On conflict use** decides the rows both sides changed differently, unless a row's source was picked by hand. A variable present in all three versions has separate picks for its definition and its default. An expanded row shows a preview, the patches that read the variable, a diff and a YAML editor for the row's item. Patches can be moved. A merged default that fails the merged schema is removed. Saving creates a new version with `toboggan.md/parent` set to yours and `toboggan.md/merge-parent` to the other version; **Save as a new version** sets `parent` only, and **Save as a new template** neither. A parent in another namespace, or with a name longer than 63 characters (the limit of a label value), is not recorded. Labels are not part of the immutable spec, so parents can be added to templates already applied with `kubectl label`.

#### Updating a resource to another version
In **Edit with Template**, the **Rebase onto new template** option above the template selects returns the Version select to the applied version and locks it. **Create new template** then opens the same merge, with the applied version with this resource's form values as defaults as yours, the series default as the version to merge with, and the nearest version both were made from as base (the applied version when no shared parent is recorded). **Merge with** can be set to none: the new version is then yours with the changes made in the merge. Saving creates the new version, loads its defaults into the form and shows the review with each generated object compared to the object in the cluster, reduced to the fields the template sets. Objects the applied version created that the new version does not are listed as kept. **Save** then updates the resources, which now point at the new version.

#### Patch templates
Every patch needs a `name`, unique within the template. Keep the same name for the same patch in every version of a series: the merge view matches patches across versions by name. The example templates use `<target>:<path>`, plus `@<iterate>` when the patch has `iterate`.

Patch `template` values are [Handlebars](https://handlebarsjs.com/) templates. The result is parsed as YAML before it is set at `path`.

| Value | Description |
| --- | --- |
| `variables.<name>` | The variable's value. On a resource, resource variables and overrides replace global values of the same name. An override left empty uses the global value. |
| `iterate.resource`, `iterate.overrides`, `iterate.index` | Set when the patch has `iterate`: the iterated resource, its variable values and its position. |
| `instance.index` | The position of the patched resource among the resources of its name. Use it to give resources unique names without asking for one. |
| `{{#if (eq a b)}}` | Helper: true when `a` and `b` are equal. Use it to map a select value to another output value. |
| `{{{json value}}}` | Helper: writes the value as JSON, which is valid YAML. Use it for arrays, objects and multi-line strings. Use three braces so Handlebars does not escape the quotes. |
| `(or a b ...)` | Helper: true when any argument is truthy. An empty array is false, as in `{{#if}}`. Use it to leave out a block when all its fields are empty. |
| `(some list "key" value)` | Helper: true when an item of `list` has `key` equal to `value`. Without `value`, true when an item has a non-empty `key`. |

#### Conditional resources
A resource's `when` is a Handlebars template rendered for each of its instances with the same values as a patch. When the output is empty or `false` the instance is left out of the manifest, before any patch runs. A resource without `variables` or `overrides` has no form section, so `when` with `min: 0` and a `resourceDefaults` entry gives an object the form does not show, for example `when: '{{some variables.ports "serviceType" "NodePort"}}'`. Edit with Template does not delete an object that a changed value leaves out.

#### Example templates
| File | Description |
| --- | --- |
| `k3s-aws-simple.yaml` | K3s on Amazon EC2 with defaults. Asks for the cluster name, cloud credential, region, and for each machine pool a size and its roles. Machines use the region's default VPC. |
| `k3s-aws-complex.yaml` | K3s on Amazon EC2 with the Basics and Networking options of the cluster form, and the basic options of the EC2 machine configuration. Instance type, root disk size and IAM instance profile can be overridden per machine pool. |
| `deployment-with-services.yaml` | A Deployment with one container and ports. A ClusterIP, NodePort or LoadBalancer Service is created for the ports that use each type, with the names and port mapping of the dashboard workload form. |
| `deployment-with-services-1.1.0.yaml` | Version 1.1.0 of the same series: any number of standard, init and sidecar containers, each with environment variables, environment from ConfigMaps and Secrets, ports, volume mounts and resources, and the pod volume types of the dashboard workload form. One new persistent volume claim can be created with the Deployment. |
| `deployment-with-services-1.1.0-log-shipping.yaml` | 1.1.0 with a Fluent Bit sidecar that reads the log files of the standard containers from a shared directory and prints them or forwards them to Fluentd. The default nginx container writes its access and error logs there. Needs Kubernetes 1.29 or later. |
| `rke2-capa.yaml` | RKE2 on AWS through Cluster API Provider AWS (CAPA), creating an `AWSCluster`, one `AWSMachineTemplate` per machine pool and the provisioning cluster. Needs Rancher Turtles with the AWS provider, and the capa extension for its `TemplateCapa*` components. |
