// 双升游戏客户端 - 消息处理

Object.assign(GameClient.prototype, {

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
    },

    _onRoomJoined(msg) {
        document.getElementById('room-join').classList.add('hidden');
        const charSel = document.getElementById('character-selection');
        charSel.classList.remove('hidden');

        if (msg.phase === 'playing' || msg.phase === 'gameOver') {
            this._initRejoinUI(msg);
        } else {
            this._showRoomStatus(`已加入房间 ${msg.roomId}，当前 ${msg.playerCount} 人`);
            this._updateTakenChars(msg.takenCharacters);
        }

        if (msg.paused) {
            const charSel = document.getElementById('character-selection');
            if (!charSel || charSel.classList.contains('hidden')) {
                this._showPauseOverlay(msg.offlineCharacters || []);
            }
        }
    },

    _onRoomInfo(msg) {
        this._showRoomStatus(`房间人数：${msg.playerCount}`);
        this._updateTakenChars(msg.takenCharacters);
    },

    _onCharSelected(msg) {
        this._updateTakenChars(msg.takenCharacters);
        const statusEl = document.getElementById('room-player-list');
        if (statusEl) {
            statusEl.textContent = `已选角色：${msg.playerCharacters.join('、')}（${msg.playerCharacters.length}/4）`;
        }
    },

    _onPlayerLeft(msg) {
        this._updateTakenChars(msg.takenCharacters || []);
        this._logMessage(`${msg.character || '玩家'} 离开了房间`);
    },

    _onPlayerRejoined(msg) {
        this._logMessage(`${msg.character} 回来了${msg.paused ? '，还有人未回来' : '，游戏继续！'}`);
        if (!msg.paused) this._hidePauseOverlay();
    },

    _onGamePaused(msg) {
        this._logMessage(`${msg.character} 断线，游戏暂停中...`);
        this._showPauseOverlay(msg.offlineCharacters || []);
    },

    _onGameResumed(msg) {
        this._logMessage('所有玩家已回来，游戏继续！');
        this._hidePauseOverlay();
    },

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
    },

    _hidePauseOverlay() {
        const overlay = document.getElementById('pause-overlay');
        if (overlay) overlay.remove();
    },

    _onGameStarted(msg) {
        document.getElementById('character-selection').classList.add('hidden');
        document.getElementById('game-area').classList.remove('hidden');
        this._logMessage('游戏开始！');
    },

    _onStateUpdate(msg) {
        this.state = msg;
        this.logic.trumpSuit = msg.trumpSuit;
        this.logic.trumpSuitDetermined = msg.trumpSuitDetermined;
        this.logic.levelCard = msg.levelCard;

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
    },

    _onEvent(msg) {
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
                break;
            case 'roundResult':
                this._logMessage(`本轮获胜：${msg.winnerName}，得分：${msg.score}`);
                this._renderPlayedArea(msg.playedCards);
                break;
        }
    },

    _onGameOver(msg) {
        this._logMessage(`游戏结束！队伍1：${msg.team1Score}分，队伍2：${msg.team2Score}分`);
        this._logMessage(`下一局级别：${msg.newLevel}`);

        if (msg.slogans && msg.slogans.length > 0) {
            setTimeout(() => this._showSloganBubble(msg.slogans[0].playerId, msg.slogans[0].slogan), 500);
            if (msg.slogans[1]) {
                setTimeout(() => this._showSloganBubble(msg.slogans[1].playerId, msg.slogans[1].slogan), 3800);
            }
        }
    },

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
    },

    _sendMySlogan() {
        const myChar = this.state?.playerCharacters?.[this.state.myPlayerId];
        const slogan = this.slogans[myChar];
        if (!slogan || !this.ws) return;
        this.ws.send(JSON.stringify({ type: 'sendSlogan', slogan }));
    },

});
