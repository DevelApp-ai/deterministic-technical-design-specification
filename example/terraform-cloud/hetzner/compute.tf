# compute.tf — Optional validation server (paid; off by default).
#
# With create_server = false the spike is cost-free: network + firewall are
# real, zero-cost API resources.  Enable the server for a full end-to-end
# apply/destroy cycle against a paid resource, and destroy it afterwards.

resource "hcloud_server" "web" {
  count = var.create_server ? 1 : 0

  name        = "${var.app_name}-web"
  server_type = var.server_type
  image       = "debian-12"
  location    = var.location
  labels      = local.common_labels

  firewall_ids = [hcloud_firewall.web.id]

  public_net {
    ipv4_enabled = true
    ipv6_enabled = true
  }

  network {
    network_id = hcloud_network.private.id
    ip         = "10.0.1.10"
  }

  depends_on = [hcloud_network_subnet.web]
}
