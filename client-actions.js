// 双升游戏客户端 - 出牌操作

Object.assign(GameClient.prototype, {

    _selectCard(cardEl, card) {
        const s = this.state;
        if (!s) return;

        const index = this.selectedCards.findIndex(c => c.id === card.id);
        if (index > -1) {
            this.selectedCards.splice(index, 1);
            cardEl.classList.remove('selected');
        } else {
            const maxSelect = s.buryPhase ? 8 : (s.myHand ? s.myHand.length : 25);
            if (this.selectedCards.length >= maxSelect) {
                if (s.buryPhase) this._showError('埋底最多选8张');
                return;
            }
            this.selectedCards.push(card);
            cardEl.classList.add('selected');
        }

        this._updateButtons(s);
    },

    _confirmBury() {
        if (this.selectedCards.length !== 8) {
            this._showError('请选择8张牌埋底');
            return;
        }
        this.send({ type: 'bury', cardIds: this.selectedCards.map(c => c.id) });
        this.selectedCards = [];
        const bidUI = document.getElementById('bidding-ui');
        if (bidUI) bidUI.remove();
        const buryTip = document.getElementById('bury-tip');
        if (buryTip) buryTip.remove();
    },

    _playCards() {
        if (this.selectedCards.length === 0) {
            this._showError('请先选择要出的牌');
            return;
        }
        this.send({ type: 'playCards', cardIds: this.selectedCards.map(c => c.id) });
        this.selectedCards = [];
    },

});
