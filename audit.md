# rke2-capa 2.0.0 template vs CAPA extension: audit

2026-10-31

The 2.0.0 template is ahead of the CAPA extension on AWS-side options and validation. It falls behind on RKE2 cluster
options, per-pool machine settings and some AWS pickers. One extension bug was found: ingress rules write
`sourceSecurityGroupIDs`, but the CRD field is `sourceSecurityGroupIds`.

## Scope and method

| Subject | Source | How it was checked |
| --- | --- | --- |
| Template `rke2-capa` 2.0.0 | `example-templates/demo/rke2-capa-2.0.0.yaml` | Read in full. Deployed copy `default/rke2-capa-2-0-0` matches it: 56 variables, 12 pool variables, 58 patches |
| Template form | ui-templates dev server at 127.0.0.1:8005 against shared.ui.rancher.space (v2.16.0) | Opened as nancy-std, defaults read from the DOM, invalid values typed in |
| CAPA extension | `prov-capi-ui-extensions/pkg/capa` | Source read. Create form for `?type=awsmachinetemplate` on shared.ui.rancher.space opened as nancy-std, defaults read, invalid values typed in |
| AWSCluster CRD | `/v1/schemaDefinitions/infrastructure.cluster.x-k8s.io.awscluster` | Field names read from the live schema |

Provenance tags:

- `[src]` read from source
- `[ui]` observed in the browser
- `[crd]` live schema
- `[recall]` from training data, not verified

AWS limits: the credential's IAM user (`nancy-claude`) is denied `kms:ListKeys` and `iam:ListInstanceProfiles`. No
cluster was created, so nothing about provisioning was verified.

The extension copy at `ui-templates/pkg/capa` differs from `prov-capi-ui-extensions/pkg/capa`. For example, it
writes IPv6 to `spec.network.ipv6` instead of `spec.network.vpc.ipv6`. This report treats `prov-capi-ui-extensions`
as the extension. Which build is installed on shared.ui.rancher.space was not checked.

## Field availability

The template exposes 11 options the extension lacks. The extension exposes about 20 RKE2 options and most per-pool
machine settings that the template either hard-codes or makes cluster-wide.

| Area | Only in template | Only in extension |
| --- | --- | --- |
| Machine pool | Node labels, taints (key, value, effect), capacity reservation ID, spot max price as text `[src][ui]` | Per-pool values for every machine setting: KMS key, extra volumes, tags, extra security groups, IMDS tokens, Skip Secrets Manager `[src][ui]` |
| Pool overrides | Template overrides only `instanceType`, `ami`, `iamInstanceProfile`, `sshKeyName`, `rootVolumeSize`, `rootVolumeType` per pool `[src]` | Same fields, all editable per pool |
| Instance | IMDS hop limit (`httpPutResponseHopLimit`) `[src][ui]` | none |
| Volumes | IOPS, throughput, encryption and KMS key for each extra volume `[src]` | none |
| AWSCluster | Machine tags separate from cluster tags `[src]` | none |
| Pickers | Region, VPC, subnets, security groups, AMI, instance type `[ui]` | SSH key pairs (cluster and pool), IAM instance profiles, KMS keys, through `describeKeyPairs`, `listInstanceProfiles` and `listKeys` `[src]`. The template uses free text for all three |
| RKE2 config | Registry mirrors with rewrite rules, registry auth/TLS secrets by name, ingress-nginx as a choice `[src]` | Upgrade strategy and drain options, etcd S3 backups, etcd metrics exposure, Truncate hostnames, Traefik ports, add-on chart values (Calico), Additional Manifest editing, kubelet / controller-manager / API server / scheduler args, machine selector config, data directories, `protect-kernel-defaults`, Cluster Agent and Fleet Agent settings, labels and annotations, cluster appearance `[ui]` |
| Ingress rules | none | Source security group roles as a select limited to node, controlplane, apiserver-lb, lb. The template uses free text `[src]` |

The template hard-codes these values, which the extension lets the user edit `[src]`:

- `upgradeStrategy`: concurrency 1, drain off
- `etcd.s3: null`
- `etcd-expose-metrics: false`
- `protect-kernel-defaults: false`
- `disable-kube-proxy: false`
- `chartValues: {}`
- `additionalManifest`: cloud controller HelmChart only
- `dataDirectories`: empty
- in each pool: `drainBeforeDelete: true`, `unhealthyNodeTimeout: 0m`, `hostnamePrefix: ''`

Both forms expose the same AWSCluster network set: managed vs existing VPC, VPC CIDR, IPv6, subnets, the four
security group overrides, control plane / node / CNI ingress rules, and NAT gateway source `[src]`.

## Default values

