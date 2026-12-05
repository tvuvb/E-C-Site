/*
 * E&C Solutions — site behaviour.
 * Loaded in <head> so the "js" class is set before first paint (it hides
 * scroll-reveal content until it animates in). Everything else waits for the DOM.
 * Every feature checks for its markup first, so one file serves all pages.
 */
document.documentElement.classList.add('js');

document.addEventListener('DOMContentLoaded', () => {
  initMobileMenu();
  initReveal();
  initSignsChecker();
  initTimeline();
  initContactForm();
});

/* Header: mobile menu toggle */
function initMobileMenu() {
  const header = document.querySelector('.site-header');
  const button = header && header.querySelector('.menu-toggle');
  if (!button) return;
  const openLabel = button.dataset.labelOpen || 'Open menu';
  const closeLabel = button.dataset.labelClose || 'Close menu';
  button.addEventListener('click', () => {
    const open = header.classList.toggle('is-open');
    button.setAttribute('aria-expanded', String(open));
    button.setAttribute('aria-label', open ? closeLabel : openLabel);
  });
}

/* Fade elements with .reveal in as they scroll into view */
function initReveal() {
  const items = document.querySelectorAll('.reveal');
  if (!('IntersectionObserver' in window)) {
    items.forEach((el) => el.classList.add('is-visible'));
    return;
  }
  const observer = new IntersectionObserver((entries) => {
    for (const entry of entries) {
      if (entry.isIntersecting) {
        entry.target.classList.add('is-visible');
        observer.unobserve(entry.target);
      }
    }
  }, { threshold: 0.15 });
  items.forEach((el) => observer.observe(el));
}

/* Home: "signs it's time to call us" checker */
function initSignsChecker() {
  const root = document.querySelector('[data-signs]');
  if (!root) return;

  const cols = [...root.querySelectorAll('.result-col')];
  const services = cols.map((col) => col.dataset.service);
  const advice = {
    Consulting: 'We’d start by mapping how work really flows to find the leaks.',
    Strategy: 'We’d start by agreeing priorities and a roadmap your team can follow.',
    'Process Automation': 'We’d start by automating the manual steps eating your team’s time.',
  };
  cols.forEach((col) => {
    if (col.dataset.advice) advice[col.dataset.service] = col.dataset.advice;
  });
  const labels = Object.fromEntries(cols.map((col) => [col.dataset.service, col.dataset.label || col.dataset.service]));
  const copy = {
    emptyTitle: root.dataset.emptyTitle || 'Tick anything that sounds like your business.',
    emptySub: root.dataset.emptySub || 'We’ll show you where we’d start.',
    multiTitle: root.dataset.multiTitle || 'A full diagnostic',
    multiSub: root.dataset.multiSub || 'Your challenges span more than one area — we’d start with a diagnostic, then plan and build.',
    btnReady: root.dataset.btnReady || 'Talk to us about this →',
    btnIdle: root.dataset.btnIdle || 'Or just get in touch →',
  };
  const signs = root.querySelectorAll('.sign');
  const result = root.querySelector('.result');
  const kicker = result.querySelector('.result-kicker');
  const title = result.querySelector('.result-title');
  const sub = result.querySelector('.result-sub');
  const button = result.querySelector('.result-btn');
  const resultText = result.querySelector('.result-text');
  const calm = matchMedia('(prefers-reduced-motion: reduce)');
  let lastTitle = null;

  function update() {
    const ticked = [...signs].filter((s) => s.getAttribute('aria-pressed') === 'true');
    const counts = Object.fromEntries(services.map((svc) => [svc, ticked.filter((s) => s.dataset.service === svc).length]));
    const max = Math.max(...Object.values(counts));
    const top = services.filter((svc) => max > 0 && counts[svc] === max);

    root.querySelectorAll('.result-col').forEach((col) => {
      const n = counts[col.dataset.service];
      col.querySelector('.result-count').textContent = n;
      col.style.setProperty('--level', Math.min(n, 2) / 2);
      col.classList.toggle('has-count', n > 0);
      col.classList.toggle('is-top', top.includes(col.dataset.service));
    });
    root.querySelectorAll('.result-labels span').forEach((label) => {
      label.classList.toggle('is-top', top.includes(label.dataset.service));
    });

    const any = ticked.length > 0;
    result.classList.toggle('has-answer', any);
    kicker.hidden = !any;
    if (!any) {
      title.textContent = copy.emptyTitle;
      sub.textContent = copy.emptySub;
    } else if (top.length === 1) {
      title.textContent = labels[top[0]];
      sub.textContent = advice[top[0]];
    } else {
      title.textContent = copy.multiTitle;
      sub.textContent = copy.multiSub;
    }

    // Fade the answer up when the headline changes (not on every tick, not on load).
    if (lastTitle !== null && title.textContent !== lastTitle && !calm.matches) {
      resultText.animate(
        [{ opacity: 0, transform: 'translateY(4px)' }, { opacity: 1, transform: 'none' }],
        { duration: 200, easing: 'cubic-bezier(.2, .7, .2, 1)' }
      );
    }
    lastTitle = title.textContent;

    // Pre-tick the matching services on the contact form.
    const topics = any ? (top.length === 1 ? top : services) : [];
    button.href = topics.length ? 'contact.html?topics=' + encodeURIComponent(topics.join(',')) : 'contact.html';
    button.textContent = any ? copy.btnReady : copy.btnIdle;
  }

  signs.forEach((sign) => sign.addEventListener('click', () => {
    sign.setAttribute('aria-pressed', String(sign.getAttribute('aria-pressed') !== 'true'));
    update();
  }));
  update();
}

