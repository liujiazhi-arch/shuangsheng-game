// 双升游戏客户端 - 渲染

Object.assign(GameClient.prototype, {

    _render() {
        if (!this.state) return;
        const s = this.state;

        document.getElementById('level').textContent = s.levelCard || '3';
        document.getElementById('trump-suit').textContent = s.trumpSuitDetermined
            ? (s.trumpSuit || '无主花色') : '未定';
        if (s.playerCharacters && s.myPlayerId !== null) {
            document.getElementById('current-character').textContent =
                s.playerCharacters[s.myPlayerId] || '观战';
        }

        this._updatePlayerNames(s);
        this._renderMyHand(s.myHand || []);

        for (let i = 0; i < 4; i++) {
            if (i !== s.myPlayerId) {
                this._renderOtherPlayer(i, s.handCounts[i] || 0, s);
            }
        }

        if (s.currentRound && s.currentRound.length > 0) {
            this._renderCurrentRound(s.currentRound, s.playerCharacters);
        }

        this._updateButtons(s);
        this._updateScoreboard(s);
    },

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
            const avatarEl = playerEl.querySelector('.player-avatar');
            if (avatarEl && chars[i] && !avatarEl.querySelector('img')) {
                avatarEl.innerHTML = `<img src="assets/characters/${chars[i]}.jpg" alt="${chars[i]}" onerror="this.style.display='none'" />`;
            }
        }
    },

    _renderMyHand(hand) {
        const container = document.getElementById('player1-cards');
        container.innerHTML = '';
        const fragment = document.createDocumentFragment();
        hand.forEach(card => {
            const cardEl = this._buildCardEl(card, true);
            fragment.appendChild(cardEl);
        });
        container.appendChild(fragment);
    },

    _renderOtherPlayer(playerIndex, count, s) {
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
    },

    _buildCardEl(card, clickable) {
        const cardEl = document.createElement('div');
        cardEl.className = 'card';

        if (card.suit === '♥' || card.suit === '♦' || card.rank === 'big') {
            cardEl.classList.add('red');
        } else {
            cardEl.classList.add('black');
        }

        cardEl.innerHTML = this._buildCardHTML(card);

        if (this.selectedCards.find(c => c.id === card.id)) {
            cardEl.classList.add('selected');
        }

        if (clickable) {
            cardEl.addEventListener('click', () => this._selectCard(cardEl, card));
        }

        return cardEl;
    },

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
    },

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
    },

    _renderPlayedArea(playedCards) {
        if (!playedCards) return;
        const chars = this.state ? this.state.playerCharacters : [];
        this._renderCurrentRound(playedCards, chars);
        setTimeout(() => {
            const container = document.getElementById('played-cards');
            if (container) container.innerHTML = '';
        }, 3000);
    },

    _updateButtons(s) {
        const startBtn = document.getElementById('start-game');
        const playBtn = document.getElementById('play-cards');

        if (s.isSpectator) {
            if (startBtn) startBtn.style.display = 'none';
            if (playBtn) playBtn.style.display = 'none';
            return;
        }

        if (startBtn) {
            const showStart = s.phase === 'characterSelect' || (s.phase === 'waiting' && !s.biddingPhase);
            startBtn.style.display = (showStart && s.myPlayerId === 0) ? '' : 'none';
        }

        if (!playBtn) return;

        if (s.biddingPhase) {
            playBtn.style.display = 'none';
            this._ensureBidUI(s);
            return;
        }

        if (s.buryPhase && s.myPlayerId === s.dealer) {
            playBtn.style.display = '';
            playBtn.textContent = `确认埋底（${this.selectedCards.length}/8）`;
            playBtn.disabled = this.selectedCards.length !== 8;
            playBtn.onclick = () => this._confirmBury();
            return;
        }

        if (!s.biddingPhase && !s.buryPhase) {
            const isMyTurn = s.currentPlayer === s.myPlayerId;
            playBtn.style.display = '';
            playBtn.textContent = '出牌';
            playBtn.disabled = !isMyTurn || this.selectedCards.length === 0;
            playBtn.onclick = () => this._playCards();
        }
    },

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
    },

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
    },

});
