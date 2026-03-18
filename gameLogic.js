// 双升游戏纯逻辑（无 DOM 依赖），供服务端和客户端共用
// Node.js 环境用 module.exports，浏览器环境直接挂到 window

class ShuangshengLogic {
    constructor() {
        this.suits = ['♠', '♥', '♣', '♦'];
        this.ranks = ['2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K', 'A'];

        this.deck = [];
        this.players = [[], [], [], []];
        this.bottomCards = [];

        // 游戏状态
        this.currentPlayer = 0;
        this.dealer = 0;
        this.currentLevel = ['3', '3'];
        this.trumpSuit = null;
        this.trumpSuitDetermined = false;
        this.levelCard = '3';
        this.buryPhase = false;
        this.reversalBuryPhase = false;

        // 反庄
        this.reversalPhase = false;
        this.reversalPlayer = null;
        this.reversalType = null;

        // 叫牌
        this.trumpCaller = null;
        this.trumpCallType = null;
        this.trumpCallPriority = 0;
        this.biddingPhase = false;
        this.passes = [];

        // 当前轮
        this.currentRound = [];
        this.currentRoundSuit = null;
        this.trickLeader = 0;
        this.roundWinner = null;

        // 分数
        this.team1Score = 0;
        this.team2Score = 0;

        // 角色
        this.playerCharacters = [];
        this.spectatorCharacters = [];
        this.characterSlogans = {
            '山子': '我可是铁人',
            '来子': '骑五个自行车都她妈有故障',
            '子良': '没事兄弟们不用担心上体育课了，我得水痘了',
            '宇子': '杨鸣，老师',
            '志洋': '我想吃泥炉烤肉',
            '大轾': 'I am back'
        };
    }

    // ==================== 牌堆 ====================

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

    // 同步发牌（服务端用）
    dealSync() {
        this.players = [[], [], [], []];
        for (let i = 0; i < 100; i++) {
            this.players[i % 4].push(this.deck[i]);
        }
        this.bottomCards = this.deck.slice(100, 108);
        this.players.forEach(hand => this.sortHand(hand));
    }

    // ==================== 叫牌逻辑 ====================

    // 返回玩家可用的叫牌选项数组（不操作 DOM）
    getBidOptions(playerIndex) {
        const hand = this.players[playerIndex];
        const levelCards = hand.filter(c => c.rank === this.levelCard);
        const jokers = hand.filter(c => c.suit === 'joker');
        if (levelCards.length === 0 || jokers.length === 0) return [];

        const smallJokerCount = jokers.filter(c => c.rank === 'small').length;
        const bigJokerCount = jokers.filter(c => c.rank === 'big').length;

        const options = [];
        if (bigJokerCount >= 2) {
            options.push({ type: 'pairBig', priority: 4, label: '对大王', suit: null });
        }
        if (smallJokerCount >= 2) {
            options.push({ type: 'pairSmall', priority: 3, label: '对小王', suit: null });
        }
        const suitGroups = {};
        levelCards.forEach(c => { suitGroups[c.suit] = (suitGroups[c.suit] || 0) + 1; });
        Object.entries(suitGroups).forEach(([suit, count]) => {
            if (count >= 2) {
                options.push({ type: 'jokerPairLevel', priority: 2, label: `王+一对${suit}${this.levelCard}`, suit });
            }
            options.push({ type: 'jokerSingleLevel', priority: 1, label: `王+${suit}${this.levelCard}`, suit });
        });

        return options.filter(o => o.priority > this.trumpCallPriority);
    }

    callTrump(playerIndex, suit, type, priority) {
        this.trumpCaller = playerIndex;
        if (type === 'pairBig' || type === 'pairSmall') {
            this.trumpSuit = null;
            this.trumpSuitDetermined = true;
        } else {
            this.trumpSuit = suit;
            this.trumpSuitDetermined = true;
        }
        this.trumpCallType = type;
        this.trumpCallPriority = priority;
        this.dealer = playerIndex;
    }

    // ==================== 埋底 ====================

