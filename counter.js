/* ----------------------------------------------------
   DIGITAL TASBIH COUNTER - RESET UNDO & TARGET VALIDATION
   Created by Syed Hasan Shah (AI HUB)
---------------------------------------------------- */

const wazaifData = [
  { id: 1, cat: 'zikr', title: 'Subhanallah', meaning: 'Glory be to Allah', arabic: 'سُبْحَانَ ٱللَّهِ', target: 33 },
  { id: 2, cat: 'zikr', title: 'Alhamdulillah', meaning: 'Praise be to Allah', arabic: 'ٱلْحَمْدُ لِلَّهِ', target: 33 },
  { id: 3, cat: 'zikr', title: 'Allahu Akbar', meaning: 'Allah is the Greatest', arabic: 'ٱللَّهُ أَكْبَرُ', target: 34 },
  { id: 4, cat: 'durood', title: 'Durood-e-Ibrahimi', meaning: 'Blessings upon Prophet Muhammad', arabic: 'صَلَّى ٱللَّهُ عَلَيْهِ وَسَلَّمَ', target: 100 },
  { id: 5, cat: 'kalma', title: 'First Kalma (Tayyab)', meaning: 'Word of Purity', arabic: 'لَا إِلَهَ إِلَّا ٱللَّهُ مُحَمَّدٌ رَسُولُ ٱللَّهِ', target: 100 },
  { id: 6, cat: 'kalma', title: 'Third Kalma (Tamjeed)', meaning: 'Word of Glory', arabic: 'سُبْحَانَ ٱللَّهِ وَٱلْحَمْدُ لِلَّهِ وَلَا إِلَهَ إِلَّا ٱللَّهُ وَٱللَّهُ أَكْبَرُ', target: 100 },
  { id: 7, cat: 'zikr', title: 'Astaghfirullah', meaning: 'I seek forgiveness from Allah', arabic: 'أَسْتَغْفِرُ ٱللَّهَ', target: 100 }
];

let currentWazifa = wazaifData[0];
let tasbihRecords = {};
let actionUndoStack = [];

// Robust initialization handling already-loaded DOM when scripts sit at the bottom of body
if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', initTasbihModule);
} else {
  initTasbihModule();
}

function initTasbihModule() {
  loadTasbihStorage();
  checkDailyRollover();
  initTasbihUI();
}

function initTasbihUI() {
  renderWazifaList('all');

  const countBtn = document.getElementById('count-btn');
  const undoBtn = document.getElementById('undo-btn');
  const resetBtn = document.getElementById('reset-btn');

  if (countBtn) countBtn.addEventListener('click', incrementCount);
  if (undoBtn) undoBtn.addEventListener('click', undoCount);
  if (resetBtn) resetBtn.addEventListener('click', resetCount);

  setupCustomTargetHandler();

  document.querySelectorAll('.tab-btn').forEach(btn => {
    btn.addEventListener('click', (e) => {
      document.querySelectorAll('.tab-btn').forEach(b => b.classList.remove('active'));
      e.target.classList.add('active');
      renderWazifaList(e.target.getAttribute('data-cat'));
    });
  });

  updateDisplay();
}

function getRecord(id) {
  if (!tasbihRecords[id]) {
    const base = wazaifData.find(w => w.id === id);
    tasbihRecords[id] = { count: 0, today: 0, rounds: 0, total: 0, target: base ? base.target : 33, lastDate: new Date().toDateString() };
  }
  return tasbihRecords[id];
}

function checkDailyRollover() {
  const todayStr = new Date().toDateString();
  Object.keys(tasbihRecords).forEach(id => {
    const rec = tasbihRecords[id];
    if (rec.lastDate !== todayStr) {
      rec.today = 0;
      rec.lastDate = todayStr;
    }
  });
  saveTasbihStorage();
}

function renderWazifaList(category) {
  const listEl = document.getElementById('wazifa-list');
  if (!listEl) return;
  listEl.innerHTML = '';
  
  const filtered = category === 'all' ? wazaifData : wazaifData.filter(w => w.cat === category);

  filtered.forEach(w => {
    const isSelected = w.id === currentWazifa.id ? 'selected' : '';
    const rec = getRecord(w.id);
    listEl.innerHTML += `
      <div class="wazifa-item ${isSelected}" data-id="${w.id}">
        <strong>${w.title}</strong>
        <p class="muted">${w.meaning} — <strong class="accent-gold">${rec.count}/${rec.target}</strong></p>
      </div>
    `;
  });

  listEl.querySelectorAll('.wazifa-item').forEach(item => {
    item.addEventListener('click', () => {
      const id = parseInt(item.getAttribute('data-id'), 10);
      currentWazifa = wazaifData.find(w => w.id === id);
      actionUndoStack = [];
      renderWazifaList(category);
      updateDisplay();
    });
  });
}

