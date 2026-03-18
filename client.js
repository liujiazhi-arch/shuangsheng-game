// 双升游戏客户端 - WebSocket 联机版
// 依赖 gameLogic.js（提供 ShuangshengLogic 用于本地牌型分析）

class GameClient {
    constructor() {
        this.ws = null;
        this.state = null;          // 最新服务端状态快照
        this.selectedCards = [];    // 本地选牌状态（仅 UI 用）
        this.roomId = null;
        this.logic = new ShuangshengLogic(); // 仅用于本地牌型分析
        this.slogans = {
            '山子': '我可是铁人',
            '来子': '骑五个自行车都她妈有故障',
            '子良': '没事兄弟们不用担心上体育课了，我得水痘了',
            '宇子': '杨鸣，老师',
            '志洋': '我想吃泥炉烤肉',
            '大轾': 'I am back'
        };

        this._initRoomJoinUI();
    }

    // ==================== 连接 ====================

    connect(roomId) {
        this.roomId = roomId;
        const protocol = location.protocol === 'https:' ? 'wss:' : 'ws:';
        const host = location.hostname;
        const port = 8080;
        const url = `${protocol}//${host}:${port}`;

        this._setConnStatus('connecting', '连接中...');
        this.ws = new WebSocket(url);

        this.ws.onopen = () => {
            this._setConnStatus('connected', '已连接');
            this.send({ type: 'joinRoom', roomId });
        };

        this.ws.onmessage = (e) => {
            try {
                const msg = JSON.parse(e.data);
                this._handleMessage(msg);
            } catch (err) {
                console.error('消息解析失败', err);
            }
        };

        this.ws.onclose = () => {
            this._setConnStatus('disconnected', '已断开');
            this._showRoomStatus('与服务器断开连接，请刷新页面重试。');
        };

        this.ws.onerror = () => {
            this._setConnStatus('disconnected', '连接失败');
            this._showRoomStatus('无法连接到服务器，请确认服务器已启动（node server.js）。');
        };
    }

    send(msg) {
        if (this.ws && this.ws.readyState === WebSocket.OPEN) {
            this.ws.send(JSON.stringify(msg));
        }
    }

    // ==================== 消息处理 ====================

    _handleMessage(msg) {
        switch (msg.type) {
            case 'roomJoined':      this._onRoomJoined(msg); break;
            case 'roomInfo':        this._onRoomInfo(msg); break;
            case 'charSelected':    this._onCharSelected(msg); break;
            case 'playerLeft':      this._onPlayerLeft(msg); break;
            case 'playerRejoined':  this._onPlayerRejoined(msg); break;
            case 'gameStarted':     this._onGameStarted(msg); break;
            case 'stateUpdate':     this._onStateUpdate(msg); break;
            case 'bidOptions':      this._showBidChoiceModal(msg.options); break;
            case 'gamePaused':      this._onGamePaused(msg); break;
            case 'gameResumed':     this._onGameResumed(msg); break;
            case 'event':           this._onEvent(msg); break;
            case 'gameOver':        this._onGameOver(msg); break;
            case 'sloganBubble':    this._showSloganBubble(msg.playerId, msg.slogan); break;
            case 'error':           this._showError(msg.message); break;
        }
    }

    _onRoomJoined(msg) {
        document.getElementById('room-join').classList.add('hidden');
        const charSel = document.getElementById('character-selection');
        charSel.classList.remove('hidden');

        if (msg.phase === 'playing' || msg.phase === 'gameOver') {
            // 游戏已在进行，显示"认领角色"界面
            this._initRejoinUI(msg);
        } else {
            // 正常选角色
            this._showRoomStatus(`已加入房间 ${msg.roomId}，当前 ${msg.playerCount} 人`);
            this._updateTakenChars(msg.takenCharacters);
        }

        if (msg.paused) {
            const charSel = document.getElementById('character-selection');
            if (!charSel || charSel.classList.contains('hidden')) {
                this._showPauseOverlay(msg.offlineCharacters || []);
            }
        }
    }

    _onRoomInfo(msg) {
        this._showRoomStatus(`房间人数：${msg.playerCount}`);
        this._updateTakenChars(msg.takenCharacters);
    }

    _onCharSelected(msg) {
        this._updateTakenChars(msg.takenCharacters);
        // 更新角色选择界面的玩家列表
        const statusEl = document.getElementById('room-player-list');
        if (statusEl) {
            statusEl.textContent = `已选角色：${msg.playerCharacters.join('、')}（${msg.playerCharacters.length}/4）`;
        }
    }

