# ui-templates demo: one template family, from engineering base to personal preset

These templates show how a template is passed from hand to hand, each step a new **version** in a **series**:

| scenario | who | series | version | file |
| --- | --- | --- | --- | --- |
| 1. provider-neutral starting point to copy | Rancher UI engineers | `rke2-dev-base` | `0.1.0` | `rke2-dev-base-0.1.0.yaml` |
| (existing release) | Rancher | `rke2-capa` | `1.0.0` | `../rke2-capa.yaml` |
| 2. polished release with guidance | Rancher | `rke2-capa` | `2.0.0` | `rke2-capa-2.0.0.yaml` |
| 3. company policy | HappyCorp platform team | `rke2-capa` | `2.0.0-happycorp` | `rke2-capa-2.0.0-happycorp.yaml` |
| 4. team environments | HappyCorp platform team for the UI/UX team | `rke2-capa` | `2.0.0-happycorp-uiux-dev`, `-staging`, `-prod` | `rke2-capa-2.0.0-happycorp-uiux-*.yaml` |
| 5. personal preset | Conrad, a UI/UX engineer | `rke2-capa` | `2.0.0-happycorp-uiux-dev-conrad` | `rke2-capa-2.0.0-happycorp-uiux-dev-conrad.yaml` |
| 6. new release with one new feature | Rancher | `rke2-capa` | `2.1.0` | `rke2-capa-2.1.0.yaml` |
| 7. company policy on the new release, made the default | HappyCorp platform team | `rke2-capa` | `2.1.0-happycorp` | `rke2-capa-2.1.0-happycorp.yaml` |
| 8. for fun | someone in 1996 | `k3s-aws-simple` | `1.0.0-whatever` | `k3s-aws-simple-1.0.0-whatever.yaml` |
| 9. two more releases | Rancher | `rke2-capa` | `2.2.0`, `2.3.0` | `rke2-capa-2.2.0.yaml`, `rke2-capa-2.3.0.yaml` |
| 10. company policy merged onto each release, each made the default | HappyCorp platform team | `rke2-capa` | `2.2.0-happycorp`, `2.3.0-happycorp` | `rke2-capa-2.2.0-happycorp.yaml`, `rke2-capa-2.3.0-happycorp.yaml` |

