// Coordinates are in the 3214 × 5350 viewBox exported from Affinity.
// The three joined tables at the top are reserved together as Malý sál.
// Each entry contains the table identifier, bounds and seats drawn in the plan.
const planAreas = [
  ['Malý sál', 553, 194, 1057, 185, 12],
  [4, 208, 989, 353, 178, 2],
  [5, 688, 989, 353, 178, 2],
  [6, 1162, 989, 357, 178, 2],
  [7, 554, 1614, 264, 264, 2],
  [8, 1091, 1710, 357, 175, 4],
  [9, 1479, 1916, 327, 159, 2],
  [10, 1091, 2266, 357, 178, 2],
  [11, 1652, 2465, 331, 169, 4],
  [12, 1261, 2986, 165, 165, 1],
  [13, 1532, 2986, 434, 165, 3],
  [14, 1407, 3475, 114, 114, 3],
  [15, 1676, 3475, 114, 114, 2],
  [16, 2179, 4274, 379, 175, 4],
  [17, 2928, 4232, 178, 175, 2],
  [18, 2186, 4803, 372, 175, 2],
  [19, 2714, 4803, 384, 175, 2]
];

const rooms = [
  ['Malý sál', 2253, 217], ['Restaurace', 869, 1450], ['Pec', 2915, 1048],
  ['Bar', 2635, 2962], ['Pivnice', 2111, 2101], ['Salonek', 2712, 4550],
  ['Zahrádka', 443, 2793], ['Vstup', 1807, 4867]
];

const container = document.getElementById('reservation-plan');
const statusText = document.getElementById('plan-status');
const notice = document.getElementById('plan-notice');
const details = document.getElementById('reservation-details');
const feedback = document.getElementById('reservation-feedback');
const contact = document.getElementById('reservation-contact');
const schedule = document.querySelector('.schedule');
const dateToggle = document.getElementById('date-toggle');
const timeToggle = document.getElementById('time-toggle');
const calendar = document.getElementById('calendar');
const days = document.getElementById('month-days');
const previousMonth = document.getElementById('month-prev');
const nextMonth = document.getElementById('month-next');
const timeOptions = document.getElementById('time-options');
const dateFormat = new Intl.DateTimeFormat('cs-CZ', { dateStyle: 'medium', timeZone: 'UTC' });
const monthFormat = new Intl.DateTimeFormat('cs-CZ', { year: 'numeric', month: 'long', timeZone: 'UTC' });
const pragueClock = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'Europe/Prague', year: 'numeric', month: 'numeric', day: 'numeric',
  hour: 'numeric', minute: 'numeric', hourCycle: 'h23'
});

// Calendar dates use UTC midnight so daylight saving never changes a day step.
const dayLength = 86400000;
function pragueNow() {
  const values = Object.fromEntries(pragueClock.formatToParts().map(part => [part.type, Number(part.value)]));
  return { today: Date.UTC(values.year, values.month - 1, values.day), minutes: values.hour * 60 + values.minute };
}

function firstSlot(day, now) {
  if (day < now.today) return Infinity;
  const opening = 11 * 60;
  if (day > now.today) return opening;
  return Math.max(opening, (Math.floor(now.minutes / 30) + 1) * 30);
}

function closing(day) {
  return [5, 6].includes(new Date(day).getUTCDay()) ? 23 * 60 : 22 * 60;
}

function timeLabel(minutes) {
  return Math.floor(minutes / 60) + (minutes % 60 ? ':30' : ':00');
}

const initial = pragueNow();
const defaultTime = 18 * 60 + 30;
let selectedTime = defaultTime;
let selectedDay = initial.today + (initial.minutes >= selectedTime ? dayLength : 0);
let visibleMonth;
let openToggle = null;
let selectedTable = null;

