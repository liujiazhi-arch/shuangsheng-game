// 双升游戏 WebSocket 服务器
const WebSocket = require('ws');
const { ShuangshengLogic } = require('./gameLogic.js');

const PORT = process.env.PORT || 8080;
const wss = new WebSocket.Server({ port: PORT });

// rooms: Map<roomId, Room>
// Room: { clients: Map<ws, ClientInfo>, game: ShuangshengLogic, phase: string, paused: boolean }
// ClientInfo: { playerId: number|null, isSpectator: boolean, character: string|null, online: boolean }
// offlinePlayers: Map<character, { playerId, isSpectator }> — 断线玩家保留席位
const rooms = new Map();

console.log(`双升游戏服务器启动，端口 ${PORT}`);

// ==================== 工具函数 ====================

function broadcast(room, message) {
    const data = JSON.stringify(message);
    room.clients.forEach((info, ws) => {
        if (ws.readyState === WebSocket.OPEN) ws.send(data);
    });
}

function sendTo(ws, message) {
    if (ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify(message));
}

function sendToPlayer(room, playerId, message) {
    room.clients.forEach((info, ws) => {
        if (info.playerId === playerId) sendTo(ws, message);
    });
}

// 构建发给某个客户端的状态快照（手牌只含自己的）
function buildSnapshot(room, ws) {
    const info = room.clients.get(ws);
    const g = room.game;
    const snap = g.toJSON();

    // 隐藏其他玩家手牌，只保留张数
    const handCounts = snap.players.map(h => h.length);
    const myHand = (info && info.playerId !== null && !info.isSpectator)
        ? snap.players[info.playerId]
        : [];

    // 底牌只有庄家在埋底阶段可见
    const showBottom = info && info.playerId === snap.dealer && snap.buryPhase;

    return {
        type: 'stateUpdate',
        phase: room.phase,
        myPlayerId: info ? info.playerId : null,
        isSpectator: info ? info.isSpectator : true,
        myHand,
        handCounts,
        bottomCards: showBottom ? snap.bottomCards : [],
        currentPlayer: snap.currentPlayer,
        trickLeader: snap.trickLeader,
        currentRound: snap.currentRound,
        trumpSuit: snap.trumpSuit,
        trumpSuitDetermined: snap.trumpSuitDetermined,
        levelCard: snap.levelCard,
        team1Score: snap.team1Score,
        team2Score: snap.team2Score,
        dealer: snap.dealer,
        playerCharacters: snap.playerCharacters,
        spectatorCharacters: snap.spectatorCharacters,
        biddingPhase: snap.biddingPhase,
        buryPhase: snap.buryPhase,
        reversalPhase: snap.reversalPhase,
        trumpCallPriority: snap.trumpCallPriority,
        trumpCaller: snap.trumpCaller,
        trumpCallType: snap.trumpCallType,
        passes: snap.passes,
    };
}

function broadcastState(room) {
    room.clients.forEach((info, ws) => {
        sendTo(ws, buildSnapshot(room, ws));
    });
}

function getOrCreateRoom(roomId) {
    if (!rooms.has(roomId)) {
        rooms.set(roomId, {
            clients: new Map(),
            game: new ShuangshengLogic(),
            phase: 'waiting',
            paused: false,
            takenCharacters: new Set(),
            offlinePlayers: new Map(), // character -> { playerId, isSpectator }
        });
    }
    return rooms.get(roomId);
}

// ==================== 消息处理 ====================

function handleMessage(ws, msg) {
    // 找到该 ws 所在的房间
    let room = null;
    let clientInfo = null;
    rooms.forEach(r => {
        if (r.clients.has(ws)) { room = r; clientInfo = r.clients.get(ws); }
    });

    switch (msg.type) {
        case 'joinRoom':    return handleJoinRoom(ws, msg);
        case 'selectChar':  return handleSelectChar(ws, msg, room, clientInfo);
        case 'startGame':   return handleStartGame(ws, msg, room, clientInfo);
        case 'bid':         return handleBid(ws, msg, room, clientInfo);
        case 'passBid':     return handlePassBid(ws, msg, room, clientInfo);
        case 'bury':        return handleBury(ws, msg, room, clientInfo);
        case 'playCards':   return handlePlayCards(ws, msg, room, clientInfo);
        case 'sendSlogan':  return handleSendSlogan(ws, msg, room, clientInfo);
        default:
            sendTo(ws, { type: 'error', message: '未知消息类型' });
    }
}

