# ui-templates demo: moving Deployments onto a new template version

These templates show how resources created from one version of a template are moved onto a new version, made from
that version and a later release:

| scenario | who | series | version | file |
| --- | --- | --- | --- | --- |
| 1. the release teams create their Deployments from | platform team | `web-app` | `1.0.0` | `web-app-1.0.0.yaml` |
| 2. the next release, made the default | platform team | `web-app` | `1.1.0` | `web-app-1.1.0.yaml` |
| 3. one new version per Deployment, saved by the rebase | catalog team | `web-app` | `1.1.0-catalog-dev`, `-staging`, `-prod` | none: the merge view saves them |

Each version creates three objects in the namespace chosen in the form:

- a Deployment `<name>` running one podinfo container, whose port is named `http`;
- a ClusterIP Service `<name>` on port 80, forwarding to the `http` port;
- a ConfigMap `<name>-config` with `PODINFO_PORT`, `PODINFO_UI_MESSAGE`, `PODINFO_UI_COLOR` and `PODINFO_LEVEL`,
  which the container reads as environment variables (`envFrom`).

`diff demo/web-app-1.0.0.yaml demo/web-app-1.1.0.yaml` shows everything 1.1.0 changes, apart from the header, name,
version and description:

- **added:** the patch `Deployment:spec.template.spec.containers.0.readinessProbe` (GET `/readyz` on the `http` port);
  the optional variable `memoryLimit` (Memory Limit, no default) and the patch
  `Deployment:spec.template.spec.containers.0.resources.limits`, which writes nothing while it is empty.
- **changed:** the `memoryRequest` (Memory Reservation) default, `64Mi` to `128Mi`, and its description.
- **labels:** `toboggan.md/parent: web-app-1-0-0`, and `toboggan.md/default-version: '20261201T090000Z'`. 1.0.0 has
  no labels.

Patch names are `<target>:<path>` and are the same in both files, so the merge view matches every patch of 1.0.0 to
the same patch of 1.1.0.

## Before you start

- A Rancher with the ui-templates extension, built with the rebase flow.
- Any cluster: the template CRD, the templates and the Deployments all go in it. The Deployments use the `default`
  namespace. Its nodes pull `ghcr.io/stefanprodan/podinfo`.
- Nothing in this file has been applied to a cluster or clicked through in a browser. See "Not verified" at the end.

## Apply

Apply 1.0.0 alone first. 1.1.0 has the default-version label, so once it is applied the series opens on 1.1.0, and
the Deployments of the scenario must be created from 1.0.0.

```sh
cd example-templates
kubectl apply -f ../pkg/ui-templates/resources/template-crd.yaml
kubectl apply -f demo/web-app-1.0.0.yaml
```

Create the three Deployments in the next section, then apply the release:

```sh
kubectl apply -f demo/web-app-1.1.0.yaml
```

The Version select lists versions newest first by creation time, which has one-second resolution, so apply the two
files one at a time.

## Scenario: three Deployments created from 1.0.0

The catalog team runs podinfo as its catalog service in three environments. Create one Deployment from `web-app`
1.0.0 with each column below. Values in bold are typed; the others are 1.0.0's defaults, left as they are.

| variable (label) | 1.0.0 default | catalog-dev | catalog-staging | catalog-prod |
| --- | --- | --- | --- | --- |
| `name` (Name) | none | **`catalog-dev`** | **`catalog-staging`** | **`catalog-prod`** |
| `namespace` (Namespace) | `default` | `default` | `default` | `default` |
| `replicas` (Replicas) | `1` | `1` | **`2`** | **`3`** |
| `image` (Container Image) | `ghcr.io/stefanprodan/podinfo:6.7.0` | **`ghcr.io/stefanprodan/podinfo:6.7.1`** | `...:6.7.0` | `...:6.7.0` |
| `port` (Container Port) | `9898` | `9898` | `9898` | **`8080`** |
| `message` (Page Message) | none | **`Catalog (dev)`** | **`Catalog (staging)`** | **`Catalog`** |
| `color` (Page Color) | `#34577c` | **`#2e7d32`** | **`#f9a825`** | `#34577c` |
| `logLevel` (Log Level) | `info` | **`debug`** | `info` | **`warn`** |
| `cpuRequest` (CPU Reservation) | `100m` | `100m` | `100m` | **`250m`** |
| `memoryRequest` (Memory Reservation) | `64Mi` | `64Mi` | **`96Mi`** | **`256Mi`** |

