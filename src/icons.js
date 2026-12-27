import weatherSunny from '@fluentui/svg-icons/icons/weather_sunny_24_filled.svg?raw';
import weatherMoon from '@fluentui/svg-icons/icons/weather_moon_24_filled.svg?raw';
import sparkleFilled from '@fluentui/svg-icons/icons/sparkle_24_filled.svg?raw';
import sparkleRegular from '@fluentui/svg-icons/icons/sparkle_24_regular.svg?raw';
import search from '@fluentui/svg-icons/icons/search_24_regular.svg?raw';
import dismiss from '@fluentui/svg-icons/icons/dismiss_24_regular.svg?raw';
import arrowRight from '@fluentui/svg-icons/icons/arrow_right_24_regular.svg?raw';
import arrowLeft from '@fluentui/svg-icons/icons/arrow_left_24_regular.svg?raw';
import arrowReset from '@fluentui/svg-icons/icons/arrow_reset_24_regular.svg?raw';
import arrowUp from '@fluentui/svg-icons/icons/arrow_up_24_regular.svg?raw';
import add from '@fluentui/svg-icons/icons/add_24_regular.svg?raw';
import subtract from '@fluentui/svg-icons/icons/subtract_24_regular.svg?raw';
import chevronDown from '@fluentui/svg-icons/icons/chevron_down_24_regular.svg?raw';
import chevronUp from '@fluentui/svg-icons/icons/chevron_up_24_regular.svg?raw';
import likeRegular from '@fluentui/svg-icons/icons/thumb_like_24_regular.svg?raw';
import likeFilled from '@fluentui/svg-icons/icons/thumb_like_24_filled.svg?raw';
import chat from '@fluentui/svg-icons/icons/chat_24_regular.svg?raw';
import chatMultiple from '@fluentui/svg-icons/icons/chat_multiple_24_regular.svg?raw';
import graduationRegular from '@fluentui/svg-icons/icons/hat_graduation_24_regular.svg?raw';
import graduationFilled from '@fluentui/svg-icons/icons/hat_graduation_24_filled.svg?raw';
import bookOpen from '@fluentui/svg-icons/icons/book_open_24_regular.svg?raw';
import personGuest from '@fluentui/svg-icons/icons/person_guest_24_regular.svg?raw';
import peopleTeam from '@fluentui/svg-icons/icons/people_team_24_regular.svg?raw';
import person from '@fluentui/svg-icons/icons/person_24_regular.svg?raw';
import sendFilled from '@fluentui/svg-icons/icons/send_24_filled.svg?raw';
import bold from '@fluentui/svg-icons/icons/text_bold_24_regular.svg?raw';
import italic from '@fluentui/svg-icons/icons/text_italic_24_regular.svg?raw';
import heading from '@fluentui/svg-icons/icons/text_header_1_24_regular.svg?raw';
import bulletList from '@fluentui/svg-icons/icons/text_bullet_list_ltr_24_regular.svg?raw';
import quote from '@fluentui/svg-icons/icons/text_quote_24_regular.svg?raw';
import link from '@fluentui/svg-icons/icons/link_24_regular.svg?raw';
import code from '@fluentui/svg-icons/icons/code_24_regular.svg?raw';
import emojiRegular from '@fluentui/svg-icons/icons/emoji_24_regular.svg?raw';
import emojiFilled from '@fluentui/svg-icons/icons/emoji_24_filled.svg?raw';
import eye from '@fluentui/svg-icons/icons/eye_24_regular.svg?raw';
import edit from '@fluentui/svg-icons/icons/edit_24_regular.svg?raw';
import checkmark from '@fluentui/svg-icons/icons/checkmark_24_regular.svg?raw';
import checkCircle from '@fluentui/svg-icons/icons/checkmark_circle_24_filled.svg?raw';
import errorCircle from '@fluentui/svg-icons/icons/error_circle_24_regular.svg?raw';
import fire from '@fluentui/svg-icons/icons/fire_24_regular.svg?raw';
import clock from '@fluentui/svg-icons/icons/clock_24_regular.svg?raw';
import gift from '@fluentui/svg-icons/icons/gift_24_regular.svg?raw';
import lightbulb from '@fluentui/svg-icons/icons/lightbulb_24_regular.svg?raw';
import star from '@fluentui/svg-icons/icons/star_24_regular.svg?raw';
import info from '@fluentui/svg-icons/icons/info_24_regular.svg?raw';

const rawIcons = {
  sun: weatherSunny,
  moon: weatherMoon,
  sparkle: sparkleFilled,
  sparkleFilled,
  sparkleRegular,
  add,
  subtract,
  search,
  close: dismiss,
  arrowRight,
  arrowLeft,
  arrowReset,
  arrowUp,
  chevronDown,
  chevronUp,
  like: likeRegular,
  likeFilled,
  chat,
  chatMultiple,
  graduation: graduationRegular,
  graduationFilled,
  bookOpen,
  guest: personGuest,
  team: peopleTeam,
  person,
  send: sendFilled,
  bold,
  italic,
  heading,
  list: bulletList,
  quote,
  link,
  code,
  emoji: emojiRegular,
  emojiFilled,
  eye,
  edit,
  checkmark,
  checkCircle,
  errorCircle,
  fire,
  clock,
  gift,
  lightbulb,
  star,
  info,
};

const cache = new Map();

/** Return a Fluent (WinUI 3) icon as inline SVG. */
export function icon(name, className = '') {
  const key = Object.prototype.hasOwnProperty.call(rawIcons, name) ? name : 'sparkleRegular';
  if (!cache.has(key)) {
    const raw = rawIcons[key] || rawIcons.sparkleRegular;
    const svg = raw
      .replace('<svg ', `<svg class="icon${className ? ' ' + className : ''}" width="1em" height="1em" fill="currentColor" aria-hidden="true" focusable="false" `)
      .replace(/\s(width|height)="24"/g, '');
    cache.set(key, svg);
  }
  return cache.get(key);
}

export function setIcon(element, name, className = '') {
  if (element) element.innerHTML = icon(name, className);
}
