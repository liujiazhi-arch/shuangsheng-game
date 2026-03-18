// 双升游戏逻辑 - 完整版

class ShuangshengGame {
    constructor() {
        this.suits = ['♠', '♥', '♣', '♦'];
        this.ranks = ['2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K', 'A'];
        this.deck = [];
        this.players = [[], [], [], []];
        this.selectedCards = [];

        // 游戏状态
        this.currentPlayer = 0;
        this.dealer = 0; // 庄家
        this.currentLevel = ['3', '3']; // [队伍1级别, 队伍2级别] - 从3开始打
        this.trumpSuit = null; // 主花色（null 仅表示“无主花色”时使用；未定用 trumpSuitDetermined=false 区分）
        this.trumpSuitDetermined = false; // 主花色是否已确定（未定 vs 无主）
        this.levelCard = '3'; // 当前级牌 - 从3开始
        this.bottomCards = []; // 底牌
        this.buryPhase = false; // 是否处于埋底阶段（允许选8张）
        this.reversalBuryPhase = false; // 是否处于反庄重埋底阶段

        // 反庄（对王）相关：埋底后、首轮出牌前允许反庄
        this.reversalPhase = false;
        this.reversalPlayer = null;
        this.reversalType = null; // 'pairBig' | 'pairSmall'

        // 叫牌 / 抢庄相关（第一轮）：
        // - 先发完牌，大家看自己手牌后决定是否亮牌
        // - 先亮“王+级牌”的人成为庄家并立刻看底牌、埋底
        // - 埋底后允许更高优先级反庄（新庄家从当前底牌里接牌再埋底）
        this.trumpCaller = null; // 当前庄家（抢庄成功的玩家）
        this.trumpCallType = null; // 'pairBig' | 'pairSmall' | 'jokerPairLevel' | 'jokerSingleLevel'
        this.trumpCallPriority = 0; // 数值越大优先级越高
        this.biddingPhase = false;
        this.dealtCards = 0; // 已发牌数
        this.passes = new Set(); // 叫牌阶段已放弃叫牌的玩家（AI用）

        // 当前轮次
        this.currentRound = [];
        this.currentRoundSuit = null; // 'trump' | '♠' | '♥' | '♣' | '♦'
        this.trickLeader = 0; // 本墩领出者（庄家先出；下一墩由赢墩者领出）
        this.roundWinner = null;

        // 分数
        this.team1Score = 0; // 队伍1（玩家0和2）
        this.team2Score = 0; // 队伍2（玩家1和3）

        // 角色系统
        this.selectedCharacter = null;
        this.takenCharacters = new Set();
        this.characters = ['大轾', '山子', '宇子', '子良', '来子', '志洋'];
        this.playerCharacters = [];
        this.spectatorCharacters = [];
        this.isSpectator = false;

        // 角色口号
        this.characterSlogans = {
            '山子': '我可是铁人',
            '来子': '骑五个自行车都她妈有故障',
            '子良': '没事兄弟们不用担心上体育课了，我得水痘了',
            '宇子': '杨鸣，老师',
            '志洋': '我想吃泥炉烤肉',
            '大轾': 'I am back'
        };

        this.init();
    }

    init() {
        this.initCharacterSelection();
        this.initInfoPanel();
    }

    initInfoPanel() {
        // 在 play-area 顶部放一个“信息面板”，用来显示得分/日志，避免频繁 alert 打断。
        const playArea = document.getElementById('play-area');
        if (!playArea) return;

        if (!document.getElementById('info-panel')) {
            const panel = document.createElement('div');
            panel.id = 'info-panel';
            panel.style.cssText = 'width:100%; max-width:520px; background:rgba(0,0,0,0.35); border-radius:12px; padding:12px 14px; border:1px solid rgba(212,175,55,0.2);';

            const scoreboard = document.createElement('div');
            scoreboard.id = 'scoreboard';
            scoreboard.style.cssText = 'display:flex; justify-content:space-between; gap:12px; font-weight:bold; color:#e8d48b; margin-bottom:8px;';

            const log = document.createElement('div');
            log.id = 'game-log';
            log.style.cssText = 'font-size:14px; color:#b0b0b0; line-height:1.4; max-height:110px; overflow:auto; border-top:1px solid rgba(255,255,255,0.1); padding-top:8px;';

            panel.appendChild(scoreboard);
            panel.appendChild(log);
            playArea.insertBefore(panel, playArea.firstChild);
        }

        this.updateScoreboard();
    }

    updateScoreboard() {
        const el = document.getElementById('scoreboard');
        if (!el) return;

        el.innerHTML = `
            <div>队伍1（P1/P3）：${this.team1Score} 分</div>
            <div>队伍2（P2/P4）：${this.team2Score} 分</div>
        `;
    }

    logMessage(message) {
        const log = document.getElementById('game-log');
        if (!log) return;

        const row = document.createElement('div');
        row.textContent = message;
        log.insertBefore(row, log.firstChild);
    }

    updatePlayedArea() {
        const playedArea = document.getElementById('played-cards');
        if (!playedArea) return;

        // 按玩家索引显示本墩已出的牌
        const byPlayer = new Map(this.currentRound.map(p => [p.player, p.cards]));
        playedArea.innerHTML = '';

        for (let playerIndex = 0; playerIndex < 4; playerIndex++) {
            const wrap = document.createElement('div');
            wrap.style.cssText = 'display:flex; flex-direction:column; align-items:center; gap:4px; margin:0 4px;';

            const name = document.createElement('div');
            name.style.cssText = 'font-size:11px; color:#e8d48b; font-weight:bold;';
            name.textContent = this.playerCharacters[playerIndex] || `玩家${playerIndex + 1}`;

            const cardsRow = document.createElement('div');
            cardsRow.style.cssText = 'display:flex; gap:4px; min-height:60px; align-items:center;';

            const cards = byPlayer.get(playerIndex) || [];
            cards.forEach(card => {
                const cardEl = document.createElement('div');
                cardEl.className = 'card';
                cardEl.style.transform = 'none';
                cardEl.style.cursor = 'default';

                if (card.suit === '♥' || card.suit === '♦') {
                    cardEl.classList.add('red');
                } else if (card.rank === 'big') {
                    cardEl.classList.add('red');
                } else {
                    cardEl.classList.add('black');
                }

                cardEl.innerHTML = this.buildCardHTML(card);
                cardsRow.appendChild(cardEl);
            });

            wrap.appendChild(name);
            wrap.appendChild(cardsRow);
            playedArea.appendChild(wrap);
        }
    }

    // ==================== 角色选择系统 ====================

    initCharacterSelection() {
        const characterCards = document.querySelectorAll('.character-card');
        const confirmBtn = document.getElementById('confirm-character');

        characterCards.forEach(card => {
            card.addEventListener('click', () => {
                const character = card.dataset.character;
                if (this.takenCharacters.has(character)) {
                    alert('这个角色已经被其他玩家选择了！');
                    return;
                }
                characterCards.forEach(c => c.classList.remove('selected'));
                card.classList.add('selected');
                this.selectedCharacter = character;
                confirmBtn.disabled = false;
            });
        });

        confirmBtn.addEventListener('click', () => {
            if (this.selectedCharacter) {
                this.confirmCharacter();
            }
        });
    }

