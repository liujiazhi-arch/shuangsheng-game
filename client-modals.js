// 双升游戏客户端 - 叫主选择弹窗

Object.assign(GameClient.prototype, {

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
    },

});
