/* ==========================================================================
   CarePulse — Dribbble-style Bento Hospital Dashboard
   Application logic: state, persistence, rendering, CRUD, search, modals, toasts
   ========================================================================== */

const STORAGE_KEY = 'carepulse.hospital.v1';
const BED_TOTAL = 120;

/* ---------- State ---------- */
const state = {
  tab: 'overview',
  search: '',
  patients: [],
  doctors: [],
  appointments: [],
  ids: { patient: 11, doctor: 11, appointment: 7 },
};

let admissionsChart = null;

/* ---------- Helpers ---------- */
function escapeHtml(text) {
  const div = document.createElement('div');
  div.textContent = text == null ? '' : String(text);
  return div.innerHTML;
}

function escapeAttr(text) {
  return String(text == null ? '' : text)
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function initials(name) {
  const parts = String(name || '').replace(/^Dr\.\s*/i, '').split(/\s+/).filter(Boolean);
  return parts.slice(-2).map((p) => p[0]).join('').toUpperCase() || '?';
}

const AVATAR_CLASSES = [
  'avatar-teal', 'avatar-indigo', 'avatar-emerald', 'avatar-amber',
  'avatar-rose', 'avatar-violet', 'avatar-cyan', 'avatar-orange', 'avatar-slate',
];

function avatarClass(index) {
  return AVATAR_CLASSES[((index % AVATAR_CLASSES.length) + AVATAR_CLASSES.length) % AVATAR_CLASSES.length];
}

function refreshIcons() {
  if (window.lucide && typeof window.lucide.createIcons === 'function') {
    window.lucide.createIcons();
  }
}

/**
 * Safely coerce an appointment's dateTime to an ISO-like string.
 * Handles Date objects, timestamps (numbers), existing strings, and fallbacks,
 * so callers can safely use .startsWith(), .slice(), etc.
 */
function dateTimeStr(value) {
  if (value instanceof Date) {
    return value.toISOString().slice(0, 16);
  }
  if (typeof value === 'number') {
    return new Date(value).toISOString().slice(0, 16);
  }
  if (typeof value === 'string') {
    return value;
  }
  return String(value);
}

function isValidDate(value) {
  const d = new Date(value);
  return !Number.isNaN(d.getTime());
}

function isToday(value) {
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return false;
  const now = new Date();
  return (
    d.getFullYear() === now.getFullYear() &&
    d.getMonth() === now.getMonth() &&
    d.getDate() === now.getDate()
  );
}

const STATUS_PILLS = {
  Admitted:     { cls: 'pill-emerald' },
  Discharged:   { cls: 'pill-slate' },
  Critical:     { cls: 'pill-rose' },
  Pending:      { cls: 'pill-amber' },
  Scheduled:    { cls: 'pill-coral' },
  Completed:    { cls: 'pill-emerald' },
  Cancelled:    { cls: 'pill-rose' },
  Available:    { cls: 'pill-emerald' },
  'In Surgery': { cls: 'pill-amber' },
  'Off Duty':   { cls: 'pill-rose' },
};

function pillHtml(status) {
  const pill = STATUS_PILLS[status] || STATUS_PILLS.Pending;
  return `<span class="pill ${pill.cls}">${escapeHtml(status)}</span>`;
}

/* ---------- Count-up animation ---------- */
function countUp(el, target, duration = 900) {
  const prev = Number(el.dataset.last || 0);
  if (prev === target) {
    el.textContent = target.toLocaleString();
    el.dataset.last = target;
    return;
  }
  const startValue = prev;
  const startTime = performance.now();
  const step = (now) => {
    const t = Math.min((now - startTime) / duration, 1);
    const ease = 1 - Math.pow(1 - t, 3);
    el.textContent = Math.floor(startValue + (target - startValue) * ease).toLocaleString();
    if (t < 1) {
      requestAnimationFrame(step);
    } else {
      el.textContent = target.toLocaleString();
      el.dataset.last = target;
    }
  };
  requestAnimationFrame(step);
}

/* ---------- Mock data ---------- */
function initMockData() {
  state.patients = [
    { id: 1, name: 'John Doe', age: 45, gender: 'Male', diagnosis: 'Hypertension', ward: 'Ward 1', bed: 'Bed 101', status: 'Admitted' },
    { id: 2, name: 'Jane Smith', age: 30, gender: 'Female', diagnosis: 'Type 2 Diabetes', ward: 'Ward 2', bed: 'Bed 102', status: 'Discharged' },
    { id: 3, name: 'Robert Johnson', age: 55, gender: 'Male', diagnosis: 'Asthma', ward: 'Ward 1', bed: 'Bed 103', status: 'Admitted' },
    { id: 4, name: 'Emily Davis', age: 25, gender: 'Female', diagnosis: 'Allergy', ward: 'Ward 3', bed: 'Bed 104', status: 'Critical' },
    { id: 5, name: 'Michael Chen', age: 60, gender: 'Male', diagnosis: 'Pneumonia', ward: 'Ward 4', bed: 'Bed 201', status: 'Critical' },
    { id: 6, name: 'Sarah Wilson', age: 38, gender: 'Female', diagnosis: 'Chronic Migraine', ward: 'Ward 2', bed: 'Bed 105', status: 'Admitted' },
    { id: 7, name: 'David Kim', age: 50, gender: 'Male', diagnosis: 'Tibia Fracture', ward: 'Ward 4', bed: 'Bed 202', status: 'Discharged' },
    { id: 8, name: 'Lisa Anderson', age: 33, gender: 'Female', diagnosis: 'Appendicitis', ward: 'Ward 3', bed: 'Bed 106', status: 'Admitted' },
    { id: 9, name: "Kevin O'Neil", age: 41, gender: 'Male', diagnosis: 'Gastritis', ward: 'Ward 1', bed: 'Bed 107', status: 'Discharged' },
    { id: 10, name: 'Megan Reyes', age: 29, gender: 'Female', diagnosis: 'Anemia', ward: 'Ward 2', bed: 'Bed 108', status: 'Admitted' },
  ];

  state.doctors = [
    { id: 1, name: 'Dr. Alice Brown', specialty: 'Cardiology', department: 'Heart Center', status: 'Available' },
    { id: 2, name: 'Dr. Bob Wilson', specialty: 'Neurosurgery', department: 'Brain Clinic', status: 'In Surgery' },
    { id: 3, name: 'Dr. Carol Lee', specialty: 'Dermatology', department: 'Skin Clinic', status: 'Off Duty' },
    { id: 4, name: 'Dr. David Kim', specialty: 'Orthopedics', department: 'Bone & Joint', status: 'Available' },
    { id: 5, name: 'Dr. Emma Wright', specialty: 'Pediatrics', department: "Children's Wing", status: 'Available' },
    { id: 6, name: 'Dr. Frank Miller', specialty: 'Radiology', department: 'Imaging Center', status: 'Off Duty' },
    { id: 7, name: 'Dr. Grace Park', specialty: 'Oncology', department: 'Cancer Center', status: 'In Surgery' },
    { id: 8, name: 'Dr. Henry Ford', specialty: 'Emergency Medicine', department: 'ER Department', status: 'Available' },
    { id: 9, name: 'Dr. Irene Cruz', specialty: 'Gastroenterology', department: 'Digestive Health', status: 'Off Duty' },
    { id: 10, name: 'Dr. Jack Nolan', specialty: 'Pulmonology', department: 'Respiratory Care', status: 'Available' },
  ];

  state.appointments = [
    { id: 1, patientName: 'John Doe', doctorName: 'Dr. Alice Brown', dateTime: new Date().setHours(10, 30, 0, 0), status: 'Scheduled' },
    { id: 2, patientName: 'Sarah Wilson', doctorName: 'Dr. Emma Wright', dateTime: new Date().setHours(14, 0, 0, 0), status: 'Scheduled' },
    { id: 3, patientName: 'Robert Johnson', doctorName: 'Dr. Bob Wilson', dateTime: new Date(Date.now() - 86400000).toISOString().slice(0, 16), status: 'Completed' },
    { id: 4, patientName: 'Michael Chen', doctorName: 'Dr. Henry Ford', dateTime: new Date().setHours(9, 0, 0, 0), status: 'Pending' },
    { id: 5, patientName: 'Lisa Anderson', doctorName: 'Dr. Grace Park', dateTime: new Date(Date.now() + 86400000).toISOString().slice(0, 16), status: 'Scheduled' },
    { id: 6, patientName: 'Emily Davis', doctorName: 'Dr. Irene Cruz', dateTime: new Date().setHours(11, 30, 0, 0), status: 'Scheduled' },
  ];

  state.ids = { patient: 11, doctor: 11, appointment: 7 };
}

/* ---------- Persistence (localStorage) ---------- */
function maxId(items) {
  return items.reduce((max, item) => Math.max(max, Number(item.id) || 0), 0);
}

function normalizeIds() {
  state.ids.patient = Math.max(Number(state.ids.patient) || 1, maxId(state.patients) + 1);
  state.ids.doctor = Math.max(Number(state.ids.doctor) || 1, maxId(state.doctors) + 1);
  state.ids.appointment = Math.max(Number(state.ids.appointment) || 1, maxId(state.appointments) + 1);
}

function saveState() {
  try {
    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({
        patients: state.patients,
        doctors: state.doctors,
        appointments: state.appointments,
        ids: state.ids,
      })
    );
  } catch (err) {
    console.warn('CarePulse: unable to save data to localStorage.', err);
  }
}

