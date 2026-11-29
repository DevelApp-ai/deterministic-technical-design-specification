# network.tf — VPC (RFC-1918, consistent with SEC-004) and firewall.

resource "digitalocean_vpc" "private" {
  name     = "${var.app_name}-vpc"
  region   = var.region
  ip_range = "10.116.0.0/20"

  # NOTE: digitalocean_vpc has NO tags attribute at all (provider schema,
  # verified with `terraform validate`).  FINOPS-001 therefore denies this
  # resource on a real plan — a recorded finding about resource-type
  # exemptions, not a stack defect; see docs/cloud-validation/index.md.
  # The firewall below carries the cost-allocation tags.
}

# Least-privilege ingress (consistent with SEC-002 / SEC-004):
# 443 public, SSH restricted to the admin CIDR — never 0.0.0.0/0.
# NOTE: digitalocean_firewall has no VPC binding argument (provider schema,
# verified with `terraform validate`): DO firewalls are account/region-scoped
# and attach to droplets via droplet_ids/tags.
resource "digitalocean_firewall" "web" {
  name = "${var.app_name}-fw"
  tags = local.common_tags

  # Public HTTPS.
  inbound_rule {
    protocol         = "tcp"
    port_range       = "443"
    source_addresses = ["0.0.0.0/0", "::/0"]
  }

  # SSH from the admin network only.
  inbound_rule {
    protocol         = "tcp"
    port_range       = "22"
    source_addresses = [var.admin_cidr]
  }

  # Attach the optional droplet when it is created (empty otherwise).
  droplet_ids = digitalocean_droplet.web[*].id
}
