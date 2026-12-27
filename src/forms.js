import { bindEmojiInput, emojiHTML } from './emoji.js';

export const NAME_MAX = 24;
export const MESSAGE_MAX = 1000;
export const REPLY_MAX = 500;

export function countChars(value) {
  return Array.from(String(value ?? '')).length;
}

export function truncateChars(value, max) {
  const chars = Array.from(String(value ?? ''));
  return chars.length > max ? chars.slice(0, max).join('') : chars.join('');
}

export function setFieldError(fieldEl, errorEl, inputEl, message) {
  if (!fieldEl || !errorEl) return;
  fieldEl.classList.toggle('has-error', Boolean(message));
  errorEl.textContent = message || '';
  errorEl.hidden = !message;
  if (inputEl) {
    if (message) inputEl.setAttribute('aria-invalid', 'true');
    else inputEl.removeAttribute('aria-invalid');
  }
}

/**
 * A required single-line name field with a live Apple-emoji mirror.
 * It truncates by Unicode code points so a 24-character limit behaves for both CJK and emoji.
 */
export function createNameField({
  id = 'messageName',
  label = '留言者名称',
  placeholder = '姓名或外号均可',
  maxLength = NAME_MAX,
  initialValue = '',
  onChange = () => {},
} = {}) {
  const element = document.createElement('div');
  element.className = 'field';
  element.dataset.field = 'name';
  const errorId = `${id}Error`;
  element.innerHTML = `
    <div class="field__top">
      <label class="field__label" for="${id}">${label}<span class="required" aria-hidden="true">*</span><span class="sr-only">（必填）</span></label>
      <span class="field__count"><span data-name-count>0</span> / ${maxLength}</span>
    </div>
    <div class="emoji-field emoji-field--single">
      <div class="emoji-mirror emoji-field__mirror" aria-hidden="true"><span class="emoji-mirror__inner"></span></div>
      <input class="text-input emoji-native emoji-field__input" id="${id}" name="${id}" placeholder="${placeholder}" autocomplete="nickname" autocapitalize="off" spellcheck="false" aria-describedby="${errorId}">
    </div>
    <p class="field__error" id="${errorId}" role="alert" hidden></p>
  `;
  const input = element.querySelector('input');
  const mirror = element.querySelector('.emoji-mirror');
  const countEl = element.querySelector('[data-name-count]');
  const errorEl = element.querySelector('.field__error');
  const mirrorController = bindEmojiInput(input, mirror, { multiline: false });
  let disabled = false;

  function refresh() {
    countEl.textContent = String(countChars(input.value));
    mirrorController.update();
  }

  input.addEventListener('input', () => {
    const raw = input.value;
    const next = truncateChars(raw, maxLength);
    if (raw !== next) {
      const position = Math.min(input.selectionStart ?? next.length, next.length);
      input.value = next;
      try {
        input.setSelectionRange(position, position);
      } catch {
        // Selection can be unavailable in rare mobile IME states.
      }
    }
    refresh();
    if (errorEl.textContent) setFieldError(element, errorEl, input, '');
    onChange(input.value);
  });

  if (initialValue) input.value = truncateChars(initialValue, maxLength);
  refresh();

  return {
    element,
    input,
    errorEl,
    getValue: () => input.value,
    setValue(value) {
      input.value = truncateChars(value, maxLength);
      refresh();
    },
    setError(message) {
      setFieldError(element, errorEl, input, message);
    },
    clearError() {
      setFieldError(element, errorEl, input, '');
    },
    setDisabled(value) {
      disabled = value;
      input.disabled = value;
    },
    focus() {
      if (disabled) return;
      input.focus({ preventScroll: false });
      try {
        input.setSelectionRange(input.value.length, input.value.length);
      } catch {
        // Ignore selection failures.
      }
    },
  };
}

export { emojiHTML };
