const {
  isMainThread,
  parentPort,
  workerData
} = require("worker_threads");
const garbageCollect = require("./garbage_collect.js");
const assert = require("assert");
const NodeGit = require("../../");
const { promisify } = require("util");

if (isMainThread) {
  throw new Error("Must be run via worker thread");
}

const { clonePath, url } = workerData;
const opts = {
    fetchOpts: {
      callbacks: {
        certificateCheck: () => 0
    }
  }
};

let repository;
let reported = false;
const oid = "fce88902e66c72b5b93e75bdb5ae717038b221f6";

return NodeGit.Clone(url, clonePath, opts)
.then((_repository) => {
  repository = _repository;
  assert.ok(repository instanceof NodeGit.Repository);
  return repository.getCommit(oid);
}).then((commit) => {
  assert.ok(commit instanceof NodeGit.Commit);
  var historyCount = 0;
  var history = commit.history();

  history.on("commit", function(commit) {
    if (reported) {
      return;
    }
    // Number of commits is known to be higher than 200
    if (++historyCount == 200) {
      reported = true;
      // Tracked objects must work too when the Garbage Collector is triggered.
      // Cap the collections: an unbounded loop blocked this worker for the
      // whole test timeout on Node 24 built with Xcode 27.
      garbageCollect(5);

      // Count total of objects left after being created/destroyed
      const freeingCount =
        NodeGit.Cert.getNonSelfFreeingConstructedCount() +
        NodeGit.Repository.getSelfFreeingInstanceCount() +
        NodeGit.Commit.getSelfFreeingInstanceCount() +
        NodeGit.Oid.getSelfFreeingInstanceCount() +
        NodeGit.Revwalk.getSelfFreeingInstanceCount();

      const numberOfTrackedObjects = NodeGit.getNumberOfTrackedObjects();

      if (freeingCount === numberOfTrackedObjects) {
        parentPort.postMessage("numbersMatch");
      }
      else {
        parentPort.postMessage("numbersDoNotMatch");
      }
    }
  });

  history.on("end", function(commits) {
    // The walk continues past the 200th commit. That end is not a failure
    // once the count has already been reported; posting it made the parent
    // assert after the test had moved on.
    if (!reported) {
      parentPort.postMessage("failure");
    }
  });

  history.on("error", function(err) {
    assert.ok(false);
  });

  history.start();
  
  return promisify(setTimeout)(50000);
}).catch(() => parentPort.postMessage("failure"));