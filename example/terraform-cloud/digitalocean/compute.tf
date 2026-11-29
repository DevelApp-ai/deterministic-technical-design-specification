# compute.tf — Optional validation droplet (paid; off by default).
#
# With create_droplet = false the spike is cost-free: VPC + firewall are
# real, zero-cost API resources.  Enable the droplet for a full end-to-end
# apply/destroy cycle against a paid resource, and destroy it afterwards.

resource "digitalocean_droplet" "web" {
  count = var.create_droplet ? 1 : 0

  name   = "${var.app_name}-web"
  region = var.region
  size   = var.droplet_size
  image  = var.droplet_image
  tags   = local.common_tags

  vpc_uuid = digitalocean_vpc.private.id
}
