// The relay hello tells the phone which address this computer has on its own
// network (Wi-Fi, or a hotspot the phone shares), so the phone can dial the
// pairing host directly over the LAN instead of staying on the tunnel.

export const R24_EDITS = [
  {
    file: "crates/server/src/host.rs",
    what: "hello carries this machine's LAN IPv4 address",
    edits: [
      {
        find: "    hello[\"os\"] = json!(std::env::consts::OS);",
        replace: "    hello[\"os\"] = json!(std::env::consts::OS);\n    // The phone dials its paired address over the local network when it can.\n    hello[\"lan\"] = json!(lan_addresses());",
      },
      {
        find: "pub fn hello(terminals: bool) -> Value {",
        replace: "/// This machine's outbound IPv4 address: the one a phone on the same local\n/// network (Wi-Fi, or a hotspot this computer joined) reaches it at.\nfn lan_addresses() -> Vec<String> {\n    let mut out = Vec::new();\n    if let Ok(socket) = std::net::UdpSocket::bind(\"0.0.0.0:0\")\n        && socket.connect(\"8.8.8.8:80\").is_ok()\n        && let Ok(std::net::SocketAddr::V4(addr)) = socket.local_addr()\n    {\n        let ip = addr.ip().to_string();\n        if !ip.starts_with(\"127.\") {\n            out.push(ip);\n        }\n    }\n    out\n}\n\npub fn hello(terminals: bool) -> Value {",
      },
    ],
  },
];