function incrementCount() {
  const rec = getRecord(currentWazifa.id);
  
  actionUndoStack.push({
    id: currentWazifa.id,
    count: rec.count,
    today: rec.today,
    rounds: rec.rounds,
    total: rec.total,
    target: rec.target
  });

  rec.count++;
  rec.today++;
  rec.total++;

  if (rec.count >= rec.target) {
    rec.rounds++;
    rec.count = 0;
  }

  if (navigator.vibrate) navigator.vibrate(40);

  saveTasbihStorage();
  updateDisplay();
  updateWazifaItemBadge(currentWazifa.id);
}

function undoCount() {
  if (actionUndoStack.length === 0) return;
  const prevState = actionUndoStack.pop();
  if (prevState.id === currentWazifa.id) {
    const rec = getRecord(currentWazifa.id);
    rec.count = prevState.count;
    rec.today = prevState.today;
    rec.rounds = prevState.rounds;
    rec.total = prevState.total;
    rec.target = prevState.target;

    saveTasbihStorage();
    updateDisplay();
    updateWazifaItemBadge(currentWazifa.id);
  }
}

function resetCount() {
  const rec = getRecord(currentWazifa.id);
  if (confirm(`Reset session count for ${currentWazifa.title}? (Current session count is ${rec.count})`)) {
    actionUndoStack.push({
      id: currentWazifa.id,
      count: rec.count,
      today: rec.today,
      rounds: rec.rounds,
      total: rec.total,
      target: rec.target
    });

    rec.count = 0;
    rec.rounds = 0;
    saveTasbihStorage();
    updateDisplay();
    updateWazifaItemBadge(currentWazifa.id);
  }
}

function setupCustomTargetHandler() {
  const titleEl = document.getElementById('current-wazifa-title');
  if (titleEl && !document.getElementById('custom-target-btn')) {
    const btn = document.createElement('button');
    btn.id = 'custom-target-btn';
    btn.className = 'secondary-btn sm';
    btn.style.marginLeft = '10px';
    btn.innerHTML = '<i class="fa-solid fa-bullseye"></i> Target';
    btn.title = 'Set Custom Target (Positive Integer)';
    btn.addEventListener('click', () => {
      const rec = getRecord(currentWazifa.id);
      const input = prompt(`Enter target count (presets: 11, 33, 41, 100, 313, 500, 1000):`, rec.target);
      if (input !== null) {
        const val = parseInt(input, 10);
        if (!isNaN(val) && val > 0) {
          rec.target = val;
          saveTasbihStorage();
          updateDisplay();
          updateWazifaItemBadge(currentWazifa.id);
        } else {
          alert('Please enter a valid positive integer greater than 0.');
        }
      }
    });
    titleEl.parentNode.appendChild(btn);
  }
}

function updateWazifaItemBadge(id) {
  const item = document.querySelector(`.wazifa-item[data-id="${id}"]`);
  if (item) {
    const rec = getRecord(id);
    const p = item.querySelector('p');
    if (p) {
      p.innerHTML = `${currentWazifa.meaning} — <strong class="accent-gold">${rec.count}/${rec.target}</strong>`;
    }
  }
}

function updateDisplay() {
  const rec = getRecord(currentWazifa.id);

  const titleEl = document.getElementById('current-wazifa-title');
  const meaningEl = document.getElementById('current-wazifa-meaning');
  const arabicEl = document.getElementById('current-arabic-text');
  const valEl = document.getElementById('counter-value');
  const targetEl = document.getElementById('counter-target-val');
  const statToday = document.getElementById('stat-today');
  const statRounds = document.getElementById('stat-rounds');
  const statTotal = document.getElementById('stat-total');

  if (titleEl) titleEl.textContent = currentWazifa.title;
  if (meaningEl) meaningEl.textContent = currentWazifa.meaning;
  if (arabicEl) arabicEl.textContent = currentWazifa.arabic;
  if (valEl) valEl.textContent = rec.count;
  if (targetEl) targetEl.textContent = rec.target;

  if (statToday) statToday.textContent = rec.today;
  if (statRounds) statRounds.textContent = rec.rounds;
  if (statTotal) statTotal.textContent = rec.total;

  const circle = document.getElementById('progress-ring-circle');
  if (circle) {
    const radius = circle.r.baseVal.value;
    const circumference = radius * 2 * Math.PI;
    circle.style.strokeDasharray = `${circumference} ${circumference}`;

    const progress = rec.count / rec.target;
    const offset = circumference - progress * circumference;
    circle.style.strokeDashoffset = offset;
  }
}

function saveTasbihStorage() {
  localStorage.setItem('skyrate_tasbih_records_v3', JSON.stringify(tasbihRecords));
}

function loadTasbihStorage() {
  const saved = localStorage.getItem('skyrate_tasbih_records_v3');
  if (saved) {
    try {
      tasbihRecords = JSON.parse(saved);
    } catch (e) {
      console.error('Tasbih storage parse error:', e);
      tasbihRecords = {};
    }
  }
}
