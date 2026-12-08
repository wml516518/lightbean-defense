export function createAssetScheduler({
  backgroundDelay = 6000,
  now = () => performance.now(),
  setTimer = setTimeout,
  clearTimer = clearTimeout,
} = {}) {
  const pending = [];
  const foregroundQueue = [];
  let foreground = false;
  let background = false;
  let readyAt;
  let timer;

  function drain() {
    if (foreground || background || !pending.length) return;
    const delay = readyAt - now();
    if (delay > 0) {
      if (timer === undefined) timer = setTimer(() => {
        timer = undefined;
        drain();
      }, delay);
      return;
    }
    if (timer !== undefined) clearTimer(timer);
    timer = undefined;
    background = true;
    const next = pending.shift();
    run(next.task, next.resolve, next.reject, () => { background = false; });
  }

  function drainForeground() {
    if (foreground || !foregroundQueue.length) return;
    foreground = true;
    const next = foregroundQueue.shift();
    run(next.task, next.resolve, next.reject, () => {
      foreground = false;
      drainForeground();
      drain();
    });
  }

  function run(task, resolve, reject, finish) {
    Promise.resolve().then(task).then(value => {
      finish();
      resolve(value);
      drain();
    }, error => {
      finish();
      reject(error);
      drain();
    });
  }

  function enqueue(priority, task) {
    return new Promise((resolve, reject) => {
      if (priority === 'background') {
        readyAt ??= now() + backgroundDelay;
        pending.push({ task, resolve, reject });
        drain();
      } else {
        foregroundQueue.push({ task, resolve, reject });
        drainForeground();
      }
    });
  }

  return { enqueue };
}