/* Services: timeline line fills and steps light up as you scroll */
function initTimeline() {
  const list = document.querySelector('[data-timeline]');
  if (!list) return;
  const steps = [...list.querySelectorAll('.step')];

  function update() {
    const rect = list.getBoundingClientRect();
    const vh = window.innerHeight;
    const progress = Math.max(0, Math.min(1, (0.85 * vh - rect.top) / (0.55 * vh)));
    list.style.setProperty('--progress', progress);
    steps.forEach((step, i) => {
      step.classList.toggle('is-active', progress * 1.15 >= i / (steps.length - 1) - 0.02);
    });
  }
  update();
  window.addEventListener('scroll', update, { passive: true });
  window.addEventListener('resize', update);
}

/* Contact: validate, then open the visitor's email app with the request filled in */
function initContactForm() {
  const form = document.querySelector('[data-contact-form]');
  if (!form) return;
  const done = document.querySelector('[data-form-done]');
  const error = form.querySelector('.form-error');
  const to = form.dataset.to;

  // Pre-tick services passed from the pricing page or signs checker (?topics=A,B).
  const preset = new URLSearchParams(location.search).get('topics');
  if (preset) {
    const wanted = preset.split(',');
    form.querySelectorAll('input[name="topics"]').forEach((box) => {
      box.checked = wanted.includes(box.value);
    });
  }

  form.addEventListener('submit', (event) => {
    event.preventDefault();
    const data = new FormData(form);
    const name = data.get('name').trim();
    const email = data.get('email').trim();
    if (!name || !/^\S+@\S+\.\S+$/.test(email)) {
      error.textContent = form.dataset.error || 'Add your name and a valid email so we can confirm the time.';
      error.hidden = false;
      return;
    }
    error.hidden = true;

    const company = data.get('company').trim();
    const body = [
      `Preferred time: ${data.get('when').trim() || '—'}`,
      `Format: ${data.get('format')}`,
      '',
      `Name: ${name}`,
      `Email: ${email}`,
      `Company: ${company || '—'}`,
      `Team size: ${data.get('team') || '—'}`,
      `Interested in: ${data.getAll('topics').join(', ') || '—'}`,
      '',
      data.get('message').trim(),
    ].join('\n');
    const subject = `Call request — ${name}${company ? ` (${company})` : ''}`;
    const mailto = `mailto:${to}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;

    done.querySelector('[data-mailto]').href = mailto;
    form.hidden = true;
    done.hidden = false;
    done.focus();
    window.location.href = mailto;
  });

  done.querySelector('[data-edit]').addEventListener('click', () => {
    done.hidden = true;
    form.hidden = false;
    form.querySelector('input').focus();
  });
}
