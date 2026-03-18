// 双升游戏客户端 - WebSocket 连接管理

Object.assign(GameClient.prototype, {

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
    },

    send(msg) {
        if (this.ws && this.ws.readyState === WebSocket.OPEN) {
            this.ws.send(JSON.stringify(msg));
        }
    },

});
