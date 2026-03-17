const express = require('express');
const path = require('path');
const { db, stmts } = require('./db');
const cars = require('./data/cars.json');

const app = express();
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

// --- API ---

app.get('/api/cars', (_req, res) => res.json(cars));

app.post('/api/login', (req, res) => {
  const { username } = req.body;
  if (!username || username.trim().length < 2 || username.trim().length > 20) {
    return res.status(400).json({ error: 'Имя от 2 до 20 символов' });
  }
  const name = username.trim();
  let player = stmts.findPlayer.get(name);
  if (!player) {
    const info = stmts.createPlayer.run(name);
    player = stmts.getPlayer.get(info.lastInsertRowid);
  }
  res.json(player);
});

app.get('/api/player/:id', (req, res) => {
  const player = stmts.getPlayer.get(req.params.id);
  if (!player) return res.status(404).json({ error: 'Игрок не найден' });
  res.json(player);
});

app.get('/api/players', (_req, res) => {
  res.json(stmts.getAllPlayers.all());
});

app.get('/api/garage/:playerId', (req, res) => {
  const items = stmts.getGarage.all(req.params.playerId);
  const result = items.map(item => ({
    ...item,
    car: cars.find(c => c.id === item.car_id)
  }));
  res.json(result);
});

app.post('/api/buy', (req, res) => {
  const { playerId, carId } = req.body;
  const player = stmts.getPlayer.get(playerId);
  const car = cars.find(c => c.id === carId);
  if (!player || !car) return res.status(400).json({ error: 'Неверные данные' });
  if (player.balance < car.price) return res.status(400).json({ error: 'Недостаточно средств' });

  const buyTx = db.transaction(() => {
    stmts.updateBalance.run(player.balance - car.price, playerId);
    stmts.addToGarage.run(playerId, carId);
    return stmts.getPlayer.get(playerId);
  });
  res.json(buyTx());
});

app.post('/api/sell', (req, res) => {
  const { playerId, garageId } = req.body;
  const player = stmts.getPlayer.get(playerId);
  const item = stmts.getGarageItem.get(garageId);
  if (!player || !item || item.player_id !== playerId) {
    return res.status(400).json({ error: 'Неверные данные' });
  }
  const car = cars.find(c => c.id === item.car_id);
  const tuningBonus = (item.tuning_engine + item.tuning_suspension + item.tuning_body) * 500;
  const sellPrice = Math.floor(car.price * 0.7) + tuningBonus;

  const sellTx = db.transaction(() => {
    stmts.cancelPlayerTrades.run(garageId, garageId);
    stmts.removeFromGarage.run(garageId);
    stmts.updateBalance.run(player.balance + sellPrice, playerId);
    return stmts.getPlayer.get(playerId);
  });
  res.json({ player: sellTx(), sellPrice });
});

app.post('/api/tuning', (req, res) => {
  const { playerId, garageId, type } = req.body;
  const player = stmts.getPlayer.get(playerId);
  const item = stmts.getGarageItem.get(garageId);
  if (!player || !item || item.player_id !== playerId) {
    return res.status(400).json({ error: 'Неверные данные' });
  }

  const levels = {
    tuning_engine: item.tuning_engine,
    tuning_suspension: item.tuning_suspension,
    tuning_body: item.tuning_body
  };
  const key = `tuning_${type}`;
  if (!(key in levels)) return res.status(400).json({ error: 'Неверный тип тюнинга' });
  if (levels[key] >= 5) return res.status(400).json({ error: 'Максимальный уровень' });

  const cost = (levels[key] + 1) * 2000;
  if (player.balance < cost) return res.status(400).json({ error: 'Недостаточно средств' });

  levels[key]++;
  const tuneTx = db.transaction(() => {
    stmts.updateBalance.run(player.balance - cost, playerId);
    stmts.updateTuning.run(levels.tuning_engine, levels.tuning_suspension, levels.tuning_body, garageId);
    return {
      player: stmts.getPlayer.get(playerId),
      item: stmts.getGarageItem.get(garageId)
    };
  });
  res.json(tuneTx());
});

// --- Trade API ---

app.post('/api/trade/create', (req, res) => {
  const { fromPlayerId, toPlayerId, offeredGarageId, requestedGarageId } = req.body;
  const offered = stmts.getGarageItem.get(offeredGarageId);
  const requested = stmts.getGarageItem.get(requestedGarageId);
  if (!offered || !requested) return res.status(400).json({ error: 'Авто не найдено' });
  if (offered.player_id !== fromPlayerId || requested.player_id !== toPlayerId) {
    return res.status(400).json({ error: 'Неверные данные' });
  }

  const info = stmts.createTrade.run(fromPlayerId, toPlayerId, offeredGarageId, requestedGarageId);
  res.json(stmts.getTrade.get(info.lastInsertRowid));
});

app.get('/api/trades/:playerId', (req, res) => {
  const pid = Number(req.params.playerId);
  const trades = stmts.getPendingTrades.all(pid, pid).map(t => {
    const offered = stmts.getGarageItem.get(t.offered_car_id);
    const requested = stmts.getGarageItem.get(t.requested_car_id);
    const fromPlayer = stmts.getPlayer.get(t.from_player);
    const toPlayer = stmts.getPlayer.get(t.to_player);
    return {
      ...t,
      offeredCar: offered ? cars.find(c => c.id === offered.car_id) : null,
      requestedCar: requested ? cars.find(c => c.id === requested.car_id) : null,
      fromUsername: fromPlayer?.username,
      toUsername: toPlayer?.username
    };
  });
  res.json(trades);
});

app.post('/api/trade/respond', (req, res) => {
  const { tradeId, playerId, accept } = req.body;
  const trade = stmts.getTrade.get(tradeId);
  if (!trade || trade.status !== 'pending') return res.status(400).json({ error: 'Трейд не найден' });
  if (trade.to_player !== playerId) return res.status(403).json({ error: 'Нет доступа' });

  if (!accept) {
    stmts.updateTradeStatus.run('rejected', tradeId);
    return res.json({ status: 'rejected' });
  }

  const offered = stmts.getGarageItem.get(trade.offered_car_id);
  const requested = stmts.getGarageItem.get(trade.requested_car_id);
  if (!offered || !requested ||
      offered.player_id !== trade.from_player ||
      requested.player_id !== trade.to_player) {
    stmts.updateTradeStatus.run('cancelled', tradeId);
    return res.status(400).json({ error: 'Авто больше не доступно' });
  }

  const swapTx = db.transaction(() => {
    stmts.transferCar.run(trade.to_player, trade.offered_car_id);
    stmts.transferCar.run(trade.from_player, trade.requested_car_id);
    stmts.updateTradeStatus.run('accepted', tradeId);
  });
  swapTx();
  res.json({ status: 'accepted' });
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => console.log(`Server running on port ${PORT}`));