function positionOnPlan(element, x, y, width, height) {
  element.style.setProperty('--plan-x', (100 * x / 3214) + '%');
  element.style.setProperty('--plan-y', (100 * y / 5350) + '%');
  element.style.setProperty('--plan-width', (100 * width / 3214) + '%');
  element.style.setProperty('--plan-height', (100 * height / 5350) + '%');
  container.append(element);
}

for (const [name, x, y] of rooms) {
  const label = document.createElement('span');
  label.className = 'plan-room';
  if (name === 'Restaurace') label.classList.add('plan-restaurant');
  label.textContent = name;
  positionOnPlan(label, x, y, 0, 0);
}

function tableSummary(table) {
  const count = Number(table.dataset.capacity);
  const unit = count === 1 ? 'místo' : count < 5 ? 'místa' : 'míst';
  return `${table.dataset.name} · ${count} ${unit}`;
}

function updateSummary() {
  const slot = dateFormat.format(selectedDay) + ' · ' + timeLabel(selectedTime);
  statusText.textContent = tableSummary(selectedTable) + '\n' + slot;
}

function selectTable(table) {
  notice.textContent = '';
  selectedTable?.setAttribute('aria-pressed', 'false');
  selectedTable = table;
  feedback.replaceChildren();
  details.hidden = !table;
  if (!table) return;
  table.setAttribute('aria-pressed', 'true');
  updateSummary();
  if (details.getBoundingClientRect().bottom > window.innerHeight) {
    details.scrollIntoView({ block: 'nearest' });
  }
}

const tables = planAreas.map(([id, x, y, width, height, capacity]) => {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'plan-table';
  const hall = typeof id === 'string';
  button.dataset.capacity = capacity;
  button.dataset.name = hall ? id : 'Stůl ' + id;
  button.setAttribute('aria-pressed', 'false');
  if (hall) button.classList.add('is-hall');
  else button.textContent = id;
  if (id === 7) button.classList.add('is-diagonal');
  if (id === 14 || id === 15) button.classList.add('is-round');
  button.addEventListener('click', () => {
    if (refreshExpiredSlot()) return;
    selectTable(selectedTable === button ? null : button);
  });
  positionOnPlan(button, x, y, width, height);
  return button;
});

function updatePlan() {
  notice.textContent = '';
  document.getElementById('date-value').textContent = dateFormat.format(selectedDay);
  document.getElementById('time-value').textContent = timeLabel(selectedTime);

  // Demo occupancy is repeatable for the same date and time, including on reload.
  const dayOffset = (selectedDay - Date.UTC(2026, 11, 18)) / dayLength;
  const shift = dayOffset * 7 + (selectedTime - defaultTime) / 30 * 3;
  const busy = new Set([0, 2, 8, 13].map(index =>
    ((index + shift) % tables.length + tables.length) % tables.length
  ));
  tables.forEach((table, index) => {
    table.disabled = busy.has(index);
    table.setAttribute('aria-label', tableSummary(table) + (table.disabled ? ', obsazeno' : ', volno'));
  });

  if (!selectedTable) return;
  if (selectedTable.disabled) {
    selectTable(null);
    notice.textContent = 'Tento stůl je v novém termínu obsazený. Vyberte prosím jiný.';
    return;
  }
  updateSummary();
  if (feedback.childElementCount) prepareRequest();
}

function refreshExpiredSlot() {
  const now = pragueNow();
  if (selectedTime >= firstSlot(selectedDay, now)) return false;
  selectedDay = now.today;
  selectedTime = firstSlot(selectedDay, now);
  if (selectedTime >= closing(selectedDay)) {
    selectedDay += dayLength;
    selectedTime = 11 * 60;
  }
  updatePlan();
  return true;
}

function closePicker(restoreFocus = false) {
  if (!openToggle) return;
  calendar.hidden = timeOptions.hidden = true;
  openToggle.setAttribute('aria-expanded', 'false');
  if (restoreFocus) openToggle.focus({ preventScroll: true });
  openToggle = null;
}

