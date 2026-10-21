//! Desktop vault master key (ADR-046), kept in a file only the current user can read inside the app data directory,
//! the way local-first desktop apps keep their own secrets. It reaches the sidecar as APORIA_VAULT_KEYS, so the BYOK
//! credentials sealed by apps/api stay readable across restarts. Launching never touches the OS keychain, so it
//! never prompts.

use std::fs::{self, OpenOptions};
use std::io::{ErrorKind, Write};
#[cfg(unix)]
use std::os::unix::fs::{OpenOptionsExt, PermissionsExt};
use std::path::{Path, PathBuf};

use base64::{Engine, engine::general_purpose::STANDARD};

const SECRETS_DIR: &str = "secrets";
const KEY_FILE: &str = "vault-master-key";
/// Key id written into every vault ciphertext. Changing it orphans the credentials sealed under it.
const KEY_ID: &str = "desktop-1";
const KEY_BYTES: usize = 32;

/// Returns the `APORIA_VAULT_KEYS` value (`<keyId>:<base64 key>`), creating the key file on first run.
/// Any failure is an error: a silent fallback to an ephemeral key would make saved credentials unreadable.
pub fn desktop_vault_keys(data_dir: &Path) -> Result<String, String> {
    let dir = secrets_dir(data_dir)?;
    let path = dir.join(KEY_FILE);
    let encoded = match fs::read_to_string(&path) {
        Ok(stored) => {
            let stored = stored.trim().to_string();
            validate(&stored)?;
            stored
        }
        Err(e) if e.kind() == ErrorKind::NotFound => create(&path)?,
        Err(e) => return Err(format!("vault key read failed: {e}")),
    };
    Ok(format!("{KEY_ID}:{encoded}"))
}

/// The secrets directory, private to the current user.
fn secrets_dir(data_dir: &Path) -> Result<PathBuf, String> {
    let dir = data_dir.join(SECRETS_DIR);
    fs::create_dir_all(&dir).map_err(|e| format!("create {}: {e}", dir.display()))?;
    #[cfg(unix)]
    fs::set_permissions(&dir, fs::Permissions::from_mode(0o700))
        .map_err(|e| format!("restrict {}: {e}", dir.display()))?;
    Ok(dir)
}

/// Creates the key exclusively, so two launches racing on first run cannot write different keys.
fn create(path: &Path) -> Result<String, String> {
    let mut key = [0u8; KEY_BYTES];
    getrandom::fill(&mut key).map_err(|e| format!("vault key generation failed: {e}"))?;
    let encoded = STANDARD.encode(key);
    let mut options = OpenOptions::new();
    options.write(true).create_new(true);
    // Windows keeps the app data directory private to the user through its default ACL.
    #[cfg(unix)]
    options.mode(0o600);
    let file = options.open(path);
    match file {
        Ok(mut file) => {
            file.write_all(encoded.as_bytes())
                .and_then(|()| file.sync_all())
                .map_err(|e| format!("vault key write failed: {e}"))?;
            Ok(encoded)
        }
        Err(e) if e.kind() == ErrorKind::AlreadyExists => {
            let stored = fs::read_to_string(path).map_err(|e| format!("vault key read failed: {e}"))?;
            let stored = stored.trim().to_string();
            validate(&stored)?;
            Ok(stored)
        }
        Err(e) => Err(format!("vault key write failed: {e}")),
    }
}

/// Refuses a malformed key instead of replacing it: overwriting would make sealed credentials unrecoverable.
fn validate(encoded: &str) -> Result<(), String> {
    match STANDARD.decode(encoded) {
        Ok(bytes) if bytes.len() == KEY_BYTES => Ok(()),
        _ => Err("the vault key file is malformed; it was left untouched".into()),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn temp_dir() -> PathBuf {
        let dir = std::env::temp_dir().join(format!("aporia-vault-{}", std::process::id()));
        let _ = fs::remove_dir_all(&dir);
        dir
    }

    #[test]
    fn creates_a_private_key_once_and_reuses_it() {
        let dir = temp_dir();
        let first = desktop_vault_keys(&dir).unwrap();
        let second = desktop_vault_keys(&dir).unwrap();
        assert_eq!(first, second);
        assert!(first.starts_with("desktop-1:"));
        #[cfg(unix)]
        let mode = fs::metadata(dir.join(SECRETS_DIR).join(KEY_FILE)).unwrap().permissions().mode();
        #[cfg(unix)]
        assert_eq!(mode & 0o777, 0o600);
        let _ = fs::remove_dir_all(&dir);
    }

    #[test]
    fn refuses_a_malformed_key_without_replacing_it() {
        let dir = temp_dir().with_extension("bad");
        let path = secrets_dir(&dir).unwrap().join(KEY_FILE);
        fs::write(&path, "not-a-key").unwrap();
        assert!(desktop_vault_keys(&dir).is_err());
        assert_eq!(fs::read_to_string(&path).unwrap(), "not-a-key");
        let _ = fs::remove_dir_all(&dir);
    }
}
