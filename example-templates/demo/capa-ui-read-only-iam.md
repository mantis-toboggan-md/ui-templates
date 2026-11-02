# Read-only IAM policy for rendering the Rancher CAPA UI

Paths are relative to `/Users/Nancy.Butler/github/`. Checkouts read: `prov-capi-ui-extensions` fc2603e,
`ui-templates` fec9c84 plus working tree, `dashboard` branch `test-refresh-skill`, `rancher` 4b0b079970. No AWS or
other network call was made while writing this.

Provenance: **[src]** read from source in those checkouts; **[recall]** from training data, not verified here.

## 1. Summary

The policy allows the eight EC2 `Describe*` calls, `iam:ListInstanceProfiles` and `kms:ListKeys` that the CAPA
extension, the CAPA template formatters and the shell AWS cloud credential form make to fill pickers, lists and
lookups. It allows no action that creates, changes or deletes an AWS resource. Every call goes from the browser to
Rancher at `/meta/proxy/<aws-host><path>` with `x-api-cattleauth-header: awsv4 credID=<cloud credential id>`; Rancher
reads `accessKey` and `secretKey` from the cloud credential secret and signs with SigV4 through
`credentials.NewStaticCredentialsProvider(accessKey, secretKey, "")`, an empty session token [src:
`dashboard/shell/store/aws.js:42-72`, `dashboard/shell/apis/shell/proxy.ts:65-69,86-100`,
`rancher/pkg/httpproxy/signer_awsv4.go:34-40`]. The AWS cloud credential form has only Access Key, Secret Key and
Default Region [src: `dashboard/shell/cloud-credential/aws.vue:73-105`], and neither the form nor the signer takes a
role ARN or session token, so there is no role-assumption path. Attach the policy as a customer managed policy to the
IAM user whose access key is in the Rancher cloud credential, directly or through an IAM group. Temporary STS keys do
not work in a cloud credential because they require a session token [recall]. The same access key is used by the CAPA
controller: the form sets `AWSCluster.spec.identityRef` to the `AWSClusterStaticIdentity` named in the credential's
`cluster-api.cattle.io/capi-static-identity-ref` annotation [src:
`prov-capi-ui-extensions/pkg/capa/components/InfrastructureClusterConfiguration.vue:251-264`,
`prov-capi-ui-extensions/pkg/capa/labels-annotations.js:3`]. A user with only this policy can render the UI but cannot
provision; provisioning needs the clusterawsadm controller policy attached to the same user in addition.

## 2. Policy

```json
{
  "Version": "2012-10-17",
  "Statement": [
    {
      "Sid": "CapaUiEc2Describe",
      "Effect": "Allow",
      "Action": [
        "ec2:DescribeAvailabilityZones",
        "ec2:DescribeImages",
        "ec2:DescribeInstanceTypes",
        "ec2:DescribeKeyPairs",
        "ec2:DescribeRegions",
        "ec2:DescribeSecurityGroups",
        "ec2:DescribeSubnets",
        "ec2:DescribeVpcs"
      ],
      "Resource": "*"
    },
    {
      "Sid": "CapaUiIamListInstanceProfiles",
      "Effect": "Allow",
      "Action": "iam:ListInstanceProfiles",
      "Resource": "arn:aws:iam::<ACCOUNT_ID>:instance-profile/*"
    },
    {
      "Sid": "CapaUiKmsListKeys",
      "Effect": "Allow",
      "Action": "kms:ListKeys",
      "Resource": "*"
    }
  ]
}
```

| Sid | resource-level permissions |
| --- | --- |
| `CapaUiEc2Describe` | EC2 `Describe*` actions do not support resource-level permissions; `Resource` must be `"*"` [recall] |
| `CapaUiIamListInstanceProfiles` | authorizes against the `instance-profile` resource type, so it can be scoped to the account [recall]. Replace `<ACCOUNT_ID>`; in China or GovCloud the partition is `aws-cn` or `aws-us-gov` [recall]. Use `"*"` if the scoped form is rejected (open question 2) |
| `CapaUiKmsListKeys` | account-level list with no key resource; `Resource` must be `"*"` [recall] |

- IAM action names are the SDK v3 command name with an upper-case first letter and the service prefix
  (`describeKeyPairs` → `ec2:DescribeKeyPairs`) [recall].
- No call made by the UI has a name that suggests write access; nothing was flagged [src: inventory in section 3].
- `kms:DescribeKey` and `kms:ListAliases` are not needed: the Encryption key select shows `KeyArn` as label and
  `KeyId` as value, both returned by `ListKeys` [src: `prov-capi-ui-extensions/pkg/capa/machine-config/StorageSection.vue:80-84`].