    applyBury(playerIndex, cardIds) {
        const cards = cardIds.map(id => {
            const idx = this.players[playerIndex].findIndex(c => c.id === id);
            if (idx === -1) return null;
            return this.players[playerIndex].splice(idx, 1)[0];
        }).filter(Boolean);

        if (cards.length !== 8) return { ok: false, error: '必须选择8张牌埋底' };

        let buryScore = 0;
        cards.forEach(c => {
            if (c.rank === '5') buryScore += 5;
            if (c.rank === '10' || c.rank === 'K') buryScore += 10;
        });

        this.bottomCards = cards;
        this.buryPhase = false;
        this.sortHand(this.players[playerIndex]);
        return { ok: true, buryScore };
    }

    // ==================== 出牌验证 ====================

    validatePlay(playerIndex, cardIds) {
        if (playerIndex !== this.currentPlayer) {
            return { ok: false, error: '还没轮到你出牌' };
        }

        const hand = this.players[playerIndex];
        const cards = cardIds.map(id => hand.find(c => c.id === id)).filter(Boolean);
        if (cards.length !== cardIds.length) {
            return { ok: false, error: '手牌中找不到所选的牌' };
        }

        const combo = this.analyzeCombo(cards);
        if (combo.type === 'invalid') {
            return { ok: false, error: '无效的出牌组合（支持单张、对子、连对）' };
        }

        // 跟牌验证
        if (this.currentRound.length > 0) {
            const leadCombo = this.analyzeCombo(this.currentRound[0].cards);
            if (cards.length !== leadCombo.len) {
                return { ok: false, error: `必须出 ${leadCombo.len} 张牌` };
            }

            const leadSuit = this.currentRoundSuit;
            const inLead = leadSuit === 'trump'
                ? hand.filter(c => this.isTrump(c))
                : hand.filter(c => !this.isTrump(c) && c.suit === leadSuit);

            if (inLead.length >= leadCombo.len) {
                const allMatchSuit = leadSuit === 'trump'
                    ? cards.every(c => this.isTrump(c))
                    : cards.every(c => !this.isTrump(c) && c.suit === leadSuit);
                if (!allMatchSuit) {
                    return { ok: false, error: `你有${leadSuit === 'trump' ? '主牌' : leadSuit}，必须跟出` };
                }
                if (leadCombo.type === 'pair') {
                    const pairs = this._findPairsInSuit(hand, leadSuit);
                    if (pairs.length > 0) {
                        const playedPair = this.analyzeCombo(cards);
                        if (playedPair.type !== 'pair') {
                            return { ok: false, error: '你有对子，必须出对子' };
                        }
                    }
                }
                if (leadCombo.type === 'tractor') {
                    const tractors = this._findTractorsInSuit(hand, leadSuit, leadCombo.pairCount);
                    if (tractors.length > 0) {
                        if (combo.type !== 'tractor' || combo.pairCount < leadCombo.pairCount) {
                            return { ok: false, error: '你有连对，必须出连对' };
                        }
                    }
                }
            } else {
                // 断门：必须先出完该花色的牌
                const mustPlay = inLead.map(c => c.id);
                const playedFromSuit = cards.filter(c => mustPlay.includes(c.id));
                if (playedFromSuit.length < inLead.length) {
                    return { ok: false, error: '断门时必须先出完该花色的牌' };
                }
            }
        }

        return { ok: true, cards, combo };
    }

    applyPlay(playerIndex, cardIds) {
        const result = this.validatePlay(playerIndex, cardIds);
        if (!result.ok) return result;

        const { cards } = result;
        cards.forEach(card => {
            const idx = this.players[playerIndex].findIndex(c => c.id === card.id);
            if (idx > -1) this.players[playerIndex].splice(idx, 1);
        });

        if (this.currentRound.length === 0) {
            this.currentRoundSuit = this.isTrump(cards[0]) ? 'trump' : cards[0].suit;
        }

        this.currentRound.push({ player: playerIndex, cards });

        if (this.reversalPhase) this.reversalPhase = false;

        // 推进到下一个玩家
        if (this.currentRound.length < 4) {
            this.currentPlayer = (playerIndex + 1) % 4;
            return { ok: true, roundComplete: false };
        }

        // 四人都出完了，结算
        return { ok: true, roundComplete: true, roundResult: this._settleRound() };
    }

