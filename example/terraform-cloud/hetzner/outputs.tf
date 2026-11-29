# outputs.tf — Output values for the Hetzner Cloud validation stack.
# terraform-docs reads these declarations to generate the Outputs table in
# the validation report.

output "network_id" {
  description = "ID of the private network."
  value       = hcloud_network.private.id
}

output "network_name" {
  description = "Name of the private network."
  value       = hcloud_network.private.name
}

output "firewall_id" {
  description = "ID of the least-privilege firewall."
  value       = hcloud_firewall.web.id
}

output "server_ipv4" {
  description = "Public IPv4 address of the optional validation server (null when create_server = false)."
  value       = var.create_server ? hcloud_server.web[0].ipv4_address : null
}
