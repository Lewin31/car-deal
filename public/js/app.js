// Client app logic — pure REST, no sockets
const player = JSON.parse(sessionStorage.getItem('player'));
if (!player) window.location.href = '/';

let allCars = [];
let garage = [];
let currentFilter = 'all';

// Init UI
document.getElementById('player-name').textContent = player.username;
updateBalanceUI(player.balance);

// Load data
init();

async function init() {
  const res = await fetch('/api/cars');
  allCars = await res.json();
  renderShowroom();
  await loadGarage();
  await loadTrades();
}

// --- Tabs ---
document.querySelectorAll('.tab').forEach(tab => {
  tab.addEventListener('click', () => switchTab(tab.dataset.tab));
});

function switchTab(name) {
  document.querySelectorAll('.tab').forEach(t => t.classList.remove('active'));
  document.querySelectorAll('.tab-content').forEach(c => c.classList.remove('active'));
  document.querySelector(`[data-tab="${name}"]`).classList.add('active');
  document.getElementById(name).classList.add('active');
  if (name === 'garage') loadGarage();
  if (name === 'trade') loadTrades();
}

// --- Filters ---
document.querySelectorAll('.filter-btn').forEach(btn => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('.filter-btn').forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
    currentFilter = btn.dataset.class;
    renderShowroom();
  });
});

// --- Logout ---
document.getElementById('logout-btn').addEventListener('click', () => {
  sessionStorage.removeItem('player');
  window.location.href = '/';
});

// --- Showroom ---
function renderShowroom() {
  const filtered = currentFilter === 'all' ? allCars : allCars.filter(c => c.class === currentFilter);
  document.getElementById('car-list').innerHTML = filtered.map(car =>
    renderCarCard(car, `<button class="btn-buy" onclick="buyCar(${car.id})">Купить</button>`)
  ).join('');
}

// --- Garage ---
async function loadGarage() {
  const res = await fetch(`/api/garage/${player.id}`);
  garage = await res.json();
  const list = document.getElementById('garage-list');
  const empty = document.getElementById('garage-empty');
  const badge = document.getElementById('garage-count');

  if (garage.length === 0) {
    list.innerHTML = '';
    empty.style.display = 'block';
    badge.style.display = 'none';
  } else {
    empty.style.display = 'none';
    list.innerHTML = garage.map(item => renderGarageCard(item, item.car)).join('');
    badge.textContent = garage.length;
    badge.style.display = 'inline';
  }
}

// --- Buy ---
async function buyCar(carId) {
  const car = allCars.find(c => c.id === carId);
  if (player.balance < car.price) {
    notify('Недостаточно средств', 'error');
    return;
  }
  const res = await fetch('/api/buy', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ playerId: player.id, carId })
  });
  const data = await res.json();
  if (!res.ok) { notify(data.error, 'error'); return; }
  player.balance = data.balance;
  updateBalanceUI(data.balance);
  notify(`${car.brand} ${car.model} в гараже!`, 'success');
  await loadGarage();
}

// --- Sell ---
async function sellCar(garageId) {
  if (!confirm('Продать это авто?')) return;
  const res = await fetch('/api/sell', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ playerId: player.id, garageId })
  });
  const data = await res.json();
  if (!res.ok) { notify(data.error, 'error'); return; }
  player.balance = data.player.balance;
  updateBalanceUI(data.player.balance);
  notify(`Продано за $${data.sellPrice.toLocaleString()}`, 'success');
  await loadGarage();
}

// --- Tuning ---
async function tuneCar(garageId, type) {
  const res = await fetch('/api/tuning', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ playerId: player.id, garageId, type })
  });
  const data = await res.json();
  if (!res.ok) { notify(data.error, 'error'); return; }
  player.balance = data.player.balance;
  updateBalanceUI(data.player.balance);
  notify('Тюнинг установлен!', 'success');
  await loadGarage();
}