- The shell `aws` store also builds an EKS client (`dashboard/shell/store/aws.js:150-163`); no CAPA code requests it [src: grep].
- `ec2:DescribeAvailabilityZones` is used only by `TemplateAwsZone`, which no template in `example-templates/demo/`
  references (open question 6).

## 3. Action → UI element → call site

"Cluster form" is `components/InfrastructureClusterConfiguration.vue`; "machine pool" is `machine-config/capa.vue`,
rendered once per pool. For these two files the line numbers apply to both `prov-capi-ui-extensions/pkg/capa/` and
`ui-templates/pkg/capa/`: the copies differ only in import paths and the IPv6 field path (`spec.network.vpc.ipv6` vs
`spec.network.ipv6`) and no AWS call is added or removed [src: `diff -r`]. Machine-pool calls run in create, edit
and view modes (the `watch` at `capa.vue:590-647` has no mode check); cluster-form calls are skipped in view mode
(`InfrastructureClusterConfiguration.vue:403-405`) [src]. The `ui-templates/pkg/capa/` copy adds `formatters/` and
`template-formatters.ts`.

`depaginateList` is `dashboard/shell/store/aws.js:268-301`; it passes `opt` (default `{}`) and follows `NextToken` or
`Marker` [src].

| IAM action | UI element | call site | basis |
| --- | --- | --- | --- |
| `ec2:DescribeRegions` | cluster form, General Configuration > Region; called only when the region was previously unset (`debouncedFetchAll(!oldRegion)`, line 424) | `prov-capi-ui-extensions/pkg/capa/components/InfrastructureClusterConfiguration.vue:276` | traced |
| `ec2:DescribeRegions` | `TemplateAwsRegion` Region select | `ui-templates/pkg/template-aws-formatters/formatters/TemplateAwsRegion.vue:124` | traced |
| `ec2:DescribeRegions` | new AWS cloud credential, "test" before save; signed in the browser with the typed keys, forwarded as `x-api-auth-header` (`aws.js:52-55,78-89`). Failure blocks save with "Authentication test failed, please check your credentials" | `dashboard/shell/cloud-credential/aws.vue:56`, called from `dashboard/shell/edit/provisioning.cattle.io.cluster/SelectCredential.vue:251-253` and `dashboard/shell/edit/cloudcredential.vue:237-239` | traced from `TemplateCloudCredentialAws.vue:86-94` (`provider="aws"`); inferred for the shell CAPA create page (open question 4) |
| `ec2:DescribeKeyPairs` | cluster form, General Configuration > SSH Key Name | `prov-capi-ui-extensions/pkg/capa/components/InfrastructureClusterConfiguration.vue:296` | traced |
| `ec2:DescribeKeyPairs` | machine pool, Instance configuration > SSH Key Name | `prov-capi-ui-extensions/pkg/capa/machine-config/capa.vue:444` | traced |
| `ec2:DescribeKeyPairs` | `TemplateCapaSshKey` | `ui-templates/pkg/capa/formatters/TemplateCapaSshKey.vue:24` → `ui-templates/pkg/capa/template-formatters.ts:171` | traced |
| `ec2:DescribeVpcs` | cluster form, Network > VPC; also derives the managed/unmanaged Strategy from the CAPA tag on the selected VPC (`Networking.vue:228-229`) | `prov-capi-ui-extensions/pkg/capa/components/InfrastructureClusterConfiguration.vue:317` | traced |
| `ec2:DescribeVpcs` | `TemplateCapaVpc` | `ui-templates/pkg/capa/formatters/TemplateCapaVpc.vue:21` → `template-formatters.ts:171` | traced |
| `ec2:DescribeVpcs` | `TemplateAwsVpc` network select (not referenced by any demo template) | `ui-templates/pkg/template-aws-formatters/formatters/TemplateAwsVpc.vue:205` | traced |
| `ec2:DescribeSubnets` | cluster form, Network > Subnets | `prov-capi-ui-extensions/pkg/capa/components/InfrastructureClusterConfiguration.vue:337` | traced |
| `ec2:DescribeSubnets` | machine pool, Advanced instance configuration settings > Subnet | `prov-capi-ui-extensions/pkg/capa/machine-config/capa.vue:484` | traced |
| `ec2:DescribeSubnets` | `TemplateCapaSubnets` | `ui-templates/pkg/capa/formatters/TemplateCapaSubnets.vue:27` → `template-formatters.ts:171` | traced |
| `ec2:DescribeSubnets` | `TemplateAwsVpc` network select | `ui-templates/pkg/template-aws-formatters/formatters/TemplateAwsVpc.vue:206` | traced |
| `ec2:DescribeSecurityGroups` | cluster form, Security Group Overrides and the three ingress-rule sections (`Networking.vue:382-474`) | `prov-capi-ui-extensions/pkg/capa/components/InfrastructureClusterConfiguration.vue:357` | traced |
| `ec2:DescribeSecurityGroups` | machine pool, Advanced machine settings > Additional security groups | `prov-capi-ui-extensions/pkg/capa/machine-config/capa.vue:504` | traced |
| `ec2:DescribeSecurityGroups` | `TemplateCapaSecurityGroups` | `ui-templates/pkg/capa/formatters/TemplateCapaSecurityGroups.vue:26` → `template-formatters.ts:171` | traced |
| `ec2:DescribeImages` | machine pool, Machine image (AMI ID) auto-fill. `Owners: ['099720109477']` (Canonical), filters `name`, `architecture=x86_64`, `root-device-type=ebs`, `virtualization-type=hvm`, `state=available`; up to three calls, one per `UBUNTU_LTS_AMI_NAME_PATTERNS` entry (`machine-config/constants.ts:46-50`) | `prov-capi-ui-extensions/pkg/capa/machine-config/capa.vue:406-420` | traced |
| `ec2:DescribeImages` | `TemplateCapaAmi` auto-fill, same owner and filters | `ui-templates/pkg/capa/formatters/TemplateCapaAmi.vue:43` → `ui-templates/pkg/capa/template-formatters.ts:196-210` | traced |
| `ec2:DescribeInstanceTypes` | machine pool, Instance type. Store caches the result per credential and region (`aws.js:201-203`) | `prov-capi-ui-extensions/pkg/capa/machine-config/capa.vue:544` → `dashboard/shell/store/aws.js:204` | traced |
| `ec2:DescribeInstanceTypes` | `TemplateAwsInstanceType` | `ui-templates/pkg/template-aws-formatters/formatters/TemplateAwsInstanceType.vue:102` → `dashboard/shell/store/aws.js:204` | traced |
| `ec2:DescribeAvailabilityZones` | `TemplateAwsZone` zone letter select | `ui-templates/pkg/template-aws-formatters/formatters/TemplateAwsZone.vue:88` | traced |
| `iam:ListInstanceProfiles` | machine pool, IAM Instance Profile Name | `prov-capi-ui-extensions/pkg/capa/machine-config/capa.vue:464` | traced |
| `kms:ListKeys` | machine pool, Storage > Encryption key (visible only when Encrypted volume is checked, `StorageSection.vue:128-143`; the call runs regardless, `capa.vue:565-571`) | `prov-capi-ui-extensions/pkg/capa/machine-config/capa.vue:524` | traced |

