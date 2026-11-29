# variables.tf — Input variables for the Proxmox VE validation stack.
# terraform-docs reads these declarations to generate the Inputs table in
# the validation report (docs/generated/cloud-validation/).

variable "pve_endpoint" {
  type        = string
  description = "Proxmox VE API endpoint URL, e.g. https://pve.example.com:8006/."
  default     = "https://pve.example.com:8006/"
}

variable "pve_api_token" {
  type        = string
  sensitive   = true
  description = "Proxmox VE API token in the form 'user@realm!tokenid=uuid'. Provide via the environment (export TF_VAR_pve_api_token=...) — never in a tfvars file, never in repository secrets. A token with PVEVMUser-level privileges on the target pool is sufficient."
  # No default on purpose: terraform plan/apply fail loudly when the
  # environment variable is absent, instead of silently planning with an
  # empty credential.
}

variable "pve_insecure" {
  type        = bool
  description = "Skip TLS verification of the PVE API endpoint (true only for lab endpoints with self-signed certificates)."
  default     = true
}

variable "pve_node" {
  type        = string
  description = "Target PVE node name for the snippet file and the optional validation VM."
  default     = "pve01"
}

variable "pve_datastore" {
  type        = string
  description = "Target datastore for the cloud-init snippet file (typically 'local')."
  default     = "local"
}

variable "environment" {
  type        = string
  description = "Deployment environment (dev | staging | prod). Recorded as a cost-allocation tag on the optional VM."
  default     = "dev"
}

variable "app_name" {
  type        = string
  description = "Application name. Recorded as a cost-allocation tag and used in resource names."
  default     = "dtds-validation"
}

variable "owner" {
  type        = string
  description = "Owning team. Recorded as a cost-allocation tag on the optional VM."
  default     = "platform-team"
}

variable "cost_center" {
  type        = string
  description = "Cost center code. Recorded as a cost-allocation tag on the optional VM."
  default     = "CC-1234"
}

variable "create_vm" {
  type        = bool
  description = "Clone the optional validation VM from a golden template (full end-to-end apply/destroy run). Default false keeps the stack cost-free and workload-free: snippet file only."
  default     = false
}

variable "pve_template_vm_id" {
  type        = number
  description = "VMID of the golden template VM to clone when create_vm = true (bpg/proxmox clones by numeric VMID, not by name)."
  default     = 9000
}

variable "vm_id" {
  type        = number
  description = "VMID for the optional validation VM on the PVE cluster (must be free)."
  default     = 9100
}