function chooseSlot(day, minutes) {
  const first = firstSlot(day, pragueNow());
  if (first >= closing(day)) {
    refreshExpiredSlot();
    if (openToggle === dateToggle) renderCalendar();
    else renderTimes();
    return;
  }
  const time = Math.max(first, Math.min(minutes, closing(day) - 30));
  if (selectedDay !== day || selectedTime !== time) {
    selectedDay = day;
    selectedTime = time;
    updatePlan();
  }
  closePicker(true);
}

function renderCalendar() {
  const now = pragueNow();
  const year = visibleMonth.getUTCFullYear();
  const month = visibleMonth.getUTCMonth();
  const length = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
  document.getElementById('month-title').textContent = monthFormat.format(visibleMonth);
  previousMonth.disabled = visibleMonth.getTime() <= now.today;
  days.replaceChildren();
  for (let number = 1; number <= length; number++) {
    const day = Date.UTC(year, month, number);
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = number;
    button.setAttribute('aria-label', dateFormat.format(day));
    button.setAttribute('aria-pressed', day === selectedDay);
    button.disabled = firstSlot(day, now) >= closing(day);
    if (number === 1) button.style.gridColumnStart = (visibleMonth.getUTCDay() + 6) % 7 + 1;
    button.addEventListener('click', () => chooseSlot(day, selectedTime));
    days.append(button);
  }
}

function renderTimes() {
  timeOptions.replaceChildren();
  for (let minutes = firstSlot(selectedDay, pragueNow()); minutes < closing(selectedDay); minutes += 30) {
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = timeLabel(minutes);
    button.setAttribute('aria-pressed', minutes === selectedTime);
    button.addEventListener('click', () => chooseSlot(selectedDay, minutes));
    timeOptions.append(button);
  }
  const current = timeOptions.querySelector('[aria-pressed="true"]');
  if (current) timeOptions.scrollTop = current.offsetTop - (timeOptions.clientHeight - current.offsetHeight) / 2;
}

for (const toggle of [dateToggle, timeToggle]) {
  toggle.addEventListener('click', () => {
    const wasOpen = toggle === openToggle;
    closePicker();
    if (wasOpen) return;
    refreshExpiredSlot();
    openToggle = toggle;
    toggle.setAttribute('aria-expanded', 'true');
    if (toggle === dateToggle) {
      visibleMonth = new Date(selectedDay);
      visibleMonth.setUTCDate(1);
      calendar.hidden = false;
      renderCalendar();
    } else {
      timeOptions.hidden = false;
      renderTimes();
    }
  });
}

previousMonth.addEventListener('click', () => {
  visibleMonth.setUTCMonth(visibleMonth.getUTCMonth() - 1);
  renderCalendar();
});
nextMonth.addEventListener('click', () => {
  visibleMonth.setUTCMonth(visibleMonth.getUTCMonth() + 1);
  renderCalendar();
});
for (const eventName of ['pointerdown', 'focusin']) {
  document.addEventListener(eventName, event => {
    if (!schedule.contains(event.target)) closePicker();
  });
}
schedule.addEventListener('keydown', event => {
  if (event.key === 'Escape') closePicker(true);
});

// Refresh open controls only when the set of available dates or times changes.
let lastCheck = initial;
function checkAvailability() {
  if (document.hidden) return;
  const now = pragueNow();
  const dayChanged = now.today !== lastCheck.today;
  const hoursChanged = firstSlot(selectedDay, now) !== firstSlot(selectedDay, lastCheck);
  lastCheck = now;
  const expired = refreshExpiredSlot();
  if (openToggle === dateToggle && (dayChanged || expired)) renderCalendar();
  if (openToggle === timeToggle && (hoursChanged || expired)) renderTimes();
}
updatePlan();
document.addEventListener('visibilitychange', checkAvailability);
setInterval(checkAvailability, 60_000);
contact.addEventListener('input', () => feedback.replaceChildren());
details.addEventListener('submit', event => {
  event.preventDefault();
  if (refreshExpiredSlot() || !selectedTable) return;
  if (!contact.value.trim()) {
    contact.setCustomValidity('Vyplňte e-mail nebo telefon.');
    contact.reportValidity();
    contact.setCustomValidity('');
    return;
  }

  prepareRequest();
  feedback.scrollIntoView({ block: 'nearest' });
});

