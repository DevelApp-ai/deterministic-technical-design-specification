# network.tf — Private network (RFC-1918, consistent with SEC-004).

resource "hcloud_network" "private" {
  name     = "${var.app_name}-net"
  ip_range = "10.0.0.0/16"
  labels   = local.common_labels
}

resource "hcloud_network_subnet" "web" {
  network_id   = hcloud_network.private.id
  type         = "cloud"
  network_zone = "eu-central"
  ip_range     = "10.0.1.0/24"
}