Most shared defaults match. The differences are the IAM instance profile, the IMDS hop limit, the pinned RKE2
network values and the region source. The IAM instance profile is the one that matters.

| Setting | Template 2.0.0 | Extension | Note |
| --- | --- | --- | --- |
| IAM instance profile | Empty, which renders `control-plane.cluster-api-provider-aws.sigs.k8s.io` for pools with the control plane role and `nodes.cluster-api-provider-aws.sigs.k8s.io` for the others `[src]` | Empty and required; the picker shows AccessDenied for this credential `[src][ui]` | Template enhancement |
| Cluster CIDR, Service CIDR, Cluster DNS, Cluster Domain, NodePort range | 10.42.0.0/16, 10.43.0.0/16, 10.43.0.10, cluster.local, 30000-32767, always written to `machineGlobalConfig` `[src][ui]` | Empty; RKE2 applies its own defaults `[ui]` | Same effective values `[recall: RKE2 defaults]`. The template pins them in the spec |
| Instance metadata hop limit | 2 `[src][ui]` | Not set; AWS default applies `[src]` | AWS default is 1 without a launch template `[recall]`. With 1, pods cannot reach IMDSv2 |
| Region | us-west-2 schema default `[src][ui]` | Credential default region, else the store default; us-west-2 here `[src][ui]` | The template ignores the credential's default region |
| Node ingress rules | RKE2 supervisor 9345 and etcd 2379-2380 from controlplane and node, always added unless the node SG is overridden `[src]` | Same two rules as editable list entries `[src][ui]` | The template cannot remove them; the extension lets the user delete them |
| Spot max price | Empty; `spotMarketOptions: {}` `[src]` | Same `[src]` | Same |
| SSH key name | `''` on AWSCluster and every AWSMachineTemplate `[src]` | Same `[src]` | Same. An omitted key makes CAPA use a key named `default` (comment in both sources) |
| Container network | calico `[ui]` | calico `[ui]` | Same; CNI ingress rules match per CNI `[src]` |
| AMI | Newest Ubuntu LTS, `ami-08cf17e3856f70154` in us-west-2 `[ui]` | Same AMI `[ui]` | Same |
| Ingress controller | traefik `[ui]` | Traefik, ingress checkbox on `[ui]` | Same |
| PSA template | None `[ui]` | "Default - RKE2 Embedded" `[ui]` | Same |
| Stack preference | dual `[ui]` | Dual `[ui]` | Same |
| etcd snapshots | On, `0 */5 * * *`, keep 5 `[src][ui]` | Same `[ui]` | Same |
| Control plane LB | nlb, internal, TCP health check `[src]` | Same `[src]` | Same |
| Machine | t3.medium, gp3 32 GiB unencrypted, IMDSv2 required, Skip Secrets Manager on, public IP off, OnDemand, `privateDnsName.hostnameType: resource-name` `[src][ui]` | Same `[src][ui]` | Same |
| Pool | `pool1`, count 1, etcd + control plane + worker `[src][ui]` | Same `[ui]` | Same |

## Validation

The template flagged 12 of 14 invalid inputs. The extension form flagged 1 of the 11 it has fields for. The same
values were typed into both forms as nancy-std, and the inputs were blurred `[ui]`.

The template shows each error as a `labeled-tooltip error` icon on the input. The extension showed no inline error
except the cron message. Its Create button was already disabled because Cluster Name and IAM Instance Profile were
empty.

| Input (value typed) | Template | Extension | Template rule `[src]` |
| --- | --- | --- | --- |
| Cluster Name (`Bad_Name!`) | Error | Not tested; the core form handles it | pattern RFC 1123, maxLength 63 |
| Cluster CIDR (`foo`) | Error | Accepted | `format: cidr` |
| Service CIDR (`bar`) | Error | Accepted | `format: cidr` |
| Cluster DNS (`999.1.1.1`) | Error | Accepted | `format: ipv4` |
| NodePort range (`abc`) | Accepted | Accepted | none |
| Snapshot cron (`bad cron`) | Accepted | "Invalid cron schedule" | none |
| Snapshot retention (`-3`) | Error | Accepted | minimum 1 |
| VPC CIDR (`10.0.0.0/33`) | Error | No inline error at blur; `validators.cidrBlock` exists in source | `format: cidr` |
| IMDS hop limit (`99`) | Error | No field | 1-64 |
| Root disk size (`2`) | Error | Accepted | minimum 8 |
| Pool name (`Bad_Name!`) | Error | Accepted; `normalizeName` rewrites it on save `[src]` | pattern RFC 1123 |
| Machine count (`0`) | Error | Accepted | minimum 1 |
| Spot max price (`abc`) | Error | Cannot be typed; `type=number`, min 0 | pattern `^[0-9]+(\.[0-9]{1,5})?$` |
| Capacity reservation (`res-123`) | Error | No field | pattern `^cr-[0-9a-f]{8,17}$` |

