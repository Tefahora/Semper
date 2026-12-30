//! Writes what the user says. The voice stays on this computer, and is not kept:
//! only the model that understands it is downloaded, once, when it is first needed.

use std::{
    path::{Path, PathBuf},
    sync::{
        Arc, Mutex as Lock, PoisonError,
        atomic::{AtomicBool, AtomicU64, Ordering},
    },
    time::Duration,
};

use anyhow::{Context, Result, bail};
use sha2::{Digest, Sha256};
use tauri::{AppHandle, Manager, is_dev};
use tokio::{io::AsyncWriteExt, sync::Mutex};
use transcribe_cpp::{Model, RunOptions, Session};
use webview2_com::{
    Microsoft::Web::WebView2::Win32::{
        COREWEBVIEW2_PERMISSION_KIND, COREWEBVIEW2_PERMISSION_KIND_MICROPHONE,
        COREWEBVIEW2_PERMISSION_STATE_ALLOW,
    },
    PermissionRequestedEventHandler, take_pwstr,
};

/// Apache-2.0, by Cohere: 14 languages. Always this very file.
const ADDRESS: &str = "https://huggingface.co/handy-computer/cohere-transcribe-2.0-nano-gguf/resolve/e964315c3683c5c767418452ccce0819f455ac11/cohere-transcribe-2.0-nano-Q8_0.gguf";
const SHA256: &str = "2afb16bce03e75f2c25aefc3dbc0eaba8734a98a6ddb3bba50147d6b6fcbcd89";
pub const SIZE: u64 = 527_797_280;
/// Without a word from the site for that long, it is over.
const SILENCE: Duration = Duration::from_secs(30);
/// Nothing to write for that long: the model leaves the memory.
const IDLE: Duration = Duration::from_secs(30);

pub struct Dictation {
    folder: PathBuf,
    /// Held while the model is downloaded, used or removed.
    busy: Mutex<()>,
    stop: AtomicBool,
    /// The model, while somebody speaks: 500 MB of memory.
    open: Arc<Lock<Option<Session>>>,
    /// How many times it was used.
    uses: Arc<AtomicU64>,
}

fn held(open: &Lock<Option<Session>>) -> std::sync::MutexGuard<'_, Option<Session>> {
    open.lock().unwrap_or_else(PoisonError::into_inner)
}

impl Dictation {
    pub fn new(folder: PathBuf) -> Self {
        Self {
            folder,
            busy: Mutex::new(()),
            stop: AtomicBool::new(false),
            open: Arc::default(),
            uses: Arc::default(),
        }
    }

    /// Named after what it holds: another model is another file.
    fn model(&self) -> PathBuf {
        self.folder.join(format!("{}.gguf", &SHA256[..16]))
    }

    /// Whether the model is there. It only takes its name once it is whole.
    pub fn is_ready(&self) -> bool {
        self.model().is_file()
    }

    pub fn stop(&self) {
        self.stop.store(true, Ordering::Relaxed);
    }

    /// Downloads the model, telling how much of it came. False if the user stopped it.
    pub async fn prepare(&self, told: impl Fn(u64)) -> Result<bool> {
        let _busy = self
            .busy
            .try_lock()
            .context("it is already being downloaded")?;
        if self.is_ready() {
            return Ok(true);
        }
        self.stop.store(false, Ordering::Relaxed);
        tokio::fs::create_dir_all(&self.folder).await?;
        let coming = self.folder.join("coming");
        let whole = self.download(&coming, told).await;
        if matches!(whole, Ok(true)) {
            tokio::fs::rename(&coming, self.model()).await?;
        } else {
            let _ = tokio::fs::remove_file(&coming).await;
        }
        whole
    }