    _settleRound() {
        const leadSuit = this.currentRoundSuit;
        const leadCombo = this.analyzeCombo(this.currentRound[0].cards);

        let winnerIndex = 0;
        let winnerCombo = leadCombo;

        for (let i = 1; i < this.currentRound.length; i++) {
            const challengerCombo = this.analyzeCombo(this.currentRound[i].cards);
            if (!this.isComparableToLead(challengerCombo, leadCombo, leadSuit)) continue;
            if (!this.isComparableToLead(winnerCombo, leadCombo, leadSuit)) {
                winnerIndex = i; winnerCombo = challengerCombo; continue;
            }
            if (winnerCombo.color !== 'trump' && challengerCombo.color === 'trump') {
                winnerIndex = i; winnerCombo = challengerCombo; continue;
            }
            if (winnerCombo.color === challengerCombo.color && challengerCombo.key > winnerCombo.key) {
                winnerIndex = i; winnerCombo = challengerCombo;
            }
        }

        this.roundWinner = this.currentRound[winnerIndex].player;

        let roundScore = 0;
        this.currentRound.forEach(play => {
            play.cards.forEach(card => {
                if (card.rank === '5') roundScore += 5;
                if (card.rank === '10' || card.rank === 'K') roundScore += 10;
            });
        });

        if (this.roundWinner === 0 || this.roundWinner === 2) {
            this.team1Score += roundScore;
        } else {
            this.team2Score += roundScore;
        }

        const playedCards = [...this.currentRound];
        this.currentRound = [];
        this.currentRoundSuit = null;

        const allHandsEmpty = this.players.every(h => h.length === 0);
        if (allHandsEmpty) {
            const bottomResult = this._settleBottom();
            return { winner: this.roundWinner, score: roundScore, playedCards, gameOver: true, bottomResult };
        }

        this.trickLeader = this.roundWinner;
        this.currentPlayer = this.roundWinner;
        return { winner: this.roundWinner, score: roundScore, playedCards, gameOver: false };
    }

    _settleBottom() {
        let bottomScore = 0;
        this.bottomCards.forEach(card => {
            if (card.rank === '5') bottomScore += 5;
            if (card.rank === '10' || card.rank === 'K') bottomScore += 10;
        });

        const winnerTeam = this.roundWinner === 0 || this.roundWinner === 2 ? 1 : 2;
        const dealerTeam = this.dealer === 0 || this.dealer === 2 ? 1 : 2;

        if (winnerTeam === 1) this.team1Score += bottomScore;
        else this.team2Score += bottomScore;

        return { bottomScore, winnerTeam, dealerTeam };
    }

    calcGameResult() {
        const dealerTeam = this.dealer === 0 || this.dealer === 2 ? 1 : 2;
        const idlerScore = dealerTeam === 1 ? this.team2Score : this.team1Score;

        const rankOrder = ['3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K', 'A'];
        const currentIndex = rankOrder.indexOf(this.levelCard);

        let levelUp = 0;
        let newDealer = this.dealer;

        if (idlerScore === 0) { levelUp = 3; }
        else if (idlerScore < 40) { levelUp = 2; }
        else if (idlerScore < 80) { levelUp = 1; }
        else if (idlerScore < 120) { levelUp = 1; newDealer = (this.dealer + 1) % 4; }
        else if (idlerScore < 160) { levelUp = -1; newDealer = (this.dealer + 1) % 4; }
        else if (idlerScore < 200) { levelUp = -2; newDealer = (this.dealer + 1) % 4; }
        else { levelUp = -3; newDealer = (this.dealer + 1) % 4; }

        const newIndex = Math.min(currentIndex + Math.abs(levelUp), rankOrder.length - 1);
        const newLevel = rankOrder[newIndex];

        const winningTeam = this.team1Score > this.team2Score ? [0, 2] : [1, 3];
        const slogans = winningTeam.map(i => ({
            character: this.playerCharacters[i],
            slogan: this.characterSlogans[this.playerCharacters[i]] || ''
        }));

        return {
            team1Score: this.team1Score,
            team2Score: this.team2Score,
            winningTeam,
            slogans,
            newLevel,
            newDealer,
            levelUp
        };
    }

