// Keeps the Windows release build from opening an extra console window.
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

fn main() {
    aporia_desktop_lib::run();
}
