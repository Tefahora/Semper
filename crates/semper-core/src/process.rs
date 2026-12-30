//! What every program started by SEMPER has in common: no window, and nothing
//! left of it once it is stopped.

use process_wrap::tokio::{CommandWrap, CreationFlags, JobObject, KillOnDrop};

/// No console window when started from a graphical app.
pub(crate) const CREATE_NO_WINDOW: u32 = 0x0800_0000;

/// The job holds every descendant, and Windows kills them all when its last
/// handle closes, even if this process crashes.
pub(crate) fn hold(command: &mut CommandWrap) {
    command.wrap(KillOnDrop);
    command.wrap(JobObject);
    command.wrap(CreationFlags(CREATE_NO_WINDOW));
}
