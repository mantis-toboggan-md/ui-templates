# AWS resources the demo templates need

Every AWS identifier in these templates is invented. The forms open and Review YAML works without any of them;
a cluster created from `rke2-capa` 2.0.0-happycorp, 2.1.0-happycorp or a UI/UX version only provisions once the
resources below exist and the invented values are replaced with real ones. In the tables, "happycorp" means both
2.0.0-happycorp and 2.1.0-happycorp, which carry the same values.

Provenance of each statement is marked: **[repo]** read from source in this repository or the Rancher repository,
**[docs]** read from the Rancher or CAPA documentation, **[recalled]** from general AWS knowledge, not checked
while writing this.

## Where the invented values are

| value | what it stands for | files |
| --- | --- | --- |
| `481203957716` | AWS account ID, inside the KMS key ARNs | happycorp, uiux-dev, -staging, -prod, conrad |
| `us-east-1` | region of the UI/UX VPC; UI/UX versions allow only this region | uiux-dev, -staging, -prod, conrad; first of two in happycorp |
| `us-west-2` | second region HappyCorp allows | happycorp (UI/UX versions keep it only in the KMS mapping, which they never reach) |
| `vpc-0a3f9c2e71b5d4e86` | the UI/UX VPC, `happycorp-uiux-use1` | uiux-dev, -staging, -prod, conrad |
| `subnet-0c41e8a92f7d3b015` | UI/UX private subnet, us-east-1a | uiux-dev, -staging, -prod, conrad |
| `subnet-07b2d6f4e19a8c350` | UI/UX private subnet, us-east-1b | uiux-dev, -staging, -prod, conrad |
| `subnet-0e9a5c3d826f1b47a` | UI/UX private subnet, us-east-1c | uiux-dev, -staging, -prod, conrad |
| `sg-05d9c1e7a2b3f4680` | `uiux-shared-services` security group in the UI/UX VPC, attached to every machine | uiux-dev, -staging, -prod, conrad |
| `arn:aws:kms:us-east-1:481203957716:key/mrk-5f0c2a9e7b3d4e1f8a6c0b2d9e4f7a13` | HappyCorp multi-Region KMS key, primary in us-east-1 | happycorp, uiux-*, conrad |
| `arn:aws:kms:us-west-2:481203957716:key/mrk-5f0c2a9e7b3d4e1f8a6c0b2d9e4f7a13` | its replica in us-west-2 | happycorp, uiux-*, conrad |
| `happycorp-breakglass` | EC2 key pair name, imported in both regions | happycorp, uiux-*, conrad |
| `cr-0d4e8b2a6c1f93750` | capacity reservation for pool cp-a, us-east-1a | uiux-prod |
| `cr-0a71f3c9e2b4d8165` | capacity reservation for pool cp-b, us-east-1b | uiux-prod |
| `cr-05e9b2d7c4a1f3086` | capacity reservation for pool cp-c, us-east-1c | uiux-prod |
| `10.80.0.0/16` | corporate VPN range allowed to the NodePorts | conrad |

Not AWS, also invented, needed for image pulls to work rather than for provisioning:

| value | what it stands for | files |
| --- | --- | --- |
| `registry-mirror.happycorp.example` | pull-through registry mirror for docker.io (and ghcr.io for Conrad) | happycorp, uiux-*, conrad |
| `happycorp-registry-mirror` | secret in `fleet-default` of the local cluster with `username` and `password` keys for that mirror [repo: `RegistryConfig.AuthConfigSecretName` in rancher `pkg/apis/rke.cattle.io/v1/cluster_configuration_types.go`] | happycorp, uiux-*, conrad |
| `CC-4021` | UI/UX cost centre | uiux-*, conrad |

`rke2-dev-base` 0.1.0, `rke2-capa` 2.0.0 and 2.1.0, and `k3s-aws-simple` 1.0.0-whatever contain no AWS identifiers:
their VPC, subnet, security group, region and AMI values are chosen in the form from the cloud credential's account.
The etcd snapshot bucket of 2.1.0 and 2.1.0-happycorp is typed in the form; no file names one.

### How to replace them

The values are plain strings, each unique, so a search and replace across `demo/*.yaml` is enough. Replace
before applying. Points to watch:

- The UI/UX versions use the VPC and subnet IDs as **select options**, not pickers, so a wrong ID is not
  flagged in the form; it fails when CAPA reconciles the AWSCluster.
- The subnet help text names the zone of each subnet ID. Keep the mapping when replacing.
- The KMS ARNs appear inside a Handlebars `{{#if (eq variables.region "us-west-2")}}` expression in two patches
  per file. Replace the whole ARN, not only the account.
