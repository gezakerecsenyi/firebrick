(function () {
  const BUTTON_SELECTOR = 'button.composer-submit-button-color';
  const TOAST_ID = 'firebrick-feedback-toast';

  let waitIntervalId = null;

  function readValues() {
    const userMessages = document.querySelectorAll('div[data-message-author-role="user"]');
    const assistantMessages = document.querySelectorAll('div[data-message-author-role="assistant"]');

    const promptEl =
      userMessages.length > 0 ? userMessages[userMessages.length - 1] : null;
    const responseEl =
      assistantMessages.length > 0 ? assistantMessages[assistantMessages.length - 1] : null;

    const prompt = promptEl ? (promptEl.innerText || '') : '';
    const responseText = responseEl ? (responseEl.innerText || '') : '';

    return { prompt, responseText };
  }

  function isButtonReady() {
    const btn = document.querySelector(BUTTON_SELECTOR);
    if (!btn) return false;
    const disabled =
      btn.disabled ||
      btn.getAttribute('aria-disabled') === 'true';
    const hidden = btn.offsetParent === null;
    return !disabled && !hidden;
  }

  function scheduleReadAfterButtonReady() {
    if (waitIntervalId !== null) return;

    const start = Date.now();
    const TIMEOUT_MS = 90_000;

    waitIntervalId = window.setInterval(() => {
      if (isButtonReady()) {
        window.clearInterval(waitIntervalId);
        waitIntervalId = null;

        const { prompt, responseText } = readValues();
        chrome.runtime.sendMessage({
          type: 'ANALYZE_INTERACTION',
          prompt,
          responseText,
        });
      } else if (Date.now() - start > TIMEOUT_MS) {
        window.clearInterval(waitIntervalId);
        waitIntervalId = null;
      }
    }, 500);
  }

  document.addEventListener(
    'click',
    (e) => {
      const target = e.target;
      const button = target && target.closest ? target.closest(BUTTON_SELECTOR) : null;
      if (!button) return;

      scheduleReadAfterButtonReady();
    },
    true
  );

  chrome.runtime.onMessage.addListener((message) => {
    if (message?.type !== 'SHOW_FEEDBACK_TOAST') return;
    const feedback = typeof message.feedback === 'string' ? message.feedback.trim() : '';
    if (!feedback) return;

    try {
      const existing = document.getElementById(TOAST_ID);
      if (existing) existing.remove();

      const toast = document.createElement('div');
      toast.id = TOAST_ID;
      toast.textContent = feedback;
      toast.setAttribute('role', 'status');
      toast.style.position = 'fixed';
      toast.style.top = '16px';
      toast.style.right = '16px';
      toast.style.zIndex = '2147483647';
      toast.style.maxWidth = '360px';
      toast.style.padding = '10px 12px';
      toast.style.borderRadius = '12px';
      toast.style.background = 'rgba(17, 24, 39, 0.95)';
      toast.style.color = 'white';
      toast.style.font = '600 12px/1.3 system-ui, -apple-system, Segoe UI, Roboto, sans-serif';
      toast.style.boxShadow = '0 10px 30px rgba(0,0,0,0.25)';
      toast.style.backdropFilter = 'blur(6px)';
      toast.style.opacity = '0';
      toast.style.transform = 'translateY(-6px)';
      toast.style.transition = 'opacity 180ms ease, transform 180ms ease';

      document.documentElement.appendChild(toast);
      requestAnimationFrame(() => {
        toast.style.opacity = '1';
        toast.style.transform = 'translateY(0)';
      });

      const timeoutMs = 10_000;
      window.setTimeout(() => {
        toast.style.opacity = '0';
        toast.style.transform = 'translateY(-6px)';
        window.setTimeout(() => toast.remove(), 220);
      }, timeoutMs);
    } catch {
      // If the page blocks DOM writes for any reason, fail silently.
    }
  });
})();