    // ==================== 牌型判断 ====================

    isTrump(card) {
        if (card.suit === 'joker') return true;
        if (card.rank === '2') return true;
        if (card.rank === this.levelCard) return true;
        if (this.trumpSuitDetermined && this.trumpSuit && card.suit === this.trumpSuit) return true;
        return false;
    }

    getCardWeight(card) {
        if (card.suit === 'joker' && card.rank === 'big') return 1000;
        if (card.suit === 'joker' && card.rank === 'small') return 900;

        const rankOrder = { 'A': 14, 'K': 13, 'Q': 12, 'J': 11, '10': 10, '9': 9, '8': 8, '7': 7, '6': 6, '5': 5, '4': 4, '3': 3, '2': 2 };
        const suitOrder = { '♠': 4, '♥': 3, '♣': 2, '♦': 1 };

        if (card.rank === '2') return 650 + (suitOrder[card.suit] || 0);

        if (card.rank === this.levelCard) {
            if (this.trumpSuitDetermined && this.trumpSuit && card.suit === this.trumpSuit) return 800;
            return 700 + (suitOrder[card.suit] || 0);
        }

        if (this.trumpSuitDetermined && this.trumpSuit && card.suit === this.trumpSuit) {
            return 600 + (rankOrder[card.rank] || 0);
        }

        return rankOrder[card.rank] || 0;
    }

