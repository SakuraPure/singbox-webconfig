//! Windows process helpers: graceful core shutdown, kill-on-exit job,
//! elevation check and relaunch as administrator.

#[cfg(windows)]
mod imp {
    use std::ffi::OsString;
    use std::os::windows::ffi::{OsStrExt, OsStringExt};
    use std::os::windows::io::AsRawHandle;
    use std::path::{Path, PathBuf};
    use std::process::Child;
    use std::sync::OnceLock;

    use windows_sys::Win32::Foundation::{CloseHandle, HANDLE, HWND};
    use windows_sys::Win32::Security::{GetTokenInformation, TokenElevation, TOKEN_ELEVATION, TOKEN_QUERY};
    use windows_sys::Win32::System::Console::{
        AttachConsole, FreeConsole, GenerateConsoleCtrlEvent, SetConsoleCtrlHandler, CTRL_BREAK_EVENT,
    };
    use windows_sys::Win32::System::JobObjects::{
        AssignProcessToJobObject, CreateJobObjectW, JobObjectExtendedLimitInformation, SetInformationJobObject,
        JOBOBJECT_EXTENDED_LIMIT_INFORMATION, JOB_OBJECT_LIMIT_KILL_ON_JOB_CLOSE,
    };
    use windows_sys::Win32::System::Threading::{
        GetCurrentProcess, OpenProcess, OpenProcessToken, WaitForSingleObject, CREATE_NEW_PROCESS_GROUP,
        CREATE_NO_WINDOW, PROCESS_SYNCHRONIZE,
    };
    use windows_sys::Win32::UI::Controls::Dialogs::{
        CommDlgExtendedError, GetSaveFileNameW, OFN_NOCHANGEDIR, OFN_OVERWRITEPROMPT, OFN_PATHMUSTEXIST,
        OPENFILENAMEW,
    };
    use windows_sys::Win32::UI::Shell::ShellExecuteW;
    use windows_sys::Win32::UI::WindowsAndMessaging::SW_SHOWNORMAL;

    pub const CORE_CREATION_FLAGS: u32 = CREATE_NO_WINDOW | CREATE_NEW_PROCESS_GROUP;

    fn wide(value: &std::ffi::OsStr) -> Vec<u16> {
        value.encode_wide().chain(std::iter::once(0)).collect()
    }

    /// Ask the core to exit the way Ctrl+Break would, so sing-box can undo
    /// its routes and system proxy. The core runs in its own process group
    /// with a hidden console; we attach to that console only long enough to
    /// raise the event for that group.
    pub fn request_graceful_exit(pid: u32) -> bool {
        unsafe {
            FreeConsole();
            if AttachConsole(pid) == 0 {
                return false;
            }
            SetConsoleCtrlHandler(None, 1);
            let sent = GenerateConsoleCtrlEvent(CTRL_BREAK_EVENT, pid) != 0;
            FreeConsole();
            sent
        }
    }

    struct Job(HANDLE);
    unsafe impl Send for Job {}
    unsafe impl Sync for Job {}
    static JOB: OnceLock<Option<Job>> = OnceLock::new();

    /// Put the core into a job that Windows kills when this app's last
    /// handle closes, so a crashed UI never leaves an orphaned core holding
    /// its ports.
    pub fn bind_to_app_lifetime(child: &Child) {
        let job = JOB.get_or_init(|| unsafe {
            let handle = CreateJobObjectW(std::ptr::null(), std::ptr::null());
            if handle.is_null() {
                return None;
            }
            let mut info: JOBOBJECT_EXTENDED_LIMIT_INFORMATION = std::mem::zeroed();
            info.BasicLimitInformation.LimitFlags = JOB_OBJECT_LIMIT_KILL_ON_JOB_CLOSE;
            SetInformationJobObject(
                handle,
                JobObjectExtendedLimitInformation,
                &info as *const _ as *const _,
                std::mem::size_of::<JOBOBJECT_EXTENDED_LIMIT_INFORMATION>() as u32,
            );
            Some(Job(handle))
        });
        if let Some(job) = job {
            unsafe {
                AssignProcessToJobObject(job.0, child.as_raw_handle() as HANDLE);
            }
        }
    }

    pub fn is_elevated() -> bool {
        unsafe {
            let mut token: HANDLE = std::ptr::null_mut();
            if OpenProcessToken(GetCurrentProcess(), TOKEN_QUERY, &mut token) == 0 {
                return false;
            }
            let mut elevation: TOKEN_ELEVATION = std::mem::zeroed();
            let mut size = 0u32;
            let ok = GetTokenInformation(
                token,
                TokenElevation,
                &mut elevation as *mut _ as *mut _,
                std::mem::size_of::<TOKEN_ELEVATION>() as u32,
                &mut size,
            );
            CloseHandle(token);
            ok != 0 && elevation.TokenIsElevated != 0
        }
    }

    /// Start a new elevated copy of this app. The new copy waits for this
    /// process to exit before taking the single-instance lock.
    pub fn relaunch_elevated(connect: bool) -> Result<(), String> {
        let exe = std::env::current_exe().map_err(|error| error.to_string())?;
        let mut args = format!("--wait-pid={}", std::process::id());
        if connect {
            args.push_str(" --connect");
        }
        let verb = wide(std::ffi::OsStr::new("runas"));
        let file = wide(exe.as_os_str());
        let params = wide(std::ffi::OsStr::new(&args));
        let result = unsafe {
            ShellExecuteW(
                std::ptr::null_mut(),
                verb.as_ptr(),
                file.as_ptr(),
                params.as_ptr(),
                std::ptr::null(),
                SW_SHOWNORMAL,
            )
        };
        if result as isize > 32 {
            Ok(())
        } else {
            Err("已取消或无法以管理员身份启动".into())
        }
    }

