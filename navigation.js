const desktopLayout = window.matchMedia('(min-width: 1024px)');
const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
const menuPanel = document.getElementById('menu');

const menuDialog = document.getElementById('food-menu');
const menuList = menuDialog.querySelector('.menu-list');
const menuTabs = [...menuDialog.querySelectorAll('nav button')];
const sections = menuTabs.map(tab => document.getElementById(tab.getAttribute('aria-controls')));

function updateMenuScrollState() {
  const readingLine = menuList.scrollTop + menuList.clientHeight * 0.22;
  const current = sections.findLastIndex(section => section.offsetTop <= readingLine);
  menuDialog.classList.toggle('is-scrolled', menuList.scrollTop > 2);
  menuTabs.forEach((tab, index) => {
    if (index === current) tab.setAttribute('aria-current', 'location');
    else tab.removeAttribute('aria-current');
  });
}

function goToSection(section, animate) {
  menuList.scrollTo({
    top: section.offsetTop,
    behavior: animate && !reducedMotion.matches ? 'smooth' : 'instant'
  });
  updateMenuScrollState();
}

menuTabs.forEach((tab, index) => {
  tab.addEventListener('click', () => goToSection(sections[index], true));
});
menuList.addEventListener('scroll', updateMenuScrollState, { passive: true });
// After a category click the pointer often stays over the fixed header.
menuDialog.querySelector('.menu-bar').addEventListener('wheel', event => {
  if (event.ctrlKey || !event.deltaY) return;
  event.preventDefault();
  const unit = [1, 16, menuList.clientHeight][event.deltaMode];
  menuList.scrollBy({ top: event.deltaY * unit, behavior: 'instant' });
}, { passive: false });
new ResizeObserver(() => {
  if (menuDialog.open) updateMenuScrollState();
}).observe(menuList);

document.querySelectorAll('[data-menu]').forEach(button => {
  button.addEventListener('click', async () => {
    if (menuPanel.classList.contains('is-opening')) return;
    const menu = document.getElementById(button.dataset.menu);
    if (button.classList.contains('menu-name') && !reducedMotion.matches) {
      menuPanel.classList.add('is-opening');
      button.classList.add('is-sliding');
      getComputedStyle(button.querySelector('.menu-label'), '::before').transform;
      const slides = button.getAnimations({ subtree: true })
        .filter(animation => animation.transitionProperty === 'transform');
      await Promise.allSettled(slides.map(animation => animation.finished));
    }
    menuDialog.showModal();
    goToSection(menu, false);
    button.classList.remove('is-sliding');
    menuPanel.classList.remove('is-opening');
  });
});

/* Speciality carousel with cutlery arrow nudge animations & touch swipe */
const specials = document.querySelector('.specials');
const specialsPhotos = [...specials.querySelectorAll('.specials-photo')];
const specialsStatus = document.getElementById('specials-status');
const specialsMenuLink = specials.querySelector('.specials-menu-link');
const prevControl = specials.querySelector('.specials-previous');
const nextControl = specials.querySelector('.specials-next');

const specialPhotos = [
  {
    src: 'assets/web-hotvo/speciality-affinity-fotka.webp',
    desktopSrc: 'assets/web-hotvo/speciality-desktop-pizza.webp',
    alt: 'Pizza z kamenné pece',
    menu: 'pizza-menu'
  },
  { src: 'assets/web-hotvo/specialita-steak.webp', alt: 'Steak s těstovinami' },
  { src: 'assets/web-hotvo/specialita-bageta.webp', alt: 'Plněná bageta s hranolky' }
];
let specialIndex = 0;
let visibleSpecial = 0;
let specialRequest = 0;

function nudgeCutlery(control) {
  if (!control || reducedMotion.matches) return;
  control.classList.remove('is-nudging');
  void control.offsetWidth;
  control.classList.add('is-nudging');
}

for (const control of [prevControl, nextControl]) {
  control?.addEventListener('animationend', () => control.classList.remove('is-nudging'));
}

