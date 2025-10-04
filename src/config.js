const path = require('path');
const fs = require('fs');

/**
 * 配置管理类
 */
class Config {
  constructor() {
    this.configPath = path.join(process.cwd(), '.env.json');
    this.config = this.loadConfig();
  }

  /**
   * 加载配置文件
   * @returns {object} 配置对象
   */
  loadConfig() {
    try {
      if (fs.existsSync(this.configPath)) {
        const configData = fs.readFileSync(this.configPath, 'utf8');
        return JSON.parse(configData);
      }
    } catch (error) {
      console.warn('配置文件加载失败，使用默认配置');
    }
    
    // 返回默认配置
    return {
      feishu: {
      app_id: process.env.FEISHU_APP_ID || '',
      app_secret: process.env.FEISHU_APP_SECRET || '',
      base_url: process.env.FEISHU_BASE_URL || 'https://open.feishu.cn/open-apis',
      wiki_space_id: process.env.FEISHU_WIKI_SPACE_ID || '',
      parent_node_token: process.env.FEISHU_PARENT_NODE_TOKEN || '',
      user_email: process.env.FEISHU_USER_EMAIL || '', // 用户邮箱，用于添加协作者权限
      user_mobile: process.env.FEISHU_USER_MOBILE || '' // 用户手机号，用于添加协作者权限
    },
      wechat: {
        app_id: process.env.WECHAT_APP_ID || '',
        app_secret: process.env.WECHAT_APP_SECRET || ''
      },
      claude: {
        timeout: parseInt(process.env.CLAUDE_TIMEOUT) || 3600000, // 默认1小时（毫秒）
        verbose: process.env.CLAUDE_VERBOSE === 'true' || false
      }
    };
  }

  /**
   * 保存配置文件
   */
  saveConfig() {
    try {
      fs.writeFileSync(this.configPath, JSON.stringify(this.config, null, 2));
    } catch (error) {
      console.error('配置文件保存失败:', error.message);
    }
  }

  /**
   * 获取飞书配置
   * @returns {object} 飞书配置
   */
  getFeishuConfig() {
    return this.config.feishu;
  }

  /**
   * 获取微信配置
   * @returns {object} 微信配置
   */
  getWechatConfig() {
    return this.config.wechat;
  }

  /**
   * 设置飞书配置
   * @param {object} feishuConfig - 飞书配置
   */
  setFeishuConfig(feishuConfig) {
    this.config.feishu = { ...this.config.feishu, ...feishuConfig };
    this.saveConfig();
  }

  /**
   * 设置微信配置
   * @param {object} wechatConfig - 微信配置
   */
  setWechatConfig(wechatConfig) {
    this.config.wechat = { ...this.config.wechat, ...wechatConfig };
    this.saveConfig();
  }

  /**
   * 验证飞书配置是否完整
   * @returns {boolean} 是否配置完整
   */
  validateFeishuConfig() {
    const config = this.getFeishuConfig();
    return !!(config.app_id && config.app_secret);
  }

  /**
   * 获取Claude配置
   * @returns {object} Claude配置
   */
  getClaudeConfig() {
    return this.config.claude || {};
  }

  /**
   * 设置Claude配置
   * @param {object} claudeConfig - Claude配置
   */
  setClaudeConfig(claudeConfig) {
    this.config.claude = { ...this.config.claude, ...claudeConfig };
    this.saveConfig();
  }

  /**
   * 验证Claude配置
   * @returns {boolean} 配置是否有效
   */
  validateClaudeConfig() {
    const config = this.getClaudeConfig();
    return config.timeout && typeof config.timeout === 'number' && config.timeout > 0;
  }
}

// 导出单例
module.exports = new Config();