    sortHand(hand) {
        hand.sort((a, b) => {
            const aTrump = this.isTrump(a);
            const bTrump = this.isTrump(b);
            if (aTrump && !bTrump) return 1;
            if (!aTrump && bTrump) return -1;
            if (aTrump && bTrump) return this.getCardWeight(a) - this.getCardWeight(b);
            const suitOrder = { '♠': 0, '♥': 1, '♣': 2, '♦': 3 };
            if (suitOrder[a.suit] !== suitOrder[b.suit]) return suitOrder[a.suit] - suitOrder[b.suit];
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
        if (!cards || cards.length === 0) return { type: 'invalid', len: 0, color: 'mixed', key: -Infinity };

        if (cards.length === 1) {
            return { type: 'single', len: 1, color: this.getCardColor(cards[0]), key: this.getCardWeight(cards[0]) };
        }

        if (cards.length === 2) {
            const colorA = this.getCardColor(cards[0]);
            const colorB = this.getCardColor(cards[1]);
            if (colorA !== colorB) return { type: 'mixedFollow', len: 2, color: 'mixed', key: -Infinity };

            if (this.isSameCard(cards[0], cards[1])) {
                return { type: 'pair', len: 2, color: colorA, key: this.getCardWeight(cards[0]) };
            }

            return { type: 'twoSingles', len: 2, color: colorA, key: Math.max(this.getCardWeight(cards[0]), this.getCardWeight(cards[1])) };
        }

        // 4张及以上：检测连对（拖拉机）
        if (cards.length >= 4 && cards.length % 2 === 0) {
            const color = this.getCardColor(cards[0]);
            if (!cards.every(c => this.getCardColor(c) === color)) {
                return { type: 'invalid', len: cards.length, color: 'mixed', key: -Infinity };
            }
            const sorted = [...cards].sort((a, b) => this.getCardWeight(a) - this.getCardWeight(b));
            const pairs = [];
            let valid = true;
            for (let i = 0; i < sorted.length; i += 2) {
                if (!this.isSameCard(sorted[i], sorted[i + 1])) { valid = false; break; }
                const w = this.getCardWeight(sorted[i]);
                if (w >= 600) { valid = false; break; } // 主牌区不连对
                pairs.push(w);
            }
            if (valid) {
                for (let i = 1; i < pairs.length; i++) {
                    if (pairs[i] - pairs[i - 1] !== 1) { valid = false; break; }
                }
            }
            if (valid) {
                return { type: 'tractor', len: cards.length, color, key: pairs[0], pairCount: pairs.length };
            }
        }

        return { type: 'invalid', len: cards.length, color: 'mixed', key: -Infinity };
    }

    isComparableToLead(playCombo, leadCombo, leadSuit) {
        if (playCombo.len !== leadCombo.len) return false;
        if (leadCombo.type === 'single' && playCombo.type !== 'single') return false;
        if (leadCombo.type === 'pair' && playCombo.type !== 'pair' && playCombo.type !== 'twoSingles') return false;
        if (leadCombo.type === 'tractor') {
            if (playCombo.type === 'tractor' && playCombo.pairCount === leadCombo.pairCount) {
                if (playCombo.color === leadSuit) return true;
                if (playCombo.color === 'trump') return true;
            }
            return false;
        }
        if (playCombo.color === leadSuit) return true;
        if (playCombo.color === 'trump') {
            if (playCombo.type === 'single') return true;
            if (playCombo.type === 'pair') return true;
        }
        return false;
    }

    _findPairsInSuit(hand, suit) {
        const inSuit = suit === 'trump' ? hand.filter(c => this.isTrump(c)) : hand.filter(c => !this.isTrump(c) && c.suit === suit);
        const pairs = [];
        const seen = {};
        inSuit.forEach(c => {
            const key = `${c.suit}-${c.rank}`;
            if (seen[key]) pairs.push([seen[key], c]);
            else seen[key] = c;
        });
        return pairs;
    }

    // 在指定花色中查找长度 >= pairCount 的连对
    _findTractorsInSuit(hand, suit, pairCount) {
        const pairs = this._findPairsInSuit(hand, suit);
        // 过滤掉主牌区（权重>=600）的对子
        const validPairs = pairs.filter(([a]) => this.getCardWeight(a) < 600);
        if (validPairs.length < pairCount) return [];

        // 按权重排序
        validPairs.sort((a, b) => this.getCardWeight(a[0]) - this.getCardWeight(b[0]));

        // 找连续对子序列
        const tractors = [];
        for (let i = 0; i <= validPairs.length - pairCount; i++) {
            let consecutive = true;
            for (let j = 1; j < pairCount; j++) {
                if (this.getCardWeight(validPairs[i + j][0]) - this.getCardWeight(validPairs[i + j - 1][0]) !== 1) {
                    consecutive = false;
                    break;
                }
            }
            if (consecutive) tractors.push(validPairs.slice(i, i + pairCount));
        }
        return tractors;
    }

    // 序列化（Set 转 Array）
    toJSON() {
        return {
            deck: this.deck,
            players: this.players,
            bottomCards: this.bottomCards,
            currentPlayer: this.currentPlayer,
            dealer: this.dealer,
            currentLevel: this.currentLevel,
            trumpSuit: this.trumpSuit,
            trumpSuitDetermined: this.trumpSuitDetermined,
            levelCard: this.levelCard,
            buryPhase: this.buryPhase,
            reversalBuryPhase: this.reversalBuryPhase,
            reversalPhase: this.reversalPhase,
            reversalPlayer: this.reversalPlayer,
            reversalType: this.reversalType,
            trumpCaller: this.trumpCaller,
            trumpCallType: this.trumpCallType,
            trumpCallPriority: this.trumpCallPriority,
            biddingPhase: this.biddingPhase,
            passes: this.passes,
            currentRound: this.currentRound,
            currentRoundSuit: this.currentRoundSuit,
            trickLeader: this.trickLeader,
            roundWinner: this.roundWinner,
            team1Score: this.team1Score,
            team2Score: this.team2Score,
            playerCharacters: this.playerCharacters,
            spectatorCharacters: this.spectatorCharacters,
        };
    }
}

// 兼容 Node.js 和浏览器
if (typeof module !== 'undefined' && module.exports) {
    module.exports = { ShuangshengLogic };
} else {
    window.ShuangshengLogic = ShuangshengLogic;
}
