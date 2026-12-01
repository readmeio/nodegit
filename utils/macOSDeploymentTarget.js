const { execFileSync } = require("child_process");

const DEFAULT_TARGET = "10.11";
// Xcode 27's libc++ no longer supports a deployment target below macOS 11.
const XCODE_27_TARGET = "11.0";

function deploymentTargetForSdk(version) {
  if (!version) {
    return DEFAULT_TARGET;
  }
  const major = Number.parseInt(String(version).split(".")[0], 10);
  if (Number.isFinite(major) && major >= 27) {
    return XCODE_27_TARGET;
  }
  return DEFAULT_TARGET;
}

function sdkVersion() {
  if (process.platform !== "darwin") {
    return null;
  }
  try {
    return execFileSync("xcrun", ["--sdk", "macosx", "--show-sdk-version"], {
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"]
    }).trim();
  }
  catch (error) {
    return null;
  }
}

if (require.main === module) {
  process.stdout.write(deploymentTargetForSdk(sdkVersion()));
}

module.exports = {
  DEFAULT_TARGET,
  XCODE_27_TARGET,
  deploymentTargetForSdk
};