function handleJoinRoom(ws, msg) {
    const roomId = (msg.roomId || '').trim().toLowerCase();
    if (!roomId) return sendTo(ws, { type: 'error', message: '房间号不能为空' });

    const room = getOrCreateRoom(roomId);
    if (room.clients.has(ws)) return;

    room.clients.set(ws, { playerId: null, isSpectator: false, character: null, roomId, online: true });

    const g = room.game;
    sendTo(ws, {
        type: 'roomJoined',
        roomId,
        playerCount: room.clients.size,
        takenCharacters: [...room.takenCharacters],
        offlineCharacters: [...room.offlinePlayers.keys()],
        playerCharacters: g.playerCharacters,
        phase: room.phase,
        paused: room.paused,
    });

    broadcast(room, {
        type: 'roomInfo',
        playerCount: room.clients.size,
        takenCharacters: [...room.takenCharacters],
        offlineCharacters: [...room.offlinePlayers.keys()],
        phase: room.phase,
        paused: room.paused,
    });
}

function handleSelectChar(ws, msg, room, clientInfo) {
    if (!room) return sendTo(ws, { type: 'error', message: '请先加入房间' });

    const character = msg.character;
    const validChars = ['大轾', '山子', '宇子', '子良', '来子', '志洋'];
    if (!validChars.includes(character)) return sendTo(ws, { type: 'error', message: '无效角色' });

    // 游戏进行中：只允许认领自己原来的离线席位
    if (room.phase === 'playing') {
        const offline = room.offlinePlayers.get(character);
        if (!offline) return sendTo(ws, { type: 'error', message: '游戏已开始，只能认领自己原来的角色' });

        // 认领席位
        room.offlinePlayers.delete(character);
        room.takenCharacters.add(character);
        clientInfo.character = character;
        clientInfo.playerId = offline.playerId;
        clientInfo.isSpectator = offline.isSpectator;
        clientInfo.online = true;

        // 检查是否所有玩家都回来了，恢复游戏
        const stillOffline = room.offlinePlayers.size;
        if (stillOffline === 0 && room.paused) {
            room.paused = false;
            broadcast(room, { type: 'gameResumed', character });
        } else {
            broadcast(room, {
                type: 'playerRejoined',
                character,
                offlineCharacters: [...room.offlinePlayers.keys()],
                paused: room.paused,
            });
        }
        broadcastState(room);
        return;
    }

    if (room.takenCharacters.has(character)) return sendTo(ws, { type: 'error', message: '该角色已被选择' });

    // 释放之前选的角色
    if (clientInfo.character) {
        room.takenCharacters.delete(clientInfo.character);
        const g = room.game;
        const oldIdx = g.playerCharacters.indexOf(clientInfo.character);
        if (oldIdx > -1) g.playerCharacters.splice(oldIdx, 1);
        const oldSIdx = g.spectatorCharacters.indexOf(clientInfo.character);
        if (oldSIdx > -1) g.spectatorCharacters.splice(oldSIdx, 1);
    }

    room.takenCharacters.add(character);
    clientInfo.character = character;

    const g = room.game;
    const totalPlayers = [...room.clients.values()].filter(c => c.character).length;

    if (totalPlayers <= 4) {
        const playerId = g.playerCharacters.length;
        g.playerCharacters.push(character);
        clientInfo.playerId = playerId;
        clientInfo.isSpectator = false;
    } else {
        g.spectatorCharacters.push(character);
        clientInfo.playerId = null;
        clientInfo.isSpectator = true;
    }

    room.phase = 'characterSelect';

    broadcast(room, {
        type: 'charSelected',
        character,
        playerId: clientInfo.playerId,
        isSpectator: clientInfo.isSpectator,
        takenCharacters: [...room.takenCharacters],
        playerCharacters: g.playerCharacters,
        spectatorCharacters: g.spectatorCharacters,
    });
}

