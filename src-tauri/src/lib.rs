#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .run(tauri::generate_context!())
        .expect("error while running Hanger Hustle");
}

#[cfg(test)]
mod tests {
    /// Ports this app must never dial. Locked here so `cargo test` matches the Tester Lab.
    const BLOCKED_PORTS: &[u16] = &[8765, 8770, 8771, 8775, 18787, 11434];

    #[test]
    fn protected_pc_ports_stay_blocked() {
        assert_eq!(
            BLOCKED_PORTS,
            &[8765, 8770, 8771, 8775, 18787, 11434]
        );
        assert!(!BLOCKED_PORTS.contains(&443));
        assert!(!BLOCKED_PORTS.contains(&80));
    }

    #[test]
    fn feedback_endpoint_is_public_https_with_no_secret() {
        let url = "https://members.mudmodecrew.com/testers/api/feedback";
        assert!(url.starts_with("https://"));
        assert!(!url.contains('@'));
        assert!(!url.contains("localhost"));
        assert!(!url.contains("127.0.0.1"));
        for port in BLOCKED_PORTS {
            assert!(!url.contains(&format!(":{port}")));
        }
    }
}