    _onPlayerLeft(msg) {
        this._updateTakenChars(msg.takenCharacters || []);
        this._logMessage(`${msg.character || '玩家'} 离开了房间`);
    }

    _onPlayerRejoined(msg) {
        this._logMessage(`${msg.character} 回来了${msg.paused ? '，还有人未回来' : '，游戏继续！'}`);
        if (!msg.paused) this._hidePauseOverlay();
    }

    _onGamePaused(msg) {
        this._logMessage(`${msg.character} 断线，游戏暂停中...`);
        this._showPauseOverlay(msg.offlineCharacters || []);
    }

    _onGameResumed(msg) {
        this._logMessage('所有玩家已回来，游戏继续！');
        this._hidePauseOverlay();
    }

    _showPauseOverlay(offlineChars) {
        let overlay = document.getElementById('pause-overlay');
        if (!overlay) {
            overlay = document.createElement('div');
            overlay.id = 'pause-overlay';
            overlay.style.cssText = 'position:fixed;inset:0;background:rgba(0,0,0,0.75);display:flex;align-items:center;justify-content:center;z-index:8888;';
            document.body.appendChild(overlay);
        }
        overlay.innerHTML = `
            <div style="background:#16213e;border:2px solid #d4af37;border-radius:14px;padding:32px 40px;text-align:center;color:#d4af37;">
                <div style="font-size:20px;font-weight:bold;margin-bottom:12px;">游戏暂停</div>
                <div style="color:#aaa;font-size:14px;">等待 ${offlineChars.join('、')} 重新连接...</div>
            </div>
        `;
    }

    _hidePauseOverlay() {
        const overlay = document.getElementById('pause-overlay');
        if (overlay) overlay.remove();
    }

    _onGameStarted(msg) {
        document.getElementById('character-selection').classList.add('hidden');
        document.getElementById('game-area').classList.remove('hidden');
        this._logMessage('游戏开始！');
    }

    _onStateUpdate(msg) {
        this.state = msg;
        this.logic.trumpSuit = msg.trumpSuit;
        this.logic.trumpSuitDetermined = msg.trumpSuitDetermined;
        this.logic.levelCard = msg.levelCard;

        // 重连时服务端直接发 stateUpdate，需要自动切换到游戏界面
        if (msg.myPlayerId !== null || msg.isSpectator) {
            const charSel = document.getElementById('character-selection');
            const gameArea = document.getElementById('game-area');
            if (charSel && !charSel.classList.contains('hidden')) {
                charSel.classList.add('hidden');
            }
            if (gameArea && gameArea.classList.contains('hidden')) {
                gameArea.classList.remove('hidden');
            }
        }

        this._render();
    }

    _onEvent(msg) {
        const chars = this.state ? this.state.playerCharacters : [];
        switch (msg.kind) {
            case 'bid':
                this._logMessage(`${msg.character} 亮牌抢庄！（${msg.callType}，主花色：${msg.suit || '无'}）`);
                break;
            case 'passBid':
                this._logMessage(`${msg.character} 暂不叫`);
                break;
            case 'noBid':
                this._logMessage(`无人叫牌，随机指定 ${msg.character} 为庄家`);
                break;
            case 'buried':
                this._logMessage(`${msg.character} 完成埋底（底牌含 ${msg.buryScore} 分）`);
                break;
            case 'played':
                // 渲染出牌区
                break;
            case 'roundResult':
                this._logMessage(`本轮获胜：${msg.winnerName}，得分：${msg.score}`);
                this._renderPlayedArea(msg.playedCards);
                break;
        }
    }

    _onGameOver(msg) {
        this._logMessage(`游戏结束！队伍1：${msg.team1Score}分，队伍2：${msg.team2Score}分`);
        this._logMessage(`下一局级别：${msg.newLevel}`);

        if (msg.slogans && msg.slogans.length > 0) {
            setTimeout(() => this._showSloganBubble(msg.slogans[0].playerId, msg.slogans[0].slogan), 500);
            if (msg.slogans[1]) {
                setTimeout(() => this._showSloganBubble(msg.slogans[1].playerId, msg.slogans[1].slogan), 3800);
            }
        }
    }