// --- Trade ---
async function loadTrades() {
  const res = await fetch(`/api/trades/${player.id}`);
  const trades = await res.json();
  const incoming = trades.filter(t => t.to_player === player.id);
  const outgoing = trades.filter(t => t.from_player === player.id);

  document.getElementById('trade-incoming').innerHTML = incoming.map(t => renderTradeCard(t, player.id)).join('');
  document.getElementById('trade-outgoing').innerHTML = outgoing.map(t => renderTradeCard(t, player.id)).join('');

  const empty = document.getElementById('trade-empty');
  empty.style.display = (incoming.length === 0 && outgoing.length === 0) ? 'block' : 'none';

  const badge = document.getElementById('trade-count');
  if (incoming.length > 0) {
    badge.textContent = incoming.length;
    badge.style.display = 'inline';
  } else {
    badge.style.display = 'none';
  }
}

function refreshTrades() { loadTrades(); }

async function initTrade(garageId) {
  const item = garage.find(g => g.id === garageId);
  if (!item) return;

  document.getElementById('trade-offer-car').textContent = `${item.car.brand} ${item.car.model}`;
  document.getElementById('trade-step-player').style.display = 'block';
  document.getElementById('trade-step-car').style.display = 'none';

  // Load all players except self
  const res = await fetch('/api/players');
  const players = (await res.json()).filter(p => p.id !== player.id);

  if (players.length === 0) {
    document.getElementById('trade-players-list').innerHTML =
      '<div style="color:var(--text3);padding:12px">Нет других игроков</div>';
  } else {
    document.getElementById('trade-players-list').innerHTML = players.map(p =>
      `<div class="trade-select-item" onclick="selectTradePlayer(${garageId}, ${p.id}, '${esc(p.username)}')">${esc(p.username)}</div>`
    ).join('');
  }

  document.getElementById('trade-modal').style.display = 'flex';
}

async function selectTradePlayer(myGarageId, targetId, targetName) {
  document.getElementById('trade-step-player').style.display = 'none';
  document.getElementById('trade-step-car').style.display = 'block';
  document.getElementById('trade-target-player').textContent = targetName;

  // Store for back button
  document.getElementById('trade-step-car').dataset.garageId = myGarageId;

  const res = await fetch(`/api/garage/${targetId}`);
  const targetGarage = await res.json();
  const div = document.getElementById('trade-target-cars');

  if (targetGarage.length === 0) {
    div.innerHTML = '<div style="color:var(--text3);padding:12px">У игрока нет авто</div>';
    return;
  }

  div.innerHTML = targetGarage.map(item => {
    const c = item.car;
    return `<div class="trade-select-item" onclick="sendTradeOffer(${myGarageId}, ${targetId}, ${item.id})">
      ${CLASS_EMOJI[c.class]} ${c.brand} ${c.model}
      <span style="color:var(--text3);margin-left:8px">$${c.price.toLocaleString()}</span>
    </div>`;
  }).join('');
}

function tradeBackToPlayers() {
  document.getElementById('trade-step-player').style.display = 'block';
  document.getElementById('trade-step-car').style.display = 'none';
}

async function sendTradeOffer(offeredGarageId, toPlayerId, requestedGarageId) {
  const res = await fetch('/api/trade/create', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ fromPlayerId: player.id, toPlayerId, offeredGarageId, requestedGarageId })
  });
  if (!res.ok) {
    const data = await res.json();
    notify(data.error, 'error');
    return;
  }
  closeTradeModal();
  notify('Предложение отправлено!', 'success');
  await loadTrades();
}

async function respondTrade(tradeId, accept) {
  const res = await fetch('/api/trade/respond', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ tradeId, playerId: player.id, accept })
  });
  const data = await res.json();
  if (!res.ok) { notify(data.error, 'error'); return; }

  if (data.status === 'accepted') {
    notify('Обмен завершён!', 'success');
    await loadGarage();
  } else {
    notify('Обмен отклонён', 'info');
  }
  await loadTrades();
}

function closeTradeModal() {
  document.getElementById('trade-modal').style.display = 'none';
}

// Close modal on overlay click
document.getElementById('trade-modal').addEventListener('click', (e) => {
  if (e.target === e.currentTarget) closeTradeModal();
});

// --- Helpers ---
function updateBalanceUI(balance) {
  document.getElementById('player-balance').textContent = `$${balance.toLocaleString()}`;
}

// Refresh player balance periodically
async function refreshBalance() {
  const res = await fetch(`/api/player/${player.id}`);
  if (res.ok) {
    const data = await res.json();
    player.balance = data.balance;
    updateBalanceUI(data.balance);
  }
}