function loadState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return false;
    const data = JSON.parse(raw);
    if (
      !data ||
      !Array.isArray(data.patients) ||
      !Array.isArray(data.doctors) ||
      !Array.isArray(data.appointments)
    ) {
      return false;
    }
    state.patients = data.patients;
    state.doctors = data.doctors;
    state.appointments = data.appointments;
    if (data.ids && typeof data.ids === 'object') {
      state.ids = {
        patient: Number(data.ids.patient) || 1,
        doctor: Number(data.ids.doctor) || 1,
        appointment: Number(data.ids.appointment) || 1,
      };
    }
    return true;
  } catch (err) {
    console.warn('CarePulse: saved data is invalid, loading demo data instead.', err);
    return false;
  }
}

function resetDemoData() {
  if (!confirm('Reset all data to the default demo records? This cannot be undone.')) return;
  initMockData();
  normalizeIds();
  state.search = '';
  ['nav-search', 'patient-search'].forEach((id) => {
    const el = document.getElementById(id);
    if (el) el.value = '';
  });
  const filter = document.getElementById('patient-status-filter');
  if (filter) filter.value = 'all';
  closeAllModals();
  saveState();
  showToast('Demo data restored to defaults.', 'info');
  renderActive();
}

/* ---------- Chart.js: Patient Admissions (coral-orange + charcoal-black bars) ---------- */
function initChart() {
  const canvas = document.getElementById('admissions-chart');
  if (!canvas || typeof window.Chart === 'undefined') return;
  const ctx = canvas.getContext('2d');
  const labels = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
  const data = [12, 19, 15, 25, 22, 30, 28];

  admissionsChart = new Chart(ctx, {
    type: 'bar',
    data: {
      labels: labels,
      datasets: [{
        label: 'Admissions',
        data: data,
        backgroundColor: data.map((_, i) => (i % 2 === 0 ? '#EB6344' : '#141414')),
        borderRadius: 8,
        barPercentage: 0.62,
        categoryPercentage: 0.85,
        borderSkipped: false,
      }],
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      animation: { duration: 1400, easing: 'easeOutQuart' },
      plugins: {
        legend: { display: false },
        tooltip: {
          backgroundColor: 'rgba(20, 20, 20, 0.92)',
          titleColor: '#FFFFFF',
          bodyColor: '#FFFFFF',
          padding: 10,
          cornerRadius: 10,
          displayColors: false,
          callbacks: {
            label: (ctx) => `${ctx.parsed.y} admissions`,
          },
        },
      },
      scales: {
        x: {
          grid: { display: false, drawBorder: false },
          ticks: { color: '#6B7280', font: { size: 11, weight: '600' } },
        },
        y: {
          beginAtZero: true,
          max: 35,
          grid: { color: '#F3F4F6', drawBorder: false },
          ticks: { color: '#6B7280', font: { size: 11 }, stepSize: 5 },
        },
      },
    },
  });
}