    _showSloganBubble(playerId, slogan) {
        const myId = this.state?.myPlayerId ?? 0;
        const relPos = (playerId - myId + 4) % 4;
        const posMap = { 0: 'bottom', 1: 'left', 2: 'top', 3: 'right' };
        const posName = posMap[relPos];
        const playerEl = document.querySelector(`.player-${posName}`);
        if (!playerEl) return;

        playerEl.querySelector('.slogan-bubble')?.remove();

        const bubble = document.createElement('div');
        bubble.className = 'slogan-bubble';
        bubble.textContent = slogan;
        playerEl.querySelector('.player-info').appendChild(bubble);

        void bubble.offsetWidth;
        bubble.classList.add('show');

        setTimeout(() => {
            bubble.classList.remove('show');
            setTimeout(() => bubble.remove(), 400);
        }, 3000);
    }

    _sendMySlogan() {
        const myChar = this.state?.playerCharacters?.[this.state.myPlayerId];
        const slogan = this.slogans[myChar];
        if (!slogan || !this.ws) return;
        this.ws.send(JSON.stringify({ type: 'sendSlogan', slogan }));
    }

    // ==================== 渲染 ====================

    _render() {
        if (!this.state) return;
        const s = this.state;

        // 更新头部信息
        document.getElementById('level').textContent = s.levelCard || '3';
        document.getElementById('trump-suit').textContent = s.trumpSuitDetermined
            ? (s.trumpSuit || '无主花色') : '未定';
        if (s.playerCharacters && s.myPlayerId !== null) {
            document.getElementById('current-character').textContent =
                s.playerCharacters[s.myPlayerId] || '观战';
        }

        // 更新玩家名称
        this._updatePlayerNames(s);

        // 渲染手牌
        this._renderMyHand(s.myHand || []);

        // 渲染其他玩家
        for (let i = 0; i < 4; i++) {
            if (i !== s.myPlayerId) {
                this._renderOtherPlayer(i, s.handCounts[i] || 0, s);
            }
        }

        // 渲染出牌区
        if (s.currentRound && s.currentRound.length > 0) {
            this._renderCurrentRound(s.currentRound, s.playerCharacters);
        }

        // 更新按钮状态
        this._updateButtons(s);

        // 更新计分板
        this._updateScoreboard(s);
    }

    _updatePlayerNames(s) {
        const chars = s.playerCharacters || [];
        const myId = s.myPlayerId;

        const positions = ['bottom', 'left', 'top', 'right'];
        for (let i = 0; i < 4; i++) {
            const relPos = (i - (myId || 0) + 4) % 4;
            const posName = positions[relPos];
            const playerEl = document.querySelector(`.player-${posName}`);
            if (!playerEl) continue;
            const nameEl = playerEl.querySelector('.player-name');
            if (nameEl) nameEl.textContent = chars[i] || `玩家${i + 1}`;
            // 注入头像（只注入一次）
            const avatarEl = playerEl.querySelector('.player-avatar');
            if (avatarEl && chars[i] && !avatarEl.querySelector('img')) {
                avatarEl.innerHTML = `<img src="assets/characters/${chars[i]}.jpg" alt="${chars[i]}" onerror="this.style.display='none'" />`;
            }
        }
    }

    _renderMyHand(hand) {
        const container = document.getElementById('player1-cards');
        container.innerHTML = '';
        const fragment = document.createDocumentFragment();

        hand.forEach(card => {
            const cardEl = this._buildCardEl(card, true);
            fragment.appendChild(cardEl);
        });

        container.appendChild(fragment);
    }

    _renderOtherPlayer(playerIndex, count, s) {
        // 计算相对位置
        const myId = s.myPlayerId !== null ? s.myPlayerId : 0;
        const relPos = (playerIndex - myId + 4) % 4;
        const posMap = { 1: 'player2', 2: 'player3', 3: 'player4' };
        const containerId = posMap[relPos];
        if (!containerId) return;

        const container = document.getElementById(`${containerId}-cards`);
        if (!container) return;
        container.innerHTML = '';

        for (let i = 0; i < Math.min(count, 10); i++) {
            const cardEl = document.createElement('div');
            cardEl.className = 'card';
            cardEl.style.background = 'linear-gradient(135deg, #8b0000 0%, #5c0000 100%)';
            cardEl.style.color = 'white';
            cardEl.textContent = '牌';
            container.appendChild(cardEl);
        }
        if (count > 10) {
            const moreEl = document.createElement('div');
            moreEl.textContent = `+${count - 10}`;
            moreEl.style.fontSize = '14px';
            container.appendChild(moreEl);
        }
    }

