# variables.tf — Input variables for the Hetzner Cloud validation stack.
# terraform-docs reads these declarations to generate the Inputs table in
# the validation report (docs/generated/cloud-validation/).

variable "hcloud_token" {
  type        = string
  sensitive   = true
  description = "Hetzner Cloud API token. Provide via the environment (export TF_VAR_hcloud_token=...) — never in a tfvars file, never in repository secrets. A read-only token is sufficient for a plan-only validation run."
  # No default on purpose: terraform plan/apply fail loudly when the
  # environment variable is absent, instead of silently planning with an
  # empty credential.
}

variable "environment" {
  type        = string
  description = "Deployment environment (dev | staging | prod). Feeds the environment cost-allocation label."
  default     = "dev"
}

variable "app_name" {
  type        = string
  description = "Application name. Feeds the app_name cost-allocation label and resource names."
  default     = "dtds-validation"
}

variable "owner" {
  type        = string
  description = "Owning team. Feeds the owner cost-allocation label."
  default     = "platform-team"
}

variable "cost_center" {
  type        = string
  description = "Cost center code. Feeds the cost_center cost-allocation label."
  default     = "CC-1234"
}

variable "location" {
  type        = string
  description = "Hetzner location for the optional validation server (e.g. fsn1, nbg1, hel1)."
  default     = "fsn1"
}

variable "server_type" {
  type        = string
  description = "Hetzner server type for the optional validation server (e.g. cx22). Only provisioned when create_server = true."
  default     = "cx22"
}

variable "create_server" {
  type        = bool
  description = "Provision the optional paid validation server (full end-to-end apply/destroy run). Default false keeps the stack cost-free: network + firewall only."
  default     = false
}

variable "admin_cidr" {
  type        = string
  description = "Source CIDR allowed to reach SSH (port 22) on the firewall. Set to YOUR admin network — never 0.0.0.0/0."
  default     = "10.0.0.0/8"
}
