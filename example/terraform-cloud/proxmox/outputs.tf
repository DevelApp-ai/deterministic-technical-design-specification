# outputs.tf — Output values for the Proxmox VE validation stack.
# terraform-docs reads these declarations to generate the Outputs table in
# the validation report.

output "snippet_file_id" {
  description = "ID (datastore path) of the cloud-init snippet file."
  value       = proxmox_virtual_environment_file.cloudinit.id
}

output "snippet_file_path" {
  description = "Datastore path of the cloud-init snippet file."
  value       = "local:snippets/${var.app_name}-validation-snippet.yml"
}

output "validation_vm_id" {
  description = "VMID of the optional validation VM (null when create_vm = false)."
  value       = var.create_vm ? proxmox_virtual_environment_vm.validation[0].vm_id : null
}
