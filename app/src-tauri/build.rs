/// Declared so that only the interface may call them. `capabilities/main.json` names them all.
fn commands() -> &'static [&'static str] {
    const FILE: &str = "capabilities/main.json";
    println!("cargo:rerun-if-changed={FILE}");
    let file = std::fs::read_to_string(FILE).expect("no list of commands");
    let names = file
        .split('"')
        .filter_map(|word| word.strip_prefix("allow-"))
        .map(|name| &*name.replace('-', "_").leak());
    names.collect::<Vec<_>>().leak()
}

fn main() {
    let commands = tauri_build::AppManifest::new().commands(commands());
    tauri_build::try_build(tauri_build::Attributes::new().app_manifest(commands))
        .expect("the application could not be prepared");
}
