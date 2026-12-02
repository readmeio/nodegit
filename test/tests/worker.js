const path = require("path");
const fse = require("fs-extra");
const local = path.join.bind(path, __dirname);
const NodeGit = require("../../");

let filterName = "psuedo_filter";
let Worker;

try {
  Worker = require("worker_threads").Worker;
} catch (e) {}

if (Worker) {
  describe("Worker", function() {
    let cloneSeq = 0;
    let clonePath;

    // Same directory isolation as the Clone suite. A worker that is still
    // inside libgit2 after Mocha times out must not share test/repos/clone
    // with the next test. One retry covers the intermittent hang in
    // worker.terminate() during checkout on macos-15-intel.
    this.timeout(30000);
    this.retries(1);

    function startWorker(scriptPath) {
      const dir = clonePath;
      const worker = new Worker(scriptPath, {
        workerData: {
          clonePath: dir,
          url: "https://github.com/nodegit/test.git"
        }
      });
      worker.on("exit", function() {
        fse.remove(dir).catch(function() {});
      });
      return worker;
    }

    // assert.fail() in a late "exit" handler throws into whatever test is
    // running after a timeout. Mocha ignores a late done() once timedOut is set.
    function callDone(test, done, err) {
      if (test.timedOut || test.state === "passed" || test.state === "failed") {
        return;
      }
      done(err);
    }

    beforeEach(function() {
      cloneSeq += 1;
      clonePath = local("../repos/clone-worker-" + cloneSeq);
    });

    afterEach(function() {
      return NodeGit.FilterRegistry.unregister(filterName)
        .catch(function(error) {
          if (error === NodeGit.Error.CODE.ERROR) {
            throw new Error("Cannot unregister filter");
          }
        });
    });

    it("can perform basic functionality via worker thread", function(done) {
      const test = this;
      const worker = startWorker(local("../utils/worker.js"));
      worker.on("message", (message) => {
        switch (message) {
          case "init":
            break;
          case "success":
            callDone(test, done);
            break;
          case "failure":
            callDone(test, done, new Error("worker reported failure"));
            break;
        }
      });
      worker.on("error", () => {
        callDone(test, done, new Error("worker error"));
      });
      worker.on("exit", (code) => {
        if (code !== 0) {
          callDone(test, done, new Error("worker exited with code " + code));
        }
      });
    });

    for (let i = 0; i < 5; ++i) {
      // disabled until we can address flakiness
      it.skip(`can kill worker thread while in use #${i}`, function(done) { // jshint ignore:line
        const test = this;
        const worker = startWorker(local("../utils/worker.js"));
        worker.on("message", (message) => {
          switch (message) {
            case "init":
              setTimeout(() => { worker.terminate(); }, 500);
              break;
            case "success":
              callDone(test, done, new Error("worker reported success"));
              break;
            case "failure":
              callDone(test, done, new Error("worker reported failure"));
              break;
          }
        });
        worker.on("error", () => {
          callDone(test, done, new Error("worker error"));
        });
        worker.on("exit", (code) => {
          if (code === 1) {
            callDone(test, done);
          } else {
            callDone(test, done, new Error("worker exited with code " + code));
          }
        });
      });
    }

    // NOTE: first try was to build a test measuring memory used, checking
    // that memory allocated by objects was being freed, but it was problematic
    // to obtain the memory freed by a different context (a worker) after the
    // context was gone, and the data in the tests wasn't consistent.
    // So instead this test checks that the count of objects created/destroyed
    // during the test match the count of objects being tracked by the
    // nodegit::Context, which will be destroyed on context shutdown. To check
    // that they are actually being freed can be done with a debugger/profiler.
    it("can track objects to free on context shutdown", function(done) {
      if (process.platform === "linux" && process.arch === "arm64") {
        this.skip("fails on linux-arm, see https://github.com/nodegit/nodegit/issues/2024");
        return;
      }
      let testOk;
      let settled = false;
      function finish(err) {
        if (settled) {
          return;
        }
        settled = true;
        done(err);
      }
      const worker = startWorker(local("../utils/worker_context_aware.js"));
      worker.on("message", (message) => {
        if (settled) {
          return;
        }
        switch (message) {
          case "numbersMatch":
            testOk = true;
            worker.terminate();
            break;
          case "numbersDoNotMatch":
            testOk = false;
            worker.terminate();
            break;
          case "failure":
            finish(new Error("worker reported failure"));
            break;
        }
      });
      worker.on("error", () => finish(new Error("worker error")));
      worker.on("exit", (code) => {
        if (code === 1 && testOk === true) {
          finish();
        }
        else {
          finish(new Error("worker exited with code " + code));
        }
      });
    });

    // This tests that while calling filter's apply callbacks and the worker
    // is terminated, node exits gracefully. To make sure we terminate the
    // worker during a checkout, continuous checkouts will be running in a loop.
    it("can kill worker thread while doing a checkout and exit gracefully", function(done) { // jshint ignore:line
      const test = this;
      const worker = startWorker(local("../utils/worker_checkout.js"));
      worker.on("message", (message) => {
        switch (message) {
          case "init":
            // give enough time for the worker to start applying the filter
            // during continuous checkouts
            setTimeout(() => { worker.terminate(); }, 10000);
            break;
          case "success":
            callDone(test, done, new Error("worker reported success"));
            break;
          case "failure":
            callDone(test, done, new Error("worker reported failure"));
            break;
        }
      });
      worker.on("error", () => {
        callDone(test, done, new Error("worker error"));
      });
      worker.on("exit", (code) => {
        if (code === 1) {
          callDone(test, done);
        } else {
          callDone(test, done, new Error("worker exited with code " + code));
        }
      });
    });

    // This tests that after calling filter's apply callbacks and the worker
    // is terminated, there will be no memory leaks.
    it("can track objects to free on context shutdown after multiple checkouts", function(done) { // jshint ignore:line
      if (process.platform === "linux" && process.arch === "arm64") {
        this.skip("fails on linux-arm, see https://github.com/nodegit/nodegit/issues/2024");
        return;
      }
      let testOk;
      let settled = false;
      function finish(err) {
        if (settled) {
          return;
        }
        settled = true;
        done(err);
      }
      const worker = startWorker(local("../utils/worker_context_aware_checkout.js"));
      worker.on("message", (message) => {
        if (settled) {
          return;
        }
        switch (message) {
          case "numbersMatch":
            testOk = true;
            worker.terminate();
            break;
          case "numbersDoNotMatch":
            testOk = false;
            worker.terminate();
            break;
          case "failure":
            finish(new Error("worker reported failure"));
            break;
        }
      });
      worker.on("error", () => finish(new Error("worker error")));
      worker.on("exit", (code) => {
        if (code === 1 && testOk === true) {
          finish();
        }
        else {
          finish(new Error("worker exited with code " + code));
        }
      });
    });
  });
}