/* ---------- Renderers ---------- */
function renderOverview() {
  const critical = state.patients.filter((p) => p.status === 'Critical');
  const occupied = state.patients.filter((p) => p.status !== 'Discharged').length;

  const kpis = [
    { id: 'kpi-total-patients', value: state.patients.length },
    { id: 'kpi-critical-cases', value: critical.length },
    { id: 'kpi-bed-occupancy', value: occupied },
  ];
  kpis.forEach((k) => {
    const el = document.getElementById(k.id);
    if (el) countUp(el, k.value);
  });

  const criticalNote = document.getElementById('kpi-critical-note');
  if (criticalNote) {
    criticalNote.textContent = critical.length
      ? `${critical.length} needing attention`
      : 'No critical cases';
  }

  // Bed occupancy
  const bedOcc = Math.min(100, Math.round((occupied / BED_TOTAL) * 100));
  const bedBar = document.getElementById('bed-bar');
  if (bedBar) bedBar.style.width = `${bedOcc}%`;
  const bedSub = document.getElementById('bed-occupancy-sub');
  if (bedSub) bedSub.textContent = `${bedOcc}% of ${BED_TOTAL} beds`;
  const bedAvailable = document.getElementById('bed-available-text');
  if (bedAvailable) bedAvailable.textContent = `${Math.max(0, BED_TOTAL - occupied)} beds`;

  // Alerts count + summary
  const alertsCount = document.getElementById('kpi-alerts-count');
  if (alertsCount) alertsCount.textContent = String(critical.length).padStart(2, '0');

  const alertsList = document.getElementById('alerts-summary-list');
  if (alertsList) {
    if (!critical.length) {
      alertsList.innerHTML = `
        <div class="flex items-center gap-3">
          <span class="w-1.5 h-1.5 rounded-full bg-emerald-400"></span>
          <span class="text-xs text-[#E5E7EB]">All patients stable — no critical alerts.</span>
        </div>`;
    } else {
      const shown = critical.slice(0, 3);
      const more = critical.length - shown.length;
      alertsList.innerHTML =
        shown
          .map(
            (p, i) => `
        <div class="flex items-center gap-3">
          <span class="w-1.5 h-1.5 rounded-full bg-[#EB6344]" style="opacity:${1 - i * 0.3}"></span>
          <span class="text-xs text-[#E5E7EB]">${escapeHtml(p.name)}: ${escapeHtml(p.diagnosis)} (${escapeHtml(p.ward)})</span>
        </div>`
          )
          .join('') +
        (more > 0
          ? `
        <div class="flex items-center gap-3">
          <span class="w-1.5 h-1.5 rounded-full bg-[#EB6344]/30"></span>
          <span class="text-xs text-[#9CA3AF]">+${more} more critical patient${more > 1 ? 's' : ''}</span>
        </div>`
          : '');
    }
  }

  // Today's appointments
  const todays = state.appointments.filter((a) => isToday(a.dateTime));
  const activeToday = todays.filter((a) => a.status !== 'Cancelled');
  const upcomingToday = todays.filter((a) => a.status === 'Scheduled' || a.status === 'Pending').length;
  const completedToday = todays.filter((a) => a.status === 'Completed').length;
  const todaySub = document.getElementById('today-appointments-sub');
  if (todaySub) todaySub.innerHTML = `${upcomingToday} scheduled &bull; ${completedToday} completed`;

  const completedPct = activeToday.length
    ? Math.round((completedToday / activeToday.length) * 100)
    : 0;
  const ring = document.getElementById('occupancy-ring');
  if (ring) ring.setAttribute('stroke-dashoffset', String(97.4 * (1 - completedPct / 100)));
  const ringLabel = document.getElementById('occupancy-ring-label');
  if (ringLabel) ringLabel.textContent = `${completedPct}%`;

  const list = document.getElementById('today-appointments-list');
  if (list) {
    if (!todays.length) {
      list.innerHTML = `
        <div class="empty-state">
          <div class="empty-state-icon"><i data-lucide="calendar" class="w-5 h-5"></i></div>
          <div class="text-sm font-semibold text-[#141414]">No appointments today</div>
          <div class="text-xs text-[#6B7280]">New bookings will appear here.</div>
        </div>`;
    } else {
      list.innerHTML = todays
        .map((a) => {
          const d = new Date(a.dateTime);
          const timeText = Number.isNaN(d.getTime())
            ? '—'
            : d.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' });
          return `
          <div class="flex items-center justify-between gap-2 p-3 rounded-2xl border border-[#E5E7EB] bg-[#F3F4F6]/40 text-sm">
            <div class="flex items-center gap-3 min-w-0">
              <div class="w-8 h-8 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center flex-shrink-0">
                <i data-lucide="user" class="w-4 h-4"></i>
              </div>
              <div class="flex flex-col leading-none min-w-0">
                <div class="text-[#141414] font-medium truncate">${escapeHtml(a.patientName)}</div>
                <div class="text-[#6B7280] text-[10px] truncate mt-1">${escapeHtml(a.doctorName)}</div>
              </div>
            </div>
            <div class="text-right flex-shrink-0">
              <div class="text-[#141414] font-medium mb-1">${timeText}</div>
              ${pillHtml(a.status)}
            </div>
          </div>`;
        })
        .join('');
    }
  }

  // Quick filter pills under greeting (clicking opens Patients tab with that filter)
  const filters = document.getElementById('overview-filters');
  if (filters) {
    const filterEl = document.getElementById('patient-status-filter');
    const activeFilter = filterEl ? filterEl.value : 'all';
    filters.innerHTML = ['All', 'Admitted', 'Critical', 'Discharged']
      .map((label) => {
        const value = label === 'All' ? 'all' : label;
        const active = value === activeFilter;
        return `
        <button type="button" data-filter="${value}" class="px-3 py-1.5 rounded-full text-xs font-medium transition-colors ${
          active ? 'bg-[#141414] text-white' : 'bg-[#F3F4F6] text-[#6B7280] hover:bg-[#E5E7EB]'
        } active-press">${label}</button>`;
      })
      .join('');
  }

  if (admissionsChart) admissionsChart.update('none');
  refreshIcons();
}

