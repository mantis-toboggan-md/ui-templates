## Getting started
Apply the template CRD from /pkg/ui-templates/resources/template-crd.yaml to whatever cluster you wish to use templates within. Example templates are defined in ./example-templates. Template CRs must be defined within the cluster using them - eg, these provisioning examples must be added to the local cluster; the configmap example may be added to any cluster that the template crd has beed added to.




#### Template Variable Annotations
ui-templates supports a small collection of annotations that may be applied to variables to improve their display.


|  Name | Description|
| --- | --- |
| `toboggan.md/section` | Add variables to an expandable section. Sections appear in the order their first variable is defined, above the sections for resources such as machine pools. Variables without this annotation go in a `General` section.|
| `toboggan.md/group` | Group variables within a section. Groups within groups are not supported.|
| `toboggan.md/highlight` | Use a value of `warning` or `error` to show the variable's description in a warning or error banner above the input.|
| `toboggan.md/label` | Add a label to your variable. Alternatively, name your variable one of the keys listed under `capi.variables` in ./pkg/capi/en-us.yaml|
| `toboggan.md/docs` | Add a "Learn more" link after the variable's description. Must be an http or https URL.|
| `toboggan.md/toggled-by` | Tell the UI that this variable should only be shown when other variables are truthy. This is a comma-separated list of variable names. Boolean type variables that appear in another variable's toggled-by annotation will be rendered as toggle switches instead of checkboxes. It is the responsibility of the clusterclass author to group toggled variables near their toggle.|
| `toboggan.md/type` | The value of this annotation should be a kubernetes resource type eg `infrastructure.cluster.x-k8s.io.azureclusteridentity` Tell the UI that this variable should be a reference to some kubernetes resource in the current cluster. The UI will automatically search for all instances of this resource type and provide the user a dropdown to select one, or manually enter a name if they do not have permission to view the resource but know its there. This annotation may only be used with object type variables that specify a name key and, if the resource is namespaced, a namespace key.|
| `toboggan.md/component` | Load a custom Dashboard input component for this variable. If a component matching this annotation cannot be found, the UI will default to loading a generic dashboard input component based of the variable's type.
| `toboggan.md/widest` | Used in conjunction with the component annotation to allow custom components to use the full width of the form. Other single inputs use half the width.|
A variable's `schema.openAPIV3Schema.description` is shown as help text above its input, or under the label of a checkbox.

#### Patch templates
Patch `template` values are [Handlebars](https://handlebarsjs.com/) templates. The result is parsed as YAML before it is set at `path`.

| Value | Description |
| --- | --- |
| `variables.<name>` | The variable's value. On a resource, resource variables and overrides replace global values of the same name. An override left empty uses the global value. |
| `iterate.resource`, `iterate.overrides`, `iterate.index` | Set when the patch has `iterate`: the iterated resource, its variable values and its position. |
| `instance.index` | The position of the patched resource among the resources of its name. Use it to give resources unique names without asking for one. |
| `{{#if (eq a b)}}` | Helper: true when `a` and `b` are equal. Use it to map a select value to another output value. |
| `{{{json value}}}` | Helper: writes the value as JSON, which is valid YAML. Use it for arrays, objects and multi-line strings. Use three braces so Handlebars does not escape the quotes. |

#### Example templates
| File | Description |
| --- | --- |
| `k3s-aws-simple.yaml` | K3s on Amazon EC2 with defaults. Asks for the cluster name, cloud credential, region, and for each machine pool a size and its roles. Machines use the region's default VPC. |
| `k3s-aws-complex.yaml` | K3s on Amazon EC2 with the Basics and Networking options of the cluster form, and the basic options of the EC2 machine configuration. Instance type, root disk size and IAM instance profile can be overridden per machine pool. |
| `rke2-capa.yaml` | RKE2 on AWS through Cluster API Provider AWS (CAPA), creating an `AWSCluster`, one `AWSMachineTemplate` per machine pool and the provisioning cluster. Needs Rancher Turtles with the AWS provider, and the capa extension for its `TemplateCapa*` components. |
