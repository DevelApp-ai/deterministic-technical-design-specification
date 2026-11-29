# firewall.tf — Least-privilege ingress (consistent with SEC-002 / SEC-004).
#
# Port 443 is open to the internet (public HTTPS is not a sensitive port);
# SSH (22) is reachable only from the admin CIDR — never 0.0.0.0/0.

resource "hcloud_firewall" "web" {
  name   = "${var.app_name}-fw"
  labels = local.common_labels

  rule {
    direction   = "in"
    protocol    = "tcp"
    port        = "443"
    source_ips  = ["0.0.0.0/0", "::/0"]
    description = "public HTTPS"
  }

  rule {
    direction   = "in"
    protocol    = "tcp"
    port        = "22"
    source_ips  = [var.admin_cidr]
    description = "SSH from the admin network only"
  }
}
