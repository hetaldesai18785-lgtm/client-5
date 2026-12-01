/**
 * Booking flow — validation + local persistence + WhatsApp handoff.
 *
 * This repository shipped empty (single "Initial commit" with only a README), so there is
 * no existing booking API, database or admin dashboard to preserve. Requests are validated,
 * stored in localStorage, and handed off by phone/WhatsApp. To connect a real backend,
 * replace the body of `persistBooking` with a fetch() to your endpoint — the UI contract
 * (status element, ref id, form reset) stays the same.
 */
const STORAGE_KEY = 'apex_bookings';
export const SERVICES = ['Engine Repair', 'Brake Repair', 'Suspension Repair', 'Vehicle Diagnostics', 'General Maintenance'];

/** Pure validation — unit tested headlessly in tests/booking.test.mjs */
export function validateBooking(data, today = new Date()) {
  const errors = {};
  const name = (data.name || '').trim();
  const phone = (data.phone || '').trim();
  const vehicle = (data.vehicle || '').trim();
  const service = data.service || '';
  const date = data.date || '';

  if (name.length < 2) errors.name = 'Please enter your full name.';
  if (!/^[+]?[\d][\d\s().-]{7,17}$/.test(phone)) errors.phone = 'Enter a reachable phone number.';
  if (vehicle.length < 2) errors.vehicle = 'Enter the vehicle make and model.';
  if (!SERVICES.includes(service)) errors.service = 'Choose a service.';
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) errors.date = 'Pick a date.';
  else {
    const picked = new Date(`${date}T00:00:00`);
    const floor = new Date(today.getFullYear(), today.getMonth(), today.getDate());
    if (Number.isNaN(picked.getTime())) errors.date = 'That date is not valid.';
    else if (picked < floor) errors.date = 'Choose today or a future date.';
    else if (picked.getDay() === 0) errors.date = 'We are closed on Sundays — pick another day.';
  }

  return { valid: Object.keys(errors).length === 0, errors };
}

export function persistBooking(booking) {
  try {
    const all = JSON.parse(localStorage.getItem(STORAGE_KEY) || '[]');
    all.push(booking);
    localStorage.setItem(STORAGE_KEY, JSON.stringify(all));
    return all.length;
  } catch {
    return null; // storage blocked (private mode) — still confirm to the user
  }
}

export function initBooking() {
  const form = document.getElementById('bookingForm');
  const status = document.getElementById('bookingStatus');
  if (!form) return;

  // Tapping a service card pre-selects that service in the booking form
  document.querySelectorAll('[data-service]').forEach((card) => {
    card.addEventListener('click', () => {
      const sel = form.elements.service;
      if (sel && SERVICES.includes(card.dataset.service)) sel.value = card.dataset.service;
    });
  });

  const dateInput = form.elements.date;
  if (dateInput) dateInput.min = new Date().toISOString().split('T')[0];

  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const data = Object.fromEntries(new FormData(form).entries());
    const { valid, errors } = validateBooking(data);

    for (const field of ['name', 'phone', 'vehicle', 'service', 'date']) {
      const el = form.elements[field];
      if (!el) continue;
      el.classList.toggle('error', !!errors[field]);
      el.setAttribute('aria-invalid', errors[field] ? 'true' : 'false');
    }
    if (!valid) {
      show(status, Object.values(errors)[0], false);
      const firstBad = form.querySelector('.error');
      firstBad?.focus();
      return;
    }

    const booking = { ...data, id: `BK-${Date.now()}`, createdAt: new Date().toISOString() };
    persistBooking(booking);

    const msg = encodeURIComponent(
      `Hi Apex Auto — booking ${booking.id}: ${booking.service} for ${booking.vehicle} on ${booking.date}. Name: ${booking.name}, phone: ${booking.phone}.`
    );
    show(
      status,
      `Request received — ref <strong>${booking.id}</strong>. We confirm within 30 minutes during workshop hours. ` +
        `<a href="https://wa.me/919876543210?text=${msg}" target="_blank" rel="noopener" style="color:#ffcf4d;font-weight:700">Send on WhatsApp ↗</a>`,
      true
    );
    form.reset();
    if (dateInput) dateInput.min = new Date().toISOString().split('T')[0];
  });
}

function show(el, html, ok) {
  if (!el) return;
  el.className = `booking-status ${ok ? 'ok' : 'err'}`;
  el.innerHTML = html;
}
