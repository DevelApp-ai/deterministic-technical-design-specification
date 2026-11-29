# Cloud Provider Validation

This chapter documents the real-provider validation track for the
deterministic pipeline: worked examples for three deliberately different
providers, a validation runner, and the process for turning divergences
into findings instead of hiding them.

It exists because of [issue #2](https://github.com/DevelApp-ai/deterministic-technical-design-specification/issues/2)
("Validate the pipeline against a real cloud provider (beyond `local`)"),
tracked under the pipeline backlog umbrella
[issue #29](https://github.com/DevelApp-ai/deterministic-technical-design-specification/issues/29).

## Status

| Provider | Stack | Tag/label model | `init`+`validate` vs real provider schema | Real `plan` + OPA |
|----------|-------|-----------------|---------------------------------------------|-------------------|
| Hetzner Cloud | `terraform-cloud/hetzner/` | `labels` (map — carries values) | ✅ verified | ⏳ requires `TF_VAR_hcloud_token` (see FINOPS-001 divergence, issue #71) |
| DigitalOcean | `terraform-cloud/digitalocean/` | `tags` (list of strings — no values) | ✅ verified | ⏳ requires `TF_VAR_do_token` |
| Proxmox VE (on-prem) | `terraform-cloud/proxmox/` | file resource: no tag attribute; VM: `tags` (list of strings) | ✅ verified | ⏳ requires `TF_VAR_pve_api_token` |

The three providers were chosen to cover the three tagging permutations a
policy suite can meet in the wild: map-typed (`labels`), list-typed
(`tags`), and absent. Every stack is deliberately minimal: with its
`create_*` flag at the default `false` it plans only real, zero-cost
resources (network/firewall/VPC/snippet) so a full validation run costs
nothing and touches no workload.

## Credential posture (hard requirement)

**Cloud credentials never live in GitHub repository secrets.** They live
in your local environment only:

```bash
export TF_VAR_hcloud_token="..."   # Hetzner Cloud
export TF_VAR_do_token="..."       # DigitalOcean
export TF_VAR_pve_api_token="..."   # Proxmox VE
```

Consequences, by design:

* CI runs credential-free: `terraform init` + `terraform validate` +
  `terraform fmt -check` + `terraform-docs` against the real provider
  schemas downloaded from the public registry. No plan, no secrets.
  See the *CI lane* section below.
* `terraform plan` and `terraform apply` run **only on your machine**,
  where the token is exported. The plan JSON produced there is what the OPA
  gate evaluates.
* The validation runner script never reads, stores, forwards or prints
  credentials; `terraform` consumes them directly during `plan`.

## Quick start

```bash
# Credential-free: everything CI does, on your machine (all 3 stacks)
./scripts/validate-cloud-provider.sh --all --skip-plan --gate

# Full validation with real credentials (Hetzner example)
export TF_VAR_hcloud_token="your-token"
./scripts/validate-cloud-provider.sh                # default: hetzner stack
./scripts/validate-cloud-provider.sh --stack example/terraform-cloud/digitalocean
./scripts/validate-cloud-provider.sh --all          # matrix over all three

# One arbitrary stack anywhere on disk
./scripts/validate-cloud-provider.sh --stack /path/to/some/other/stack
```

Reports land under `docs/generated/cloud-validation/` (git-ignored, never
committed): one `findings.md` per stack plus an aggregate `matrix.md` /
`findings.md`. Each report records the per-stage verdicts, the per-package
OPA denial counts (all nine `terraform.*` policy packages, with the four
CI-gated ones marked), and the output tail of any failing stage.

Exit codes: `0` = run completed (collect mode records everything and
reports); `1` = `--gate` tripped (an OPA denial or hard stage failure);
`2` = usage or tool error.

Apply/destroy cycle (optional, for the full end-to-end claim): set the
stack's `create_*` flag to `true`, run `terraform apply` in the stack
directory, confirm the OPA gates pass on the applied configuration, then
`terraform destroy` and set the flag back. Every stack defaults to
cost-free, workload-free resources precisely so this loop is safe.

## What the runner does per stack

Each stack is first copied to a temporary workspace, so `init`, `validate`
and `plan` never pollute the source tree with `.terraform/`, lock files or
plan binaries.

1. `terraform fmt -check -recursive` — on the source tree, read-only.
2. `terraform init -input=false` — resolves the real provider from
   `registry.terraform.io`.
3. `terraform validate` — the real provider schema check. This stage
   caught four schema assumptions during the spike (see *Findings produced
   by the spike* below) — exactly the kind of divergence `validate` exists
   to surface.
4. `terraform plan -out=plan.bin` → `terraform show -json` — needs real
   credentials; a plan failure caused by a missing token is recorded as a
   finding, never silently upgraded to a pass. Skipped entirely with
   `--skip-plan`.
5. OPA evaluation of all nine `terraform.*` policy packages
   (`finops`, `security`, `iam`, `network`, `tls`, `https`, `dora`,
   `nis2`, `supply_chain`) against the real plan JSON, using the exact
   `opa eval` invocation the CI gate uses. The four CI-gated packages are
   marked in the report.
6. `terraform-docs markdown table` — proves the documentation generator
   consumes the real stack's variables/outputs without modification.

If a stack ships `terraform.tfvars.example` and no `terraform.tfvars`, the
runner plans against the example values (in the temp workspace only) —
the same convention the CI pipeline itself uses.

## CI lane

`.github/workflows/cloud-validation.yml` runs the credential-free subset on
every PR that touches the cloud stacks or the runner:

* matrix over the three stacks
* `terraform fmt -check`, `terraform init`, `terraform validate`
* the same pinned tool versions as the main pipeline
  (Terraform 1.9.8, OPA 0.69.0, terraform-docs 0.19.0)

What this proves continuously: the stacks stay valid against the real
provider schemas (provider upgrades that change the schema break the lane,
which is the point). What it deliberately does not do: produce plans or
evaluate OPA, because that would require credentials in CI.

## Known divergences (validated, not patched)

These are findings against the POLICY LAYER, recorded rather than patched
inside the spike — fixes are follow-up issues, so the evidence trail from
real plans stays intact.

| # | Finding | Status |
|---|---------|--------|
| [#71](https://github.com/DevelApp-ai/deterministic-technical-design-specification/issues/71) | FINOPS-001 reads `tags`; Hetzner exposes `labels`. A correctly labelled Hetzner stack is falsely denied on a real plan. | Open issue |
| F-2 | List-typed tags (DigitalOcean, Proxmox VE VMs) satisfy FINOPS-001's *key* check because the required key names appear as tag strings, but the policy cannot verify tag *values* — the tags carry no values at all. Cost allocation on such providers is key-name-only by schema. | Documented here; policy hardening is a follow-up |
| F-3 | DigitalOcean VPCs have no `tags` attribute in the provider schema at all — FINOPS-001 denies `digitalocean_vpc` on every real plan. The policy's exemption list (`tag_exempt_resource_types`) currently contains only `local_file`. | Documented here; follow-up |
| F-4 | `proxmox_virtual_environment_file` (the Proxmox stack's zero-cost always-on resource) has no tags attribute — same exemption-list gap as F-3. | Documented here; follow-up |
| F-5 | The `https` policy package (SEC-005) is shipped with unit tests but not wired into the CI gate; the runner surfaces that the shipped `example/terraform` reference stack's own example plan violates it (`local_file.deployment_manifest` exposes port 80 without the `redirect-https: "true"` annotation its own unit test documents). | Documented here; follow-up |
| F-6 | The shipped `example/terraform` reference stack is not `terraform fmt` canonical (alignment-only diffs in `locals` blocks). | Documented here; cosmetic follow-up |

Expected FINOPS-001 outcome per worked example on a real plan (the runner
records the authoritative numbers):

| Stack | Resources | Expected FINOPS-001 verdict |
|-------|-----------|------------------------------|
| Hetzner | network, firewall, optional server | DENY on all — `labels` vs `tags` (issue #71) |
| DigitalOcean | VPC, firewall, optional droplet | DENY on the VPC (F-3); firewall and droplet pass the key check (F-2 nuance) |
| Proxmox | snippet file, optional VM | DENY on the file (F-4); VM passes the key check (F-2 nuance) |

## Provider swap checklist

The worked examples double as adapters. To validate the pipeline against
your own provider (including non-hyperscaler and on-prem providers):

1. Copy the closest stack directory (Hetzner for map-typed labels,
   DigitalOcean for list-typed tags, Proxmox when resources cannot be
   tagged at all).
2. Swap the `required_providers` block and the `provider` block. Keep the
   credential variable `sensitive` with no default — the plan must fail
   loudly without an exported token.
3. Keep the four mandatory FinOps keys (environment, app_name, owner,
   cost_center) in whatever tag/label attribute the provider offers, and
   keep them as literals or locals — do not invent fake attributes.
4. Keep the cost posture: default-off paid resources; zero-cost
   always-on resources only.
5. Run the runner: `./scripts/validate-cloud-provider.sh --stack <your-stack>`.
6. Record every divergence using [findings-template.md](findings-template.md)
   and file it as an issue. That report is the deliverable issue #2 asks
   for: how the pipeline behaves on YOUR provider, reported like any user
   would.

## Cross-repo validation (Backstage-Infrastructure-Ordering)

The runner accepts any tree of stacks, which makes a second repo's
generated Terraform examples a validation corpus:

```bash
./scripts/validate-cloud-provider.sh --matrix /path/to/Backstage-Infrastructure-Ordering/infra/terraform/examples
```

Known facts for that corpus (recorded so the run is interpretable):

* The examples use the custom `develapp` provider
  (`registry.terraform.io/develapp/develapp`), which is **not published on
  the public Terraform Registry** — `terraform init` fails with
  *"provider registry registry.terraform.io does not have a provider named
  registry.terraform.io/develapp/develapp"*. The runner records this as an
  init failure per stack; it is a property of the corpus, not of the
  pipeline.
* To get past `init`, point the temp workspace at a local provider mirror
  (e.g. a filesystem mirror built from the provider binary) via
  `TF_CLI_CONFIG_FILE`, or use the same provider-mirror setup the source
  repo's own environment uses. The runner's temp-copy isolation guarantees
  the source repo's tree stays untouched either way.
* A `plan` against the emulated CloudStack-style endpoint (localhost,
  dummy credentials) exercises the same init→plan→OPA→docs path as the
  cloud stacks.

Because every stack is copied to a temp workspace first, `--matrix` never
writes `.terraform/`, `.terraform.lock.hcl` or plan files into the source
repository — verified: zero artifacts left behind.

## Reporting findings

Every divergence you hit on a real provider is a deliverable. Use
[findings-template.md](findings-template.md) and open an issue with the
`policy-as-code` label. Issue #71 is the worked example of the format.
Findings first, fixes second: a finding with a real plan attached is what
makes the policy fix reviewable.