Rules found only in the source, not exercised in the browser:

- Extension ingress rule CIDRs: IPv4 and IPv6 CIDR syntax is checked per entry (`validators.ipv4CidrBlocks`,
  `ipv6CidrBlocks`). The template's `cidrBlocks` and `ipv6CidrBlocks` items are plain strings, so the template has
  no equivalent.
- Extension ingress rules: CIDR, source security groups, source roles and NAT gateway source are mutually exclusive.
  Conflicting inputs are disabled (`allowCidr`, `allowSecurityGroups`, `allowNatGatewaysIPsSource`). The template
  only warns in the description text.
- Extension ports: `parseInt(...) || 0` with no range check. The template enforces -1 to 65535.
- Extension root volume encryption: the KMS key is required (`rootVolumeEncryptionKey` rule) and is picked from a
  non-taggable `LabeledSelect`. The template accepts free text, and an empty key means the AWS managed EBS key
  `[src][ui]`.
- Extension provisioning cluster: `provisioningClusterValidation` requires the cloud controller
  `additionalManifest`, `cloud-provider-name: external` and both `disable-cloud-controller` selector entries,
  compared with `JSON.stringify`. The template's `machineSelectorConfig` entries have the same key order, so they
  pass.
- Neither form checks Cluster DNS against the service CIDR, CIDR overlap, or the requirement that a CapacityBlock
  pool has a reservation ID. The template describes these rules in help text and a warning banner.

## Shortcomings in the template

The biggest gaps are cluster-wide machine settings and free-text AWS identifiers. None of these block cluster
creation.

1. **Machine settings cannot vary by pool.** Only six fields are pool overrides. Encryption, KMS key, extra volumes,
   machine tags, extra security groups, IMDS tokens and hop limit, and Skip Secrets Manager apply to every pool
   `[src]`. For example, an encrypted control plane pool with unencrypted spot workers needs two templates.
   - Suggestion: add the missing names to `machinePool.overrides`. The machinePool patches already read these as
     `variables.<name>`, so no new patch should be needed. This is inferred from the existing six overrides; check
     it with Review YAML on a two-pool cluster.
2. **No picker for SSH key, IAM instance profile or KMS key.** These are free text, so a typo is found only at
   provisioning `[src][ui]`. The extension's pickers fail for this credential anyway (AccessDenied on IAM and KMS),
   so free text also works where list permissions are missing.
   - Suggestion: add formatters for key pairs, instance profiles and KMS keys that accept typed values.
3. **Market type fields are not conditional.** Spot Max Price and Capacity Reservation ID show while Market Type is
   OnDemand `[ui]`. The patches discard them correctly `[src]`, but the form does not say so.
   - Suggestion: support `toboggan.md/toggled-by` on an enum value, or add a banner to the Purchasing group.
4. **Missing pattern rules.** `nodePortRange` and `etcdSnapshotCron` accept anything `[ui]`.
   - Suggestion: pattern `^\d{1,5}-\d{1,5}$` and a five-field cron pattern.
5. **Ingress rule items are under-validated.** `cidrBlocks` and `ipv6CidrBlocks` items have no `format: cidr`.
   `sourceSecurityGroupRoles` is free text, and its help text lists `bastion`, which this template never creates.
   The exclusivity of CIDR, security group and NAT sources is stated in help text only `[src]`.
   - Suggestion: `items.format: cidr`, and an enum of `controlplane`, `node`, `apiserver-lb`, `lb` for roles.
6. **The always-added node and CNI rules cannot be removed** `[src]`. The extension adds them as editable list
   entries.
7. **CNI ingress rules are written even when both node and control plane security groups are overridden.** The
   `cniIngressRules` patch has no `useExistingVpc` or override guard `[src]`. The extension clears them in that case
   (`allowCNIRules`). What CAPA does with them was not verified.
8. **RKE2 options are hard-coded:** upgrade strategy, drain, etcd S3 and metrics, `protect-kernel-defaults`,
   `disable-kube-proxy`, chart values, agent and fleet agent scheduling, kubelet and component args, data
   directories, labels and annotations `[src]`. Leaving these out may be deliberate for a curated template. The one
   that matters is S3 backups, which production users usually need.
9. **Region ignores the credential's default region** `[src]`. The schema default is `us-west-2`; the extension
   reads `amazonec2credentialConfig.defaultRegion`.
10. **AWSMachineTemplate names are deterministic** (`{{name}}-{{poolName}}`) `[src]`. CAPI machine templates are
    immutable, so the extension creates a new `nc-<cluster>-<pool>-xxxxx` template on every edit
    (`saveMachinePoolConfigs`) `[src]`. Whether "Edit with Template" can change a pool's machine settings was not
    verified; see Open questions.