    _buildCardEl(card, clickable) {
        const cardEl = document.createElement('div');
        cardEl.className = 'card';

        if (card.suit === '♥' || card.suit === '♦' || card.rank === 'big') {
            cardEl.classList.add('red');
        } else {
            cardEl.classList.add('black');
        }

        cardEl.innerHTML = this._buildCardHTML(card);

        // 标记已选
        if (this.selectedCards.find(c => c.id === card.id)) {
            cardEl.classList.add('selected');
        }

        if (clickable) {
            cardEl.addEventListener('click', () => this._selectCard(cardEl, card));
        }

        return cardEl;
    }

    _buildCardHTML(card) {
        if (card.rank === 'small') {
            return '<div class="card-corner"><span class="card-rank">Jo</span><span class="card-suit joker-s">★</span></div><div class="card-center joker-s">🃏</div><div class="card-corner card-corner-br"><span class="card-rank">Jo</span><span class="card-suit joker-s">★</span></div>';
        }
        if (card.rank === 'big') {
            return '<div class="card-corner"><span class="card-rank">JO</span><span class="card-suit joker-b">★</span></div><div class="card-center joker-b">🃏</div><div class="card-corner card-corner-br"><span class="card-rank">JO</span><span class="card-suit joker-b">★</span></div>';
        }
        const s = card.suit;
        const r = card.rank;
        return `<div class="card-corner"><span class="card-rank">${r}</span><span class="card-suit">${s}</span></div><div class="card-center">${s}</div><div class="card-corner card-corner-br"><span class="card-rank">${r}</span><span class="card-suit">${s}</span></div>`;
    }

    _renderCurrentRound(currentRound, chars) {
        const container = document.getElementById('played-cards');
        container.innerHTML = '';
        currentRound.forEach(play => {
            const group = document.createElement('div');
            group.style.cssText = 'display:inline-flex;flex-direction:column;align-items:center;margin:0 8px;';
            const label = document.createElement('div');
            label.style.cssText = 'color:#d4af37;font-size:12px;margin-bottom:4px;';
            label.textContent = chars[play.player] || `玩家${play.player + 1}`;
            group.appendChild(label);
            play.cards.forEach(card => {
                group.appendChild(this._buildCardEl(card, false));
            });
            container.appendChild(group);
        });
    }

    _renderPlayedArea(playedCards) {
        if (!playedCards) return;
        const chars = this.state ? this.state.playerCharacters : [];
        this._renderCurrentRound(playedCards, chars);
        // 3秒后清空
        setTimeout(() => {
            const container = document.getElementById('played-cards');
            if (container) container.innerHTML = '';
        }, 3000);
    }

    _updateButtons(s) {
        const startBtn = document.getElementById('start-game');
        const playBtn = document.getElementById('play-cards');

        if (s.isSpectator) {
            if (startBtn) startBtn.style.display = 'none';
            if (playBtn) playBtn.style.display = 'none';
            return;
        }

        // 开始游戏按钮：等待阶段且玩家0可见
        if (startBtn) {
            const showStart = s.phase === 'characterSelect' || (s.phase === 'waiting' && !s.biddingPhase);
            startBtn.style.display = (showStart && s.myPlayerId === 0) ? '' : 'none';
        }

        if (!playBtn) return;

        // 叫牌阶段
        if (s.biddingPhase) {
            playBtn.style.display = 'none';
            this._ensureBidUI(s);
            return;
        }

        // 埋底阶段
        if (s.buryPhase && s.myPlayerId === s.dealer) {
            playBtn.style.display = '';
            playBtn.textContent = `确认埋底（${this.selectedCards.length}/8）`;
            playBtn.disabled = this.selectedCards.length !== 8;
            playBtn.onclick = () => this._confirmBury();
            return;
        }

        // 出牌阶段
        if (!s.biddingPhase && !s.buryPhase) {
            const isMyTurn = s.currentPlayer === s.myPlayerId;
            playBtn.style.display = '';
            playBtn.textContent = '出牌';
            playBtn.disabled = !isMyTurn || this.selectedCards.length === 0;
            playBtn.onclick = () => this._playCards();
        }
    }

