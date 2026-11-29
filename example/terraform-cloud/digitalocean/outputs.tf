# outputs.tf — Output values for the DigitalOcean validation stack.
# terraform-docs reads these declarations to generate the Outputs table in
# the validation report.

output "vpc_id" {
  description = "ID of the VPC."
  value       = digitalocean_vpc.private.id
}

output "vpc_urn" {
  description = "URN of the VPC."
  value       = digitalocean_vpc.private.urn
}

output "firewall_id" {
  description = "ID of the least-privilege firewall."
  value       = digitalocean_firewall.web.id
}

output "droplet_ipv4" {
  description = "Public IPv4 address of the optional validation droplet (null when create_droplet = false)."
  value       = var.create_droplet ? digitalocean_droplet.web[0].ipv4_address : null
}