function renderPatients() {
  const filterEl = document.getElementById('patient-status-filter');
  const statusFilter = filterEl ? filterEl.value : 'all';
  const q = state.search.trim().toLowerCase();

  const filtered = state.patients.filter((p) => {
    const haystack = `${p.name} ${p.diagnosis} ${p.ward} ${p.bed} ${p.status} #${p.id}`.toLowerCase();
    const match = !q || haystack.includes(q);
    return match && (statusFilter === 'all' || p.status === statusFilter);
  });

  const tbody = document.getElementById('patients-table-body');
  if (!tbody) return;

  if (!filtered.length) {
    const hasFilters = Boolean(q) || statusFilter !== 'all';
    const title = state.patients.length ? 'No patients match your search' : 'No patients yet';
    const subtitle = state.patients.length
      ? 'Try a different name, diagnosis, ward, or status filter.'
      : 'Use “+ Add Patient” to admit your first patient.';
    tbody.innerHTML = `
      <tr>
        <td colspan="5" class="px-6">
          <div class="empty-state">
            <div class="empty-state-icon"><i data-lucide="users" class="w-5 h-5"></i></div>
            <div class="text-sm font-semibold text-[#141414]">${title}</div>
            <div class="text-xs text-[#6B7280]">${subtitle}</div>
            ${
              hasFilters
                ? '<button type="button" data-action="clear-filters" class="mt-2 px-4 py-1.5 rounded-full bg-[#141414] text-white text-xs font-medium hover:bg-[#EB6344] transition-colors active-press">Clear filters</button>'
                : ''
            }
          </div>
        </td>
      </tr>`;
    refreshIcons();
    return;
  }

  tbody.innerHTML = filtered
    .map(
      (p) => `
      <tr class="hover:bg-[#F3F4F6] transition-colors duration-200" data-id="${p.id}">
        <td class="px-4 sm:px-6 py-4">
          <div class="flex items-center gap-3">
            <div class="w-9 h-9 rounded-2xl ${avatarClass(p.id - 1)} avatar flex items-center justify-center flex-shrink-0">
              ${escapeHtml(initials(p.name))}
            </div>
            <div class="flex flex-col leading-none">
              <div class="text-sm font-semibold text-[#141414] whitespace-nowrap">${escapeHtml(p.name)}</div>
              <div class="text-xs text-[#6B7280] mt-1">ID #${String(p.id).padStart(4, '0')}</div>
            </div>
          </div>
        </td>
        <td class="px-4 sm:px-6 py-4 text-sm text-[#6B7280]">${escapeHtml(p.age)}</td>
        <td class="px-4 sm:px-6 py-4 text-sm text-[#6B7280]">${escapeHtml(p.diagnosis)}</td>
        <td class="px-4 sm:px-6 py-4">${pillHtml(p.status)}</td>
        <td class="px-4 sm:px-6 py-4 text-right whitespace-nowrap">
          <button type="button" data-action="view" data-id="${p.id}" title="View details" aria-label="View details for ${escapeAttr(p.name)}" class="icon-btn icon-btn-slate">
            <i data-lucide="eye" class="w-4 h-4"></i>
          </button>
          <button type="button" data-action="edit-status" data-id="${p.id}" title="Edit status" aria-label="Edit status for ${escapeAttr(p.name)}" class="ml-2 icon-btn icon-btn-amber">
            <i data-lucide="pencil" class="w-4 h-4"></i>
          </button>
          <button type="button" data-action="delete" data-id="${p.id}" title="Delete record" aria-label="Delete record for ${escapeAttr(p.name)}" class="ml-2 icon-btn icon-btn-rose">
            <i data-lucide="trash-2" class="w-4 h-4"></i>
          </button>
        </td>
      </tr>`
    )
    .join('');

  refreshIcons();
}