    _ensureBidUI(s) {
        if (document.getElementById('bidding-ui')) return;

        const playArea = document.getElementById('play-area');
        const bidUI = document.createElement('div');
        bidUI.id = 'bidding-ui';
        bidUI.style.cssText = 'display:flex;flex-direction:column;gap:10px;align-items:center;';

        const tip = document.createElement('div');
        tip.style.cssText = 'background:rgba(100,180,255,0.12);padding:12px 16px;border-radius:10px;color:#7ec8e3;font-weight:bold;text-align:center;border:1px solid rgba(100,180,255,0.2);';
        tip.textContent = `叫牌阶段：如你有「王+${s.levelCard}」可亮牌抢庄。`;

        const btnRow = document.createElement('div');
        btnRow.style.cssText = 'display:flex;gap:12px;';

        const callBtn = document.createElement('button');
        callBtn.className = 'btn btn-gold';
        callBtn.textContent = '亮牌抢庄';
        callBtn.onclick = () => this.send({ type: 'bid' });

        const passBtn = document.createElement('button');
        passBtn.className = 'btn btn-gold';
        passBtn.textContent = '暂不叫';
        passBtn.onclick = () => {
            this.send({ type: 'passBid' });
            bidUI.remove();
        };

        btnRow.appendChild(callBtn);
        btnRow.appendChild(passBtn);
        bidUI.appendChild(tip);
        bidUI.appendChild(btnRow);
        playArea.insertBefore(bidUI, playArea.firstChild);
    }

    _updateScoreboard(s) {
        let scoreEl = document.getElementById('scoreboard');
        if (!scoreEl) {
            scoreEl = document.createElement('div');
            scoreEl.id = 'scoreboard';
            scoreEl.style.cssText = 'position:fixed;top:50px;right:16px;background:rgba(22,33,62,0.92);border:1px solid rgba(212,175,55,0.6);border-radius:10px;padding:10px 14px;color:#d4af37;font-size:13px;z-index:100;min-width:180px;box-shadow:0 4px 12px rgba(0,0,0,0.4);';
            document.body.appendChild(scoreEl);
        }
        const chars = s.playerCharacters || [];
        scoreEl.innerHTML = `
            <div style="font-weight:bold;margin-bottom:6px;">计分板</div>
            <div>队伍1（${chars[0] || '玩家1'}+${chars[2] || '玩家3'}）：${s.team1Score}分</div>
            <div>队伍2（${chars[1] || '玩家2'}+${chars[3] || '玩家4'}）：${s.team2Score}分</div>
            <div style="margin-top:6px;color:#aaa;">庄家：${chars[s.dealer] || '-'}</div>
        `;
    }

    // ==================== 选牌 ====================

    _selectCard(cardEl, card) {
        const s = this.state;
        if (!s) return;

        const index = this.selectedCards.findIndex(c => c.id === card.id);
        if (index > -1) {
            this.selectedCards.splice(index, 1);
            cardEl.classList.remove('selected');
        } else {
            const maxSelect = s.buryPhase ? 8 : 2;
            if (this.selectedCards.length >= maxSelect) {
                alert(s.buryPhase ? '埋底最多选8张' : '出牌最多选2张');
                return;
            }
            this.selectedCards.push(card);
            cardEl.classList.add('selected');
        }

        // 更新按钮
        this._updateButtons(s);
    }

    _confirmBury() {
        if (this.selectedCards.length !== 8) {
            alert('请选择8张牌埋底');
            return;
        }
        this.send({ type: 'bury', cardIds: this.selectedCards.map(c => c.id) });
        this.selectedCards = [];
        const bidUI = document.getElementById('bidding-ui');
        if (bidUI) bidUI.remove();
        const buryTip = document.getElementById('bury-tip');
        if (buryTip) buryTip.remove();
    }

    _playCards() {
        if (this.selectedCards.length === 0) {
            alert('请先选择要出的牌');
            return;
        }
        this.send({ type: 'playCards', cardIds: this.selectedCards.map(c => c.id) });
        this.selectedCards = [];
    }

    // ==================== 叫主选择弹窗 ====================

