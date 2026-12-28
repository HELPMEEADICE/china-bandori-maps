// 暂存自定义元素注册，待首屏底图绘制后再分批升级，避免阻塞首帧和触发同步回流。
const ce = globalThis.customElements;
if (ce && typeof ce.define === 'function') {
  const orig = ce.define.bind(ce);
  const queue = [];
  globalThis.__bandoriDeferCE = { orig, queue };
  ce.define = (name, ctor, options) => {
    queue.push([name, ctor, options]);
  };
}