function prepareRequest() {
  const value = contact.value.trim();
  const place = selectedTable.dataset.name;
  const slot = dateFormat.format(selectedDay) + ' v ' + timeLabel(selectedTime);
  const subject = encodeURIComponent(`Rezervace Na Rynku – ${place}, ${slot}`);
  const body = encodeURIComponent(`Dobrý den,\n\nrád/a bych si rezervoval/a: ${tableSummary(selectedTable)}.\nDatum a čas: ${slot}\nMůj kontakt: ${value}\nPočet osob: \n`);

  feedback.replaceChildren();
  const msg = document.createElement('p');
  msg.textContent = `${place} · ${slot}. Obsazenost je ukázková. Pro potvrzení rezervace nám zavolejte nebo pošlete e-mail.`;
  const actions = document.createElement('div');
  actions.className = 'reservation-feedback-actions';

  const callLink = document.createElement('a');
  callLink.href = 'tel:+420317721125';
  callLink.textContent = 'Zavolat +420\u00A0317\u00A0721\u00A0125';

  const mailLink = document.createElement('a');
  mailLink.href = `mailto:narynkupub@gmail.com?subject=${subject}&body=${body}`;
  mailLink.textContent = 'Odeslat e\u2011mailem';

  actions.append(callLink, mailLink);
  feedback.append(msg, actions);
}