    confirmCharacter() {
        this.takenCharacters.add(this.selectedCharacter);

        if (this.playerCharacters.length < 4) {
            this.playerCharacters.push(this.selectedCharacter);
            this.isSpectator = false;
            document.getElementById('current-character').textContent = `${this.selectedCharacter} (玩家${this.playerCharacters.length})`;
            document.getElementById('character-selection').style.display = 'none';
            document.getElementById('game-area').classList.remove('hidden');

            document.getElementById('start-game').addEventListener('click', () => this.startGame());
            document.getElementById('play-cards').onclick = () => this.playSelectedCards();

            const playerIndex = this.playerCharacters.length - 1;
            // 更新玩家名称和头像
            this.updatePlayerDisplay(playerIndex);

            if (this.playerCharacters.length < 4) {
                alert(`${this.selectedCharacter} 加入游戏！当前 ${this.playerCharacters.length}/4 人，还需要 ${4 - this.playerCharacters.length} 人`);
            } else {
                alert(`${this.selectedCharacter} 加入游戏！4位玩家已集齐，可以开始游戏了！`);
            }
        } else {
            this.spectatorCharacters.push(this.selectedCharacter);
            this.isSpectator = true;
            document.getElementById('current-character').textContent = `${this.selectedCharacter} (观战者)`;
            document.getElementById('character-selection').style.display = 'none';
            document.getElementById('game-area').classList.remove('hidden');
            document.getElementById('start-game').style.display = 'none';
            document.getElementById('play-cards').style.display = 'none';

            const playArea = document.getElementById('play-area');
            const spectatorTip = document.createElement('div');
            spectatorTip.id = 'spectator-tip';
            spectatorTip.style.cssText = 'background: rgba(212,175,55,0.15); padding: 15px; border-radius: 10px; color: #d4af37; font-weight: bold; text-align: center; border: 1px solid rgba(212,175,55,0.3);';
            spectatorTip.textContent = '👀 你是观战者，只能观看游戏，不能参与操作';
            playArea.insertBefore(spectatorTip, playArea.firstChild);

            alert(`${this.selectedCharacter} 进入观战模式！游戏已满4人，你可以观看他们的对局。`);
        }
    }

    // 更新游戏界面中玩家的名称和头像
    updatePlayerDisplay(playerIndex) {
        // 玩家位置映射：0=bottom, 1=left, 2=top, 3=right
        const posMap = ['bottom', 'left', 'top', 'right'];
        const pos = posMap[playerIndex];
        const character = this.playerCharacters[playerIndex];

        const playerEl = document.querySelector(`.player-${pos}`);
        if (!playerEl) return;

        const nameEl = playerEl.querySelector('.player-name');
        if (nameEl) nameEl.textContent = character;

        const avatarEl = document.getElementById(`avatar-player${playerIndex + 1}`);
        if (avatarEl && !avatarEl.querySelector('img')) {
            const img = document.createElement('img');
            img.src = `assets/characters/${character}.jpg`;
            img.alt = character;
            avatarEl.appendChild(img);
        }
    }

    // ==================== 牌组管理 ====================

    createDeck() {
        this.deck = [];
        for (let i = 0; i < 2; i++) {
            for (let suit of this.suits) {
                for (let rank of this.ranks) {
                    this.deck.push({ suit, rank, id: `${suit}${rank}-${i}`, deckIndex: i });
                }
            }
            this.deck.push({ suit: 'joker', rank: 'small', id: `small-joker-${i}`, deckIndex: i });
            this.deck.push({ suit: 'joker', rank: 'big', id: `big-joker-${i}`, deckIndex: i });
        }
    }

    shuffle() {
        for (let i = this.deck.length - 1; i > 0; i--) {
            const j = Math.floor(Math.random() * (i + 1));
            [this.deck[i], this.deck[j]] = [this.deck[j], this.deck[i]];
        }
    }

    deal() {
        this.players = [[], [], [], []];
        this.dealtCards = 0;

        // 叫牌阶段（第一轮）：先让所有人看到手牌，再自己决定是否亮“王+级牌”
        // 这里不在发牌过程中弹窗提示。
        const dealInterval = setInterval(() => {
            if (this.dealtCards >= 100) {
                clearInterval(dealInterval);

                // 底牌（暂时任何人不可见；只有“当前庄家”才能拿起看并埋底）
                this.bottomCards = this.deck.slice(100, 108);

                // 排序并渲染
                this.players.forEach(hand => this.sortHand(hand));
                this.renderHand(0);
                for (let i = 1; i < 4; i++) {
                    this.renderOtherPlayers(i);
                }

                // 发牌完毕，进入“亮牌抢庄/反庄”流程
                this.startBiddingPhase();
                return;
            }

            const playerIndex = this.dealtCards % 4;
            this.players[playerIndex].push(this.deck[this.dealtCards]);
            this.dealtCards++;
        }, 20);
    }

    // ==================== 叫牌 / 抢庄系统（第一轮） ====================

    startBiddingPhase() {
        this.biddingPhase = true;
        this.trumpCaller = null;
        this.trumpCallType = null;
        this.trumpCallPriority = 0;

        // 叫牌阶段：先看牌，再自行决定是否亮牌
        const startBtn = document.getElementById('start-game');
        if (startBtn) startBtn.style.display = 'none';

        const playBtn = document.getElementById('play-cards');
        if (playBtn) playBtn.disabled = true;

        const playArea = document.getElementById('play-area');
        if (!playArea) return;

        // 清理旧的叫牌UI
        const oldBidUI = document.getElementById('bidding-ui');
        if (oldBidUI) oldBidUI.remove();

        const bidUI = document.createElement('div');
        bidUI.id = 'bidding-ui';
        bidUI.style.cssText = 'display:flex; flex-direction:column; gap:10px; align-items:center;';

        const tip = document.createElement('div');
        tip.style.cssText = 'background:rgba(100,180,255,0.12); padding:12px 16px; border-radius:10px; color:#7ec8e3; font-weight:bold; text-align:center; border:1px solid rgba(100,180,255,0.2);';
        tip.textContent = `叫牌阶段：大家先看手牌。如你有「王+${this.levelCard}」可亮牌抢庄（${this.levelCard} 花色定主）。`;

        const btnRow = document.createElement('div');
        btnRow.style.cssText = 'display:flex; gap:12px;';

        const callBtn = document.createElement('button');
        callBtn.className = 'btn btn-gold';
        callBtn.id = 'call-bid';
        callBtn.textContent = '亮牌抢庄';
        callBtn.onclick = () => {
            this.checkForTrumpCall();
            if (this.trumpCaller !== null) {
                this.onDealerDetermined();
            }
        };

        const passBtn = document.createElement('button');
        passBtn.className = 'btn btn-gold';
        passBtn.id = 'pass-bid';
        passBtn.textContent = '暂不叫';
        passBtn.onclick = () => {
            alert('你选择暂不叫。若无人抢庄，将默认玩家1坐庄（主花色可能未定）。');
        };

        btnRow.appendChild(callBtn);
        btnRow.appendChild(passBtn);

        bidUI.appendChild(tip);
        bidUI.appendChild(btnRow);

        playArea.insertBefore(bidUI, playArea.firstChild);

        // TODO: 反庄/AI叫牌后续在此阶段加入
    }

    onDealerDetermined() {
        this.biddingPhase = false;
        this.dealer = this.trumpCaller;

        // 庄家一叫就能看底牌
        if (this.dealer === 0) {
            this.showBottomCards();
            return;
        }

        // AI当庄：自动拿底并随机埋8张
        this.bottomCards.forEach(card => this.players[this.dealer].push(card));
        this.sortHand(this.players[this.dealer]);

        const hand = this.players[this.dealer];
        const bury = hand.splice(hand.length - 8, 8);
        this.bottomCards = bury;

        this.finishDealing();
    }


