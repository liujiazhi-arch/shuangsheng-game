// 双升游戏客户端 - 工具方法

Object.assign(GameClient.prototype, {

    _showRoomStatus(msg) {
        const el = document.getElementById('room-status');
        if (el) el.textContent = msg;
    },

    _showError(msg) {
        const toast = document.createElement('div');
        toast.style.cssText = 'position:fixed;bottom:80px;left:50%;transform:translateX(-50%);background:#c0392b;color:white;padding:10px 20px;border-radius:8px;z-index:9999;font-size:14px;';
        toast.textContent = msg;
        document.body.appendChild(toast);
        setTimeout(() => toast.remove(), 3000);
    },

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
    },

    _setConnStatus(state, text) {
        const el = document.getElementById('conn-status');
        if (!el) return;
        el.textContent = text;
        el.className = `conn-status conn-${state}`;
    },

});