function handleStartGame(ws, msg, room, clientInfo) {
    if (!room) return sendTo(ws, { type: 'error', message: '请先加入房间' });
    if (room.game.playerCharacters.length < 4) {
        return sendTo(ws, { type: 'error', message: `还需要 ${4 - room.game.playerCharacters.length} 人加入` });
    }
    if (room.phase === 'playing') return sendTo(ws, { type: 'error', message: '游戏已经开始' });

    const g = room.game;
    g.createDeck();
    g.shuffle();
    g.dealSync();
    g.biddingPhase = true;
    g.trumpCaller = null;
    g.trumpCallPriority = 0;
    g.passes = [];
    room.phase = 'playing';

    broadcast(room, { type: 'gameStarted', handCounts: g.players.map(h => h.length) });
    broadcastState(room);
}

// 叫主成功后进入埋底阶段
function _enterBuryPhase(room) {
    const g = room.game;
    g.biddingPhase = false;
    g.buryPhase = true;
    // 把底牌发给庄家
    g.bottomCards.forEach(card => g.players[g.dealer].push(card));
    g.sortHand(g.players[g.dealer]);
    broadcast(room, {
        type: 'event',
        kind: 'enterBury',
        dealer: g.dealer,
        dealerName: g.playerCharacters[g.dealer],
    });
    broadcastState(room);
}

function handleBid(ws, msg, room, clientInfo) {
    if (!room || !clientInfo) return;
    if (clientInfo.isSpectator) return sendTo(ws, { type: 'error', message: '观战者不能叫牌' });
    if (room.paused) return sendTo(ws, { type: 'error', message: '游戏已暂停，等待玩家回来' });

    const playerId = clientInfo.playerId;
    const g = room.game;

    const applyBid = (callType, suit, priority) => {
        if (priority <= g.trumpCallPriority) {
            return sendTo(ws, { type: 'error', message: '优先级不够，无法抢庄' });
        }
        g.callTrump(playerId, suit, callType, priority);
        broadcast(room, {
            type: 'event',
            kind: 'bid',
            player: playerId,
            character: g.playerCharacters[playerId],
            callType,
            suit,
            priority,
        });
        // 叫主成功后，庄家进入埋底阶段
        _enterBuryPhase(room);
    };

    if (msg.callType) {
        applyBid(msg.callType, msg.suit, msg.priority);
        return;
    }

    const options = g.getBidOptions(playerId);
    if (options.length === 0) {
        return sendTo(ws, { type: 'error', message: '你没有可用的叫牌组合（需要王+级牌）' });
    }
    if (options.length === 1) {
        applyBid(options[0].type, options[0].suit, options[0].priority);
    } else {
        sendTo(ws, { type: 'bidOptions', options });
    }
}

function handlePassBid(ws, msg, room, clientInfo) {
    if (!room || !clientInfo || clientInfo.isSpectator) return;
    if (room.paused) return sendTo(ws, { type: 'error', message: '游戏已暂停，等待玩家回来' });
    const g = room.game;
    const playerId = clientInfo.playerId;

    if (!g.passes.includes(playerId)) g.passes.push(playerId);

    const allPassed = g.passes.length >= 4;
    if (allPassed && g.trumpCaller === null) {
        g.dealer = Math.floor(Math.random() * 4);
        g.trumpSuitDetermined = false;
        broadcast(room, {
            type: 'event',
            kind: 'noBid',
            dealer: g.dealer,
            character: g.playerCharacters[g.dealer],
        });
        _enterBuryPhase(room);
    } else {
        broadcast(room, {
            type: 'event',
            kind: 'passBid',
            player: playerId,
            character: g.playerCharacters[playerId],
        });
        broadcastState(room);
    }
}

function handleBury(ws, msg, room, clientInfo) {
    if (!room || !clientInfo || clientInfo.isSpectator) return;
    if (room.paused) return sendTo(ws, { type: 'error', message: '游戏已暂停，等待玩家回来' });
    const g = room.game;
    const playerId = clientInfo.playerId;

    if (playerId !== g.dealer) return sendTo(ws, { type: 'error', message: '只有庄家才能埋底' });
    if (!g.buryPhase) return sendTo(ws, { type: 'error', message: '当前不是埋底阶段' });

    const result = g.applyBury(playerId, msg.cardIds);
    if (!result.ok) return sendTo(ws, { type: 'error', message: result.error });

    g.biddingPhase = false;
    g.currentPlayer = g.dealer;
    g.trickLeader = g.dealer;

    broadcast(room, {
        type: 'event',
        kind: 'buried',
        player: playerId,
        character: g.playerCharacters[playerId],
        buryScore: result.buryScore,
    });
    broadcastState(room);
}

