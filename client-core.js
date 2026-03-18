// 双升游戏客户端 - 核心类定义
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
}

// 启动
window.addEventListener('DOMContentLoaded', () => {
    window.gameClient = new GameClient();
});