    checkForTrumpCall() {
        // 只检查玩家1（人类玩家）
        const hand = this.players[0];

        // 必须有本轮级牌 + 至少一张王
        const levelCards = hand.filter(c => c.rank === this.levelCard);
        const jokers = hand.filter(c => c.suit === 'joker');
        if (levelCards.length === 0 || jokers.length === 0) {
            alert(`你需要同时拥有「王 + ${this.levelCard}」才能亮牌抢庄。`);
            return;
        }

        const smallJokerCount = jokers.filter(c => c.rank === 'small').length;
        const bigJokerCount = jokers.filter(c => c.rank === 'big').length;

        // 收集所有有效选项
        const options = [];
        if (bigJokerCount >= 2) {
            options.push({ type: 'pairBig', priority: 4, label: '对大王', suit: null });
        }
        if (smallJokerCount >= 2) {
            options.push({ type: 'pairSmall', priority: 3, label: '对小王', suit: null });
        }
        // 对每种花色的级牌分别检查
        const suitGroups = {};
        levelCards.forEach(c => {
            suitGroups[c.suit] = (suitGroups[c.suit] || 0) + 1;
        });
        Object.entries(suitGroups).forEach(([suit, count]) => {
            if (count >= 2) {
                options.push({ type: 'jokerPairLevel', priority: 2, label: `王+一对${suit}${this.levelCard}`, suit });
            }
            options.push({ type: 'jokerSingleLevel', priority: 1, label: `王+${suit}${this.levelCard}`, suit });
        });

        // 过滤掉优先级不够的选项
        const valid = options.filter(o => o.priority > this.trumpCallPriority);
        if (valid.length === 0) {
            alert(`你的牌型优先级不够，无法抢庄/反庄。`);
            return;
        }

        if (valid.length === 1) {
            this._applyBidChoice(valid[0]);
        } else {
            this._showBidChoiceModal(valid);
        }
    }

