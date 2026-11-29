# snippet.tf — Real, zero-cost PVE resource: a cloud-init snippet file.
#
# This is the stack's always-on resource. It is a genuine
# provider-managed object (created, diffed and destroyed through the PVE
# API), yet costs nothing and runs nothing — the right shape for a
# validation spike that must hit real resources without touching real
# workloads.
#
# Note: proxmox_virtual_environment_file has NO tags/labels attribute at
# all. FINOPS-001 therefore denies this resource on a real plan; that is a
# recorded finding (see docs/cloud-validation/index.md), not a bug to be
# hidden by adding a fake taggable wrapper resource.

resource "proxmox_virtual_environment_file" "cloudinit" {
  content_type = "snippets"
  datastore_id = var.pve_datastore
  node_name    = var.pve_node
  overwrite    = true

  source_raw {
    # Intentionally inert placeholder: real provisioning secrets live in
    # YOUR environment, never in a repository.
    data      = <<-EOT
      #cloud-config
      # dtds real-provider validation snippet (Proxmox VE)
      runcmd:
        - echo "dtds-validation snippet attached"
    EOT
    file_name = "${var.app_name}-validation-snippet.yml"
  }
}
