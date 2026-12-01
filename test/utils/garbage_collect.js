// Aggressively collects garbage until we fail to improve terminatingIterations
// times. maxIterations caps a worker-thread caller: one global.gc() that keeps
// freeing a little memory would otherwise loop until the suite timeout.
function garbageCollect(maxIterations) {
  var terminatingIterations = 3;
  var usedBeforeGC = Number.MAX_VALUE;
  var nondecreasingIterations = 0;
  var iterations = 0;
  for ( ; ; ) {
    global.gc();
    iterations++;
    if (maxIterations && iterations >= maxIterations) {
      break;
    }
    var usedAfterGC = process.memoryUsage().heapUsed;
    if (usedAfterGC >= usedBeforeGC) {
      nondecreasingIterations++;
      if (nondecreasingIterations >= terminatingIterations) {
        break;
      }
    }
    usedBeforeGC = usedAfterGC;
  }
}

module.exports = garbageCollect;