function renderDoctors() {
  const grid = document.getElementById('doctors-grid');
  if (!grid) return;
  grid.innerHTML = state.doctors
    .map(
      (d, i) => `
      <div class="bg-white rounded-3xl border border-[#E5E7EB] shadow-sm p-6 hover-lift flex flex-col">
        <div class="flex items-center gap-3 mb-4">
          <div class="w-10 h-10 rounded-2xl ${avatarClass(i)} avatar flex items-center justify-center flex-shrink-0">
            ${escapeHtml(initials(d.name))}
          </div>
          <div class="flex-1 flex flex-col min-w-0">
            <div class="text-base font-semibold text-[#141414] truncate">${escapeHtml(d.name)}</div>
            <div class="chip chip-slate mt-1">${escapeHtml(d.specialty)}</div>
          </div>
        </div>
        <div class="flex-1">
          <div class="text-xs text-[#6B7280] mb-3">${escapeHtml(d.department)}</div>
        </div>
        <button type="button" onclick="toggleDoctorStatus(${d.id})" class="w-full py-3 rounded-xl text-sm font-semibold status-btn status-${String(d.status).toLowerCase().replace(/\s+/g, '-')}" data-status="${escapeAttr(d.status)}">
          ${escapeHtml(d.status)}
        </button>
      </div>
    `
    )
    .join('');
  refreshIcons();
}

function renderAppointments() {
  const q = state.search.trim().toLowerCase();
  const filtered = state.appointments.filter((a) => {
    const haystack = `${a.patientName} ${a.doctorName} ${a.status} #${a.id}`.toLowerCase();
    return !q || haystack.includes(q);
  });

  const tbody = document.getElementById('appointments-table-body');
  if (!tbody) return;

  if (!filtered.length) {
    const hasSearch = Boolean(q);
    const title = state.appointments.length ? 'No appointments match your search' : 'No appointments yet';
    const subtitle = state.appointments.length
      ? 'Try a different patient, doctor, or status name.'
      : 'Use “Book Appointment” to schedule the first one.';
    tbody.innerHTML = `
      <tr>
        <td colspan="5" class="px-6">
          <div class="empty-state">
            <div class="empty-state-icon"><i data-lucide="calendar" class="w-5 h-5"></i></div>
            <div class="text-sm font-semibold text-[#141414]">${title}</div>
            <div class="text-xs text-[#6B7280]">${subtitle}</div>
            ${
              hasSearch
                ? '<button type="button" data-action="clear-search" class="mt-2 px-4 py-1.5 rounded-full bg-[#141414] text-white text-xs font-medium hover:bg-[#EB6344] transition-colors active-press">Clear search</button>'
                : ''
            }
          </div>
        </td>
      </tr>`;
    refreshIcons();
    return;
  }

  tbody.innerHTML = filtered
    .map((a) => {
      const dt = new Date(a.dateTime);
      const valid = !Number.isNaN(dt.getTime());
      const dateText = valid
        ? dt.toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' })
        : '—';
      const timeText = valid
        ? dt.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' })
        : 'Invalid date';
      const statusClass = `status-${String(a.status || 'scheduled').toLowerCase()}`;
      const statusOptions = ['Scheduled', 'Pending', 'Completed', 'Cancelled']
        .map((s) => `<option value="${s}"${a.status === s ? ' selected' : ''}>${s}</option>`)
        .join('');
      return `
        <tr class="hover:bg-[#F3F4F6] transition-colors duration-200" data-id="${a.id}">
          <td class="px-4 sm:px-6 py-4">
            <div class="flex items-center gap-3">
              <div class="w-8 h-8 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center flex-shrink-0">
                <i data-lucide="user" class="w-4 h-4"></i>
              </div>
              <div class="flex flex-col leading-none">
                <div class="text-sm font-semibold text-[#141414] whitespace-nowrap">${escapeHtml(a.patientName)}</div>
                <div class="text-xs text-[#6B7280] mt-1">ID #${String(a.id).padStart(4, '0')}</div>
              </div>
            </div>
          </td>
          <td class="px-4 sm:px-6 py-4">
            <div class="flex items-center gap-3">
              <div class="w-8 h-8 rounded-xl bg-teal-50 text-teal-600 flex items-center justify-center flex-shrink-0">
                <i data-lucide="user" class="w-4 h-4"></i>
              </div>
              <div class="flex flex-col leading-none">
                <div class="text-sm font-semibold text-[#141414] whitespace-nowrap">${escapeHtml(a.doctorName)}</div>
                <div class="text-xs text-[#6B7280] mt-1">Doctor</div>
              </div>
            </div>
          </td>
          <td class="px-4 sm:px-6 py-4 text-sm">
            <div class="text-[#141414] font-medium whitespace-nowrap">${dateText}</div>
            <div class="text-[#6B7280] text-[10px] mt-1">${timeText}</div>
          </td>
          <td class="px-4 sm:px-6 py-4">${pillHtml(a.status)}</td>
          <td class="px-4 sm:px-6 py-4 text-right">
            <select data-action="status" data-id="${a.id}" aria-label="Change status for appointment with ${escapeAttr(a.doctorName)}" class="status-select ${statusClass}">
              ${statusOptions}
            </select>
          </td>
        </tr>`;
    })
    .join('');

  refreshIcons();
}