- If the 2.0.0-happycorp `Region` select is reduced to one region, the KMS mapping can be reduced to one ARN.

## Resources to create

### Region

us-east-1 for every UI/UX version. us-west-2 only if you want to create an happycorp cluster there: it then needs
its own VPC, the KMS replica and the key pair. [docs: region is immutable after creation, Rancher CAPI provider page]

### VPC, subnets, NAT

One VPC (the UI/UX VPC), with [docs: CAPA "Consuming Existing AWS Infrastructure"]:

| resource | count | notes |
| --- | --- | --- |
| VPC | 1 | a CIDR that overlaps neither the cluster CIDR `10.42.0.0/16` nor the service CIDR `10.43.0.0/16`, for example `10.20.0.0/16` |
| private subnets | 3, one each in us-east-1a, b, c | the IDs above. Tag `kubernetes.io/role/internal-elb` = `1` |
| public subnets | 3, one per zone | needed for the NAT gateways. Tag `kubernetes.io/role/elb` = `1` |
| internet gateway | 1 | for the public subnets |
| NAT gateways | 3, one per public subnet, with an Elastic IP each | machines pull images and reach Rancher through them |
| route tables | private: default route to the NAT gateway of the same zone; public: default route to the internet gateway | |

Subnets where nodes run "should have the `kubernetes.io/cluster/<cluster-name>` tag present" [docs]. That tag
carries the cluster name, so it must be added per cluster (for example `kubernetes.io/cluster/uiux-prod-ledger`)
before the AWS cloud controller manager creates load balancers. The value commonly used is `shared` [recalled].
CAPA does not add tags to subnets it did not create [docs].

Without NAT gateways the private subnets need VPC endpoints for `ec2`, `elasticloadbalancing` and `secretsmanager`
[docs]; Rancher's agent also needs a route to the Rancher server URL [recalled].

The templates list only the three private subnets in `AWSCluster.spec.network.subnets`. Whether CAPA also needs the
public subnets listed when the control plane load balancer is `internal` was not checked; the check is to read
CAPA's unmanaged-VPC subnet reconcile in `pkg/cloud/services/network/subnets.go`, or to create one cluster.

### Security groups

- `uiux-shared-services` (`sg-05d9c1e7a2b3f4680`) in the UI/UX VPC. The templates attach it to every
  machine in addition to CAPA's groups; give it the rules the UI/UX services need (for example egress to the
  UI/UX databases). It needs no rules for Kubernetes itself.
- CAPA creates the control plane, node, API server load balancer and load balancer groups and their rules for each
  cluster [docs]. The happycorp and UI/UX versions remove the security group override inputs, so no other group is
  needed.

### IAM: the clusterawsadm instance profiles

Run `clusterawsadm bootstrap iam create-cloudformation-stack` once per account [docs]. The templates use the two
instance profiles it creates by name [repo: `iamInstanceProfile` patch; docs: Rancher CAPA example]:

- `control-plane.cluster-api-provider-aws.sigs.k8s.io` for pools with the control plane role (the AWS cloud
  controller manager authenticates with it)
- `nodes.cluster-api-provider-aws.sigs.k8s.io` for the other pools

### IAM: the cloud credential

Rancher creates an `AWSClusterStaticIdentity` with the same name from an AWS cloud credential when the CAPA
provider is installed [docs], so the credential's access key is used both by the form's pickers and by the CAPA
controller. Its IAM user needs:

1. **The picker calls.** All are EC2 read calls; no picker in these templates calls IAM or KMS [repo:
   `pkg/template-aws-formatters/formatters/*.vue`, `pkg/capa/formatters/*.vue`, `pkg/capa/template-formatters.ts`]:

   | call | component | used in |
   | --- | --- | --- |
   | `ec2:DescribeRegions` | TemplateAwsRegion | 2.0.0, k3s-aws-simple 1.0.0-whatever |
   | `ec2:DescribeInstanceTypes` | TemplateAwsInstanceType | 2.0.0 |
   | `ec2:DescribeVpcs` | TemplateCapaVpc | 2.0.0, happycorp |
   | `ec2:DescribeSubnets` | TemplateCapaSubnets | 2.0.0, happycorp |
   | `ec2:DescribeSecurityGroups` | TemplateCapaSecurityGroups | 2.0.0, happycorp, uiux-*, conrad |
   | `ec2:DescribeImages` (Canonical-owned Ubuntu images) | TemplateCapaAmi | 2.0.0, happycorp, uiux-*, conrad |

   2.1.0 uses the same pickers as 2.0.0. TemplateCapaIdentity reads the cloud credential from the Rancher API, not
   AWS. `k3s-aws-complex.yaml` (not in this folder) adds `ec2:DescribeAvailabilityZones` through TemplateAwsZone.