function handlePlayCards(ws, msg, room, clientInfo) {
    if (!room || !clientInfo || clientInfo.isSpectator) return;
    if (room.paused) return sendTo(ws, { type: 'error', message: '游戏已暂停，等待玩家回来' });
    const g = room.game;
    const playerId = clientInfo.playerId;

    const result = g.applyPlay(playerId, msg.cardIds);
    if (!result.ok) return sendTo(ws, { type: 'error', message: result.error });

    broadcast(room, {
        type: 'event',
        kind: 'played',
        player: playerId,
        character: g.playerCharacters[playerId],
        cards: msg.cardIds,
    });

    if (result.roundComplete) {
        const rr = result.roundResult;
        broadcast(room, {
            type: 'event',
            kind: 'roundResult',
            winner: rr.winner,
            winnerName: g.playerCharacters[rr.winner],
            score: rr.score,
            playedCards: rr.playedCards,
        });

        if (rr.gameOver) {
            const gameResult = g.calcGameResult();
            room.phase = 'gameOver';
            broadcast(room, { type: 'gameOver', ...gameResult });
        }
    }

    broadcastState(room);
}

// ==================== 连接管理 ====================

function handleSendSlogan(ws, msg, room, clientInfo) {
    if (!room || !clientInfo || !clientInfo.character) return;
    broadcast(room, {
        type: 'sloganBubble',
        character: clientInfo.character,
        playerId: clientInfo.playerId,
        slogan: msg.slogan,
    });
}

wss.on('connection', (ws) => {
    ws.on('message', (data) => {
        try {
            const msg = JSON.parse(data);
            handleMessage(ws, msg);
        } catch (e) {
            sendTo(ws, { type: 'error', message: '消息格式错误' });
        }
    });

    ws.on('close', () => {
        rooms.forEach((room, roomId) => {
            const info = room.clients.get(ws);
            if (!info) return;

            room.clients.delete(ws);

            if (!info.character) {
                // 还没选角色就断了，不影响游戏
                if (room.clients.size > 0) {
                    broadcast(room, { type: 'roomInfo', playerCount: room.clients.size, takenCharacters: [...room.takenCharacters], phase: room.phase });
                }
                return;
            }

            // 游戏进行中（包括所有人都断线）：保留席位
            if (room.phase === 'playing' && !info.isSpectator) {
                room.offlinePlayers.set(info.character, {
                    playerId: info.playerId,
                    isSpectator: info.isSpectator,
                });
                // 保留 takenCharacters，防止别人抢占
                room.paused = true;
                console.log(`${info.character} 断线，游戏暂停`);

                if (room.clients.size > 0) {
                    broadcast(room, {
                        type: 'gamePaused',
                        character: info.character,
                        offlineCharacters: [...room.offlinePlayers.keys()],
                    });
                } else {
                    // 所有人都断了，设置30分钟后清理房间
                    console.log(`房间 ${roomId} 所有人断线，30分钟后清理`);
                    clearTimeout(room._cleanupTimer);
                    room._cleanupTimer = setTimeout(() => {
                        if (rooms.has(roomId) && rooms.get(roomId).clients.size === 0) {
                            rooms.delete(roomId);
                            console.log(`房间 ${roomId} 超时清理`);
                        }
                    }, 30 * 60 * 1000);
                }
            } else {
                // 游戏未开始或是观战者，正常清理
                room.takenCharacters.delete(info.character);
                const g = room.game;
                const idx = g.playerCharacters.indexOf(info.character);
                if (idx > -1) g.playerCharacters.splice(idx, 1);
                const sIdx = g.spectatorCharacters.indexOf(info.character);
                if (sIdx > -1) g.spectatorCharacters.splice(sIdx, 1);

                if (room.clients.size === 0) {
                    rooms.delete(roomId);
                    console.log(`房间 ${roomId} 已清理`);
                } else {
                    broadcast(room, {
                        type: 'playerLeft',
                        character: info.character,
                        takenCharacters: [...room.takenCharacters],
                        playerCharacters: room.game.playerCharacters,
                    });
                }
            }
        });
    });
});