function renderActive() {
  if (state.tab === 'overview') renderOverview();
  if (state.tab === 'patients') renderPatients();
  if (state.tab === 'doctors') renderDoctors();
  if (state.tab === 'appointments') renderAppointments();
}

/* ---------- Tab switching ---------- */
function showTab(tabId) {
  state.tab = tabId;

  // Pill nav active state (desktop + mobile buttons)
  document.querySelectorAll('[data-tab]').forEach((btn) => {
    const isActive = btn.dataset.tab === tabId;
    btn.classList.toggle('bg-[#141414]', isActive);
    btn.classList.toggle('text-white', isActive);
    btn.classList.toggle('shadow-sm', isActive);
    btn.classList.toggle('text-[#141414]', !isActive);
    btn.classList.toggle('hover:bg-[#141414]/5', !isActive);
    btn.classList.toggle('transition-colors', !isActive);
  });

  // Sections: hide all, reveal only active with fadeSlideUp
  document.querySelectorAll('.tab-section').forEach((sec) => {
    sec.classList.add('hidden');
    sec.classList.remove('block', 'animate-fade-slide-up');
  });

  const activeSec = document.getElementById(`${tabId}-section`);
  if (!activeSec) return;
  activeSec.classList.remove('hidden');
  activeSec.classList.add('block');
  void activeSec.offsetHeight; // reflow to restart animation
  activeSec.classList.add('animate-fade-slide-up');

  renderActive();
}

function openPatientsFiltered(status) {
  const filter = document.getElementById('patient-status-filter');
  if (filter) filter.value = status;
  state.search = '';
  ['nav-search', 'patient-search'].forEach((id) => {
    const el = document.getElementById(id);
    if (el) el.value = '';
  });
  showTab('patients');
}

/* ---------- Patient actions ---------- */
function viewPatient(id) {
  const p = state.patients.find((x) => x.id === id);
  if (!p) return;
  const body = document.getElementById('view-patient-body');
  if (!body) return;

  const detail = (label, valueHtml) => `
    <div class="rounded-2xl bg-[#F3F4F6]/70 border border-[#E5E7EB] px-4 py-3">
      <div class="text-[10px] uppercase tracking-widest text-[#6B7280] font-medium mb-1">${label}</div>
      <div class="text-sm font-semibold text-[#141414] break-words">${valueHtml}</div>
    </div>`;

  body.innerHTML = `
    <div class="flex items-center gap-3 mb-5 pr-10">
      <div class="w-12 h-12 rounded-2xl ${avatarClass(p.id - 1)} avatar flex items-center justify-center text-base flex-shrink-0">
        ${escapeHtml(initials(p.name))}
      </div>
      <div class="flex flex-col min-w-0">
        <h3 id="view-patient-title" class="font-jakarta font-bold text-xl text-[#141414] leading-tight break-words">${escapeHtml(p.name)}</h3>
        <span class="text-xs text-[#6B7280] mt-1">Patient ID #${String(p.id).padStart(4, '0')}</span>
      </div>
    </div>
    <div class="grid grid-cols-2 gap-3">
      ${detail('Age', escapeHtml(p.age))}
      ${detail('Gender', escapeHtml(p.gender))}
      ${detail('Ward', escapeHtml(p.ward))}
      ${detail('Bed', escapeHtml(p.bed))}
      <div class="col-span-2">${detail('Diagnosis', escapeHtml(p.diagnosis))}</div>
      <div class="col-span-2">${detail('Status', pillHtml(p.status))}</div>
    </div>
    <div class="flex justify-end mt-6 pt-5 border-t border-[#E5E7EB]">
      <button type="button" onclick="closeViewPatientModal()" class="px-5 py-2.5 rounded-xl text-sm font-medium text-white bg-[#141414] hover:bg-[#EB6344] active-press transition-all">Close</button>
    </div>`;

  document.getElementById('view-patient-modal').classList.add('open');
  refreshIcons();
}

