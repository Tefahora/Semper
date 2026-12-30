import { execSync } from "node:child_process";
import { readFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";

/** `npm run bundle`: the installer. What is compiled keeps the place of its sources, for its errors: cut, or it would
    tell everyone the name of who built it. */
const cargo = process.env.CARGO_HOME ?? path.join(os.homedir(), ".cargo");
const env = {
  ...process.env,
  // Rust, then the speech engine in C++. The libraries of Visual C++ go in the program: a new Windows does not have them.
  CARGO_ENCODED_RUSTFLAGS: [`--remap-path-prefix=${cargo}=cargo`, "-Ctarget-feature=+crt-static"].join("\x1f"),
  TRANSCRIBE_CMAKE_ARGS: "-DCMAKE_MSVC_RUNTIME_LIBRARY=MultiThreaded",
  _CL_: `/d1trimfile:${cargo}\\`,
};
const run = (command) => execSync(command, { env, stdio: "inherit" });
run("node licenses.mjs");
run("npx tauri build --config src-tauri/tauri.release.conf.json");
const program = readFileSync("../target/release/semper-app.exe", "latin1");
for (const library of ["MSVCP140", "VCRUNTIME140"]) {
  if (program.toUpperCase().includes(`${library}.DLL`)) throw new Error(`the program needs ${library}.dll, which a new Windows does not have`);
}
