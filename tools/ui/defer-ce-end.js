const defer = globalThis.__bandoriDeferCE;
if (defer) {
  delete globalThis.__bandoriDeferCE;
  const { orig, queue } = defer;
  globalThis.customElements.define = orig;

  const define = ([name, ctor, options]) => {
    if (!globalThis.customElements.get(name)) orig(name, ctor, options);
  };

  const dialogs = [];
  const core = [];
  for (const entry of queue) {
    if (entry[0] === 'md-dialog') dialogs.push(entry);
    else core.push(entry);
  }

  let flushedDialogs = false;
  const flushDialogs = () => {
    if (flushedDialogs) return;
    flushedDialogs = true;
    for (const entry of dialogs) define(entry);
  };
  globalThis.__upgradeBandoriDialogs = flushDialogs;

  const flushCore = () => {
    const chunkSize = 6;
    let idx = 0;
    const step = () => {
      const end = Math.min(idx + chunkSize, core.length);
      for (; idx < end; idx++) define(core[idx]);
      if (idx < core.length) {
        setTimeout(step, 0);
      } else if (typeof requestIdleCallback === 'function') {
        requestIdleCallback(flushDialogs, { timeout: 500 });
      } else {
        setTimeout(flushDialogs, 16);
      }
    };
    step();
  };

  if (typeof requestAnimationFrame === 'function' && typeof document !== 'undefined' && document.visibilityState !== 'hidden') {
    requestAnimationFrame(() => setTimeout(flushCore, 0));
  } else {
    setTimeout(flushCore, 0);
  }
}