async function showSpecial(change) {
  nudgeCutlery(change < 0 ? prevControl : nextControl);
  specialIndex = (specialIndex + change + specialPhotos.length) % specialPhotos.length;
  const photo = specialPhotos[specialIndex];
  const requestedIndex = specialIndex;
  const request = ++specialRequest;
  const preload = new Image();
  preload.src = (desktopLayout.matches && photo.desktopSrc) || photo.src;

  try {
    await preload.decode();
  } catch {
    if (request === specialRequest) specialIndex = visibleSpecial;
    return;
  }
  if (request !== specialRequest) return;

  const current = specialsPhotos.find(image => image.classList.contains('is-visible'));
  const next = specialsPhotos.find(image => image !== current);
  const desktopSource = next.parentElement.querySelector('source');
  if (photo.desktopSrc) {
    desktopSource.srcset = photo.desktopSrc;
  } else {
    desktopSource.removeAttribute('srcset');
  }
  next.src = photo.src;
  next.alt = photo.alt;
  next.setAttribute('aria-hidden', 'false');
  current.setAttribute('aria-hidden', 'true');
  current.classList.remove('is-visible');
  next.classList.add('is-visible');
  visibleSpecial = requestedIndex;
  const menuId = photo.menu ?? 'carte-menu';
  specialsMenuLink.dataset.menu = menuId;
  specials.classList.toggle('specials-original', specialIndex === 0);
  specialsStatus.textContent = `${photo.alt}, fotografie ${specialIndex + 1} ze ${specialPhotos.length}`;
}

prevControl?.addEventListener('click', () => showSpecial(-1));
nextControl?.addEventListener('click', () => showSpecial(1));
specials.querySelector('.specials-zone-prev')?.addEventListener('click', () => showSpecial(-1));
specials.querySelector('.specials-zone-next')?.addEventListener('click', () => showSpecial(1));

let touchStartX = 0;
let touchStartY = 0;
specials.addEventListener('touchstart', event => {
  if (event.touches.length !== 1) return;
  touchStartX = event.touches[0].clientX;
  touchStartY = event.touches[0].clientY;
}, { passive: true });

specials.addEventListener('touchend', event => {
  if (event.changedTouches.length !== 1) return;
  const dx = event.changedTouches[0].clientX - touchStartX;
  const dy = event.changedTouches[0].clientY - touchStartY;
  if (Math.abs(dx) > 42 && Math.abs(dx) > Math.abs(dy) * 1.3) {
    showSpecial(dx < 0 ? 1 : -1);
  }
}, { passive: true });

/* Live "Dnes" opening hours indicator in Europe/Prague time */
const hoursTodayValue = document.getElementById('hours-today-value');
const welcomeHours = document.getElementById('welcome-hours');
function updateTodayHours() {
  if (!hoursTodayValue) return;
  try {
    const parts = new Intl.DateTimeFormat('en-GB', {
      timeZone: 'Europe/Prague',
      weekday: 'short',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false
    }).formatToParts(new Date());
    const map = Object.fromEntries(parts.map(p => [p.type, p.value]));
    const hour = Number(map.hour) % 24;
    const isLateNight = map.weekday === 'Fri' || map.weekday === 'Sat';
    const closeHour = isLateNight ? 23 : 22;

    if (hour < 11) {
      welcomeHours.textContent = 'Dnes otevíráme v 11:00';
      hoursTodayValue.textContent = 'od\u00A011:00';
    } else if (hour < closeHour) {
      welcomeHours.textContent = `Dnes otevřeno do ${closeHour}:00`;
      hoursTodayValue.textContent = `do\u00A0${closeHour}:00`;
    } else {
      welcomeHours.textContent = 'Dnes již zavřeno';
      hoursTodayValue.textContent = 'zavřeno';
    }
  } catch {
    hoursTodayValue.textContent = 'do\u00A022:00';
  }
}

updateTodayHours();
document.addEventListener('visibilitychange', updateTodayHours);
setInterval(updateTodayHours, 60_000);