function closeViewPatientModal() {
  document.getElementById('view-patient-modal').classList.remove('open');
}

function openEditStatusModal(id) {
  const p = state.patients.find((x) => x.id === id);
  if (!p) return;
  document.getElementById('edit-patient-id').value = String(p.id);
  document.getElementById('edit-status-patient').textContent = `${p.name} • Patient ID #${String(p.id).padStart(4, '0')}`;
  document.getElementById('edit-status-select').value = p.status;
  document.getElementById('edit-status-modal').classList.add('open');
}

function closeEditStatusModal() {
  document.getElementById('edit-status-modal').classList.remove('open');
}

function deletePatient(id) {
  const p = state.patients.find((x) => x.id === id);
  if (!p) return;
  if (!confirm(`Delete the record for ${p.name}? This cannot be undone.`)) return;
  state.patients = state.patients.filter((x) => x.id !== id);
  saveState();
  showToast(`Record for ${p.name} deleted.`, 'error');
  renderActive();
}

/* ---------- Doctor actions ---------- */
function toggleDoctorStatus(id) {
  const d = state.doctors.find((x) => x.id === id);
  if (!d) return;
  const order = ['Available', 'In Surgery', 'Off Duty'];
  const next = order[(order.indexOf(d.status) + 1) % order.length];
  d.status = next;
  saveState();
  showToast(`${d.name} is now ${next}.`, 'info');
  renderActive();
}

/* ---------- Appointment actions ---------- */
function updateAppointmentStatus(id, status) {
  const a = state.appointments.find((x) => x.id === id);
  if (!a || !status || a.status === status) return;
  a.status = status;
  saveState();
  showToast(
    `Appointment for ${a.patientName} marked ${status}.`,
    status === 'Cancelled' ? 'warn' : 'success'
  );
  renderActive();
}

/* ---------- Global search sync ---------- */
function syncSearch(value, opts = {}) {
  state.search = value;
  ['nav-search', 'patient-search'].forEach((id) => {
    const el = document.getElementById(id);
    if (el && el.value !== value) el.value = value;
  });

  // Typing in the top search bar from Overview/Doctors jumps to Patients
  // so the query always filters a visible table in real time.
  if (opts.switchTab && state.tab !== 'patients' && state.tab !== 'appointments') {
    showTab('patients');
  } else {
    renderActive();
  }
}

/* ---------- Modals ---------- */
function openAddPatientModal() {
  const form = document.getElementById('patient-form');
  if (form) form.reset();
  document.getElementById('add-patient-modal').classList.add('open');
  const nameInput = document.getElementById('p-name');
  if (nameInput) nameInput.focus();
}

function closeAddPatientModal() {
  document.getElementById('add-patient-modal').classList.remove('open');
}

function openBookModal() {
  const patientSelect = document.getElementById('appt-patient');
  const doctorSelect = document.getElementById('appt-doctor');
  const form = document.getElementById('appointment-form');

  patientSelect.innerHTML =
    '<option value="">Select patient</option>' +
    state.patients
      .map((p) => `<option value="${escapeAttr(p.name)}">${escapeHtml(p.name)}</option>`)
      .join('');

  doctorSelect.innerHTML =
    '<option value="">Select doctor</option>' +
    state.doctors
      .map((d) => `<option value="${escapeAttr(d.name)}">${escapeHtml(d.name)} — ${escapeHtml(d.specialty)}</option>`)
      .join('');

  if (form) form.reset();
  document.getElementById('book-modal').classList.add('open');
}

function closeBookModal() {
  document.getElementById('book-modal').classList.remove('open');
}

function closeAllModals() {
  document.querySelectorAll('.modal-backdrop.open').forEach((el) => el.classList.remove('open'));
}

/* ---------- Toasts ---------- */
const TOAST_STYLE = {
  success: { icon: 'check-circle-2' },
  info: { icon: 'info' },
  warn: { icon: 'alert-triangle' },
  error: { icon: 'alert-circle' },
};

function showToast(message, type = 'success') {
  const container = document.getElementById('toast-container');
  if (!container) return;
  const style = TOAST_STYLE[type] || TOAST_STYLE.success;

  const el = document.createElement('div');
  el.className = `toast toast-dark toast-${type}`;
  el.setAttribute('role', 'status');
  el.innerHTML = `
    <i data-lucide="${style.icon}" class="w-5 h-5 shrink-0"></i>
    <div class="text-sm font-medium">${escapeHtml(message)}</div>
  `;

  container.appendChild(el);
  refreshIcons();

  requestAnimationFrame(() => el.classList.add('show'));

  setTimeout(() => {
    el.classList.add('hide');
    let removed = false;
    const remove = () => {
      if (removed) return;
      removed = true;
      el.remove();
    };
    el.addEventListener('transitionend', remove, { once: true });
    setTimeout(remove, 400);
  }, 3000);
}

