# main.tf — DigitalOcean worked example (real-provider validation, issue #2).
#
# The example pipeline's default stack (../../terraform/) uses the `local`
# provider so every CI lane runs credential-free (ADR-0001).  This stack is
# one of its real-provider counterparts, deliberately using a provider whose
# tagging model differs from Hetzner's: DigitalOcean exposes `tags` as a
# list of strings rather than a map, which is exactly the kind of
# provider-schema permutation the validation spike exists to exercise.
# See docs/cloud-validation/index.md ("Known divergences") and issue #71.
#
# Credential posture (hard requirement, see docs/cloud-validation/index.md):
#   * The API token is read from the environment (TF_VAR_do_token) — never
#     from a tfvars file, never from a repository secret, never committed.
#   * `terraform validate` and CI run WITHOUT credentials; `terraform plan`
#     and `terraform apply` run only on a machine where the token is present.
#
# Cost posture: with create_droplet = false (the default) this stack creates
# only a VPC and a firewall — real, API-managed resources with no hourly
# cost.  Set create_droplet = true to include a small paid droplet for the
# full end-to-end apply/destroy cycle, and destroy it afterwards.

terraform {
  required_version = ">= 1.5.0"

  required_providers {
    digitalocean = {
      source  = "digitalocean/digitalocean"
      version = "~> 2.0"
    }
  }
}

provider "digitalocean" {
  # Never hard-code the token here.  Export it instead:
  #   export TF_VAR_do_token="..."
  token = var.do_token
}

# ---------------------------------------------------------------------------
# Locals — cost-allocation tags (FinOps as Code)
#
# The four mandatory keys mirror FINOPS-001
# (policies/terraform/deny_missing_tags.rego).  DigitalOcean tags are
# free-form strings, not key/value pairs: the tags below carry the required
# KEY NAMES so the OPA key check finds them, but they cannot carry values
# the way Hetzner labels can.  That limitation is a real finding, recorded
# in the validation report rather than hidden.
# ---------------------------------------------------------------------------

locals {
  common_tags = ["environment", "app_name", "owner", "cost_center", "managed_by"]
}
