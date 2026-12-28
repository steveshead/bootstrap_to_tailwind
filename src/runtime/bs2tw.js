/*! bs2tw runtime — a small stand-in for bootstrap.bundle.js after converting to Tailwind.
 * Drives the same data-bs-* attributes and toggles the same state classes (show, active,
 * collapsed), which the converted Tailwind classes style. Also exposes a minimal
 * window.bootstrap API (Modal, Collapse, Dropdown, Tab, Offcanvas, Toast, Alert) and fires
 * Bootstrap's events (show.bs.modal, hidden.bs.collapse, …) so existing page scripts keep working.
 *
 * Tailwind scans this file, so the classes used below end up in the build:
 * fixed inset-0 z-1040 z-1050 bg-black opacity-0 opacity-50 transition-opacity duration-150
 */
(() => {
  const doc = document;
  const instances = new WeakMap();

  const emit = (el, name, component, related) => {
    const ev = new CustomEvent(`${name}.bs.${component}`, { bubbles: true, cancelable: true, detail: { relatedTarget: related } });
    if (related) ev.relatedTarget = related;
    el.dispatchEvent(ev);
    return !ev.defaultPrevented;
  };
  const resolve = (x) => (typeof x === 'string' ? doc.querySelector(x) : x);
  const targetsOf = (trigger) => {
    let sel = trigger.getAttribute('data-bs-target') || trigger.getAttribute('href');
    if (!sel || sel === '#' || sel.startsWith('javascript')) return [];
    try { return [...doc.querySelectorAll(sel)]; } catch { return []; }
  };
  const triggersFor = (el, type) =>
    [...doc.querySelectorAll(`[data-bs-toggle="${type}"]`)].filter((t) => targetsOf(t).includes(el));
  const reflow = (el) => el.offsetHeight;
  const afterTransition = (el, fn) => {
    const d = parseFloat(getComputedStyle(el).transitionDuration) * 1000;
    d > 0 ? setTimeout(fn, d) : fn();
  };

  class Base {
    static NAME = '';
    constructor(el, config = {}) {
      this._el = resolve(el);
      this._config = config;
      instances.set(this._el, Object.assign(instances.get(this._el) || {}, { [this.constructor.NAME]: this }));
    }
    static getInstance(el) { return instances.get(resolve(el))?.[this.NAME] ?? null; }
    static getOrCreateInstance(el, config) { return this.getInstance(el) || new this(el, config); }
    dispose() { delete instances.get(this._el)?.[this.constructor.NAME]; }
  }

  // ---------------------------------------------------------------- Collapse
  class Collapse extends Base {
    static NAME = 'collapse';
    get shown() { return this._el.classList.contains('show'); }
    toggle() { this.shown ? this.hide() : this.show(); }
    show() {
      if (this.shown || !emit(this._el, 'show', 'collapse')) return;
      const parent = this._el.getAttribute('data-bs-parent');
      if (parent) {
        const p = doc.querySelector(parent);
        p?.querySelectorAll('.collapse.show').forEach((o) => {
          if (o !== this._el && o.getAttribute('data-bs-parent') === parent) Collapse.getOrCreateInstance(o).hide();
        });
      }
      this._el.classList.add('show');
      this._sync(true);
      emit(this._el, 'shown', 'collapse');
    }
    hide() {
      if (!this.shown || !emit(this._el, 'hide', 'collapse')) return;
      this._el.classList.remove('show');
      this._sync(false);
      emit(this._el, 'hidden', 'collapse');
    }
    _sync(open) {
      for (const t of triggersFor(this._el, 'collapse')) {
        t.classList.toggle('collapsed', !open);
        t.setAttribute('aria-expanded', String(open));
      }
    }
  }

  // ---------------------------------------------------------------- Dropdown
  class Dropdown extends Base {
    static NAME = 'dropdown';
    get menu() {
      const p = this._el.parentElement;
      return this._el.nextElementSibling?.classList.contains('dropdown-menu') ? this._el.nextElementSibling : p?.querySelector(':scope > .dropdown-menu');
    }
    toggle() { this.menu?.classList.contains('show') ? this.hide() : this.show(); }
    show() {
      const menu = this.menu;
      if (!menu || !emit(this._el, 'show', 'dropdown')) return;
      Dropdown.closeAll(this._el);
      menu.classList.add('show');
      this._el.classList.add('show');
      this._el.setAttribute('aria-expanded', 'true');
      emit(this._el, 'shown', 'dropdown');
    }
    hide() {
      const menu = this.menu;
      if (!menu?.classList.contains('show') || !emit(this._el, 'hide', 'dropdown')) return;
      menu.classList.remove('show');
      this._el.classList.remove('show');
      this._el.setAttribute('aria-expanded', 'false');
      emit(this._el, 'hidden', 'dropdown');
    }
    static closeAll(except, event) {
      doc.querySelectorAll('[data-bs-toggle="dropdown"].show').forEach((t) => {
        if (t === except) return;
        const auto = t.getAttribute('data-bs-auto-close') ?? 'true';
        const menu = Dropdown.getOrCreateInstance(t).menu;
        if (event && menu?.contains(event.target)) {
          if (auto === 'false' || auto === 'outside') return;
          if (event.target.closest('form, input, select, textarea, label')) return;
        }
        if (event && auto === 'inside' && !menu?.contains(event.target)) return;
        if (event && auto === 'false') return;
        Dropdown.getOrCreateInstance(t).hide();
      });
    }
  }

  // ---------------------------------------------------------------- Backdrop
  const backdrop = {
    open(z) {
      const b = doc.createElement('div');
      b.className = `fixed inset-0 ${z} bg-black opacity-0 transition-opacity duration-150`;
      doc.body.appendChild(b);
      reflow(b);
      b.classList.replace('opacity-0', 'opacity-50');
      return b;
    },
    close(b) {
      if (!b) return;
      b.classList.replace('opacity-50', 'opacity-0');
      afterTransition(b, () => b.remove());
    },
  };

  // ------------------------------------------------------------------- Modal
  class Modal extends Base {
    static NAME = 'modal';
    get shown() { return this._el.classList.contains('show'); }
    toggle(rel) { this.shown ? this.hide() : this.show(rel); }
    show(rel) {
      if (this.shown || !emit(this._el, 'show', 'modal', rel)) return;
      doc.querySelectorAll('.modal.show').forEach((m) => m !== this._el && Modal.getOrCreateInstance(m).hide());
      this._backdrop = this._el.getAttribute('data-bs-backdrop') === 'false' ? null : backdrop.open('z-1050');
      doc.body.classList.add('modal-open', 'overflow-hidden');
      this._el.style.display = 'block';
      this._el.removeAttribute('aria-hidden');
      this._el.setAttribute('aria-modal', 'true');
      this._el.setAttribute('role', 'dialog');
      reflow(this._el);
      this._el.classList.add('show');
      afterTransition(this._el, () => {
        this._el.querySelector('[autofocus]')?.focus();
        emit(this._el, 'shown', 'modal', rel);
      });
    }
    hide() {
      if (!this.shown || !emit(this._el, 'hide', 'modal')) return;
      this._el.classList.remove('show');
      backdrop.close(this._backdrop);
      afterTransition(this._el, () => {
        this._el.style.display = '';
        this._el.setAttribute('aria-hidden', 'true');
        this._el.removeAttribute('aria-modal');
        if (!doc.querySelector('.modal.show')) doc.body.classList.remove('modal-open', 'overflow-hidden');
        emit(this._el, 'hidden', 'modal');
      });
    }
    _static() {
      this._el.classList.add('scale-[1.02]', 'transition-transform');
      setTimeout(() => this._el.classList.remove('scale-[1.02]'), 150);
    }
  }

  // --------------------------------------------------------------- Offcanvas
  class Offcanvas extends Base {
    static NAME = 'offcanvas';
    get shown() { return this._el.classList.contains('show'); }
    toggle(rel) { this.shown ? this.hide() : this.show(rel); }
    show(rel) {
      if (this.shown || !emit(this._el, 'show', 'offcanvas', rel)) return;
      doc.querySelectorAll('.offcanvas.show').forEach((o) => o !== this._el && Offcanvas.getOrCreateInstance(o).hide());
      if (this._el.getAttribute('data-bs-backdrop') !== 'false') this._backdrop = backdrop.open('z-1040');
      if (this._el.getAttribute('data-bs-scroll') !== 'true') doc.body.classList.add('overflow-hidden');
      this._el.classList.add('show');
      this._el.setAttribute('aria-modal', 'true');
      this._el.setAttribute('role', 'dialog');
      afterTransition(this._el, () => emit(this._el, 'shown', 'offcanvas', rel));
    }
    hide() {
      if (!this.shown || !emit(this._el, 'hide', 'offcanvas')) return;
      this._el.classList.remove('show');
      backdrop.close(this._backdrop);
      this._backdrop = null;
      doc.body.classList.remove('overflow-hidden');
      afterTransition(this._el, () => {
        this._el.removeAttribute('aria-modal');
        emit(this._el, 'hidden', 'offcanvas');
      });
    }
  }

  // --------------------------------------------------------------------- Tab
  class Tab extends Base {
    static NAME = 'tab';
    show() {
      const pane = targetsOf(this._el)[0];
      if (!pane || this._el.classList.contains('active')) return;
      // Sibling panes, and the triggers pointing at them, make up this tab set.
      const panes = [...pane.parentElement.children].filter((p) => p.classList.contains('tab-pane'));
      const toggle = this._el.getAttribute('data-bs-toggle') || 'tab';
      const triggers = [...doc.querySelectorAll(`[data-bs-toggle="${toggle}"]`)].filter((t) => panes.includes(targetsOf(t)[0]));
      const prev = triggers.find((t) => t.classList.contains('active'));
      if (!emit(this._el, 'show', 'tab', prev)) return;
      for (const t of triggers) {
        const on = t === this._el;
        t.classList.toggle('active', on);
        t.setAttribute('aria-selected', String(on));
        if (on) t.removeAttribute('tabindex'); else t.setAttribute('tabindex', '-1');
      }
      for (const p of panes) {
        if (p === pane) continue;
        p.classList.remove('active', 'show');
      }
      pane.classList.add('active');
      reflow(pane);
      pane.classList.add('show');
      if (prev) emit(prev, 'hidden', 'tab', this._el);
      emit(this._el, 'shown', 'tab', prev);
    }
  }

  // ------------------------------------------------------------ Alert / Toast
  class Alert extends Base {
    static NAME = 'alert';
    close() {
      if (!emit(this._el, 'close', 'alert')) return;
      this._el.classList.remove('show');
      afterTransition(this._el, () => {
        this._el.remove();
        emit(this._el, 'closed', 'alert');
      });
    }
  }

  class Toast extends Base {
    static NAME = 'toast';
    show() {
      if (!emit(this._el, 'show', 'toast')) return;
      clearTimeout(this._timer);
      this._el.classList.add('show');
      emit(this._el, 'shown', 'toast');
      const autohide = (this._config.autohide ?? this._el.getAttribute('data-bs-autohide')) !== 'false' && this._config.autohide !== false;
      const delay = this._config.delay ?? +(this._el.getAttribute('data-bs-delay') || 5000);
      if (autohide) this._timer = setTimeout(() => this.hide(), delay);
    }
    hide() {
      if (!this._el.classList.contains('show') || !emit(this._el, 'hide', 'toast')) return;
      this._el.classList.remove('show');
      emit(this._el, 'hidden', 'toast');
    }
    isShown() { return this._el.classList.contains('show'); }
  }

  // Unsupported components: keep page scripts from crashing.
  const stub = (name) => class extends Base {
    static NAME = name;
    constructor(el, c) {
      super(el, c);
      console.warn(`[bs2tw] bootstrap.${name[0].toUpperCase() + name.slice(1)} is not implemented by the bs2tw runtime.`);
    }
    show() {} hide() {} toggle() {} enable() {} disable() {} update() {} cycle() {} pause() {} next() {} prev() {} to() {} refresh() {}
  };

  // ------------------------------------------------------------ Event wiring
  doc.addEventListener('click', (e) => {
    const trigger = e.target.closest('[data-bs-toggle]');
    const type = trigger?.getAttribute('data-bs-toggle');
    if (trigger && !trigger.matches(':disabled, .disabled')) {
      if (['collapse', 'modal', 'offcanvas', 'tab', 'pill', 'list'].includes(type) && (trigger.tagName === 'A' || trigger.tagName === 'AREA')) e.preventDefault();
      if (type === 'collapse') targetsOf(trigger).forEach((t) => Collapse.getOrCreateInstance(t).toggle());
      if (type === 'dropdown') {
        e.preventDefault();
        Dropdown.getOrCreateInstance(trigger).toggle();
      }
      if (type === 'modal') targetsOf(trigger).slice(0, 1).forEach((t) => Modal.getOrCreateInstance(t).toggle(trigger));
      if (type === 'offcanvas') targetsOf(trigger).slice(0, 1).forEach((t) => Offcanvas.getOrCreateInstance(t).toggle(trigger));
      if (type === 'tab' || type === 'pill' || type === 'list') Tab.getOrCreateInstance(trigger).show();
    }
    if (type !== 'dropdown') Dropdown.closeAll(null, e);
    else Dropdown.closeAll(trigger, e);

    const dismiss = e.target.closest('[data-bs-dismiss]');
    if (dismiss) {
      const kind = dismiss.getAttribute('data-bs-dismiss');
      const target = targetsOf(dismiss)[0] || dismiss.closest(`.${kind}`);
      if (target) {
        if (kind === 'modal') Modal.getOrCreateInstance(target).hide();
        if (kind === 'offcanvas') Offcanvas.getOrCreateInstance(target).hide();
        if (kind === 'alert') Alert.getOrCreateInstance(target).close();
        if (kind === 'toast') Toast.getOrCreateInstance(target).hide();
      }
    }
    // Click on a modal's backdrop area (outside its dialog).
    if (e.target.classList?.contains('modal') && e.target.classList.contains('show')) {
      const m = Modal.getOrCreateInstance(e.target);
      e.target.getAttribute('data-bs-backdrop') === 'static' ? m._static() : m.hide();
    }
    // Click on an offcanvas backdrop.
    if (e.target.matches?.('body > .fixed.inset-0.z-1040')) {
      doc.querySelectorAll('.offcanvas.show').forEach((o) => o.getAttribute('data-bs-backdrop') !== 'static' && Offcanvas.getOrCreateInstance(o).hide());
    }
  });

  doc.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape') return;
    Dropdown.closeAll();
    const m = [...doc.querySelectorAll('.modal.show')].pop();
    if (m && m.getAttribute('data-bs-keyboard') !== 'false') {
      m.getAttribute('data-bs-backdrop') === 'static' ? Modal.getOrCreateInstance(m)._static() : Modal.getOrCreateInstance(m).hide();
    }
    doc.querySelectorAll('.offcanvas.show').forEach((o) => o.getAttribute('data-bs-keyboard') !== 'false' && Offcanvas.getOrCreateInstance(o).hide());
  });

  // Toasts/offcanvas marked visible in markup.
  const init = () => {
    doc.querySelectorAll('.toast.show').forEach((t) => Toast.getOrCreateInstance(t));
  };
  doc.readyState === 'loading' ? doc.addEventListener('DOMContentLoaded', init) : init();

  window.bootstrap = window.bootstrap || {
    Alert, Collapse, Dropdown, Modal, Offcanvas, Tab, Toast,
    Tooltip: stub('tooltip'), Popover: stub('popover'), Carousel: stub('carousel'), ScrollSpy: stub('scrollspy'),
  };
})();
