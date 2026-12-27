// r33: the relay hello lists every IPv4 this machine can be reached at on a
// local network — including hotspot / virtual adapters that are not on the
// default route (the Windows mobile hotspot at 192.168.137.1 never wins the
// 8.8.8.8 UDP trick, so a phone on the PC hotspot could not learn the LAN
// address and stayed on the tunnel).

export const R33_EDITS = [
  {
    file: "crates/server/src/host.rs",
    what: "hello lan lists all local IPv4 addresses (hotspot adapters included)",
    edits: [
      {
        find: "/// This machine's outbound IPv4 address: the one a phone on the same local\n/// network (Wi-Fi, or a hotspot this computer joined) reaches it at.\nfn lan_addresses() -> Vec<String> {\n    let mut out = Vec::new();\n    if let Ok(socket) = std::net::UdpSocket::bind(\"0.0.0.0:0\")\n        && socket.connect(\"8.8.8.8:80\").is_ok()\n        && let Ok(std::net::SocketAddr::V4(addr)) = socket.local_addr()\n    {\n        let ip = addr.ip().to_string();\n        if !ip.starts_with(\"127.\") {\n            out.push(ip);\n        }\n    }\n    out\n}",
        replace: "/// Every IPv4 address this machine has that a phone on the same local\n/// network (Wi-Fi, or a hotspot this computer shares or joined) can reach.\n/// The default-route address comes first; adapters off the default route\n/// (the Windows mobile hotspot at 192.168.137.1, virtual switches) follow.\nfn lan_addresses() -> Vec<String> {\n    let mut out = Vec::new();\n    let mut push = |ip: String| {\n        if !out.contains(&ip) {\n            out.push(ip);\n        }\n    };\n    if let Ok(socket) = std::net::UdpSocket::bind(\"0.0.0.0:0\")\n        && socket.connect(\"8.8.8.8:80\").is_ok()\n        && let Ok(std::net::SocketAddr::V4(addr)) = socket.local_addr()\n    {\n        let ip = addr.ip().to_string();\n        if !ip.starts_with(\"127.\") && !ip.starts_with(\"169.254.\") {\n            push(ip);\n        }\n    }\n    for ip in local_ipv4_addresses() {\n        push(ip);\n    }\n    out\n}\n\n#[cfg(not(windows))]\nfn local_ipv4_addresses() -> Vec<String> {\n    Vec::new()\n}\n\n/// Every preferred IPv4 address on every adapter. Windows only: the hotspot\n/// adapter is never on the default route. Cached for 30 s so a connection\n/// handshake does not start PowerShell each time.\n#[cfg(windows)]\nfn local_ipv4_addresses() -> Vec<String> {\n    use std::sync::Mutex;\n    use std::sync::OnceLock;\n    use std::time::{Duration, Instant};\n    static CACHE: OnceLock<Mutex<(Instant, Vec<String>)>> = OnceLock::new();\n    let cache = CACHE.get_or_init(|| Mutex::new((Instant::now() - Duration::from_secs(60), Vec::new())));\n    if let Ok(guard) = cache.lock()\n        && guard.0.elapsed() < Duration::from_secs(30)\n    {\n        return guard.1.clone();\n    }\n    let out = std::process::Command::new(\"powershell\")\n        .args([\n            \"-NoProfile\",\n            \"-NonInteractive\",\n            \"-Command\",\n            \"(Get-NetIPAddress -AddressFamily IPv4 -AddressState Preferred | Where-Object { $_.IPAddress -notlike '127.*' -and $_.IPAddress -notlike '169.254.*' }).IPAddress\",\n        ])\n        .output()\n        .ok()\n        .map(|o| {\n            String::from_utf8_lossy(&o.stdout)\n                .lines()\n                .map(|l| l.trim().to_string())\n                .filter(|l| !l.is_empty())\n                .collect::<Vec<_>>()\n        })\n        .unwrap_or_default();\n    if let Ok(mut guard) = cache.lock() {\n        *guard = (Instant::now(), out.clone());\n    }\n    out\n}",
      },
    ],
  },
];