`rke2-dev-base` is its own series because it is not a release of `rke2-capa`: it is what `rke2-capa` was copied
from. Scenarios 2 to 7 share the `rke2-capa` series so the version dropdown shows the whole chain, from Rancher's
release to one person's preset. Each derived file differs from its parent only where that person changed something,
so `diff` between two files shows exactly what the admin or user did (the command is in each file's header).

Each version's description (its `field.cattle.io/description` annotation) appears under the series and version
dropdowns and says what that version is for.

## Which version a series opens on

When a series is chosen, the form selects the version whose `toboggan.md/default-version` label holds the latest
time. The value is a UTC time in ISO 8601 basic format, as a quoted string: `'20261031T093000Z'`; a date alone,
`'20261019'`, means midnight UTC. Versions without the label are ignored. Only when no version of the series has the
label does the form select the newest version by creation time. The Version dropdown shows the selected default as
`<version> (default)`. Four files in this folder carry the label:

| version | label | meaning |
| --- | --- | --- |
| `2.0.0-happycorp` | `'20261019'` | the HappyCorp platform team made its policy version the default on 19 October 2026 |
| `2.1.0-happycorp` | `'20261031T093000Z'` | the platform team replaced it with its port of 2.1.0 on 31 October 2026, 09:30 UTC |
| `2.2.0-happycorp` | `'20261116T090000Z'` | its port of 2.2.0, the default from 16 November 2026, 09:00 UTC |
| `2.3.0-happycorp` | `'20261130T090000Z'` | its port of 2.3.0, the default from 30 November 2026, 09:00 UTC |

Rancher's releases carry no label, so applying a new Rancher release does not change what the series opens on. Older
labels stay as a record of when each version became the default; the latest label wins. To return to
2.0.0-happycorp, label it again with the current time.

## Before you start

- A Rancher with the ui-templates, template-aws-formatters and capa extensions, built with the series and object
  list features.
- For the `rke2-capa` versions to create anything: Rancher Turtles with the CAPA provider, an AWS cloud credential,
  and the AWS resources in [AWS-RESOURCES.md](AWS-RESOURCES.md). Without them every form still opens and every
  Review YAML works; the AWS pickers show errors or empty lists.
- Nothing in this folder has been applied to a cluster or clicked through in a browser. See "Not verified" at the end.

## Apply

All templates go into the `default` namespace of the **local** cluster (they create Cluster Management resources).
The Version dropdown lists versions newest first by creation time, which has one-second resolution, so apply them
one at a time in this order. Creation time does not decide what `rke2-capa` opens on: the default-version label
does (see above). It still decides it for `rke2-dev-base` and `k3s-aws-simple`, which have no labels.

```sh
cd example-templates
kubectl apply -f ../pkg/ui-templates/resources/template-crd.yaml
kubectl apply -f k3s-aws-simple.yaml
kubectl apply -f k3s-aws-complex.yaml
kubectl apply -f rke2-capa.yaml
kubectl apply -f demo/rke2-dev-base-0.1.0.yaml
kubectl apply -f demo/rke2-capa-2.0.0.yaml
kubectl apply -f demo/rke2-capa-2.0.0-happycorp.yaml
kubectl apply -f demo/rke2-capa-2.0.0-happycorp-uiux-dev.yaml
kubectl apply -f demo/rke2-capa-2.0.0-happycorp-uiux-staging.yaml
kubectl apply -f demo/rke2-capa-2.0.0-happycorp-uiux-prod.yaml
kubectl apply -f demo/rke2-capa-2.0.0-happycorp-uiux-dev-conrad.yaml
kubectl apply -f demo/rke2-capa-2.1.0.yaml
kubectl apply -f demo/k3s-aws-simple-1.0.0-whatever.yaml
```

`rke2-capa` now opens on 2.0.0-happycorp. Apply the last version during walkthrough step 6, to see it take over
the series:

```sh
kubectl apply -f demo/rke2-capa-2.1.0-happycorp.yaml
```

Apply the two later releases and their HappyCorp versions during walkthrough step 9, in this order. `rke2-capa` then
opens on 2.3.0-happycorp:

```sh
kubectl apply -f demo/rke2-capa-2.2.0.yaml
kubectl apply -f demo/rke2-capa-2.2.0-happycorp.yaml
kubectl apply -f demo/rke2-capa-2.3.0.yaml
kubectl apply -f demo/rke2-capa-2.3.0-happycorp.yaml
```

`kubectl apply -f demo/` also works. `rke2-capa` then opens on 2.3.0-happycorp, whatever the order, but templates
created in the same second have no defined order in the Version dropdown.

Each `rke2-capa` version names the version it was made from in the `toboggan.md/parent` label: 2.0.0 names
`rke2-capa` (1.0.0), 2.1.0 to 2.3.0 the release before, 2.0.0-happycorp names 2.0.0, the uiux versions name
2.0.0-happycorp, and uiux-dev-conrad names uiux-dev. Each later HappyCorp version is the HappyCorp version before it
merged with a Rancher release, so it names that release in `toboggan.md/merge-parent`: 2.1.0-happycorp names
2.0.0-happycorp and `rke2-capa-2-1-0`, 2.2.0-happycorp names 2.1.0-happycorp and `rke2-capa-2-2-0`, 2.3.0-happycorp
names 2.2.0-happycorp and `rke2-capa-2-3-0`. Edit on a template uses these labels to choose the common base.
Labels are not part of the immutable spec, so `kubectl apply` of a file whose only change is a label updates a
template already applied.

## Walkthrough

Open **Cluster Management > Clusters** and choose **Create from Template**. Every step below uses that form:
pick the series, then the version, read the description under the dropdowns, then look at the points listed.
Review YAML shows what Create would apply; you do not need to choose Create anywhere in this walkthrough.

### 1. `rke2-dev-base` 0.1.0: the engineers' base

- Sections Cluster, Basics, Networking, Advanced and Cluster Membership. There are no machine pool sections and
  no cloud credential: this version creates an RKE2 **custom** cluster.
- Advanced > **Agent Environment Variables** is a list of objects. Choose Add item: a collapsible section titled
  "Agent Environment Variables 1" appears. Type `HTTP_PROXY` as the name and the title changes to `HTTP_PROXY`
  (the `toboggan.md/item-label: '{{item.name}}'` annotation); clear it and the title falls back to the label and
  position. Name and value sit two to a row (`toboggan.md/compact`).
- Advanced > etcd Snapshots: a switch with two inset inputs that only show while it is on.
- Review YAML: a single `Cluster` document, no `machinePools`, no `cloudCredentialSecretName`. Create would give
  a cluster with a registration command.
- Open the YAML file: lines starting `# PROVIDER:` mark where a provider template adds its credential, its
  infrastructure resource and its machine pools. The table at the end of this README maps them.

### 2. `rke2-capa` 1.0.0, then 2.0.0: Rancher's release, then the guided release

Open `rke2-capa` 1.0.0 first, then switch the version dropdown to 2.0.0 and compare.

- **Banners.** Warning banners above inputs whose choice cannot be undone or blocks provisioning: AWS Cluster
  Static Identity, Cluster CIDR, Region, Capacity Reservation ID in each machine pool, the KMS key (turn on
  "Encrypt the root volume"), and an error banner on the control plane security group override (turn on
  "Use an existing VPC").
- **Registries** (new section). Add a Registry Mirror, fill `docker.io` and an endpoint, then inside it add a
  **Rewrite Rule**: a list inside a list item, with its own add and remove buttons and titles such as
  `^library/(.*) to dockerhub/library/$1`. In Registry Authentication and TLS, the Authenticate and Use a client
  certificate switches inside an item show their secret fields; the authentication secret has a warning banner.
- **Machine Pool > Node Labels and Taints** (new). Add a taint and leave the key empty: the title is "Taints 1".
  Type a key: the title becomes `key=value:NoSchedule`. Key and effect are required (the item schema's `required`).
- **Machine Configuration > Additional Volumes** now has IOPS, throughput and an Encrypt switch that shows a KMS
  key field; fields are two to a row. Network Security rules are titled from the description, or from protocol and
  ports when there is no description.
- **Hide optional fields**: switch it on. Required inputs you have already filled are hidden as well, and an input
  with an error stays visible until it is fixed (try an invalid Cluster CIDR first).
- Review YAML: with a mirror, a rewrite and a taint added, look at `spec.rkeConfig.registries` and
  `spec.rkeConfig.machinePools[].taints` in the `Cluster` document.

### 3. `rke2-capa` 2.0.0-happycorp: company policy

Run `diff demo/rke2-capa-2.0.0.yaml demo/rke2-capa-2.0.0-happycorp.yaml` alongside.

- **Removed, value hard-coded:** VPC CIDR, IPv6, "Use an existing VPC" (always on), the four security group
  overrides, SSH key name (always the `happycorp-breakglass` key pair), public IP per pool, instance metadata tokens and
  hop limit (IMDSv2 required, hop limit 2), Skip Secrets Manager, root volume type (gp3) and both encryption
  choices (always encrypted with the HappyCorp KMS key).
- **Restricted:** Region is a two-value select instead of the AWS region picker; Instance Type lists only m7i, c7i
  and r7i sizes instead of the instance type picker; Container Network offers Calico or Cilium; pod security
  defaults to rancher-restricted with no None; data volumes are gp3 or io2.
- **Added:** Cost Centre is required. Type `4021` (error), then `CC-4021`.
- **Default:** the `toboggan.md/default-version: '20261019'` label. Until 2.1.0-happycorp is applied, choosing
  `rke2-capa` opens this version, and the Version dropdown shows `2.0.0-happycorp (default)`.
- Review YAML, then change Region to us-west-2 and review again: every `encryptionKey` follows the region
  (a multi-region KMS key and its replica). `additionalTags` always ends with `happycorp:cost-centre` and
  `happycorp:managed-by`; adding a tag with one of those keys has no effect. `registries.mirrors` always has
  `docker.io`.

### 4. `rke2-capa` 2.0.0-happycorp-uiux-dev, -staging, -prod: team environments

Open the three versions one after another; each starts with different machine pools.

- All three: Cluster Name must start with `uiux-<env>-`; Cost Centre is gone (always CC-4021, plus
  `happycorp:team` and `happycorp:environment` tags); Region and VPC are selects with a single value (they stay variables
  because the AMI and security group pickers read them by name); the cluster subnets are gone (always the three
  UI/UX subnets); a pool's Subnet is a select of those three subnets, named by zone in its help text.
- **dev:** one machine with every role and a pool of two **spot** workers, labelled and tainted for interruptible
  workloads. Instance types m7i.large and c7i.large only; at most 4 pools and 3 machines per pool.
- **staging:** a pool of three control plane and etcd machines, whose Override global values block sets a smaller
  instance type, and a pool of two on-demand workers.
- **prod:** one control plane pool per availability zone (cp-a, cp-b, cp-c), each with one machine, a fixed subnet
  and its own **capacity reservation**, plus a worker pool. Remove is disabled at four pools (`min: 4`). Market
  Type has only OnDemand and Spot Max Price is gone. Machine Count carries a warning banner. Pod security, project
  network isolation and etcd snapshots can no longer be turned off.
- Run `diff demo/rke2-capa-2.0.0-happycorp.yaml demo/rke2-capa-2.0.0-happycorp-uiux-prod.yaml`. The removed
  `labels` block is the default-version label: a version saved from another never inherits it.

### 5. `rke2-capa` 2.0.0-happycorp-uiux-dev-conrad: personal preset

- Everything Conrad always types is already filled: cluster name, description, Cilium with ingress-nginx, a TLS
  name, a ghcr.io mirror with a rewrite rule (a list default with a nested list), owner and expiry tags, a VPN
  ingress rule to the NodePorts, c7i.large machines with a 100 GiB data volume, and three tainted spot workers.
  The cloud credential is the only input left; identity, Kubernetes version and AMI fill themselves from it.
- Every input is still editable and every HappyCorp and UI/UX rule still applies:
  `diff demo/rke2-capa-2.0.0-happycorp-uiux-dev.yaml demo/rke2-capa-2.0.0-happycorp-uiux-dev-conrad.yaml` shows
  only `default:` values and pool values.

### 6. `rke2-capa` 2.1.0, then 2.1.0-happycorp: a new release, and the default version

Before applying 2.1.0-happycorp:

- Choose `rke2-capa`. The form opens on 2.0.0-happycorp, not on 2.1.0, although 2.1.0 is the newest version and is
  listed first: 2.0.0-happycorp has a default-version label and 2.1.0 has none. The dropdown shows
  `2.0.0-happycorp (default)`.
- Switch to 2.1.0. Advanced has a new group, **etcd Snapshot Upload to S3**. It starts open although its switch is
  off, because Bucket is required and has no default. Turn on "Upload snapshots to S3": Bucket (with a warning
  banner), Folder, Bucket Region and Snapshots Kept in S3 appear inset under the switch. Type `Etcd_Backups` in
  Bucket (error), then `uiux-etcd-snapshots`. The "Learn more" link opens the "S3 Backup Target" section of
  Rancher's "Backing up a Cluster" page.
- Review YAML: `spec.rkeConfig.etcd.s3` in the `Cluster` document has `bucket`, `folder` (the cluster name),
  `region` (the Region from CAPI Cluster Configuration) and `cloudCredentialName` (the credential chosen under
  Cluster). Fill Folder, Bucket Region and Snapshots Kept in S3 and review again: they replace the fallbacks and add
  `retention`. Turn the switch off: `s3` is `null`, although the hidden inputs keep their values.
- `diff demo/rke2-capa-2.0.0.yaml demo/rke2-capa-2.1.0.yaml` shows one patch and five variables, apart from the
  header, name, version and description.

How HappyCorp adopts 2.1.0:

- **Save as a new version** cannot port the policy: it changes defaults, not patches or the inputs offered. The
  platform team applies the changes from `diff rke2-capa-2.0.0.yaml rke2-capa-2.0.0-happycorp.yaml` to a copy of
  `rke2-capa-2.1.0.yaml` (only the header conflicts), names the result 2.1.0-happycorp and sets its
  `happycorp:managed-by` tag to the new version.
- It adds the default-version label with the time of the change. For a template already applied, the same is done
  with:

  ```sh
  kubectl label templates.toboggan.md -n default rke2-capa-2-1-0-happycorp \
    toboggan.md/default-version=$(date -u +%Y%m%dT%H%M%SZ) --overwrite
  ```
- Apply it (the command under "Apply" above) and reload the form. Choosing `rke2-capa` now opens 2.1.0-happycorp,
  shown as `2.1.0-happycorp (default)`. 2.0.0-happycorp keeps its older label and is listed without "(default)";
  `kubectl get templates.toboggan.md -n default -L toboggan.md/default-version` shows both labels.
- `diff demo/rke2-capa-2.1.0.yaml demo/rke2-capa-2.1.0-happycorp.yaml` shows the same changes as
  `diff demo/rke2-capa-2.0.0.yaml demo/rke2-capa-2.0.0-happycorp.yaml`, except the header, name, version,
  description, `happycorp:managed-by` value and label time. The S3 group is not restricted by HappyCorp policy; its
  Bucket Region fallback follows HappyCorp's two-value Region select.
- The UI/UX versions and Conrad's preset are still copies of 2.0.0-happycorp and have no S3 group. They get it when
  they are merged with a later HappyCorp version (step 9).

### 7. `k3s-aws-simple` 1.0.0-whatever

Pick `k3s-aws-simple`, read the 1.0.0 description, then switch to 1.0.0-whatever. Same form, same YAML,
different attitude.

### 8. Editing a cluster with its template, and saving a new version

- **Create** stores the form values in a ConfigMap and annotates the created resources with the template
  (`toboggan.md/template: default/<template name>`) and with that ConfigMap (`toboggan.md/template-values`).
  The ConfigMap goes in the namespace of the first created resource of the type the form was opened for, and is
  named `<kind>-<name>-template-values`: for Conrad's preset, `fleet-default/cluster-uiux-dev-conrad-template-values`.
  The Review YAML page names that ConfigMap. In the cluster list, the row action **Edit with Template** opens the
  same form with those values, so the cluster can be changed in the form instead of in YAML.
- **Save as a new version** asks for a version string and saves the open template, with the current form values
  as variable defaults and the current machine pools as `resourceDefaults`, as a new version of the same series.
  That is how Conrad's preset would be made in practice: open uiux-dev, fill it in, save as
  `2.0.0-happycorp-uiux-dev-conrad`.
- The new version does not change what the series opens on unless **Make this the default version** is ticked.
  Ticked, the copy gets a `toboggan.md/default-version` label with the current time, later than every existing
  label, so the series opens on it for every user of that Rancher. Unticked, the copy has no label: it never
  inherits the label of the version it was saved from. Conrad's preset was saved unticked, so `rke2-capa` still
  opens on the HappyCorp version for everyone, and Conrad picks his preset from the dropdown.

### 9. `rke2-capa` 2.2.0-happycorp and 2.3.0-happycorp: the policy merged onto every release

Apply the four files listed last under "Apply" first. The HappyCorp platform team has merged its policy onto three
Rancher releases, each time starting from its previous version:

| version | `toboggan.md/parent` | `toboggan.md/merge-parent` | common base of that merge | conflict rows |
| --- | --- | --- | --- | --- |
| 2.1.0-happycorp | 2.0.0-happycorp | 2.1.0 | 2.0.0 | 0 |
| 2.2.0-happycorp | 2.1.0-happycorp | 2.2.0 | 2.1.0 | 8 |
| 2.3.0-happycorp | 2.2.0-happycorp | 2.3.0 | 2.2.0 | 5 |

- Choose `rke2-capa`: the form opens on 2.3.0-happycorp, shown as `2.3.0-happycorp (default)`.
- The header of each file lists the conflicts of its merge and how each was resolved.
  `diff demo/rke2-capa-2.3.0.yaml demo/rke2-capa-2.3.0-happycorp.yaml` shows the policy, as in every earlier version,
  plus those resolutions.
- Edit on 2.1.0-happycorp with Merge with 2.2.0 shows the 8 conflicts resolved in the header of
  `rke2-capa-2.2.0-happycorp.yaml`. 2.2.0 also adds two per-pool encryption variables without a conflict,
  `machinePool/encryptRootVolume` and `machinePool/rootVolumeEncryptionKey`; the policy leaves them out, so pick Yours.

Nothing below is saved until Save version is chosen.

**Merge 2.2.0-happycorp with 2.3.0 again.** Open Edit on 2.2.0-happycorp.

- Merge with is prefilled with 2.3.0-happycorp, the series default. 2.2.0-happycorp is one of its parents, so Common
  base is 2.2.0-happycorp itself. Choose Merge with 2.3.0: Common base changes to 2.2.0, the nearest version both were
  made from.
- The diagram: Rancher's 2.0.0, 2.1.0 and 2.2.0 in the middle row, ending in the new version; 2.0.0-happycorp to
  2.2.0-happycorp below, each joined by a line from the release it was merged with; 2.3.0 above.
- Five rows conflict. To get the result in `rke2-capa-2.3.0-happycorp.yaml`:
  - `region`, definition and default: Yours. 2.3.0 drops the default so that the cloud credential's region is used;
    HappyCorp keeps its two-region select.
  - `additionalControlPlaneIngressRules` and `additionalNodeIngressRules`, definitions: Theirs, for the source role
    switches. Then, in the YAML, remove "Not applied when the ... security group is overridden." from the description
    and change the description of `sourceSecurityGroupIds` to "Existing security groups in the cluster's VPC allowed
    to connect."
  - patches `awsCluster:spec.network.additionalControlPlaneIngressRules` and
    `awsCluster:spec.network.additionalNodeIngressRules`: Theirs. Then, in the YAML, delete the
    `{{#unless variables.useExistingVpc}}` line and the lines from `{{else unless ...}}` to `{{/unless}}`: HappyCorp
    clusters always use an existing VPC and cannot override security groups, so the rules are always added.
- Two rows without a conflict still need a change:
  - patch `awsCluster:spec.network.cni.cniIngressRules` changed in 2.3.0 only, so Theirs is taken. 2.3.0 wraps the
    rules in conditions on `useExistingVpc`, `sgOverrideNode` and `sgOverrideControlPlane`, which the policy removed.
    Pick Yours.
  - patch `awsCluster:spec.additionalTags` changed in yours only: in the YAML, change the `happycorp:managed-by` value
    to `rancher-template/rke2-capa-2.3.0-happycorp`.
- With these picks and edits, a saved version equals `rke2-capa-2.3.0-happycorp.yaml` in variables, resources,
  patches and resource defaults, in the same order.

**Bring the UI/UX dev version up to date.** Open Edit on 2.0.0-happycorp-uiux-dev.

- Merge with is prefilled with 2.3.0-happycorp. Common base is 2.0.0-happycorp, the version uiux-dev was made from,
  three HappyCorp versions back.
- The diagram has ten versions. Above: Rancher's 2.1.0 to 2.3.0 and, over them, 2.1.0-happycorp to 2.3.0-happycorp,
  each joined by a line from the release it was merged with. Middle: 2.0.0, 2.0.0-happycorp and the new version.
  Below: uiux-dev.
- Everything Rancher and HappyCorp added since 2.0.0-happycorp is taken from theirs without a conflict: S3 snapshot
  upload, upgrade and drain options, component arguments, data directories, cluster labels and annotations, chart
  values, agent customization, the editable additional manifest and machine selector config, and the ingress rule
  switches.
- Three rows conflict:
  - `etcdSnapshotCron`, definition: UI/UX changed the description to every 6 hours, 2.2.0 added a pattern. Theirs,
    then change 5 to 6 in the description. The default, every 6 hours, changed in yours only and is kept.
  - resource `machinePool`: UI/UX set `max: 4`, HappyCorp added `nonRootVolumes` and `machineTags` to the overrides.
    Theirs, then set `max: 4`.
  - patch `awsCluster:spec.additionalTags`: Yours. Theirs reads `variables.costCentre`, which UI/UX removed (its cost
    centre is always CC-4021), so the tag would be written as `null`. Then change the `happycorp:managed-by` value to
    the new version's name.

## Copying `rke2-dev-base` into a provider template

Each row is a `# PROVIDER:` marker in `rke2-dev-base-0.1.0.yaml` and what the two finished templates put there.

| base section or marker | `rke2-capa.yaml` (CAPA) | `k3s-aws-complex.yaml` (K3s, EC2 node driver) |
| --- | --- | --- |
| Cluster: credential | adds `cloudCredential` (TemplateCloudCredentialAws) and `identity` (TemplateCapaIdentity), and the `spec.cloudCredentialSecretName` patch | adds `cloudCredential` and the `spec.cloudCredentialSecretName` patch |
| Cluster: `description` | not present | not present |
| Basics: version | `rke2Version` with TemplateCapaKubernetesVersion, as in the base | `k3sVersion` with TemplateK3sVersion |
| Basics: `cni` | same list without `none`; adds a `spec.network.cni.cniIngressRules` patch on the AWSCluster that opens each CNI's ports | removed: K3s ships flannel |
| Basics: System Services | same (`rke2-coredns`, `rke2-metrics-server`, `ingressController`) | K3s names in `disable` (coredns, servicelb, traefik, local-storage, metrics-server) and a checkbox per service; adds `secretsEncryption` to Security |
| Networking: Hostnames (`truncateHostnames`) | removed with its patch; `tlsSan` becomes an ungrouped Networking input | kept |
| Networking: stack preference | same | same, plus `flannelIpv6Masq` |
| Advanced (agent env vars, etcd snapshots) | not in 1.0.0; in this folder's 2.0.0 | not present |
| resource `cluster` template: `machineGlobalConfig` | same keys | K3s keys (`disable-cloud-controller`, `secrets-encryption`, ...) |
| resource `cluster` template: `machineSelectorConfig` | three entries: `cloud-provider-name: external` for all, `disable-cloud-controller: 'true'` for control plane and for etcd | one entry with `selinux` and `docker` off |
| resource `cluster` template: `additionalManifest` | HelmChart for the AWS cloud controller manager | none |
| resource `cluster` template: `infrastructureRef` | AWSCluster reference, plus the `spec.rkeConfig.infrastructureRef.name` patch | none |
| infrastructure resource | `awsCluster` (AWSCluster), first in `resourceDefaults`, with region, VPC, subnet, security group and ingress rule patches | none |
| machine pool resource | `machinePool`, k8s-type `infrastructure.cluster.x-k8s.io.awsmachinetemplate`, pool variables, overrides for instance type, AMI, profile, SSH key, root volume | `machinePool`, k8s-type `rke-machine-config.cattle.io.amazonec2config`, pool variables, overrides for instance type, root size, profile |
| machine pool iterate patch | `machineConfigRef` kind `AWSMachineTemplate` with `apiVersion` | `machineConfigRef` kind `Amazonec2Config` |
| infrastructure variables | sections CAPI Cluster Configuration, Network Security, Machine Configuration | section Machine Configuration (region, zone, VPC/subnet, instance, IPv6) |

## Not verified

- No template here has been applied or opened in a browser. The object list, series and edit features were
  being written in the extension at the same time; the YAML was checked against the code in the working tree
  at that time and against an offline renderer of the patches.
- The names "Edit with Template", "Save as a new version", "Make this the default version" and
  `<version> (default)` are taken from the extension's `en-us.yaml` in the working tree, not from a running form.
- Which version `rke2-capa` opens on was checked by running the extension's `defaultVersion`
  (`utils/template-series.js`) on these files with creation times one second apart in the apply order above.
  Whether the form lists a template applied while it is open, without a reload, was not checked.
- 2.2.0-happycorp and 2.3.0-happycorp were checked offline with the extension's `utils/template-merge.js`: the
  common bases and conflict rows in step 9, that the picks and edits listed there give each file in the same order,
  that no patch reads a variable the version does not define, and that every patch renders to YAML. They have not been
  applied or opened in the merge view.
- The `spec.rkeConfig.etcd.s3` fields were checked against `ETCDSnapshotS3` in the Rancher repository
  (`pkg/apis/management.cattle.io/v3/k3s_base_types.go`) and against how Rancher reads the credential
  (`pkg/capr/planner/s3args.go`). No snapshot has been uploaded.