## Enhancements in the template

The template avoids one extension bug and adds 11 options plus a set of format rules. Items 1 to 3 are cases where
the extension cannot produce a working configuration.

1. **Correct ingress rule field name.** The CRD field is `sourceSecurityGroupIds` `[crd]`. The extension's
   `IngressRules.vue` and `types/capa.ts` write `sourceSecurityGroupIDs` `[src]`, which does not match the schema.
   The API server would then drop the source security groups, leaving a rule with no source. This depends on
   structural schema pruning `[recall]`; check it by creating an AWSCluster with that key and reading it back. The
   template writes `sourceSecurityGroupIds` `[src]`.
2. **CapacityBlock is usable.** The extension offers a Capacity Block market type but has no reservation ID field
   `[ui]`. CAPA needs `capacityReservationId` for CapacityBlock `[recall]`. The template has the field with a `cr-`
   pattern and drops it for Spot, which CAPA rejects `[src]`.
3. **Encryption and instance profile work without list permissions.** With this credential, the extension's KMS
   select shows "No options" and cannot take a typed value, so an encrypted root volume blocks Create. Its IAM
   profile select shows AccessDenied and starts empty `[ui]`. The template accepts an empty KMS key (AWS managed EBS
   key) and picks the clusterawsadm profile by pool role `[src]`.
4. **Per-pool node labels and taints** `[src]`. The extension's CAPI pool has none; no "taint" or "node label" text
   appears in its form `[ui]`.
5. **IMDS hop limit, default 2** `[src][ui]`, which keeps IMDSv2 reachable from pods. The extension has no field,
   and AWS defaults to 1 `[recall]`.
6. **Extra volumes with IOPS, throughput and per-volume KMS encryption**, with device name pattern
   `^/dev/(sd[b-z]|xvd[b-z])$` `[src]`. The extension offers device, type and size only.
7. **Format validation on RKE2 and AWS values:** CIDRs, cluster DNS, retention, root size >= 8, hop limit 1-64, pool
   name, machine count >= 1, spot price, reservation ID, ports -1 to 65535, env var names `[src][ui]`. See
   Validation.
8. **Registry mirrors with rewrite rules and named auth/TLS secrets**, and **agent environment variables**, as
   structured lists `[src]`. The core form has Registries and Agent Environment Vars tabs; whether its registry
   editor supports rewrites was not compared.
9. **Machine tags separate from cluster tags.** A machine tag replaces a cluster tag with the same key, and the help
   text says so `[src]`.
10. **Guidance banners** (`toboggan.md/highlight`) on settings that cannot be changed later or that block
    provisioning: identity, cluster CIDR, region, capacity reservation, KMS key, auth secret, control plane security
    group override `[src][ui]`.
11. **Hidden values are not written.** Patches are guarded by `useExistingVpc`, `encryptRootVolume`, `aceEnabled`,
    `etcdSnapshots`, `marketType` and the security group overrides, so values hidden by a toggle never reach the
    spec `[src]`. The extension clears them with watchers instead; `Networking.vue` stores and restores rules
    `[src]`.
12. **No machineSelectorConfig warning.** On create, the extension's `prepareProvCluster` triggers the core banner
    "This cluster contains a machineSelectorConfig, which this form does not fully support" `[ui]`. The template
    form does not use the core RKE2 form, so the banner does not appear.

## Open questions

| Question | Check |
| --- | --- |
| Can "Edit with Template" change a pool's machine settings, given the AWSMachineTemplate name `{{name}}-{{poolName}}` and CAPI template immutability? | Create a cluster from 2.0.0, edit Instance Type with the template, and watch for a webhook rejection on the AWSMachineTemplate update |
| Does the API server drop `sourceSecurityGroupIDs` written by the extension? | Create an AWSCluster with one rule using that key, then `kubectl get awscluster -o yaml` |
| Does CAPA apply or ignore CNI ingress rules when both node and control plane security groups are overridden? | Provision with both overrides and the template's CNI rules, then inspect the security groups in EC2 |
| Do the defaulted instance profiles exist in this account? | `aws iam get-instance-profile` for both clusterawsadm names; nancy-claude is denied `iam:ListInstanceProfiles` |
| Does a customer KMS key work with this credential? | Provision one encrypted pool; nancy-claude is denied `kms:ListKeys` |
| Which CAPA extension build is installed on shared.ui.rancher.space? | Extensions Center version vs `prov-capi-ui-extensions/pkg/capa/package.json` |
| Are the hard-coded RKE2 options (Shortcomings item 8) deliberate omissions or gaps? | Decision for the template owner |
