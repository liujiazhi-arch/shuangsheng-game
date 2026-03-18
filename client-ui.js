// 双升游戏客户端 - 房间/角色 UI

Object.assign(GameClient.prototype, {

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

        const sloganBtn = document.getElementById('slogan-btn');
        if (sloganBtn) sloganBtn.onclick = () => this._sendMySlogan();

        this._initCharacterUI();
    },

    _initCharacterUI() {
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
            this._waitForGameStart();
        });
    },

    _initRejoinUI(msg) {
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
    },

    _waitForGameStart() {
        const charSel = document.getElementById('character-selection');
        if (document.getElementById('start-game-char')) return;

        const startBtn = document.createElement('button');
        startBtn.id = 'start-game-char';
        startBtn.className = 'btn btn-gold';
        startBtn.textContent = '开始游戏（需4人就绪）';
        startBtn.style.marginTop = '12px';
        startBtn.onclick = () => this.send({ type: 'startGame' });
        charSel.querySelector('.modal-content').appendChild(startBtn);
    },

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
    },

});