/* ---------- Form submissions ---------- */
document.getElementById('patient-form').addEventListener('submit', (e) => {
  e.preventDefault();

  const name = document.getElementById('p-name').value.trim();
  const ageRaw = document.getElementById('p-age').value.trim();
  const gender = document.getElementById('p-gender').value;
  const diagnosis = document.getElementById('p-diagnosis').value.trim();
  const ward = document.getElementById('p-ward').value.trim();
  const bed = document.getElementById('p-bed').value.trim();
  const status = document.getElementById('p-status').value;

  if (!name || ageRaw === '' || !gender || !diagnosis || !ward || !bed || !status) {
    showToast('Please fill in all fields before saving.', 'error');
    return;
  }

  const age = Number(ageRaw);
  if (!Number.isFinite(age) || age < 0 || age > 150) {
    showToast('Please enter a valid age between 0 and 150.', 'error');
    return;
  }

  const patient = {
    id: state.ids.patient++,
    name,
    age,
    gender,
    diagnosis,
    ward,
    bed,
    status,
  };

  state.patients.unshift(patient);
  saveState();
  closeAddPatientModal();
  document.getElementById('patient-form').reset();
  showToast(`Patient ${name} added successfully.`, 'success');
  renderActive();
});

document.getElementById('edit-status-form').addEventListener('submit', (e) => {
  e.preventDefault();
  const id = Number(document.getElementById('edit-patient-id').value);
  const status = document.getElementById('edit-status-select').value;
  const p = state.patients.find((x) => x.id === id);
  if (!p) {
    closeEditStatusModal();
    return;
  }
  if (p.status === status) {
    closeEditStatusModal();
    return;
  }
  p.status = status;
  saveState();
  closeEditStatusModal();
  showToast(`${p.name} marked as ${status}.`, status === 'Critical' ? 'warn' : 'success');
  renderActive();
});

document.getElementById('appointment-form').addEventListener('submit', (e) => {
  e.preventDefault();

  const patientName = document.getElementById('appt-patient').value;
  const doctorName = document.getElementById('appt-doctor').value;
  const dateTime = document.getElementById('appt-date-time').value;
  const status = document.getElementById('appt-status').value;

  if (!patientName || !doctorName || !dateTime || !status) {
    showToast('Please complete all fields before booking.', 'error');
    return;
  }
  if (!isValidDate(dateTime)) {
    showToast('Please pick a valid date and time.', 'error');
    return;
  }

  const appointment = {
    id: state.ids.appointment++,
    patientName,
    doctorName,
    dateTime,
    status,
  };

  state.appointments.unshift(appointment);
  saveState();
  closeBookModal();
  document.getElementById('appointment-form').reset();
  showToast(`Appointment booked with ${doctorName}.`, 'success');
  renderActive();
});

/* ---------- Event wiring ---------- */
function wireEvents() {
  // Top and mobile pill navigation
  document.querySelectorAll('[data-tab]').forEach((btn) => {
    btn.addEventListener('click', () => showTab(btn.dataset.tab));
  });

  // Search sync (top bar switches to a filterable table when needed)
  document.getElementById('nav-search').addEventListener('input', (e) => {
    syncSearch(e.target.value, { switchTab: true });
  });
  document.getElementById('patient-search').addEventListener('input', (e) => {
    syncSearch(e.target.value);
  });

  // Patient status filter
  document.getElementById('patient-status-filter').addEventListener('change', () => renderActive());

  // Overview quick filter pills
  document.getElementById('overview-filters').addEventListener('click', (e) => {
    const btn = e.target.closest('button[data-filter]');
    if (!btn) return;
    openPatientsFiltered(btn.dataset.filter);
  });

  // Patient table actions (delegated)
  document.getElementById('patients-table-body').addEventListener('click', (e) => {
    const btn = e.target.closest('button[data-action]');
    if (!btn) return;
    const id = Number(btn.dataset.id);
    const action = btn.dataset.action;
    if (action === 'view') viewPatient(id);
    if (action === 'edit-status') openEditStatusModal(id);
    if (action === 'delete') deletePatient(id);
    if (action === 'clear-filters') {
      const filter = document.getElementById('patient-status-filter');
      if (filter) filter.value = 'all';
      syncSearch('');
    }
  });

  // Appointment table actions (delegated)
  document.getElementById('appointments-table-body').addEventListener('change', (e) => {
    const sel = e.target.closest('select[data-action="status"]');
    if (!sel) return;
    updateAppointmentStatus(Number(sel.dataset.id), sel.value);
  });

  document.getElementById('appointments-table-body').addEventListener('click', (e) => {
    const btn = e.target.closest('button[data-action="clear-search"]');
    if (!btn) return;
    syncSearch('');
  });

  // Close modals on Escape
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') closeAllModals();
  });

  // Close modals on backdrop click
  ['add-patient-modal', 'book-modal', 'view-patient-modal', 'edit-status-modal'].forEach((id) => {
    const el = document.getElementById(id);
    if (!el) return;
    el.addEventListener('click', (e) => {
      if (e.target === el) el.classList.remove('open');
    });
  });

}

/* ---------- Init ---------- */
function init() {
  if (!loadState()) {
    initMockData();
    saveState();
  }
  normalizeIds();
  refreshIcons();
  wireEvents();
  initChart();
  showTab('overview');
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', init);
} else {
  init();
}
