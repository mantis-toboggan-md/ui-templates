# Templates vs forms: rke2-capa 2.2.0, k3s-aws-complex 2.0.0

2026-10-31. Differences only; fields and rules that the template and the form share are left out.

Compared against:
- the CAPA extension (`prov-capi-ui-extensions/pkg/capa`) on top of the core RKE2 form
- the core K3s cluster form (`shell/edit/provisioning.cattle.io.cluster`) with Amazon EC2 node driver pools

Sources:
- templates: read in full
- CAPA extension: source and browser (rke2-capa 2.0.0 audit)
- core form: validation rules read from source
- Amazon EC2 machine config form: not compared field by field

## Validation

- Templates block Review YAML on an invalid field; forms block Create.
- Templates cannot check rules across fields or items:
  - duplicate pool names (core form: `uniquePoolName`)
  - DNS inside the service CIDR
  - CIDR overlap
- The core form has no rules on networking, upgrade or data directory fields; both templates do.

## rke2-capa 2.2.0 vs CAPA extension

Validation is in brackets.

| Area | Template only | Extension only |
| --- | --- | --- |
| Networking | Cluster/service CIDR [cidr], NodePort [`n-n`], cluster DNS [ipv4] are validated | |
| Basics | | Add-on chart values, cluster appearance, agent scheduling |
| etcd | | S3 upload with any credential (template uses the cluster's) |
| Upgrade | Concurrency [`n` or 1–100%] | Drain options beyond on/off |
| Advanced | Data directories [absolute path] | Kubelet args per machine selector, `protect-kernel-defaults`, additional manifest, machine selector config, truncate hostnames |
| Region | Default `us-west-2` | Defaults to the credential's region |
| Ingress rules | Ports [-1–65535] | CIDR syntax per entry; CIDR / security group / NAT sources mutually exclusive; source roles as a select. Writes `sourceSecurityGroupIDs`, which the CRD does not define |
| | CNI rules are written even when both node and control plane groups are overridden | CNI rules cleared in that case |
| Machine settings | Cluster-wide defaults with per-pool overrides | Every field set per pool |
| | IAM profile optional; empty = clusterawsadm profile by pool role | IAM profile required select (AccessDenied with this credential) |
| | KMS key free text, optional (empty = AWS managed key) | KMS key required select, no typed values (no options with this credential) |
| | IMDS hop limit [1–64]; volume IOPS [≥ 100], throughput [125–2000], device name [`/dev/sd[b-z]`]; root size [≥ 8] | |
| | Spot max price [decimal pattern] | Spot max price as number input |
| Pools | Node labels; taints [key, effect required]; capacity reservation [`cr-…`] | |
| | Name [RFC 1123]; count [≥ 1] | Name normalised on save; count 0 accepted |

## k3s-aws-complex 2.0.0 vs core K3s form

| Area | Template only | Form only |
| --- | --- | --- |
| Cluster | | Name [`subDomain`]; template name has no rule |
| Networking | NodePort [`n-n`] | |
| Upgrade | Concurrency [`n` or 1–100%] | Drain options beyond on/off |
| Advanced | Data directories [absolute path] | Kubelet args per machine selector, additional manifest, add-on config, agent env vars |
| Registries, etcd | | Registries, etcd snapshot schedule and S3 |
| Machines | Cluster-wide machine defaults; pools override instance type, root size, IAM profile; root size [≥ 8] | Full Amazon EC2 machine config per pool |
| Pools | | Name [required, unique]; template checks required only. Autoscaler |

## Caveat (current working tree)

`validators.js` now validates `''` defaults and the `cidr` format rejects `''`. Until that changes, rke2-capa's empty VPC CIDR Block blocks Review YAML.
