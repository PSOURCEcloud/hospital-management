/* ==========================================================================
   CarePulse — Dribbble-style Bento Hospital Dashboard
   Application logic: state, rendering, tab switching, animations, toasts
   ========================================================================== */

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
  div.textContent = text;
  return div.innerHTML;
}

function initials(name) {
  const parts = name.replace(/^Dr\.\s*/i, '').split(/\s+/).filter(Boolean);
  return parts.slice(-2).map((p) => p[0]).join('').toUpperCase();
}

const AVATAR_CLASSES = [
  'avatar-teal', 'avatar-indigo', 'avatar-emerald', 'avatar-amber',
  'avatar-rose', 'avatar-violet', 'avatar-cyan', 'avatar-orange', 'avatar-slate',
];

function avatarClass(index) {
  return AVATAR_CLASSES[index % AVATAR_CLASSES.length];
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
    return;
  }
  const startTime = performance.now();
  const step = (now) => {
    const t = Math.min((now - startTime) / duration, 1);
    const ease = 1 - Math.pow(1 - t, 3);
    el.textContent = Math.floor(prev + (target - prev) * ease).toLocaleString();
    if (t < 1) {
      requestAnimationFrame(step);
    } else {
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
}

/* ---------- Chart.js: Patient Admissions (coral-orange + charcoal-black bars) ---------- */
function initChart() {
  const ctx = document.getElementById('admissions-chart').getContext('2d');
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
  const admitted = state.patients.filter((p) => p.status === 'Admitted').length;
  const critical = state.patients.filter((p) => p.status === 'Critical').length;

  const kpis = [
    { id: 'kpi-total-patients', value: state.patients.length },
    { id: 'kpi-critical-cases', value: critical },
    { id: 'kpi-bed-occupancy', value: admitted },
  ];
  kpis.forEach((k) => {
    const el = document.getElementById(k.id);
    countUp(el, k.value);
  });

  const bedTotal = 120;
  const bedOcc = Math.round((admitted / bedTotal) * 100);
  document.getElementById('bed-bar').style.width = `${bedOcc}%`;
  document.getElementById('bed-available-text').textContent = `${bedTotal - admitted} beds`;

  // Alerts count
  document.getElementById('kpi-alerts-count').textContent = critical.toString().padStart(2, '0');

  // Today's appointments list (right bottom card)
  const today = new Date().toISOString().slice(0, 10);
  const todays = state.appointments.filter((a) => dateTimeStr(a.dateTime).startsWith(today));
  const list = document.getElementById('today-appointments-list');
  list.innerHTML = todays
    .map(
      (a) => `
      <div class="flex items-center justify-between p-3 rounded-2xl border border-[#E5E7EB] bg-[#F3F4F6]/40 text-sm">
        <div class="flex items-center gap-3">
          <div class="w-8 h-8 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center flex-shrink-0">
            <i data-lucide="user" class="w-4 h-4"></i>
          </div>
          <div class="flex flex-col leading-none">
            <div class="text-[#141414] font-medium">${escapeHtml(a.patientName)}</div>
            <div class="text-[#6B7280] text-[10px]">${escapeHtml(a.doctorName)}</div>
          </div>
        </div>
        <div class="text-right">
          <div class="text-[#141414] font-medium">${new Date(a.dateTime).toLocaleTimeString(undefined, {
            hour: '2-digit',
            minute: '2-digit',
          })}</div>
          ${pillHtml(a.status)}
        </div>
      </div>
    `
    )
    .join('');

  // Quick filter pills under greeting
  const filters = document.getElementById('overview-filters');
  filters.innerHTML = [
    { label: 'All', active: true },
    { label: 'Admitted', active: false },
    { label: 'Critical', active: false },
    { label: 'Discharged', active: false },
  ]
    .map(
      (f) => `
      <button class="px-3 py-1.5 rounded-full text-xs font-medium transition-colors ${
        f.active ? 'bg-[#141414] text-white' : 'bg-[#F3F4F6] text-[#6B7280] hover:bg-[#E5E7EB]'
      } active-press">${escapeHtml(f.label)}</button>
    `
    )
    .join('');

  if (admissionsChart) admissionsChart.update('none');
  lucide.createIcons({ container: document.getElementById('overview-section') });
}

function renderPatients() {
  const statusFilter = document.getElementById('patient-status-filter').value;
  const q = state.search.toLowerCase();

  const filtered = state.patients.filter((p) => {
    const match =
      !q ||
      p.name.toLowerCase().includes(q) ||
      p.diagnosis.toLowerCase().includes(q) ||
      p.ward.toLowerCase().includes(q);
    return match && (statusFilter === 'all' || p.status === statusFilter);
  });

  const tbody = document.getElementById('patients-table-body');
  tbody.innerHTML = filtered
    .map(
      (p) => `
      <tr class="hover:bg-[#F3F4F6] transition-colors duration-200" data-id="${p.id}">
        <td class="px-6 py-4">
          <div class="flex items-center gap-3">
            <div class="w-9 h-9 rounded-2xl ${avatarClass(p.id - 1)} flex items-center justify-center flex-shrink-0">
              ${initials(p.name)}
            </div>
            <div class="flex flex-col leading-none">
              <div class="text-sm font-semibold text-[#141414]">${escapeHtml(p.name)}</div>
              <div class="text-xs text-[#6B7280]">ID #${String(p.id).padStart(4, '0')}</div>
            </div>
          </div>
        </td>
        <td class="px-6 py-4 text-sm text-[#6B7280]">${p.age}</td>
        <td class="px-6 py-4 text-sm text-[#6B7280]">${escapeHtml(p.diagnosis)}</td>
        <td class="px-6 py-4">${pillHtml(p.status)}</td>
        <td class="px-6 py-4 text-right">
          <button data-action="discharge" data-id="${p.id}" title="${p.status === 'Discharged' ? 'Re-admit patient' : 'Discharge patient'}" class="icon-btn icon-btn-emerald">
            <i data-lucide="${p.status === 'Discharged' ? 'clock' : 'check-circle-2'}" class="w-5 h-5"></i>
          </button>
          <button data-action="delete" data-id="${p.id}" title="Delete record" class="ml-2 icon-btn icon-btn-rose">
            <i data-lucide="trash-2" class="w-5 h-5"></i>
          </button>
        </td>
      </tr>
    `
    )
    .join('');

  lucide.createIcons({ container: tbody });
}

function renderDoctors() {
  const grid = document.getElementById('doctors-grid');
  grid.innerHTML = state.doctors
    .map(
      (d, i) => `
      <div class="bg-white rounded-3xl border border-[#E5E7EB] shadow-sm p-6 hover-lift transition-all duration-200 flex flex-col">
        <div class="flex items-center gap-3 mb-4">
          <div class="w-10 h-10 rounded-2xl ${avatarClass(i)} flex items-center justify-center">
            ${initials(d.name)}
          </div>
          <div class="flex-1 flex flex-col">
            <div class="text-base font-semibold text-[#141414]">${escapeHtml(d.name)}</div>
            <div class="chip chip-slate mt-1">${escapeHtml(d.specialty)}</div>
          </div>
        </div>
        <div class="flex-1">
          <div class="text-xs text-[#6B7280] mb-3">${escapeHtml(d.department)}</div>
        </div>
        <button onclick="toggleDoctorStatus(${d.id})" class="w-full py-3 rounded-xl text-sm font-semibold status-btn status-${d.status.toLowerCase().replace(' ', '-')}" data-status="${escapeHtml(d.status)}">
          ${escapeHtml(d.status)}
        </button>
      </div>
    `
    )
    .join('');
}

function renderAppointments() {
  const q = state.search.toLowerCase();
  const filtered = state.appointments.filter(
    (a) =>
      !q ||
      a.patientName.toLowerCase().includes(q) ||
      a.doctorName.toLowerCase().includes(q)
  );

  const tbody = document.getElementById('appointments-table-body');
  tbody.innerHTML = filtered
    .map(
      (a) => {
        const dt = new Date(a.dateTime);
        return `
        <tr class="hover:bg-[#F3F4F6] transition-colors duration-200" data-id="${a.id}">
          <td class="px-6 py-4">
            <div class="flex items-center gap-3">
              <div class="w-8 h-8 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center">
                <i data-lucide="user" class="w-4 h-4"></i>
              </div>
              <div class="flex flex-col leading-none">
                <div class="text-sm font-semibold text-[#141414]">${escapeHtml(a.patientName)}</div>
                <div class="text-xs text-[#6B7280]">Patient</div>
              </div>
            </div>
          </td>
          <td class="px-6 py-4">
            <div class="flex items-center gap-3">
              <div class="w-8 h-8 rounded-xl bg-teal-50 text-teal-600 flex items-center justify-center">
                <i data-lucide="user" class="w-4 h-4"></i>
              </div>
              <div class="flex flex-col leading-none">
                <div class="text-sm font-semibold text-[#141414]">${escapeHtml(a.doctorName)}</div>
                <div class="text-xs text-[#6B7280]">Doctor</div>
              </div>
            </div>
          </td>
          <td class="px-6 py-4 text-sm">
            <div class="text-[#141414] font-medium">${dt.toLocaleDateString(undefined, {
              weekday: 'short',
              month: 'short',
              day: 'numeric',
            })}</div>
            <div class="text-[#6B7280] text-[10px]">${dt.toLocaleTimeString(undefined, {
              hour: '2-digit',
              minute: '2-digit',
            })}</div>
          </td>
          <td class="px-6 py-4">${pillHtml(a.status)}</td>
          <td class="px-6 py-4 text-right">
            ${
              a.status !== 'Cancelled'
                ? `<button data-action="cancel" data-id="${a.id}" title="Cancel appointment" class="icon-btn icon-btn-rose">
                     <i data-lucide="x" class="w-4 h-4"></i>
                   </button>`
                : `<span class="text-xs text-[#6B7280]">Cancelled</span>`
            }
          </td>
        </tr>
      `;
      }
    )
    .join('');
  lucide.createIcons({ container: tbody });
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

  // Pill nav active state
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
  activeSec.classList.remove('hidden');
  activeSec.classList.add('block');
  void activeSec.offsetHeight; // reflow to restart animation
  activeSec.classList.add('animate-fade-slide-up');

  renderActive();
}

/* ---------- Patient actions ---------- */
function dischargePatient(id) {
  const p = state.patients.find((x) => x.id === id);
  if (!p) return;
  p.status = p.status === 'Discharged' ? 'Admitted' : 'Discharged';
  showToast(`${p.name} ${p.status === 'Discharged' ? 'discharged' : 're-admitted'}.`, 'success');
  renderActive();
}

function deletePatient(id) {
  const p = state.patients.find((x) => x.id === id);
  if (!p || !confirm(`Delete the record for ${p.name}?`)) return;
  state.patients = state.patients.filter((x) => x.id !== id);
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
  showToast(`Dr. ${initials(d.name)} is now ${next}.`, 'info');
  renderActive();
}

/* ---------- Appointment actions ---------- */
function cancelAppointment(id) {
  const a = state.appointments.find((x) => x.id === id);
  if (!a) return;
  a.status = 'Cancelled';
  showToast(`Appointment with Dr. ${initials(a.doctorName)} cancelled.`, 'warn');
  renderActive();
}

/* ---------- Global search sync ---------- */
function syncSearch(value) {
  state.search = value;
  const els = ['nav-search', 'patient-search'];
  els.forEach((id) => {
    const el = document.getElementById(id);
    if (el) el.value = value;
  });
  renderActive();
}

/* ---------- Modals ---------- */
function openAddPatientModal() {
  document.getElementById('add-patient-modal').classList.add('open');
  document.getElementById('patient-form').reset();
}

function closeAddPatientModal() {
  document.getElementById('add-patient-modal').classList.remove('open');
}

function openBookModal() {
  const patientSelect = document.getElementById('appt-patient');
  const doctorSelect = document.getElementById('appt-doctor');

  patientSelect.innerHTML = state.patients
    .map((p) => `<option value="${escapeHtml(p.name)}">${escapeHtml(p.name)}</option>`)
    .join('');

  doctorSelect.innerHTML = state.doctors
    .map((d) => `<option value="${escapeHtml(d.name)}">${escapeHtml(d.name)}</option>`)
    .join('');

  document.getElementById('book-modal').classList.add('open');
}

function closeBookModal() {
  document.getElementById('book-modal').classList.remove('open');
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
  const style = TOAST_STYLE[type] || TOAST_STYLE.success;

  const el = document.createElement('div');
  el.className = `toast toast-dark rounded-xl shadow-lg border border-white/10 flex items-center gap-3 px-4 py-3`;
  el.innerHTML = `
    <i data-lucide="${style.icon}" class="w-5 h-5 shrink-0"></i>
    <div class="text-sm font-medium">${escapeHtml(message)}</div>
  `;

  container.appendChild(el);
  lucide.createIcons({ container: el });

  requestAnimationFrame(() => el.classList.add('show'));

  setTimeout(() => {
    el.classList.add('hide');
    el.addEventListener(
      'transitionend',
      () => el.remove(),
      { once: true }
    );
  }, 3000);
}

/* ---------- Form submissions ---------- */
document.getElementById('patient-form').addEventListener('submit', (e) => {
  e.preventDefault();
  const form = e.target;
  const name = form['p-name'].value.trim();
  const age = form['p-age'].value.trim();
  const gender = form['p-gender'].value;
  const diagnosis = form['p-diagnosis'].value.trim();
  const ward = form['p-ward'].value.trim();
  const bed = form['p-bed'].value.trim();
  const status = form['p-status'].value;

  if (!name || !age || !gender || !diagnosis || !ward || !bed || !status) {
    showToast('Please fill in all fields before saving.', 'error');
    return;
  }

  const patient = {
    id: state.ids.patient++,
    name,
    age: Number(age),
    gender,
    diagnosis,
    ward,
    bed,
    status,
  };
  state.patients.unshift(patient);
  closeAddPatientModal();
  form.reset();
  showToast(`Patient ${name} added successfully.`, 'success');
  renderActive();
});

document.getElementById('appointment-form').addEventListener('submit', (e) => {
  e.preventDefault();
  const form = e.target;
  const patientName = form['appt-patient'].value;
  const doctorName = form['appt-doctor'].value;
  const dateTime = form['appt-date-time'].value;
  const status = form['appt-status'].value;

  if (!patientName || !doctorName || !dateTime) {
    showToast('Please complete all fields before booking.', 'error');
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
  closeBookModal();
  form.reset();
  showToast(`Appointment booked with Dr. ${initials(doctorName)}.`, 'success');
  renderActive();
});

/* ---------- Event wiring ---------- */
function wireEvents() {
  // Top pill navigation
  document.querySelectorAll('[data-tab]').forEach((btn) => {
    btn.addEventListener('click', () => showTab(btn.dataset.tab));
  });

  // Search sync
  document.getElementById('nav-search').addEventListener('input', (e) => syncSearch(e.target.value));
  document.getElementById('patient-search').addEventListener('input', (e) => syncSearch(e.target.value));

  // Patient status filter
  document.getElementById('patient-status-filter').addEventListener('change', () => renderActive());

  // Patient table actions (delegated)
  document.getElementById('patients-table-body').addEventListener('click', (e) => {
    const btn = e.target.closest('button[data-action]');
    if (!btn) return;
    const id = Number(btn.dataset.id);
    if (btn.dataset.action === 'discharge') dischargePatient(id);
    if (btn.dataset.action === 'delete') deletePatient(id);
  });

  // Appointment table actions (delegated)
  document.getElementById('appointments-table-body').addEventListener('click', (e) => {
    const btn = e.target.closest('button[data-action]');
    if (!btn) return;
    const id = Number(btn.dataset.id);
    if (btn.dataset.action === 'cancel') cancelAppointment(id);
  });

  // Close modals on Escape
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      closeAddPatientModal();
      closeBookModal();
    }
  });

  // Close modals on backdrop click
  ['add-patient-modal', 'book-modal'].forEach((id) => {
    const el = document.getElementById(id);
    el.addEventListener('click', (e) => {
      if (e.target === el) el.classList.remove('open');
    });
  });
}

/* ---------- Init ---------- */
function init() {
  initMockData();
  lucide.createIcons();
  wireEvents();
  initChart();
  showTab('overview');
}

document.addEventListener('DOMContentLoaded', init);
