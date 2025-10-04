const fs = require('fs-extra');
const path = require('path');
const chalk = require('chalk');
const JSON5 = require('json5');

/**
 * 自定义JSON5解析器，支持模板字符串语法
 * @param {string} content - JSON5内容
 * @returns {Object} 解析后的对象
 */
function parseJSON5WithTemplateStrings(content) {
  // 预处理：将模板字符串转换为普通字符串
  const processedContent = content.replace(/`([^`]*)`/g, (match, content) => {
    // 转义内容中的特殊字符
    const escaped = content
      .replace(/\\/g, '\\\\')
      .replace(/"/g, '\\"')
      .replace(/\n/g, '\\n')
      .replace(/\r/g, '\\r')
      .replace(/\t/g, '\\t');
    return `"${escaped}"`;
  });
  
  // 使用标准JSON5解析器解析处理后的内容
  const JSON5 = require('json5');
  return JSON5.parse(processedContent);
}

/**
 * 配置文件加载器
 * 支持从JSON/JSON5配置文件加载研究主题
 */
class ConfigLoader {
  constructor() {
    this.configDir = path.join(__dirname, '..', 'config');
    this.defaultConfigFile = 'topics.json5';
    this.sourcesFile = 'sources.json5';
  }

  /**
   * 加载配置文件
   * @param {string} configFile - 配置文件名（可选）
   * @returns {Object} 配置对象
   */
  async loadConfig(configFile = null) {
    try {
      const configPath = this.getConfigPath(configFile);
      
      if (!(await fs.pathExists(configPath))) {
        console.log(chalk.yellow(`⚠️  配置文件不存在: ${configPath}`));
        console.log(chalk.blue('💡 使用默认配置，或运行 init-config 命令创建配置文件'));
        return this.getDefaultConfig();
      }

      const configContent = await fs.readFile(configPath, 'utf8');
      const config = parseJSON5WithTemplateStrings(configContent);
      
      return config;
    } catch (error) {
      console.error(chalk.red(`❌ 加载配置文件失败: ${error.message}`));
      console.log(chalk.blue('💡 使用默认配置'));
      return this.getDefaultConfig();
    }
  }

  /**
   * 获取配置文件路径
   * @param {string} configFile - 配置文件名
   * @returns {string} 完整路径
   */
  getConfigPath(configFile) {
    const fileName = configFile || this.defaultConfigFile;
    return path.join(this.configDir, fileName);
  }

  /**
   * 验证配置文件格式
   * @param {Object} config - 配置对象
   */
  validateConfig(config) {
    if (!config || typeof config !== 'object') {
      throw new Error('配置文件格式错误：必须是有效的JSON对象');
    }

    if (!Array.isArray(config.topics)) {
      throw new Error('配置文件格式错误：topics必须是数组');
    }

    config.topics.forEach((topic, index) => {
      if (!topic.name || typeof topic.name !== 'string') {
        throw new Error(`配置文件格式错误：topics[${index}].name必须是字符串`);
      }

      // prompt 可选，但若存在则必须为字符串
      if (typeof topic.prompt !== 'undefined' && typeof topic.prompt !== 'string') {
        throw new Error(`配置文件格式错误：topics[${index}].prompt必须是字符串`);
      }

      if (topic.push && !['feishu', 'wechat'].includes(topic.push)) {
        throw new Error(`配置文件格式错误：topics[${index}].push必须是'feishu'或'wechat'`);
      }

      if (!Array.isArray(topic.sources) || topic.sources.length === 0) {
        throw new Error(`配置文件格式错误：topics[${index}].sources必须是至少包含一个字符串的数组`);
      }
    });

    // 检查name重复
    const duplicateNames = this.checkDuplicateNames(config);
    if (duplicateNames.length > 0) {
      throw new Error(`配置文件格式错误：发现重复的name: ${duplicateNames.join(', ')}`);
    }

    if (config.defaultPush && !['feishu', 'wechat'].includes(config.defaultPush)) {
      throw new Error('配置文件格式错误：defaultPush必须是\'feishu\'或\'wechat\'');
    }
  }

  /**
   * 获取默认配置
   * @returns {Object} 默认配置对象
   */
  getDefaultConfig() {
    return {
      topics: [],
      defaultPush: 'feishu'
    };
  }

  /**
   * 获取启用的研究主题列表
   * @param {Object} config - 配置对象
   * @returns {Array} 启用的主题列表
   */
  getEnabledTopics(config) {
    return config.topics.filter(topic => topic.enabled !== false);
  }

  /**
   * 根据名称查找主题
   * @param {Object} config - 配置对象
   * @param {string} topicName - 主题名称
   * @returns {Object|null} 主题对象或null
   */
  findTopicByName(config, topicName) {
    return config.topics.find(topic => 
      topic.name === topicName
    ) || null;
  }

  /**
   * 检查name是否重复
   * @param {Object} config - 配置对象
   * @returns {Array} 重复的name列表
   */
  checkDuplicateNames(config) {
    const names = config.topics.map(topic => topic.name);
    const duplicates = names.filter((name, index) => names.indexOf(name) !== index);
    return [...new Set(duplicates)];
  }

  /**
   * 列出所有可用的配置文件
   * @returns {Array} 配置文件列表
   */
  async listConfigFiles() {
    try {
      if (!await fs.pathExists(this.configDir)) {
        return [];
      }

      const files = await fs.readdir(this.configDir);
      return files.filter(file => (file.endsWith('.json') || file.endsWith('.json5')) && !file.includes('example'));
    } catch (error) {
      console.error(chalk.red(`❌ 读取配置目录失败: ${error.message}`));
      return [];
    }
  }

  /**
   * 创建示例配置文件
   * @param {string} fileName - 文件名
   */
  async createExampleConfig(fileName = 'topics.json5') {
    const configPath = path.join(this.configDir, fileName);
    const exampleJson5Path = path.join(this.configDir, 'topics.example.json5');
    const exampleJsonPath = path.join(this.configDir, 'topics.example.json');

    try {
      if (await fs.pathExists(exampleJson5Path)) {
        await fs.copy(exampleJson5Path, configPath);
        console.log(chalk.green(`✅ 创建配置文件成功: ${configPath}`));
      } else if (await fs.pathExists(exampleJsonPath)) {
        await fs.copy(exampleJsonPath, configPath);
        console.log(chalk.yellow(`⚠️  未找到JSON5示例，已回退复制JSON示例: ${exampleJsonPath}`));
        console.log(chalk.green(`✅ 创建配置文件成功: ${configPath}`));
      } else {
        console.log(chalk.yellow(`⚠️  示例配置文件不存在: ${exampleJson5Path} 或 ${exampleJsonPath}`));
      }
    } catch (error) {
      console.error(chalk.red(`❌ 创建配置文件失败: ${error.message}`));
    }
  }

  async loadSources() {
    const sourcesPath = path.join(this.configDir, this.sourcesFile);
    if (!await fs.pathExists(sourcesPath)) {
      console.log(chalk.yellow(`⚠️  信息源配置文件不存在: ${sourcesPath}`));
      return { Sources: [] };
    }
    const content = await fs.readFile(sourcesPath, 'utf8');
    try {
      const data = parseJSON5WithTemplateStrings(content);
      if (!data || !Array.isArray(data.Sources)) {
        throw new Error('信息源配置格式错误：必须包含Sources数组');
      }
      return data;
    } catch (e) {
      console.error(chalk.red(`❌ 解析信息源配置失败: ${e.message}`));
      return { Sources: [] };
    }
  }

  async getSourcesByNames(names) {
    const sourcesData = await this.loadSources();
    const map = new Map();
    for (const src of sourcesData.Sources) {
      map.set(src.Name, src);
    }
    return names.map(n => map.get(n)).filter(Boolean);
  }

  /**
   * 保存配置文件
   * @param {Object} config - 配置对象
   * @param {string} configFile - 配置文件名（可选）
   */
  async saveConfig(config, configFile = null) {
    try {
      // 验证配置格式
      this.validateConfig(config);
      
      const configPath = this.getConfigPath(configFile);
      
      // 确保配置目录存在
      await fs.ensureDir(this.configDir);
      
      // 将配置对象转换为JSON5格式字符串
      const configContent = JSON5.stringify(config, null, 2);
      
      // 写入文件
      await fs.writeFile(configPath, configContent, 'utf8');
      
      console.log(chalk.green(`✅ 配置文件保存成功: ${configPath}`));
    } catch (error) {
      console.error(chalk.red(`❌ 保存配置文件失败: ${error.message}`));
      throw error;
    }
  }
}

module.exports = { ConfigLoader };