    async fn download(&self, to: &Path, told: impl Fn(u64)) -> Result<bool> {
        let mut answer = reqwest::Client::builder()
            .https_only(true)
            .connect_timeout(SILENCE)
            .read_timeout(SILENCE)
            .build()?
            .get(ADDRESS)
            .send()
            .await?
            .error_for_status()?;
        let mut file = tokio::fs::File::create(to).await?;
        let (mut hash, mut size, mut said) = (Sha256::new(), 0, 0);
        while let Some(bytes) = answer.chunk().await? {
            if self.stop.load(Ordering::Relaxed) {
                return Ok(false);
            }
            size += bytes.len() as u64;
            if size > SIZE {
                break;
            }
            hash.update(&bytes);
            file.write_all(&bytes).await?;
            if size - said > SIZE / 200 {
                said = size;
                told(size);
            }
        }
        file.flush().await?;
        file.sync_all().await?;
        let hash: String = hash.finalize().iter().map(|b| format!("{b:02x}")).collect();
        if size != SIZE || hash != SHA256 {
            bail!("what was downloaded is not the expected file");
        }
        Ok(true)
    }

    pub async fn remove(&self) -> Result<()> {
        let _busy = self.busy.lock().await;
        held(&self.open).take();
        match tokio::fs::remove_file(self.model()).await {
            Err(error) if error.kind() != std::io::ErrorKind::NotFound => Err(error.into()),
            _ => Ok(()),
        }
    }

    /// The words of a sound: 16,000 numbers a second, 32 bits each.
    /// Asked for again and again while the user speaks, then the model is closed.
    pub async fn write(&self, sound: &[u8]) -> Result<String> {
        let _busy = self.busy.lock().await;
        if !self.is_ready() {
            bail!("the model is not there");
        }
        let model = self.model();
        let sound: Vec<f32> = sound
            .as_chunks()
            .0
            .iter()
            .map(|part| f32::from_le_bytes(*part))
            .collect();
        let open = self.open.clone();
        let words = tokio::task::spawn_blocking(move || {
            let mut open = held(&open);
            let session = match &mut *open {
                Some(session) => session,
                none => none.insert(Model::load(model)?.session()?),
            };
            Ok(session
                .run(&sound, &RunOptions::default())?
                .text
                .trim()
                .into())
        })
        .await?;
        let use_now = self.uses.fetch_add(1, Ordering::Relaxed) + 1;
        let (open, uses) = (self.open.clone(), self.uses.clone());
        tokio::spawn(async move {
            tokio::time::sleep(IDLE).await;
            if uses.load(Ordering::Relaxed) == use_now {
                held(&open).take();
            }
        });
        words
    }
}

/// The page of the app may listen: it only does when the user asks. WebView2
/// would ask in a window of its own. Anything else in it keeps the usual rules.
pub fn allow_microphone(app: &AppHandle) -> Result<()> {
    let Some(window) = app.get_webview_window("main") else {
        return Ok(());
    };
    let own = match &app.config().build.dev_url {
        Some(url) if is_dev() => url.to_string(),
        _ => "http://tauri.localhost/".into(),
    };
    window.with_webview(move |webview| {
        let handler = PermissionRequestedEventHandler::create(Box::new(move |_, args| {
            let Some(args) = args else { return Ok(()) };
            // SAFETY: the pointers are valid during the call, and `take_pwstr`
            // frees what it receives.
            unsafe {
                let mut kind = COREWEBVIEW2_PERMISSION_KIND::default();
                args.PermissionKind(&mut kind)?;
                let mut page = Default::default();
                args.Uri(&mut page)?;
                if kind == COREWEBVIEW2_PERMISSION_KIND_MICROPHONE
                    && take_pwstr(page).starts_with(&own)
                {
                    args.SetState(COREWEBVIEW2_PERMISSION_STATE_ALLOW)?;
                }
            }
            Ok(())
        }));
        let mut token = 0;
        // SAFETY: called on the thread of the webview.
        let added = unsafe {
            let core = webview.controller().CoreWebView2();
            core.and_then(|core| core.add_PermissionRequested(&handler, &mut token))
        };
        if let Err(error) = added {
            eprintln!("the microphone will be asked for by WebView2: {error}");
        }
    })?;
    Ok(())
}