    _showBidChoiceModal(options) {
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
            const trumpText = opt.suit ? opt.suit : '无主花色';
            btn.textContent = `${opt.label}（主花色：${trumpText}）`;
            btn.onmouseover = () => btn.style.background = 'rgba(212,175,55,0.35)';
            btn.onmouseout = () => btn.style.background = 'rgba(212,175,55,0.15)';
            btn.onclick = () => {
                overlay.remove();
                this._applyBidChoice(opt);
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

    _applyBidChoice(opt) {
        const trumpText = opt.suit ? opt.suit : '无主花色';
        if (!confirm(`确认亮牌：${opt.label}，主花色：${trumpText}，并抢庄/反庄？`)) return;
        this.callTrump(0, opt.suit, opt.type, opt.priority);
    }

    callTrump(playerIndex, suit, type, priority) {
        this.trumpCaller = playerIndex;
        // 对王规则：本轮没有“主花色”，只有：王、2、级牌是主牌
        if (type === 'pairBig' || type === 'pairSmall') {
            // 对王不需要级牌花色来定主花色
            this.trumpSuit = null;
            this.trumpSuitDetermined = true;
        } else {
            this.trumpSuit = suit;
            this.trumpSuitDetermined = true;
        }
        this.trumpCallType = type;
        this.trumpCallPriority = priority;

        // UI 同步（若此时界面已显示）
        const trumpSuitEl = document.getElementById('trump-suit');
        if (trumpSuitEl) {
            trumpSuitEl.textContent = this.trumpSuitDetermined
                ? (this.trumpSuit || '无主花色')
                : '未定';
        }

        const typeText = type === 'pairBig'
            ? '对大王'
            : type === 'pairSmall'
                ? '对小王'
                : type === 'jokerPairLevel'
                    ? `王+一对${suit}${this.levelCard}`
                    : type === 'jokerSingleLevel'
                        ? `王+${suit}${this.levelCard}`
                        : '亮牌';

        const trumpText = this.trumpSuitDetermined
            ? (this.trumpSuit || '无主花色')
            : '未定';
        alert(`${this.playerCharacters[playerIndex] || '你'} 亮牌抢庄成功！（${typeText}，主花色：${trumpText}）`);
    }

    // ==================== 埋底系统 ====================

    showBottomCards() {
        this.buryPhase = true;
        this.selectedCards = [];

        // 将底牌加入手牌
        this.bottomCards.forEach(card => {
            this.players[0].push(card);
        });

        this.sortHand(this.players[0]);
        this.renderHand(0);

        // 清理叫牌UI
        const bidUI = document.getElementById('bidding-ui');
        if (bidUI) bidUI.remove();

        // 显示埋底提示
        const playArea = document.getElementById('play-area');
        const buryTip = document.createElement('div');
        buryTip.id = 'bury-tip';
        buryTip.style.cssText = 'background: rgba(212,175,55,0.15); padding: 15px 20px; border-radius: 10px; color: #d4af37; font-weight: bold; text-align: center; margin-bottom: 10px; font-size: 16px; border: 1px solid rgba(212,175,55,0.3);';
        buryTip.innerHTML = `你是庄家！请从手牌中选择 <span style="color:#c0392b; font-size:20px;">8</span> 张牌埋底（已选 <span id="bury-count">0</span>/8）`;
        playArea.insertBefore(buryTip, playArea.firstChild);

        // 显示确认埋底按钮
        const playBtn = document.getElementById('play-cards');
        playBtn.textContent = '确认埋底（0/8）';
        playBtn.disabled = false;
        playBtn.style.display = '';
        playBtn.onclick = () => this.confirmBury();
    }

    confirmBury() {
        if (this.selectedCards.length !== 8) {
            alert(`请选择8张牌埋底（当前选择了${this.selectedCards.length}张）`);
            return;
        }

        // 检查是否埋了分牌（5/10/K）
        let buryScore = 0;
        this.selectedCards.forEach(card => {
            if (card.rank === '5') buryScore += 5;
            if (card.rank === '10' || card.rank === 'K') buryScore += 10;
        });

        // 不再用 confirm 打断，只在页面上提示埋底分数
        this.logMessage(`埋底：${buryScore}分`);

        // 埋底
        this.bottomCards = [...this.selectedCards];
        this.selectedCards.forEach(card => {
            const index = this.players[0].findIndex(c => c.id === card.id);
            if (index > -1) {
                this.players[0].splice(index, 1);
            }
        });

        this.selectedCards = [];
        this.buryPhase = false;

        // 移除提示
        const buryTip = document.getElementById('bury-tip');
        if (buryTip) buryTip.remove();

        // 隐藏出牌按钮，等 finishDealing 决定何时显示
        const playBtn = document.getElementById('play-cards');
        playBtn.textContent = '出牌';
        playBtn.disabled = true;
        playBtn.onclick = () => this.playSelectedCards();

        this.finishDealing();
    }

    finishDealing() {
        // 更新界面
        document.getElementById('level').textContent = this.levelCard;
        document.getElementById('trump-suit').textContent = this.trumpSuitDetermined
            ? (this.trumpSuit || '无主花色')
            : '未定';

        // 渲染所有玩家手牌
        this.renderHand(0);
        for (let i = 1; i < 4; i++) {
            this.renderOtherPlayers(i);
        }

        document.getElementById('start-game').style.display = 'none';

        // 反庄阶段隐藏出牌按钮
        const playBtn = document.getElementById('play-cards');
        playBtn.textContent = '出牌';
        playBtn.disabled = true;
        playBtn.onclick = () => this.playSelectedCards();

        // 首墩庄家先出
        this.trickLeader = this.dealer;

        // 进入反庄窗口：庄家已埋底，但首轮还未开始
        this.reversalPhase = true;
        this.reversalPlayer = null;
        this.reversalType = null;

        this.maybeShowReversalUI();

        const trumpText = this.trumpSuitDetermined
            ? (this.trumpSuit || '无主花色')
            : '未定';
        alert(`游戏开始！当前打${this.levelCard}，主花色：${trumpText}\n庄家：${this.playerCharacters[this.dealer]}`);
    }

    // ==================== 反庄（对王）系统：埋底后、首轮出牌前 ====================

    maybeShowReversalUI() {
        // 已开始出牌则不可反庄
        if (!this.reversalPhase || this.currentRound.length > 0) return;

        const playArea = document.getElementById('play-area');
        if (!playArea) return;

        // 清理旧 UI
        const old = document.getElementById('reversal-ui');
        if (old) old.remove();

        const ui = document.createElement('div');
        ui.id = 'reversal-ui';
        ui.style.cssText = 'display:flex; flex-direction:column; gap:10px; align-items:center; margin-bottom:10px;';

        const tip = document.createElement('div');
        tip.style.cssText = 'background:rgba(255,80,80,0.12); padding:12px 16px; border-radius:10px; color:#ff8a8a; font-weight:bold; text-align:center; border:1px solid rgba(255,80,80,0.2);';
        tip.textContent = '反庄阶段：可用「对王（两大王/两小王）」或「单王+一对同花色级牌」反庄。反庄成功后反庄者接底重新埋底；若为对王则本轮无主花色。';

        const btnRow = document.createElement('div');
        btnRow.style.cssText = 'display:flex; gap:12px;';

        const reverseBtn = document.createElement('button');
        reverseBtn.className = 'btn btn-gold';
        reverseBtn.textContent = '亮牌反庄';
        reverseBtn.onclick = () => this.tryHumanReversal();

        const skipBtn = document.createElement('button');
        skipBtn.className = 'btn btn-gold';
        skipBtn.textContent = '不反庄';
        skipBtn.onclick = () => {
            this.reversalPhase = false;
            ui.remove();
            this.logMessage('反庄阶段结束：无人反庄。');

            // 由庄家开始领出
            const nextPlayer = (this.trickLeader + this.currentRound.length) % 4;
            document.getElementById('play-cards').disabled = (nextPlayer !== 0);
            if (nextPlayer !== 0) {
                setTimeout(() => this.aiPlay(), 800);
            }
        };

        btnRow.appendChild(reverseBtn);
        btnRow.appendChild(skipBtn);
        ui.appendChild(tip);
        ui.appendChild(btnRow);
        playArea.insertBefore(ui, playArea.firstChild);

        // AI 也可尝试反庄（简化：有对大王/对小王就反庄，优先对大王）
        setTimeout(() => this.aiTryReversal(), 600);
    }

    tryHumanReversal() {
        if (!this.reversalPhase || this.currentRound.length > 0) return;

        const hand = this.players[0];
        const jokers = hand.filter(c => c.suit === 'joker');
        const bigCount = jokers.filter(c => c.rank === 'big').length;
        const smallCount = jokers.filter(c => c.rank === 'small').length;

        const levelCards = hand.filter(c => c.rank === this.levelCard);
        const bySuit = levelCards.reduce((acc, c) => {
            acc[c.suit] = (acc[c.suit] || 0) + 1;
            return acc;
        }, {});

        const hasLevelPairSuit = Object.keys(bySuit).find(s => bySuit[s] >= 2);

        // 反庄类型优先级：对大王(4) > 对小王(3) > 单王+一对同花色级牌(2)
        let type = null;
        let reversalTrumpSuit = null;
        let priority = 0;

        if (bigCount >= 2) {
            type = 'pairBig';
            priority = 4;
        } else if (smallCount >= 2) {
            type = 'pairSmall';
            priority = 3;
        } else if (jokers.length >= 1 && hasLevelPairSuit) {
            type = 'jokerPairLevel';
            reversalTrumpSuit = hasLevelPairSuit;
            priority = 2;
        }

        if (!type) {
            alert('你没有可反庄的牌型：对王（两大王/两小王）或 单王+一对同花色级牌。');
            return;
        }

        // 必须比当前亮牌优先级更高才能反庄
        if (priority <= this.trumpCallPriority) {
            alert('你有可反庄牌型，但优先级不够，无法反庄。');
            return;
        }

        const typeText = type === 'pairBig'
            ? '对大王'
            : type === 'pairSmall'
                ? '对小王'
                : `王+一对${reversalTrumpSuit}${this.levelCard}`;

        const trumpText = (type === 'pairBig' || type === 'pairSmall')
            ? '无主花色'
            : reversalTrumpSuit;

        if (!confirm(`确认亮牌反庄：${typeText}？（反庄者接底并重新埋底；主花色：${trumpText}）`)) return;

        this.applyReversal(0, type, reversalTrumpSuit, priority);
    }

    aiTryReversal() {
        if (!this.reversalPhase || this.currentRound.length > 0) return;

        // 简化 AI：从玩家1-3里找第一个能反的
        // 优先级：对大王 > 对小王 > 单王+一对同花色级牌
        const candidates = [1, 2, 3];

        const bigCount = (hand) => hand.filter(c => c.suit === 'joker' && c.rank === 'big').length;
        const smallCount = (hand) => hand.filter(c => c.suit === 'joker' && c.rank === 'small').length;
        const jokerCount = (hand) => hand.filter(c => c.suit === 'joker').length;

        const levelPairSuit = (hand) => {
            const levelCards = hand.filter(c => c.rank === this.levelCard);
            const bySuit = levelCards.reduce((acc, c) => {
                acc[c.suit] = (acc[c.suit] || 0) + 1;
                return acc;
            }, {});
            return Object.keys(bySuit).find(s => bySuit[s] >= 2) || null;
        };

        let chosen = null;
        let type = null;
        let reversalTrumpSuit = null;

        // 对大王
        for (const i of candidates) {
            if (bigCount(this.players[i]) >= 2) {
                chosen = i;
                type = 'pairBig';
                break;
            }
        }

        // 对小王
        if (chosen === null) {
            for (const i of candidates) {
                if (smallCount(this.players[i]) >= 2) {
                    chosen = i;
                    type = 'pairSmall';
                    break;
                }
            }
        }

        // 单王 + 一对同花色级牌
        if (chosen === null) {
            for (const i of candidates) {
                const suit = levelPairSuit(this.players[i]);
                if (suit && jokerCount(this.players[i]) >= 1) {
                    chosen = i;
                    type = 'jokerPairLevel';
                    reversalTrumpSuit = suit;
                    break;
                }
            }
        }

        if (chosen === null) return;

        // 计算 AI 反庄优先级
        let p = 0;
        if (type === 'pairBig') p = 4;
        else if (type === 'pairSmall') p = 3;
        else if (type === 'jokerPairLevel') p = 2;

        // 必须比当前亮牌优先级更高才能反庄
        if (p <= this.trumpCallPriority) return;

        this.applyReversal(chosen, type, reversalTrumpSuit, p);
    }

    applyReversal(playerIndex, type, reversalTrumpSuit = null, priority = 0) {
        if (!this.reversalPhase || this.currentRound.length > 0) return;

        this.reversalPhase = false;
        this.reversalPlayer = playerIndex;
        this.reversalType = type;

        // 反庄成功后，更新当前亮牌优先级，防止再被更低优先级反庄
        if (priority > this.trumpCallPriority) {
            this.trumpCallPriority = priority;
            this.trumpCallType = type;
        }

        // 反庄效果：
        // - 对王：本轮无主花色（只剩 王/2/级牌 为主）
        // - 单王+一对同花色级牌：本轮改主为该花色
        if (type === 'pairBig' || type === 'pairSmall') {
            this.trumpSuit = null;
            this.trumpSuitDetermined = true;
        } else if (type === 'jokerPairLevel') {
            this.trumpSuit = reversalTrumpSuit;
            this.trumpSuitDetermined = true;
        }

        const trumpSuitEl = document.getElementById('trump-suit');
        if (trumpSuitEl) {
            trumpSuitEl.textContent = this.trumpSuitDetermined
                ? (this.trumpSuit || '无主花色')
                : '未定';
        }

        const typeText = type === 'pairBig'
            ? '对大王'
            : type === 'pairSmall'
                ? '对小王'
                : `王+一对${reversalTrumpSuit}${this.levelCard}`;

        const trumpText = this.trumpSuitDetermined
            ? (this.trumpSuit || '无主花色')
            : '未定';

        const name = this.playerCharacters[playerIndex] || `玩家${playerIndex + 1}`;
        this.logMessage(`${name} 亮 ${typeText} 反庄成功：主花色变为 ${trumpText}。`);

        const ui = document.getElementById('reversal-ui');
        if (ui) ui.remove();

        // 反庄者接底并重新埋底
        this.startReversalBury(playerIndex);
    }

    startReversalBury(playerIndex) {
        // 把当前底牌加到反庄者手里
        this.bottomCards.forEach(card => this.players[playerIndex].push(card));
        this.bottomCards = [];

        this.sortHand(this.players[playerIndex]);
        if (playerIndex === 0) {
            this.reversalBuryPhase = true;
            this.selectedCards = [];
            this.renderHand(0);

            const playArea = document.getElementById('play-area');
            const tip = document.createElement('div');
            tip.id = 'reversal-bury-tip';
            tip.style.cssText = 'background: rgba(212,175,55,0.15); padding: 15px 20px; border-radius: 10px; color: #d4af37; font-weight: bold; text-align: center; margin-bottom: 10px; font-size: 16px; border: 1px solid rgba(212,175,55,0.3);';
            tip.innerHTML = `反庄成功！请重新选择 <span style="color:#c0392b; font-size:20px;">8</span> 张牌埋底（已选 <span id="bury-count">0</span>/8）`;
            playArea.insertBefore(tip, playArea.firstChild);

            const playBtn = document.getElementById('play-cards');
            playBtn.textContent = '确认重新埋底（0/8）';
            playBtn.disabled = false;
            playBtn.style.display = '';
            playBtn.onclick = () => this.confirmReversalBury();
            return;
        }

        // AI 反庄：随机埋8张
        const hand = this.players[playerIndex];
        const bury = hand.splice(hand.length - 8, 8);
        this.bottomCards = bury;
        this.sortHand(hand);
        this.renderOtherPlayers(playerIndex);
        this.logMessage(`反庄者（玩家${playerIndex + 1}）已重新埋底。`);
    }

    confirmReversalBury() {
        if (this.selectedCards.length !== 8) {
            alert(`请选择8张牌重新埋底（当前选择了${this.selectedCards.length}张）`);
            return;
        }

        // 计算埋底分（提示用）
        let buryScore = 0;
        this.selectedCards.forEach(card => {
            if (card.rank === '5') buryScore += 5;
            if (card.rank === '10' || card.rank === 'K') buryScore += 10;
        });
        this.logMessage(`反庄重埋底：${buryScore}分`);

        // 形成新底牌并从手里移除
        this.bottomCards = [...this.selectedCards];
        this.selectedCards.forEach(card => {
            const index = this.players[0].findIndex(c => c.id === card.id);
            if (index > -1) this.players[0].splice(index, 1);
        });

        this.selectedCards = [];
        this.reversalBuryPhase = false;
        this.renderHand(0);

        const tip = document.getElementById('reversal-bury-tip');
        if (tip) tip.remove();

        const playBtn = document.getElementById('play-cards');
        playBtn.textContent = '出牌';
        playBtn.onclick = () => this.playSelectedCards();

        // 重埋底完成后，由庄家开始领出
        const nextPlayer = (this.trickLeader + this.currentRound.length) % 4;
        playBtn.disabled = (nextPlayer !== 0);
        if (nextPlayer !== 0) {
            setTimeout(() => this.aiPlay(), 800);
        }
    }

    // ==================== 牌的判断和比较 ====================

    // 判断是否是主牌
    // 规则（按你们的约定）：
    // - 王永远是主牌
    // - 2 永远是主牌
    // - 本轮级牌（levelCard）无论什么花色都是主牌
    // - 本轮主花色（trumpSuit）是主牌（仅当 trumpSuitDetermined=true 且 trumpSuit!=null）
    // - 若通过“对王”抢庄，则 trumpSuit=null 且 trumpSuitDetermined=true：表示“无主花色”，只有 王/2/级牌 是主牌
    isTrump(card) {
        if (card.suit === 'joker') return true;
        if (card.rank === '2') return true;
        if (card.rank === this.levelCard) return true;
        if (this.trumpSuitDetermined && this.trumpSuit && card.suit === this.trumpSuit) return true;
        return false;
    }

    // 获取牌的权重（用于比较大小）
    // 仅用于单张比较（你当前 compareCards 也是简化版：只比第一张）
    getCardWeight(card) {
        // 王最大
        if (card.suit === 'joker' && card.rank === 'big') return 1000;
        if (card.suit === 'joker' && card.rank === 'small') return 900;

        const rankOrder = { 'A': 14, 'K': 13, 'Q': 12, 'J': 11, '10': 10, '9': 9, '8': 8, '7': 7, '6': 6, '5': 5, '4': 4, '3': 3, '2': 2 };
        const suitOrder = { '♠': 4, '♥': 3, '♣': 2, '♦': 1 };

        // 2 永远是主牌（在主牌体系里权重大于普通主花色牌，低于级牌/王）
        if (card.rank === '2') {
            return 650 + (suitOrder[card.suit] || 0);
        }

        // 级牌：无论花色都是主牌；其中“主花色级牌”更大（但对王无主花色时不加成）
        if (card.rank === this.levelCard) {
            if (this.trumpSuitDetermined && this.trumpSuit && card.suit === this.trumpSuit) {
                return 800;
            }
            return 700 + (suitOrder[card.suit] || 0);
        }

        // 主花色牌（但对王无主花色时不存在）
        if (this.trumpSuitDetermined && this.trumpSuit && card.suit === this.trumpSuit) {
            return 600 + (rankOrder[card.rank] || 0);
        }

        // 副牌
        return rankOrder[card.rank] || 0;
    }

    // 手牌排序
    sortHand(hand) {
        hand.sort((a, b) => {
            // 先按是否主牌分类
            const aTrump = this.isTrump(a);
            const bTrump = this.isTrump(b);

            if (aTrump && !bTrump) return 1;
            if (!aTrump && bTrump) return -1;

            // 都是主牌或都是副牌，按权重排序
            if (aTrump && bTrump) {
                return this.getCardWeight(a) - this.getCardWeight(b);
            }

            // 都是副牌，先按花色再按点数
            const suitOrder = { '♠': 0, '♥': 1, '♣': 2, '♦': 3 };
            if (suitOrder[a.suit] !== suitOrder[b.suit]) {
                return suitOrder[a.suit] - suitOrder[b.suit];
            }
            return this.getCardWeight(a) - this.getCardWeight(b);
        });
    }

    getCardColor(card) {
        return this.isTrump(card) ? 'trump' : card.suit;
    }

    isSameCard(a, b) {
        return a.suit === b.suit && a.rank === b.rank;
    }

    analyzeCombo(cards) {
        if (!cards || cards.length === 0) {
            return { type: 'invalid', len: 0, color: 'mixed', key: -Infinity };
        }

        if (cards.length === 1) {
            return {
                type: 'single',
                len: 1,
                color: this.getCardColor(cards[0]),
                key: this.getCardWeight(cards[0])
            };
        }

        if (cards.length === 2) {
            const colorA = this.getCardColor(cards[0]);
            const colorB = this.getCardColor(cards[1]);
            if (colorA !== colorB) {
                return { type: 'mixedFollow', len: 2, color: 'mixed', key: -Infinity };
            }

            // 对子：两张完全相同（两副牌允许同花色同点数构成对子）
            if (this.isSameCard(cards[0], cards[1])) {
                return {
                    type: 'pair',
                    len: 2,
                    color: colorA,
                    key: this.getCardWeight(cards[0])
                };
            }

            // “两散”：同色但非对子（仅允许在“跟对子但凑不出对子”时出现）
            return {
                type: 'twoSingles',
                len: 2,
                color: colorA,
                key: Math.max(this.getCardWeight(cards[0]), this.getCardWeight(cards[1]))
            };
        }

        // 本轮不支持拖拉机/甩牌/多张组合
        return { type: 'invalid', len: cards.length, color: 'mixed', key: -Infinity };
    }

    // 比较两组牌的大小（仅支持单张/对子）
    compareCards(cards1, cards2) {
        const c1 = this.analyzeCombo(cards1);
        const c2 = this.analyzeCombo(cards2);

        if (c1.type !== c2.type) {
            // 理论上不会发生：judgeRound 会保证同牌型可比才比较
            return c1.len - c2.len;
        }

        return c1.key - c2.key;
    }

    // ==================== 出牌逻辑 ====================

    selectCard(cardEl, card) {
        const index = this.selectedCards.findIndex(c => c.id === card.id);

        if (index > -1) {
            this.selectedCards.splice(index, 1);
            cardEl.classList.remove('selected');
            this.updateBuryCount();
            return;
        }

        // 埋底阶段允许选8张，出牌阶段最多选2张
        const maxSelect = (this.buryPhase || this.reversalBuryPhase) ? 8 : 2;
        if (this.selectedCards.length >= maxSelect) {
            if (this.buryPhase || this.reversalBuryPhase) {
                alert('埋底最多选择8张牌。');
            } else {
                alert('本轮只支持出单张或对子（最多选择2张）。');
            }
            return;
        }

        this.selectedCards.push(card);
        cardEl.classList.add('selected');

        // 埋底阶段实时更新计数
        this.updateBuryCount();
    }

    updateBuryCount() {
        if (!this.buryPhase && !this.reversalBuryPhase) return;
        const count = this.selectedCards.length;
        const countEl = document.getElementById('bury-count');
        if (countEl) countEl.textContent = count;
        const playBtn = document.getElementById('play-cards');
        if (playBtn && (this.buryPhase || this.reversalBuryPhase)) {
            const label = this.reversalBuryPhase ? '确认重新埋底' : '确认埋底';
            playBtn.textContent = `${label}（${count}/8）`;
        }
    }

    hasAnyPair(cards) {
        const counts = new Map();
        cards.forEach(c => {
            const key = `${c.suit}|${c.rank}`;
            counts.set(key, (counts.get(key) || 0) + 1);
        });
        return Array.from(counts.values()).some(v => v >= 2);
    }

    playSelectedCards() {
        if (this.buryPhase || this.reversalBuryPhase) return; // 埋底阶段不走出牌逻辑

        if (this.selectedCards.length === 0) {
            alert('请选择要出的牌');
            return;
        }

        // 牌型与跟牌规则（本轮仅支持：单张 / 对子 / 跟对子时允许”两散”）
        const combo = this.analyzeCombo(this.selectedCards);
        if (combo.type === 'invalid') {
            alert('本轮仅支持出单张或对子；跟对子时若凑不出对子允许出同色两张散牌。');
            return;
        }

        // 领出时不允许混色
        if (this.currentRound.length === 0 && combo.type === 'mixedFollow') {
            alert('出牌时两张牌必须同色（对子或两散）。');
            return;
        }

        if (this.currentRound.length > 0) {
            const leadSuit = this.currentRoundSuit;
            const leadCombo = this.analyzeCombo(this.currentRound[0].cards);

            if (combo.len !== leadCombo.len) {
                alert('你必须跟相同张数。');
                return;
            }

            // 牌型：首家单张则必须单张；首家对子则允许出对子，或在“有该色但无对子”时出“两散”
            if (leadCombo.type === 'single') {
                if (combo.type !== 'single') {
                    alert('首家出单张，你必须跟单张。');
                    return;
                }
            }

            const hand = this.players[0];

            // 跟颜色（主/花色）
            const inLead = (leadSuit === 'trump')
                ? hand.filter(c => this.isTrump(c))
                : hand.filter(c => !this.isTrump(c) && c.suit === leadSuit);

            if (inLead.length >= leadCombo.len) {
                // 有足够该色：必须全跟该色
                const playedAllInLead = (leadSuit === 'trump')
                    ? this.selectedCards.every(c => this.isTrump(c))
                    : this.selectedCards.every(c => !this.isTrump(c) && c.suit === leadSuit);

                if (!playedAllInLead) {
                    alert(leadSuit === 'trump' ? '本轮首家出主，你必须跟主！' : `你必须跟出 ${leadSuit} 花色！`);
                    return;
                }

                // 对子跟牌：如果你在该色里有对子，必须跟对子
                if (leadCombo.type === 'pair') {
                    const hasPairInLead = this.hasAnyPair(inLead);
                    if (hasPairInLead && combo.type !== 'pair') {
                        alert('你有该花色的对子，必须跟对子！');
                        return;
                    }

                    // 没有对子但有该色：允许两散（同色两张），但不允许出主对子将吃
                    if (!hasPairInLead && combo.type === 'pair' && combo.color === 'trump') {
                        alert('你没断门：有该花色就必须出该花色，不能用主对子将吃。');
                        return;
                    }

                    if (!hasPairInLead && combo.type !== 'pair' && combo.type !== 'twoSingles') {
                        alert('跟对子时，你没有对子可以用两张同色散牌跟。');
                        return;
                    }
                }
            } else {
                // 该色不足：必须把该色全部出完，再用任意牌补足张数
                const selectedIds = new Set(this.selectedCards.map(c => c.id));
                const missing = inLead.filter(c => !selectedIds.has(c.id));
                if (missing.length > 0) {
                    alert('你该花色张数不足：必须把该花色的牌全部出完，再用任意牌补足张数。');
                    return;
                }

                // 对子领出时：断门才允许“主对子将吃”或“垫两张副牌”
                if (leadCombo.type === 'pair' && inLead.length === 0) {
                    const allTrump = this.selectedCards.every(c => this.isTrump(c));
                    const playedPairTrump = allTrump && combo.type === 'pair';

                    if (playedPairTrump) {
                        // 主对子将吃
                    } else {
                        const anyTrump = this.selectedCards.some(c => this.isTrump(c));
                        if (anyTrump) {
                            alert('断门垫牌时不能出主牌散牌；要么出主牌对子将吃，要么垫两张副牌。');
                            return;
                        }
                    }
                }
            }
        }

        // 一旦有人开始出牌，反庄窗口关闭
        if (this.reversalPhase) {
            this.reversalPhase = false;
            const ui = document.getElementById('reversal-ui');
            if (ui) ui.remove();
        }

        const expectedPlayer = (this.trickLeader + this.currentRound.length) % 4;
        if (expectedPlayer !== 0) {
            alert('还没轮到你出牌');
            return;
        }

        // 记录出牌
        this.currentRound.push({
            player: expectedPlayer,
            cards: [...this.selectedCards]
        });

        // 如果是第一个出牌，记录花色
        if (this.currentRound.length === 1) {
            const firstCard = this.selectedCards[0];
            this.currentRoundSuit = this.isTrump(firstCard) ? 'trump' : firstCard.suit;
        }

        // 从手牌中移除
        this.selectedCards.forEach(card => {
            const index = this.players[0].findIndex(c => c.id === card.id);
            if (index > -1) {
                this.players[0].splice(index, 1);
            }
        });

        this.selectedCards = [];
        this.renderHand(0);

        // 出牌后立即禁用按钮，等轮到自己再启用
        document.getElementById('play-cards').disabled = true;

        // 出牌后推进：轮到谁就让谁出
        this.updatePlayedArea();

        const nextPlayer = (this.trickLeader + this.currentRound.length) % 4;
        if (this.currentRound.length < 4) {
            if (nextPlayer === 0) {
                // 轮到人类
                document.getElementById('play-cards').disabled = false;
            } else {
                setTimeout(() => this.aiPlay(), 800);
            }
        } else {
            setTimeout(() => this.judgeRound(), 800);
        }
    }

    // AI出牌（按 trickLeader 推进顺序）
    aiPlay() {
        const currentPlayerIndex = (this.trickLeader + this.currentRound.length) % 4;
        if (currentPlayerIndex === 0) return;

        const hand = this.players[currentPlayerIndex];
        if (hand.length === 0) return;

        let aiCards;

        // 如果是第一个出牌：只出单张（先保证流程正确，避免 AI 主动带对子）
        if (this.currentRound.length === 0) {
            const randomCard = hand[Math.floor(Math.random() * hand.length)];
            aiCards = [randomCard];
        } else {
            const leadSuit = this.currentRoundSuit;
            const leadCombo = this.analyzeCombo(this.currentRound[0].cards);

            // 本轮不支持 4+ 张组合；若首家非法，AI 退化为随机单张
            if (leadCombo.type === 'invalid') {
                aiCards = [hand[Math.floor(Math.random() * hand.length)]];
            } else if (leadCombo.type === 'single') {
                // 跟单张：优先跟同色/跟主
                let inLead;
                if (leadSuit === 'trump') {
                    inLead = hand.filter(c => this.isTrump(c));
                } else {
                    inLead = hand.filter(c => !this.isTrump(c) && c.suit === leadSuit);
                }

                const pool = (inLead.length > 0) ? inLead : hand;
                aiCards = [pool[Math.floor(Math.random() * pool.length)]];
            } else if (leadCombo.type === 'pair') {
                // 跟对子：
                // - 有该花色：必须出该花色两张（优先对子；否则两散）
                // - 断门：可用主对子将吃；不将则垫两张副牌
                const handInLead = (leadSuit === 'trump')
                    ? hand.filter(c => this.isTrump(c))
                    : hand.filter(c => !this.isTrump(c) && c.suit === leadSuit);

                const findPair = (cards) => {
                    const counts = new Map();
                    for (const c of cards) {
                        const k = `${c.suit}|${c.rank}`;
                        counts.set(k, (counts.get(k) || 0) + 1);
                        if (counts.get(k) >= 2) {
                            const first = cards.find(x => x.suit === c.suit && x.rank === c.rank);
                            const second = cards.find(x => x.id !== first.id && x.suit === c.suit && x.rank === c.rank);
                            return [first, second];
                        }
                    }
                    return null;
                };

                if (handInLead.length > 0) {
                    const pair = findPair(handInLead);
                    if (pair) {
                        aiCards = pair;
                    } else {
                        // 两散：取两张同色（若只有1张则补任意）
                        const pick = [...handInLead].sort((a,b)=>this.getCardWeight(a)-this.getCardWeight(b));
                        aiCards = pick.slice(0, Math.min(2, pick.length));
                        while (aiCards.length < 2) {
                            aiCards.push(hand.find(c => !aiCards.some(x => x.id === c.id)));
                        }
                    }
                } else {
                    // 断门：尝试主对子将吃，否则垫两张副牌
                    const trumps = hand.filter(c => this.isTrump(c));
                    const trumpPair = findPair(trumps);
                    if (trumpPair) {
                        aiCards = trumpPair;
                    } else {
                        const nonTrumps = hand.filter(c => !this.isTrump(c));
                        const pool = (nonTrumps.length >= 2) ? nonTrumps : hand;
                        const pick = [...pool].sort((a,b)=>this.getCardWeight(a)-this.getCardWeight(b));
                        aiCards = pick.slice(0, 2);
                    }
                }
            } else {
                // twoSingles（理论不会作为首家牌型），降级
                aiCards = [hand[Math.floor(Math.random() * hand.length)]];
            }
        }

        // 一旦有人开始出牌，反庄窗口关闭
        if (this.reversalPhase) {
            this.reversalPhase = false;
            const ui = document.getElementById('reversal-ui');
            if (ui) ui.remove();
        }

        this.currentRound.push({
            player: currentPlayerIndex,
            cards: aiCards
        });

        // 从手牌中移除
        aiCards.forEach(card => {
            const index = hand.findIndex(c => c.id === card.id);
            if (index > -1) {
                hand.splice(index, 1);
            }
        });

        this.renderOtherPlayers(currentPlayerIndex);
        this.updatePlayedArea();

        const nextPlayer = (this.trickLeader + this.currentRound.length) % 4;
        if (this.currentRound.length < 4) {
            if (nextPlayer === 0) {
                document.getElementById('play-cards').disabled = false;
            } else {
                setTimeout(() => this.aiPlay(), 800);
            }
        } else {
            setTimeout(() => this.judgeRound(), 800);
        }
    }

    isComparableToLead(playCombo, leadCombo, leadSuit) {
        // 必须同张数
        if (playCombo.len !== leadCombo.len) return false;

        // 首家单张：只能单张参与争胜
        if (leadCombo.type === 'single') {
            if (playCombo.type !== 'single') return false;
        }

        // 首家对子：只有对子或两散能算“跟了对子”
        if (leadCombo.type === 'pair') {
            if (playCombo.type !== 'pair' && playCombo.type !== 'twoSingles') return false;
        }

        // 同色可比
        if (playCombo.color === leadSuit) return true;

        // 断门时全主牌（单张主 或 主对子）可切主
        if (playCombo.color === 'trump') {
            if (playCombo.type === 'single') return true;
            if (playCombo.type === 'pair') return true;
        }

        return false;
    }

    // 判断一轮的胜负
    judgeRound() {
        const leadSuit = this.currentRoundSuit;
        const leadCombo = this.analyzeCombo(this.currentRound[0].cards);

        let winnerIndex = 0;
        let winnerCombo = leadCombo;

        for (let i = 1; i < this.currentRound.length; i++) {
            const challengerCombo = this.analyzeCombo(this.currentRound[i].cards);

            // 不可比的出牌只能垫牌，不参与争胜
            if (!this.isComparableToLead(challengerCombo, leadCombo, leadSuit)) continue;

            // 若当前赢家不可比（理论上不会：首家必可比），直接换
            if (!this.isComparableToLead(winnerCombo, leadCombo, leadSuit)) {
                winnerIndex = i;
                winnerCombo = challengerCombo;
                continue;
            }

            // 切主压同色
            if (winnerCombo.color !== 'trump' && challengerCombo.color === 'trump') {
                winnerIndex = i;
                winnerCombo = challengerCombo;
                continue;
            }

            // 同为主 或 同为同色：按 key 比
            if (winnerCombo.color === challengerCombo.color) {
                if (challengerCombo.key > winnerCombo.key) {
                    winnerIndex = i;
                    winnerCombo = challengerCombo;
                }
            }
        }

        this.roundWinner = this.currentRound[winnerIndex].player;

        // 计算分数（5=5分；10/K=10分）
        let roundScore = 0;
        this.currentRound.forEach(play => {
            play.cards.forEach(card => {
                if (card.rank === '5') roundScore += 5;
                if (card.rank === '10' || card.rank === 'K') roundScore += 10;
            });
        });

        // 加分到获胜队伍
        if (this.roundWinner === 0 || this.roundWinner === 2) {
            this.team1Score += roundScore;
        } else {
            this.team2Score += roundScore;
        }

        const winnerName = this.playerCharacters[this.roundWinner];
        this.logMessage(`本轮获胜：${winnerName}，本轮得分：${roundScore}分`);
        this.updateScoreboard();

        // 清空当前轮
        this.currentRound = [];
        this.currentRoundSuit = null;

        // 检查是否游戏结束
        const allHandsEmpty = this.players.every(hand => hand.length === 0);
        if (allHandsEmpty) {
            // 最后一轮，处理扣底
            this.handleBottom();
        } else {
            // 下一轮由获胜者先出
            this.trickLeader = this.roundWinner;

            const nextPlayer = (this.trickLeader + this.currentRound.length) % 4;
            if (nextPlayer === 0) {
                document.getElementById('play-cards').disabled = false;
            } else {
                setTimeout(() => this.aiPlay(), 800);
            }
        }
    }

    // 处理扣底
    handleBottom() {
        // 计算底牌分数
        let bottomScore = 0;
        this.bottomCards.forEach(card => {
            if (card.rank === '5') bottomScore += 5;
            if (card.rank === '10' || card.rank === 'K') bottomScore += 10;
        });

        // 底牌归最后一轮获胜者所在队伍
        const winnerTeam = this.roundWinner === 0 || this.roundWinner === 2 ? 1 : 2;
        const dealerTeam = this.dealer === 0 || this.dealer === 2 ? 1 : 2;

        if (winnerTeam === 1) {
            this.team1Score += bottomScore;
        } else {
            this.team2Score += bottomScore;
        }

        if (bottomScore > 0) {
            const winnerName = this.playerCharacters[this.roundWinner];
            this.logMessage(
                winnerTeam === dealerTeam
                    ? `${winnerName} 赢得最后一轮，庄家守底，底牌 ${bottomScore} 分`
                    : `${winnerName} 赢得最后一轮，闲家扣底，底牌 ${bottomScore} 分`
            );
            this.updateScoreboard();
        }

        this.endGame();
    }

    // 游戏结束
    endGame() {
        // 判断庄家队伍
        const dealerTeam = this.dealer === 0 || this.dealer === 2 ? 1 : 2;
        const idlerScore = dealerTeam === 1 ? this.team2Score : this.team1Score;

        // 根据闲家得分计算升级
        let levelUp = 0;
        let newDealer = this.dealer;

        if (idlerScore === 0) {
            levelUp = 3;
            this.logMessage('扣光！庄家连升3级！');
        } else if (idlerScore < 40) {
            levelUp = 2;
            this.logMessage('庄家连升2级！');
        } else if (idlerScore < 80) {
            levelUp = 1;
            this.logMessage('庄家升1级，继续坐庄！');
        } else if (idlerScore < 120) {
            levelUp = 1;
            newDealer = (this.dealer + 1) % 4; // 换对方坐庄
            this.logMessage('庄家升1级，但换对方坐庄！');
        } else if (idlerScore < 160) {
            levelUp = -1; // 对方升1级
            newDealer = (this.dealer + 1) % 4;
            this.logMessage('对方升1级并坐庄！');
        } else if (idlerScore < 200) {
            levelUp = -2;
            newDealer = (this.dealer + 1) % 4;
            this.logMessage('对方升2级并坐庄！');
        } else {
            levelUp = -3;
            newDealer = (this.dealer + 1) % 4;
            this.logMessage('大光！对方升3级并坐庄！');
        }

        // 更新级别
        const rankOrder = ['3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K', 'A'];
        const currentIndex = rankOrder.indexOf(this.levelCard);
        let newIndex;

        if (levelUp > 0) {
            // 庄家升级
            newIndex = Math.min(currentIndex + levelUp, rankOrder.length - 1);
        } else {
            // 对方升级
            newIndex = Math.min(currentIndex + Math.abs(levelUp), rankOrder.length - 1);
        }

        const newLevel = rankOrder[newIndex];

        // 判断获胜队伍（用于显示口号）
        let winningTeam;
        if (this.team1Score > this.team2Score) {
            winningTeam = [0, 2];
        } else {
            winningTeam = [1, 3];
        }

        const winner1 = this.playerCharacters[winningTeam[0]];
        const winner2 = this.playerCharacters[winningTeam[1]];

        this.logMessage(
            `游戏结束：队伍1 ${this.team1Score} 分，队伍2 ${this.team2Score} 分。` +
            `下一局级别：${newLevel}，下一局庄家：${this.playerCharacters[newDealer]}`
        );

        // 显示获胜口号气泡
        if (winner1 && this.characterSlogans[winner1]) {
            setTimeout(() => this._showSloganBubble(winningTeam[0], this.characterSlogans[winner1]), 500);
        }
        if (winner2 && this.characterSlogans[winner2]) {
            setTimeout(() => this._showSloganBubble(winningTeam[1], this.characterSlogans[winner2]), 3800);
        }

        // 更新下一局状态
        this.dealer = newDealer;
        this.levelCard = newLevel;

        // 同步抬头信息/计分板
        const levelEl = document.getElementById('level');
        if (levelEl) levelEl.textContent = this.levelCard;
        this.updateScoreboard();
    }

    // ==================== 渲染相关 ====================

    // 生成扑克牌内部HTML（仿真实扑克牌布局）
    buildCardHTML(card) {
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

    renderHand(playerIndex) {
        const container = document.getElementById(`player${playerIndex + 1}-cards`);
        const fragment = document.createDocumentFragment();

        this.players[playerIndex].forEach(card => {
            const cardEl = document.createElement('div');
            cardEl.className = 'card';

            if (card.suit === '♥' || card.suit === '♦') {
                cardEl.classList.add('red');
            } else if (card.rank === 'small') {
                cardEl.classList.add('black');
            } else if (card.rank === 'big') {
                cardEl.classList.add('red');
            } else {
                cardEl.classList.add('black');
            }

            cardEl.innerHTML = this.buildCardHTML(card);

            if (playerIndex === 0) {
                cardEl.addEventListener('click', () => this.selectCard(cardEl, card));
            }

            fragment.appendChild(cardEl);
        });

        container.innerHTML = '';
        container.appendChild(fragment);
    }

    renderOtherPlayers(playerIndex) {
        const container = document.getElementById(`player${playerIndex + 1}-cards`);
        container.innerHTML = '';

        const cardCount = this.players[playerIndex].length;
        for (let i = 0; i < Math.min(cardCount, 10); i++) {
            const cardEl = document.createElement('div');
            cardEl.className = 'card';
            cardEl.style.background = 'linear-gradient(135deg, #8b0000 0%, #5c0000 100%)';
            cardEl.style.color = 'white';
            cardEl.textContent = '牌';
            container.appendChild(cardEl);
        }

        if (cardCount > 10) {
            const moreEl = document.createElement('div');
            moreEl.textContent = `+${cardCount - 10}`;
            moreEl.style.fontSize = '14px';
            container.appendChild(moreEl);
        }
    }

    // ==================== 游戏开始 ====================

    startGame() {
        // 重置叫主状态
        this.trumpSuit = null;
        this.trumpSuitDetermined = false;
        // 连续升级对战：不要把 levelCard 重置回 3，沿用上一局结算后的 levelCard
        this.trumpCaller = null;
        this.trumpCallType = null;
        this.trumpCallPriority = 0;
        this.currentPlayer = 0;

        this.createDeck();
        this.shuffle();

        // 分数重置（新开一局）
        this.team1Score = 0;
        this.team2Score = 0;

        // UI：开局先显示本轮级牌，主花色未定
        document.getElementById('level').textContent = this.levelCard;
        document.getElementById('trump-suit').textContent = '未定';
        this.updateScoreboard();
        this.logMessage(`开始发牌：本局打 ${this.levelCard}。发牌完进入叫牌抢庄。`);

        alert('开始发牌，发牌过程中可以亮”王+级牌”抢庄定主！');
        this.deal(); // 发牌过程中会处理抢庄/定主
    }

    _showSloganBubble(playerId, slogan) {
        // 单机版：玩家0在底部，其他玩家相对位置固定
        const posMap = { 0: 'bottom', 1: 'left', 2: 'top', 3: 'right' };
        const posName = posMap[playerId];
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
}

// 初始化游戏
const game = new ShuangshengGame();
