//! Keeps the computer from going to sleep. The screen may still turn off.

use std::sync::mpsc;

use windows::Win32::System::Power::{
    ES_CONTINUOUS, ES_SYSTEM_REQUIRED, EXECUTION_STATE, SetThreadExecutionState,
};

/// Windows ties the request to the thread that makes it, so it has its own.
/// The request ends with SEMPER.
pub struct Awake(mpsc::Sender<bool>);

impl Awake {
    pub fn new() -> Self {
        let (sender, wishes) = mpsc::channel();
        std::thread::spawn(move || {
            for wish in wishes {
                let state = if wish {
                    ES_CONTINUOUS | ES_SYSTEM_REQUIRED
                } else {
                    ES_CONTINUOUS
                };
                // SAFETY: takes a plain value.
                if unsafe { SetThreadExecutionState(state) } == EXECUTION_STATE(0) {
                    eprintln!("cannot change whether the computer may sleep");
                }
            }
        });
        Self(sender)
    }

    pub fn keep(&self, awake: bool) {
        let _ = self.0.send(awake);
    }
}