Store operations that make no AWS call [src]: `defaultRegion` getter returns `'us-west-2'` (`aws.js:93-95`);
`defaultRegions` reads the bundled `@shell/assets/data/aws-regions.json` (`aws.js:303-307`); `ec2`/`iam`/`kms`
actions only construct SDK clients (`aws.js:134-193`). Non-AWS lookups in the same flow: `TemplateCapaIdentity.vue:38`
and `InfrastructureClusterConfiguration.vue:191,218` read the cloud credential from the Rancher API;
`TemplateCapaKubernetesVersion.vue:25` reads `/v1-rke2-release/releases` from Rancher [src].

## 4. Denied today for `nancy-claude`

Known denied: `kms:ListKeys`, `iam:ListInstanceProfiles`. Both are called only from the machine pool component; no
template formatter calls IAM or KMS [src: grep of `ui-templates/pkg/capa/formatters`, `template-formatters.ts`,
`ui-templates/pkg/template-aws-formatters`].

- **`kms:ListKeys`**: red banner "Error fetching KMS keys: &lt;AWS error&gt;" at the top of every machine pool
  (`capa.vue:527-528,652-661`), shown whether or not Encrypted volume is checked. The Encryption key select has no
  options and no `taggable` attribute (`StorageSection.vue:132-142`; `LabeledSelect.vue:275-282,664` passes `$attrs`
  to `v-select`) [src], so typed text is not accepted as a value [recall: vue-select creates an option from typed text
  only with `taggable`]. With Encrypted volume checked the `rootVolumeEncryptionKey` rule fails (`capa.vue:290-292`)
  and the pool emits `validationChanged(false)` (`capa.vue:309-319`): the cluster cannot be saved with root volume
  encryption from the form. With encryption unchecked (default, `constants.ts:60-64`) the pool stays valid; the banner
  is not part of validation [src].
