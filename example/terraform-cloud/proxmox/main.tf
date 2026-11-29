# main.tf — Proxmox VE worked example (real-provider validation, issue #2).
#
# The example pipeline's default stack (../../terraform/) uses the `local`
# provider so every CI lane runs credential-free (ADR-0001).  This stack is
# the on-prem counterpart of the real-provider spike: Proxmox VE is
# self-hosted virtualization rather than a public cloud, which exercises a
# third tagging permutation — the `bpg/proxmox` provider gives the
# low-level `proxmox_virtual_environment_file` resource NO tag attribute at
# all, while `proxmox_virtual_environment_vm` exposes `tags` as a list of
# strings.  Both outcomes are recorded in the validation report; see
# docs/cloud-validation/index.md ("Known divergences") and issue #71.
#
# Credential posture (hard requirement, see docs/cloud-validation/index.md):
#   * The API token is read from the environment (TF_VAR_pve_api_token) —
#     never from a tfvars file, never from a repository secret, never
#     committed.
#   * `terraform validate` and CI run WITHOUT credentials; `terraform plan`
#     and `terraform apply` run only on a machine where the token is present.
#
# Cost posture: with create_vm = false (the default) this stack creates only
# a cloud-init snippet file — a real, API-managed PVE resource with no cost
# and no running workload.  Set create_vm = true to clone a VM from a
# golden template for the full end-to-end apply/destroy cycle, and destroy
# it afterwards.  The VM stays powered off.

terraform {
  required_version = ">= 1.5.0"

  required_providers {
    proxmox = {
      source  = "bpg/proxmox"
      version = "~> 0.66"
    }
  }
}

provider "proxmox" {
  # Never hard-code credentials here.  Export them instead:
  #   export TF_VAR_pve_endpoint="https://pve.example.com:8006/"
  #   export TF_VAR_pve_api_token="root@pam!dtds=xxxxxxxx-yyyy-zzzz"
  endpoint  = var.pve_endpoint
  api_token = var.pve_api_token
  insecure  = var.pve_insecure
}

# ---------------------------------------------------------------------------
# Locals — cost-allocation tags (FinOps as Code)
#
# The four mandatory keys mirror FINOPS-001
# (policies/terraform/deny_missing_tags.rego).  Proxmox VM tags are
# free-form strings, not key/value pairs: the tags below carry the required
# KEY NAMES so the OPA key check finds them, but they cannot carry values
# the way Hetzner labels can.  The snippet file resource cannot be tagged
# at all.  Both limitations are real findings, recorded in the validation
# report rather than hidden.
# ---------------------------------------------------------------------------

locals {
  common_tags = ["environment", "app_name", "owner", "cost_center", "managed_by"]
}