function enablePlanZoom(plan) {
  const frame = plan.parentElement;
  const maxScale = 2;
  const hint = document.createElement('span');
  hint.className = 'plan-zoom-hint';
  frame.after(hint);
  let hintTimer;
  let touchStartY;

  function hideHint() {
    clearTimeout(hintTimer);
    hint.classList.remove('is-visible');
  }

  function showHint(message) {
    if (hint.textContent !== message) hint.textContent = message;
    hint.classList.add('is-visible');
    clearTimeout(hintTimer);
    hintTimer = setTimeout(hideHint, 1600);
  }
  let scale = 1;
  let x = 0;
  let y = 0;
  let drag = null;
  let pinch = null;
  let lastTap = null;
  let pendingClick;
  let moved = false;

  function transform(nextScale, left, top) {
    scale = nextScale;
    x = Math.max(frame.clientWidth * (1 - scale), Math.min(0, left));
    y = Math.max(frame.clientHeight * (1 - scale), Math.min(0, top));
    plan.style.transform = `translate(${x}px, ${y}px) scale(${scale})`;
    frame.classList.toggle('is-zoomed', scale > 1);
  }

  function reset() {
    clearTimeout(pendingClick);
    transform(1, 0, 0);
    drag = pinch = lastTap = null;
    frame.classList.remove('is-dragging');
  }

  // Keep the content under the cursor or the midpoint of the two fingers.
  function zoom(factor, clientX, clientY) {
    const rect = frame.getBoundingClientRect();
    const next = Math.min(maxScale, Math.max(1, scale * factor));
    const delta = 1 - next / scale;
    transform(next, x + (clientX - rect.left - x) * delta, y + (clientY - rect.top - y) * delta);
  }

  frame.addEventListener('wheel', event => {
    if (!event.deltaY) return;
    if (!event.ctrlKey && !event.metaKey) {
      showHint('Pro přiblížení použijte Ctrl + kolečko myši.');
      return;
    }
    hideHint();
    if (!event.cancelable) return;
    event.preventDefault();
    const pixels = event.deltaY * (event.deltaMode === 1 ? 16 : 1);
    zoom(Math.exp(-pixels * 0.0025), event.clientX, event.clientY);
  }, { passive: false });

  function startDrag(point) {
    drag = { startX: point.clientX, startY: point.clientY, left: x, top: y };
  }

  function moveDrag(point) {
    const dx = point.clientX - drag.startX;
    const dy = point.clientY - drag.startY;
    if (!moved && Math.hypot(dx, dy) < 5) return;
    moved = true;
    clearTimeout(pendingClick);
    frame.classList.add('is-dragging');
    transform(scale, drag.left + dx, drag.top + dy);
  }

  frame.addEventListener('pointerdown', event => {
    hideHint();
    if (event.pointerType === 'touch' || event.button !== 0) return;
    moved = false;
    if (scale > 1) startDrag(event);
  });
  frame.addEventListener('pointermove', event => {
    if (event.pointerType === 'touch' || !drag || !(event.buttons & 1)) return;
    moveDrag(event);
    if (moved) frame.setPointerCapture(event.pointerId);
  });
  function endDrag() {
    drag = null;
    frame.classList.remove('is-dragging');
  }
  window.addEventListener('pointerup', event => {
    if (event.pointerType !== 'touch') endDrag();
  });
  frame.addEventListener('pointercancel', endDrag);
  frame.addEventListener('dblclick', reset);

  function fingers([first, second]) {
    return {
      x: (first.clientX + second.clientX) / 2,
      y: (first.clientY + second.clientY) / 2,
      distance: Math.hypot(first.clientX - second.clientX, first.clientY - second.clientY)
    };
  }

  frame.addEventListener('touchstart', event => {
    if (event.touches.length === 1) {
      touchStartY = event.touches[0].clientY;
      moved = false;
      startDrag(event.touches[0]);
    } else {
      hideHint();
      event.preventDefault();
      clearTimeout(pendingClick);
      moved = true;
      pinch = fingers(event.touches);
      lastTap = null;
    }
  }, { passive: false });

  frame.addEventListener('touchmove', event => {
    if (pinch && event.touches.length >= 2) {
      event.preventDefault();
      const next = fingers(event.touches);
      if (scale === 1 && Math.abs(next.distance - pinch.distance) < 8) return;
      const ratio = next.distance / Math.max(1, pinch.distance);
      zoom(ratio, pinch.x, pinch.y);
      transform(scale, x + next.x - pinch.x, y + next.y - pinch.y);
      pinch = next;
    } else if (scale > 1 && drag) {
      event.preventDefault();
      moveDrag(event.touches[0]);
    } else if (scale === 1 && !moved && Math.abs(event.touches[0].clientY - touchStartY) > 8) {
      showHint('Pro přiblížení roztáhněte dva prsty.');
    }
  }, { passive: false });

  frame.addEventListener('touchend', event => {
    pinch = null;
    endDrag();
    if (event.touches.length) {
      startDrag(event.touches[0]);
      return;
    }
    const point = event.changedTouches[0];
    if (moved) {
      lastTap = null;
    } else if (lastTap && event.timeStamp - lastTap.time < 300 &&
        Math.hypot(point.clientX - lastTap.x, point.clientY - lastTap.y) < 32) {
      event.preventDefault();
      reset();
    } else {
      lastTap = { time: event.timeStamp, x: point.clientX, y: point.clientY };
    }
  }, { passive: false });
  frame.addEventListener('touchcancel', () => {
    pinch = lastTap = null;
    endDrag();
  });

  // Wait for a possible second tap before committing a zoomed table selection.
  frame.addEventListener('click', event => {
    if (!event.detail) return;
    if (!moved && scale === 1) return;
    event.stopPropagation();
    clearTimeout(pendingClick);
    const table = event.target.closest('.plan-table');
    if (!moved && table && event.detail === 1) {
      pendingClick = setTimeout(() => table.click(), 300);
    }
  }, true);
  frame.addEventListener('keydown', event => {
    if (event.key === 'Escape' || event.key === 'Tab') reset();
  });
  new ResizeObserver(reset).observe(frame);
}

enablePlanZoom(container);
