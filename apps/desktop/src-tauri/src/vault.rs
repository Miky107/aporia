//! Desktop vault master key, kept in the OS keychain (ADR-046). It reaches the sidecar as APORIA_VAULT_KEYS,
//! so the BYOK credentials sealed by apps/api stay readable across restarts.

use base64::{Engine, engine::general_purpose::STANDARD};
use keyring::{Entry, Error as KeyringError};

const SERVICE: &str = "app.aporia.desktop";
const ACCOUNT: &str = "vault-master-key";
/// Key id written into every vault ciphertext. Changing it orphans the credentials sealed under it.
const KEY_ID: &str = "desktop-1";
const KEY_BYTES: usize = 32;

/// Returns the `APORIA_VAULT_KEYS` value (`<keyId>:<base64 key>`), creating the keychain entry on first run.
/// Any keychain failure is an error: a silent fallback to an ephemeral key would make saved credentials unreadable.
pub fn desktop_vault_keys() -> Result<String, String> {
    let entry = Entry::new(SERVICE, ACCOUNT).map_err(|e| format!("OS keychain unavailable: {e}"))?;
    let encoded = match entry.get_password() {
        Ok(stored) => {
            validate(&stored)?;
            stored
        }
        Err(KeyringError::NoEntry) => create(&entry)?,
        Err(e) => return Err(format!("OS keychain read failed: {e}")),
    };
    Ok(format!("{KEY_ID}:{encoded}"))
}

fn create(entry: &Entry) -> Result<String, String> {
    let mut key = [0u8; KEY_BYTES];
    getrandom::fill(&mut key).map_err(|e| format!("vault key generation failed: {e}"))?;
    let encoded = STANDARD.encode(key);
    entry
        .set_password(&encoded)
        .map_err(|e| format!("OS keychain write failed: {e}"))?;
    Ok(encoded)
}

/// Refuses a malformed entry instead of replacing it: overwriting would make sealed credentials unrecoverable.
fn validate(encoded: &str) -> Result<(), String> {
    match STANDARD.decode(encoded) {
        Ok(bytes) if bytes.len() == KEY_BYTES => Ok(()),
        _ => Err("the vault key in the OS keychain is malformed; it was left untouched".into()),
    }
}