- **dev** tries podinfo 6.7.1 with debug logging, in green. Its memory reservation is the default.
- **staging** runs two pods, in amber. The team raised the memory reservation to 96Mi after pods were evicted at
  64Mi.
- **prod** runs three pods listening on 8080, with warning-level logs, more CPU and 256Mi of memory.

Each Deployment gets its Service and its `<name>-config` ConfigMap. The form values are stored in a values ConfigMap
(`toboggan.md/template-values`), for a form opened for Deployments `default/deployment-<name>-template-values`, and
every object is annotated with `toboggan.md/template: default/web-app-1-0-0`.

## Rebasing each Deployment onto a new template

After 1.1.0 is applied, open each Deployment with Edit with Template and choose **Rebase onto new template**, then
**Create new template**. The merge view compares three versions:

- **Yours:** 1.0.0 with this Deployment's values as variable defaults.
- **Merge with:** 1.1.0, the series default (its default-version label).
- **Common base:** 1.0.0, named by 1.1.0's `toboggan.md/parent` label.

Save each as a new version: `1.1.0-catalog-dev`, `1.1.0-catalog-staging`, `1.1.0-catalog-prod`. Do not make any of
them the default version: see "Merge with must stay 1.1.0" below.

### Rows that change

Of 38 rows, these differ from the base. Every rebase has the four rows 1.1.0 changes, taken from 1.1.0 without a
conflict:

| row | status | result |
| --- | --- | --- |
| variable `memoryRequest`, definition | changed in 1.1.0 only | 1.1.0's description |
| variable `memoryLimit` | added in 1.1.0 | added, no default |
| patch `Deployment:spec.template.spec.containers.0.readinessProbe` | added in 1.1.0 | added |
| patch `Deployment:spec.template.spec.containers.0.resources.limits` | added in 1.1.0 | added |

Apart from Memory Reservation, every value typed at creation is a default changed in yours only, and is kept:

| Deployment | variable defaults from yours | changed rows | conflict rows |
| --- | --- | --- | --- |
| catalog-dev | `name`, `image`, `message`, `color`, `logLevel` | 9 | 0 |
| catalog-staging | `name`, `replicas`, `message`, `color` | 8 | 1 |
| catalog-prod | `name`, `replicas`, `port`, `message`, `logLevel`, `cpuRequest` | 10 | 1 |

### The conflict: Memory Reservation

The default part of the `memoryRequest` row:

| Deployment | common base (1.0.0) | yours | merge with (1.1.0) | status | resolution |
| --- | --- | --- | --- | --- | --- |
| catalog-dev | `64Mi` | `64Mi` | `128Mi` | changed in 1.1.0 only | `128Mi`, taken without a conflict |
| catalog-staging | `64Mi` | `96Mi` | `128Mi` | conflict | theirs: `128Mi` |
| catalog-prod | `64Mi` | `256Mi` | `128Mi` | conflict | yours: `256Mi` |

- **staging: theirs.** Staging raised its reservation for the reason 1.1.0 raised the default, and 128Mi is more
  than 96Mi. With 1.1.0's value, staging no longer differs from the release here, so a later release that changes
  this default reaches staging without a conflict.
- **prod: yours.** 256Mi is sized for prod's load and is above the new default. Theirs would lower prod's
  reservation to 128Mi.
- The two conflicts are resolved to different sides, so whichever side the merge view prefers on conflict, one of
  the two needs the other side picked by hand.
