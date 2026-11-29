# main.tf — Hetzner Cloud worked example (real-provider validation, issue #2).
#
# The example pipeline's default stack (../../terraform/) uses the `local`
# provider so every CI lane runs credential-free (ADR-0001).  This stack is
# its real-provider counterpart: a minimal set of REAL cloud resources used
# to validate the pipeline's central claim — that swapping in a real
# provider leaves the OPA gates, terraform-docs, and the docs assembly
# working — against genuine provider plan JSON and state.
#
# Sibling worked examples: ../digitalocean/ (tags-typed provider),
# ../proxmox/ (on-prem virtualization).  Every stack is provider-swappable;
# see docs/cloud-validation/index.md for the adapter checklist.
#
# Credential posture (hard requirement, see docs/cloud-validation/index.md):
#   * The API token is read from the environment (TF_VAR_hcloud_token) —
#     never from a tfvars file, never from a repository secret, never
#     committed.
#   * `terraform validate` and CI run WITHOUT credentials; `terraform plan`
#     and `terraform apply` run only on a machine where the token is present.
#
# Cost posture: with create_server = false (the default) this stack creates
# only a private network and a firewall — real, API-managed resources with
# no hourly cost.  Set create_server = true to include a small paid instance
# for the full end-to-end apply/destroy cycle, and destroy it afterwards.

terraform {
  required_version = ">= 1.5.0"

  required_providers {
    hcloud = {
      source  = "hetznercloud/hcloud"
      version = "~> 1.51"
    }
  }
}

provider "hcloud" {
  # Never hard-code the token here.  Export it instead:
  #   export TF_VAR_hcloud_token="..."
  token = var.hcloud_token
}

# ---------------------------------------------------------------------------
# Locals — cost-allocation labels (FinOps as Code)
#
# The four keys mirror the mandatory FinOps tags of FINOPS-001
# (policies/terraform/deny_missing_tags.rego).  Hetzner exposes them as
# `labels` rather than `tags` — a real-plan divergence the validation run is
# expected to surface; see docs/cloud-validation/index.md ("Known
# divergences") and follow-up issue #71.
# ---------------------------------------------------------------------------

locals {
  common_labels = {
    environment = var.environment
    app_name    = var.app_name
    owner       = var.owner
    cost_center = var.cost_center
    managed_by  = "terraform"
  }
}
