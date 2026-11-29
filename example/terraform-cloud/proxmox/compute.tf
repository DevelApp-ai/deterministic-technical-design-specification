# compute.tf — Optional validation VM cloned from a golden template
# (off by default, stays powered off).
#
# With create_vm = false the spike is cost-free and workload-free: the
# snippet file is a real, zero-cost API resource.  Enable the clone for a
# full end-to-end apply/destroy cycle against a running PVE object, and
# destroy it afterwards.  started = false guarantees the cloned VM never
# boots.

resource "proxmox_virtual_environment_vm" "validation" {
  count = var.create_vm ? 1 : 0

  node_name = var.pve_node
  name      = "${var.app_name}-validation"
  vm_id     = var.vm_id
  tags      = local.common_tags
  started   = false

  # bpg/proxmox clones by the template's numeric VMID (provider schema,
  # verified with `terraform validate`), not by its name.
  clone {
    vm_id        = var.pve_template_vm_id
    full         = true
    datastore_id = var.pve_datastore
  }
}