    _showBidChoiceModal(options) {
        const existing = document.getElementById('bid-choice-modal');
        if (existing) existing.remove();

        const overlay = document.createElement('div');
        overlay.id = 'bid-choice-modal';
        overlay.style.cssText = 'position:fixed;inset:0;background:rgba(0,0,0,0.75);display:flex;align-items:center;justify-content:center;z-index:9999;';

        const box = document.createElement('div');
        box.style.cssText = 'background:#16213e;border:2px solid #d4af37;border-radius:14px;padding:28px 32px;min-width:300px;text-align:center;';

        const title = document.createElement('div');
        title.style.cssText = 'color:#d4af37;font-size:17px;font-weight:bold;margin-bottom:18px;';
        title.textContent = '选择亮牌方式';
        box.appendChild(title);

        options.forEach(opt => {
            const btn = document.createElement('button');
            btn.style.cssText = 'display:block;width:100%;margin-bottom:10px;padding:10px 16px;background:rgba(212,175,55,0.15);border:1px solid #d4af37;border-radius:8px;color:#d4af37;font-size:14px;cursor:pointer;';
            const trumpText = opt.suit || '无主花色';
            btn.textContent = `${opt.label}（主花色：${trumpText}）`;
            btn.onmouseover = () => btn.style.background = 'rgba(212,175,55,0.35)';
            btn.onmouseout = () => btn.style.background = 'rgba(212,175,55,0.15)';
            btn.onclick = () => {
                overlay.remove();
                this.send({ type: 'bid', callType: opt.type, suit: opt.suit, priority: opt.priority });
            };
            box.appendChild(btn);
        });

        const cancelBtn = document.createElement('button');
        cancelBtn.style.cssText = 'display:block;width:100%;padding:8px 16px;background:transparent;border:1px solid #555;border-radius:8px;color:#888;font-size:13px;cursor:pointer;margin-top:4px;';
        cancelBtn.textContent = '取消';
        cancelBtn.onclick = () => overlay.remove();
        box.appendChild(cancelBtn);

        overlay.appendChild(box);
        document.body.appendChild(overlay);
    }

    // ==================== 房间加入 UI ====================

    _initRoomJoinUI() {
        const joinBtn = document.getElementById('join-room-btn');
        const input = document.getElementById('room-id-input');

        joinBtn.onclick = () => {
            const roomId = input.value.trim();
            if (!roomId) { this._showRoomStatus('请输入房间号'); return; }
            joinBtn.disabled = true;
            this.connect(roomId);
        };

        input.addEventListener('keydown', (e) => {
            if (e.key === 'Enter') joinBtn.click();
        });

        // 台词按钮
        const sloganBtn = document.getElementById('slogan-btn');
        if (sloganBtn) sloganBtn.onclick = () => this._sendMySlogan();

        // 初始化角色选择
        this._initCharacterUI();
    }

    _initCharacterUI() {
        // 角色选择界面内容（动态生成，因为 HTML 里是空的）
        const charSel = document.getElementById('character-selection');
        charSel.innerHTML = `
            <div class="modal-content">
                <h2>选择你的角色</h2>
                <p class="subtitle">寝室六人组，选择你的身份！</p>
                <div id="character-grid">
                    ${['大轾','山子','宇子','子良','来子','志洋'].map(name => `
                    <div class="character-card" data-character="${name}">
                        <div class="character-avatar">
                            <img src="assets/characters/${name}.jpg" alt="${name}" onerror="this.style.display='none'" />
                        </div>
                        <div class="character-name">${name}</div>
                        <div class="character-status">可选</div>
                    </div>`).join('')}
                </div>
                <div id="room-player-list" style="color:#7ec8e3;font-size:13px;margin:10px 0;"></div>
                <button id="confirm-character" class="btn btn-gold" disabled>确认选择</button>
            </div>
        `;

        let selectedChar = null;

        charSel.querySelectorAll('.character-card').forEach(card => {
            card.addEventListener('click', () => {
                const char = card.dataset.character;
                if (card.classList.contains('taken')) return;
                charSel.querySelectorAll('.character-card').forEach(c => c.classList.remove('selected'));
                card.classList.add('selected');
                selectedChar = char;
                document.getElementById('confirm-character').disabled = false;
            });
        });

        document.getElementById('confirm-character').addEventListener('click', () => {
            if (!selectedChar) return;
            this.send({ type: 'selectChar', character: selectedChar });
            document.getElementById('confirm-character').disabled = true;

            // 等待4人选好后显示开始按钮
            this._waitForGameStart();
        });
    }

