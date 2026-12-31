/**
 * NZ2508 全站统一导航栏：手机端折叠菜单的展开与收起
 */

const nav = document.getElementById('nav');
const menuBtn = document.getElementById('navMenuBtn');
const mobileMenu = document.getElementById('navMobileMenu');
const navInner = nav ? nav.querySelector('.nav__inner') : null;

if (nav && menuBtn && mobileMenu) {
  // 挂到 body 下，避免被导航栏自己的层叠上下文裁住或被页面内容盖住
  if (mobileMenu.parentElement !== document.body) {
    document.body.appendChild(mobileMenu);
  }

  const isOpen = () => mobileMenu.classList.contains('is-open');

  // 让折叠面板贴着导航栏下沿，宽度与导航栏一致
  const placeMenu = () => {
    const target = navInner || nav;
    const rect = target.getBoundingClientRect();
    const gap = 6;
    const top = Math.round(rect.bottom + gap);
    const left = Math.round(rect.left);
    const width = Math.round(rect.width);
    mobileMenu.style.top = `${top}px`;
    mobileMenu.style.left = `${left}px`;
    mobileMenu.style.width = `${width}px`;
  };

  const setOpen = (open) => {
    if (open) {
      placeMenu();
    }
    nav.classList.toggle('is-menu-open', open);
    mobileMenu.classList.toggle('is-open', open);
    menuBtn.setAttribute('aria-expanded', String(open));
    menuBtn.setAttribute('aria-label', open ? '关闭导航菜单' : '打开导航菜单');
  };

  menuBtn.addEventListener('click', () => setOpen(!isOpen()));

  mobileMenu.addEventListener('click', (event) => {
    if (event.target.closest('a')) setOpen(false);
  });

  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && isOpen()) setOpen(false);
  });

  document.addEventListener('click', (event) => {
    if (!isOpen()) return;
    if (nav.contains(event.target) || mobileMenu.contains(event.target)) return;
    setOpen(false);
  });

  window.addEventListener('scroll', () => {
    if (isOpen()) setOpen(false);
  }, { passive: true });

  window.addEventListener('resize', () => {
    if (!isOpen()) return;
    if (window.innerWidth > 760) {
      setOpen(false);
    } else {
      placeMenu();
    }
  });
}