- dev typed nothing here. A value equal to 1.0.0's default cannot be told apart from a value left at the default, so
  dev follows 1.1.0 to 128Mi. To keep 64Mi, pick yours for that row: a row picked by hand keeps its pick.

### Objects after the rebase

Saving updates the objects of each Deployment from the new version, with its defaults as the form values.

| object | catalog-dev | catalog-staging | catalog-prod |
| --- | --- | --- | --- |
| Deployment | `readinessProbe` added; memory request `64Mi` to `128Mi` | `readinessProbe` added; memory request `96Mi` to `128Mi` | `readinessProbe` added; memory request stays `256Mi` |
| Service `<name>` | unchanged | unchanged | unchanged |
| ConfigMap `<name>-config` | unchanged | unchanged | unchanged |

The added probe, the same in all three:

```yaml
readinessProbe:
  httpGet:
    path: /readyz
    port: http
  periodSeconds: 5
  failureThreshold: 3
```

- On every object, `toboggan.md/template` changes from `default/web-app-1-0-0` to the new version.
  `toboggan.md/template-values` names the same values ConfigMap; its `data.template` names the new version, and its
  `data.variables` holds the new version's defaults (`memoryRequest: 128Mi` for dev and staging).
- Unchanged in all three: replicas, image, container port, `envFrom`, CPU request, the Service's ports and selector,
  and the data of `<name>-config`. No memory limit is set: `memoryLimit` has no default.
- The probe and the memory requests are in the pod template, so each Deployment replaces its pods once.

### Merge with must stay 1.1.0

The merge view suggests the series default as Merge with. 1.1.0's default-version label keeps that suggestion on
1.1.0 for all three rebases, because a version saved without being made the default has no label. Without the label
the series default is the newest version, so after the dev rebase the staging rebase would be offered
`1.1.0-catalog-dev`. Merged with that version, staging would take dev's image and `debug` log level without a
conflict, and conflict on `name`, `message`, `color` and `memoryRequest`. With theirs for those rows the new
version's name would be `catalog-dev`, and saving would update dev's objects.

## Not verified

- No file here has been applied to a cluster, and no form or merge view has been opened, so the rebase flow, with
  the options "Rebase onto new template" and "Create new template", has not been run against these files.
- The rebase flow builds yours from `specWithDefaults` with the form values (`startMerge` in
  `components/UITemplate.vue`), and Merge with and Common base as in `data()` and `baseFor()` of
  `components/Merge/TemplateMerge.vue`. The version strings `1.1.0-<name>` are the ones `suggestInputs()` there
  suggests. Merge with can also be set to none, which makes the new version from yours alone.
- The rows, conflicts, resolutions and object changes above were computed offline with node, using the working
  tree's `utils/template-merge.js` (`buildRows`, `assembleSpec`, `specWithDefaults`, `defaultValues`, `mergeBase`,
  `danglingRefs`) and `utils/template-series.js` (`defaultVersion`), and a copy of `generateObjects` without `when`,
  `iterate` and overrides, which these templates do not use. The form values were taken as every 1.0.0 default plus
  the typed values, as `components/Variables/index.vue` fills in defaults. The extension's own `generateObjects` and
  the update in `utils/save-objects.js` were not run.
- That saving staging merged with `1.1.0-catalog-dev` would update dev's objects is read from `utils/save-objects.js`
  (objects are updated by name), not tested.
- The podinfo settings (`PODINFO_PORT`, `PODINFO_UI_MESSAGE`, `PODINFO_UI_COLOR`, `PODINFO_LEVEL`), its default
  port 9898 and color `#34577c`, and the `/readyz` endpoint are recalled from podinfo's documentation, not checked
  against its source. The image tags 6.7.0 and 6.7.1 have not been pulled.
- The eviction order in the Memory Reservation description, and pods being replaced when a Deployment's pod
  template changes, are Kubernetes behaviour recalled from its documentation, not observed.