    _initRejoinUI(msg) {
        // 游戏进行中重连：只能认领自己原来的离线席位
        const charSel = document.getElementById('character-selection');
        const offlineChars = msg.offlineCharacters || [];
        const allChars = msg.playerCharacters || [];

        charSel.innerHTML = `
            <div class="modal-content">
                <h2>游戏进行中</h2>
                <p class="subtitle">请认领你原来的角色重新加入</p>
                <div id="character-grid">
                    ${allChars.map(name => {
                        const isOffline = offlineChars.includes(name);
                        return `
                        <div class="character-card ${isOffline ? '' : 'taken'}" data-character="${name}">
                            <div class="character-avatar">
                                <img src="assets/characters/${name}.jpg" alt="${name}" onerror="this.style.display='none'" />
                            </div>
                            <div class="character-name">${name}</div>
                            <div class="character-status">${isOffline ? '断线中' : '在线'}</div>
                        </div>`;
                    }).join('')}
                </div>
                <div id="room-player-list" style="color:#7ec8e3;font-size:13px;margin:10px 0;">
                    点击你的角色重新加入游戏
                </div>
                <button id="confirm-character" class="btn btn-gold" disabled>确认加入</button>
            </div>
        `;

        let selectedChar = null;
        charSel.querySelectorAll('.character-card').forEach(card => {
            card.addEventListener('click', () => {
                if (card.classList.contains('taken')) return;
                charSel.querySelectorAll('.character-card').forEach(c => c.classList.remove('selected'));
                card.classList.add('selected');
                selectedChar = card.dataset.character;
                document.getElementById('confirm-character').disabled = false;
            });
        });

        document.getElementById('confirm-character').addEventListener('click', () => {
            if (!selectedChar) return;
            this.send({ type: 'selectChar', character: selectedChar });
            document.getElementById('confirm-character').disabled = true;
        });
    }

    _waitForGameStart() {
        // 在角色选择界面底部加"开始游戏"按钮（仅玩家0可见）
        const charSel = document.getElementById('character-selection');
        if (document.getElementById('start-game-char')) return;

        const startBtn = document.createElement('button');
        startBtn.id = 'start-game-char';
        startBtn.className = 'btn btn-gold';
        startBtn.textContent = '开始游戏（需4人就绪）';
        startBtn.style.marginTop = '12px';
        startBtn.onclick = () => this.send({ type: 'startGame' });
        charSel.querySelector('.modal-content').appendChild(startBtn);
    }

    _updateTakenChars(takenChars) {
        document.querySelectorAll('.character-card').forEach(card => {
            const char = card.dataset.character;
            const statusEl = card.querySelector('.character-status');
            if (takenChars.includes(char)) {
                card.classList.add('taken');
                if (statusEl) statusEl.textContent = '已选';
            } else {
                card.classList.remove('taken');
                if (statusEl) statusEl.textContent = '可选';
            }
        });
    }

    // ==================== 工具 ====================

    _showRoomStatus(msg) {
        const el = document.getElementById('room-status');
        if (el) el.textContent = msg;
    }

    _showError(msg) {
        // 简单 toast 提示
        const toast = document.createElement('div');
        toast.style.cssText = 'position:fixed;bottom:80px;left:50%;transform:translateX(-50%);background:#c0392b;color:white;padding:10px 20px;border-radius:8px;z-index:9999;font-size:14px;';
        toast.textContent = msg;
        document.body.appendChild(toast);
        setTimeout(() => toast.remove(), 3000);
    }

    _logMessage(msg) {
        let log = document.getElementById('game-log');
        if (!log) {
            log = document.createElement('div');
            log.id = 'game-log';
            log.style.cssText = 'position:fixed;top:10px;left:10px;width:260px;max-height:120px;overflow-y:auto;background:rgba(0,0,0,0.78);color:#aaa;font-size:11px;padding:6px 10px;z-index:50;border-radius:8px;border:1px solid rgba(255,255,255,0.12);';
            document.body.appendChild(log);
        }
        const line = document.createElement('div');
        line.textContent = `[${new Date().toLocaleTimeString()}] ${msg}`;
        log.appendChild(line);
        log.scrollTop = log.scrollHeight;
    }

    _setConnStatus(state, text) {
        const el = document.getElementById('conn-status');
        if (!el) return;
        el.textContent = text;
        el.className = `conn-status conn-${state}`;
    }
}

// 启动
window.addEventListener('DOMContentLoaded', () => {
    window.gameClient = new GameClient();
});
