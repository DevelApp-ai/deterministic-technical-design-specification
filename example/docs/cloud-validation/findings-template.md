# Findings template — real-provider validation

Copy this template into a new GitHub issue (label: `policy-as-code`) when
the validation runner records a divergence between a real provider and the
pipeline. Worked example:
[issue #71](https://github.com/DevelApp-ai/deterministic-technical-design-specification/issues/71).

A finding reports evidence from a REAL plan. Do not patch the policy inside
the same change that reports it — findings and fixes travel separately so
the evidence trail stays reviewable.

---

## Finding title

<!-- One sentence: which policy misjudges which provider, and in which
     direction (false denial / false pass / cannot verify). -->

## Environment

* Provider / stack: <!-- e.g. Hetzner Cloud, terraform-cloud/hetzner -->
* Provider version: <!-- e.g. hetznercloud/hcloud v1.x.y -->
* Terraform version: <!-- e.g. 1.9.8 -->
* Runner command: <!-- e.g. ./scripts/validate-cloud-provider.sh --stack example/terraform-cloud/hetzner -->
* Report: <!-- path of findings.md under docs/generated/cloud-validation/ -->

## Evidence

<!-- The relevant slice of the generated findings report: stage verdicts
     and the OPA denial output. Attach the plan JSON only with secrets
     scrubbed — plan JSON of these minimal stacks contains variable
     metadata, not token values, but check before pasting. -->

```
(paste findings.md extract here)
```

## Analysis

<!-- Why the divergence happens: the provider schema fact (from
     `terraform validate`/provider docs) versus what the policy assumes.
     Cite the policy file and rule id, e.g. FINOPS-001 in
     policies/terraform/deny_missing_tags.rego. -->

## Impact

<!-- Who else hits this: every user of this provider, every resource of
     the affected type, etc. False denials block honest pipelines; false
     passes silently weaken the control the policy claims to enforce. -->

## Proposed direction (not part of the finding)

<!-- Sketch the fix as a follow-up: policy change, exemption list entry,
     provider-aware normalization, documentation. Keep it out of scope for
     this issue if unsure — the finding itself is the deliverable. -->