    pub fn wait_for_pid(pid: u32, timeout_ms: u32) {
        unsafe {
            let handle = OpenProcess(PROCESS_SYNCHRONIZE, 0, pid);
            if !handle.is_null() {
                WaitForSingleObject(handle, timeout_ms);
                CloseHandle(handle);
            }
        }
    }

    pub fn save_file_dialog(hwnd: isize, default_name: &str) -> Result<Option<PathBuf>, String> {
        let safe_name = super::sanitize_file_name(default_name);
        let ext = Path::new(&safe_name)
            .extension()
            .and_then(|value| value.to_str())
            .map(|value| value.to_ascii_lowercase());
        let (filter_text, def_ext_text): (&str, Option<&str>) = match ext.as_deref() {
            Some("json") => ("JSON 文件 (*.json)\0*.json\0所有文件 (*.*)\0*.*\0\0", Some("json\0")),
            Some("log") => ("日志文件 (*.log)\0*.log\0文本文件 (*.txt)\0*.txt\0所有文件 (*.*)\0*.*\0\0", Some("log\0")),
            Some("txt") => ("文本文件 (*.txt)\0*.txt\0所有文件 (*.*)\0*.*\0\0", Some("txt\0")),
            _ => ("所有文件 (*.*)\0*.*\0\0", None),
        };
        let filter: Vec<u16> = filter_text.encode_utf16().collect();
        let def_ext: Option<Vec<u16>> = def_ext_text.map(|value| value.encode_utf16().collect());
        let mut file_buf = vec![0u16; 4096];
        let initial: Vec<u16> = safe_name.encode_utf16().collect();
        let copy_len = initial.len().min(file_buf.len().saturating_sub(1));
        file_buf[..copy_len].copy_from_slice(&initial[..copy_len]);

        let mut ofn: OPENFILENAMEW = unsafe { std::mem::zeroed() };
        ofn.lStructSize = std::mem::size_of::<OPENFILENAMEW>() as u32;
        ofn.hwndOwner = hwnd as HWND;
        ofn.lpstrFilter = filter.as_ptr();
        ofn.nFilterIndex = 1;
        ofn.lpstrFile = file_buf.as_mut_ptr();
        ofn.nMaxFile = file_buf.len() as u32;
        ofn.lpstrDefExt = def_ext.as_ref().map_or(std::ptr::null(), |value| value.as_ptr());
        ofn.Flags = OFN_OVERWRITEPROMPT | OFN_PATHMUSTEXIST | OFN_NOCHANGEDIR;

        let ok = unsafe { GetSaveFileNameW(&mut ofn) } != 0;
        if ok {
            let end = file_buf.iter().position(|&ch| ch == 0).unwrap_or(file_buf.len());
            return Ok(Some(PathBuf::from(OsString::from_wide(&file_buf[..end]))));
        }
        let err = unsafe { CommDlgExtendedError() };
        if err == 0 {
            Ok(None)
        } else {
            Err(format!("无法打开保存对话框 (0x{err:04x})"))
        }
    }
}

#[cfg(not(windows))]
mod imp {
    use std::path::PathBuf;
    use std::process::Child;

    pub const CORE_CREATION_FLAGS: u32 = 0;

    pub fn request_graceful_exit(pid: u32) -> bool {
        std::process::Command::new("kill").args(["-INT", &pid.to_string()]).status().is_ok()
    }
    pub fn bind_to_app_lifetime(_child: &Child) {}
    pub fn is_elevated() -> bool {
        false
    }
    pub fn relaunch_elevated(_connect: bool) -> Result<(), String> {
        Err("仅支持 Windows".into())
    }
    pub fn wait_for_pid(_pid: u32, _timeout_ms: u32) {}
    pub fn save_file_dialog(_hwnd: isize, _default_name: &str) -> Result<Option<PathBuf>, String> {
        Err("仅支持 Windows".into())
    }
}

pub fn sanitize_file_name(name: &str) -> String {
    let cleaned: String = name
        .trim()
        .chars()
        .map(|ch| {
            if ch.is_control() || matches!(ch, '\\' | '/' | ':' | '*' | '?' | '"' | '<' | '>' | '|') {
                '_'
            } else {
                ch
            }
        })
        .collect();
    let trimmed = cleaned.trim_end_matches(|ch| ch == '.' || ch == ' ');
    if trimmed.is_empty() {
        "config.json".to_owned()
    } else {
        trimmed.to_owned()
    }
}

pub use imp::*;

#[cfg(test)]
mod tests {
    use super::sanitize_file_name;

    #[test]
    fn sanitizes_windows_filename_characters() {
        assert_eq!(sanitize_file_name("config.json"), "config.json");
        assert_eq!(sanitize_file_name("a/b:c*?.json "), "a_b_c__.json");
        assert_eq!(sanitize_file_name("   "), "config.json");
        assert_eq!(sanitize_file_name("..."), "config.json");
    }
}
