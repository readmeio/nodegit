const assert = require("assert");
const test = require("node:test");
const {
  DEFAULT_TARGET,
  XCODE_27_TARGET,
  deploymentTargetForSdk
} = require("./macOSDeploymentTarget");

test("keeps the historical deployment target on older SDKs", function() {
  assert.strictEqual(deploymentTargetForSdk(null), DEFAULT_TARGET);
  assert.strictEqual(deploymentTargetForSdk("26.6"), DEFAULT_TARGET);
  assert.strictEqual(deploymentTargetForSdk("11.0"), DEFAULT_TARGET);
});

test("raises the deployment target when the SDK is macOS 27 or newer", function() {
  assert.strictEqual(deploymentTargetForSdk("27.0"), XCODE_27_TARGET);
  assert.strictEqual(deploymentTargetForSdk("27.1"), XCODE_27_TARGET);
  assert.strictEqual(XCODE_27_TARGET, "11.0");
});
