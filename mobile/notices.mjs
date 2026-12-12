// Run after Capacitor sync and Cargo build, using only the locked local dependencies.
import { execFileSync } from "node:child_process";
import { readFileSync, readdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";

const read = (file) => readFileSync(file, "utf8").trim();
const notices = ["Klaso", read("../LICENSE")];
function collect(directory, label) {
  notices.push(label);
  for (const file of readdirSync(directory, { withFileTypes: true })
    .filter(
      (entry) =>
        entry.isFile() &&
        /^(licen[cs]e|copying|copyright|notice)([.-]|$)/i.test(entry.name),
    )
    .map((entry) => entry.name)
    .sort()) {
    notices.push(read(join(directory, file)));
  }
}

const { packages } = JSON.parse(read("package-lock.json"));
for (const [path, pkg] of Object.entries(packages)) {
  if (path && !pkg.dev && !pkg.optional)
    collect(
      path,
      path.slice("node_modules/".length) +
        " " +
        pkg.version +
        " — " +
        pkg.license,
    );
}

const metadata = execFileSync(
  "cargo",
  [
    "metadata",
    "--manifest-path",
    "rust/Cargo.toml",
    "--format-version",
    "1",
    "--filter-platform",
    "aarch64-linux-android",
    "--frozen",
  ],
  { maxBuffer: 8 * 1024 * 1024 },
);
for (const pkg of JSON.parse(metadata).packages) {
  if (pkg.source)
    collect(
      dirname(pkg.manifest_path),
      pkg.name + " " + pkg.version + " — " + pkg.license,
    );
}
writeFileSync(
  "android/app/src/main/assets/public/NOTICE.txt",
  notices.join("\n\n") + "\n",
);
