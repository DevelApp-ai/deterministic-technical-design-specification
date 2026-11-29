# variables.tf — Input variables for the DigitalOcean validation stack.
# terraform-docs reads these declarations to generate the Inputs table in
# the validation report (docs/generated/cloud-validation/).

variable "do_token" {
  type        = string
  sensitive   = true
  description = "DigitalOcean API token. Provide via the environment (export TF_VAR_do_token=...) — never in a tfvars file, never in repository secrets. A read-only token is sufficient for a plan-only validation run."
  # No default on purpose: terraform plan/apply fail loudly when the
  # environment variable is absent, instead of silently planning with an
  # empty credential.
}

variable "region" {
  type        = string
  description = "DigitalOcean region slug for the VPC and the optional droplet (e.g. fra1, ams3, nyc3)."
  default     = "fra1"
}

variable "environment" {
  type        = string
  description = "Deployment environment (dev | staging | prod). Recorded as a cost-allocation tag."
  default     = "dev"
}

variable "app_name" {
  type        = string
  description = "Application name. Recorded as a cost-allocation tag and used in resource names."
  default     = "dtds-validation"
}

variable "owner" {
  type        = string
  description = "Owning team. Recorded as a cost-allocation tag."
  default     = "platform-team"
}

variable "cost_center" {
  type        = string
  description = "Cost center code. Recorded as a cost-allocation tag."
  default     = "CC-1234"
}

variable "droplet_size" {
  type        = string
  description = "Droplet size slug for the optional validation droplet (e.g. s-1vcpu-1gb). Only provisioned when create_droplet = true."
  default     = "s-1vcpu-1gb"
}

variable "droplet_image" {
  type        = string
  description = "Image slug for the optional validation droplet."
  default     = "debian-12"
}

variable "create_droplet" {
  type        = bool
  description = "Provision the optional paid validation droplet (full end-to-end apply/destroy run). Default false keeps the stack cost-free: VPC + firewall only."
  default     = false
}

variable "admin_cidr" {
  type        = string
  description = "Source CIDR allowed to reach SSH (port 22) on the firewall. Set to YOUR admin network — never 0.0.0.0/0."
  default     = "10.0.0.0/8"
}