- **`iam:ListInstanceProfiles`**: red banner "Error fetching instance profiles: &lt;AWS error&gt;"
  (`capa.vue:467-468`). The IAM Instance Profile Name select is `:taggable="true"`
  (`InstanceConfigSection.vue:255-265`), so a name such as `nodes.cluster-api-provider-aws.sigs.k8s.io` can be typed.
  The field is required (`capa.vue:276-279`) with default `''` (`constants.ts:55`), so it must be typed [src].
- **`ec2:DescribeKeyPairs`** (status unknown). If denied: cluster form shows "Error fetching SSH keys: …"
  (`InfrastructureClusterConfiguration.vue:299-300,438-444`) and SSH Key Name offers only "None", not taggable
  (`:481-488`); machine pool shows the same banner (`capa.vue:447-448`) and only "None"
  (`InstanceConfigSection.vue:234-241`); `TemplateCapaSshKey` replaces the select with a text input and a warning
  banner (`TemplateCapaSshKey.vue:48-58,72-77`) [src].

## 5. Open questions

1. **Does `nancy-claude` have `ec2:DescribeKeyPairs`?** Check: open a machine pool with that credential and look for
   "Error fetching SSH keys"; or `aws iam simulate-principal-policy --policy-source-arn <user ARN> --action-names
   ec2:DescribeKeyPairs`.
2. **Is the account-scoped ARN accepted for `iam:ListInstanceProfiles`?** Check: IAM Service Authorization Reference,
   "Actions defined by AWS Identity and Access Management", `ListInstanceProfiles` row, Resource types column; or
   `simulate-principal-policy` with `--resource-arns arn:aws:iam::<ACCOUNT_ID>:instance-profile/x`.
3. **Does the ui-templates create flow mount `machine-config/capa.vue`?** If it does, the IAM and KMS calls are also
   made in the template flow. A grep for `machine-config` and `machineConfig` in `ui-templates/pkg/ui-templates`
   returned no match [src]; not traced further. Check: open a CAPA template form with the browser network panel and
   filter for `/meta/proxy/iam.` and `/meta/proxy/kms.`.
4. **Is `aws.vue` `test()` reached from the shell CAPA cluster create page?** `rke2.vue:2077-2081` passes its
   `provider` prop to `SelectCredential`, which maps it through `plugins/credentialDriverFor`
   (`SelectCredential.vue:143-150`); `provisioner.ts:26` maps `awsmachinetemplate` to `aws`, and the CAPA
   provisioner defines no `extensionCredentialSection` [src]. The value `rke2.vue` receives as `provider` for a CAPA
   cluster was not traced. Check: read where `dashboard/shell/edit/provisioning.cattle.io.cluster/index.vue` renders
   `rke2.vue`. The answer does not change the policy: `ec2:DescribeRegions` is required by other call sites.
5. **KMS key list truncation (not a permission issue).** `depaginateList` follows `NextToken` and `Marker` only
   (`aws.js:285-292`); `ListKeysResponse` returns `NextMarker` and `Truncated` [src:
   `dashboard/node_modules/@aws-sdk/client-kms/dist-types/models/models_0.d.ts:3781-3801`], so the Encryption key
   list stops after the first page (default page size 100 [recall]). IAM `ListInstanceProfilesResponse` uses
   `Marker` and is followed correctly [src: `client-iam/dist-types/models/models_0.d.ts:5424-5446`]. Alternatives:
   add a `NextMarker` → `opt.Marker` branch to `depaginateList`, or pass `opt: { Limit: 1000 }` at `capa.vue:524`
   (1000 is the maximum [recall]). Check: a unit test of `depaginateList` with a mocked client that returns
   `NextMarker`.
6. **Keep `ec2:DescribeAvailabilityZones`?** Only `TemplateAwsZone` calls it, and no template in
   `example-templates/demo/` references `TemplateAwsZone` [src: grep]. Check: grep the UITemplate resources installed
   in the target Rancher for `TemplateAwsZone`; remove the action if none match.
7. **Policy syntax and action names were not validated against AWS.** Check: IAM Access Analyzer "Validate policy",
   or `aws accessanalyzer validate-policy --policy-type IDENTITY_POLICY --policy-document file://policy.json`.