2. **The CAPA controller permissions**, which create instances, load balancers and security groups and pass the
   two instance profile roles. clusterawsadm's stack creates them as a managed policy for the controllers
   [docs: the stack creates the IAM objects; recalled: the policy name `controllers.cluster-api-provider-aws.sigs.k8s.io`].
   Attach that policy to the credential's IAM user.

3. **KMS key use** for encrypted EBS volumes; see below.

4. **S3 access** for etcd snapshot upload, only when "Upload snapshots to S3" is on in 2.1.0 or 2.1.0-happycorp;
   see below.

### KMS key

One multi-Region customer managed key [recalled: multi-Region key IDs start with `mrk-`; a replica keeps the key
ID with its own region in the ARN], primary in us-east-1, replica in us-west-2. CAPA writes the ARN into
`rootVolume.encryptionKey` and `nonRootVolumes[].encryptionKey`; "the key must already exist and be accessible by
the controller" [docs: CAPA API reference, `Volume.encryptionKey`]. In the key policy, allow the cloud credential's
IAM user `kms:CreateGrant`, `kms:Decrypt`, `kms:DescribeKey`, `kms:GenerateDataKeyWithoutPlaintext` and
`kms:ReEncrypt*` [recalled: the permissions EC2 needs from the caller to launch with a customer managed EBS key].
Without them instances fail to launch.

### Key pair

An EC2 key pair named `happycorp-breakglass` in us-east-1, and in us-west-2 if happycorp clusters are created there.
CAPA puts it on every machine; Rancher cannot open SSH sessions to CAPA machines [docs].

### Capacity reservations

Three On-Demand Capacity Reservations for uiux-prod, one per zone:

| ID in template | zone | instance type | platform | instances | eligibility |
| --- | --- | --- | --- | --- | --- |
| `cr-0d4e8b2a6c1f93750` | us-east-1a | m7i.xlarge | Linux/UNIX | 1 | targeted |
| `cr-0a71f3c9e2b4d8165` | us-east-1b | m7i.xlarge | Linux/UNIX | 1 | targeted |
| `cr-05e9b2d7c4a1f3086` | us-east-1c | m7i.xlarge | Linux/UNIX | 1 | targeted |

The instance type and zone must match the pool's instance type override (`m7i.xlarge`) and subnet. CAPA sets the
reservation as the launch target for OnDemand and CapacityBlock machines and rejects it for Spot [repo: fetched
`pkg/cloud/services/ec2/instances.go`, `getCapacityReservationSpecification` and `getInstanceMarketOptionsRequest`].
"targeted" keeps other launches out of the reservation [recalled]. A reservation with one instance leaves no room
for the replacement machine of a rolling upgrade; reserve 2 per zone if pools are replaced by surge [recalled
CAPI behaviour, not checked against Rancher's machine deployment settings].

### S3 bucket for etcd snapshots

Only for clusters created from 2.1.0 or 2.1.0-happycorp with "Upload snapshots to S3" on. Rancher does not create
the bucket. The templates write the cluster's cloud credential into `spec.rkeConfig.etcd.s3.cloudCredentialName`;
Rancher reads that secret's keys by the text after the last hyphen, so the AWS credential's
`amazonec2credentialConfig-accessKey` and `-secretKey` become the S3 access and secret key, and each etcd machine
uploads with them [repo: `getS3Credential` and `ToArgs` in rancher `pkg/capr/planner/s3args.go`]. The cloud
credential's IAM user therefore needs, on that bucket, `s3:ListBucket` and `s3:GetBucketLocation`, and on its
objects `s3:GetObject`, `s3:PutObject` and `s3:DeleteObject` [recalled: the calls RKE2 makes to upload, list, prune
and restore snapshots; not checked against the RKE2 source]. Give every cluster its own folder: Rancher lists every
snapshot in the folder as a snapshot of the cluster [docs: Rancher "Backing up a Cluster", S3 Backup Target]. The
templates use the cluster name as the folder when Folder is empty.

A bucket that requires SSE-KMS with a customer managed key also needs `kms:GenerateDataKey` and `kms:Decrypt` for
that key [recalled]. Instead of keys, the etcd machines can use their instance profile [docs: IAM Support for
Storing Snapshots in S3]; these templates do not offer that, and the clusterawsadm control plane profile has no S3
permissions [recalled].

### AMI

Not in any file. TemplateCapaAmi selects the newest Canonical Ubuntu LTS AMI in the region [repo]. An
organisation would normally pin its own hardened AMI here; that is a further policy edit, not made in these demos.
